-- Staging first. Requires PostGIS, the camelCase mobile contract and reviewed boundary import.
begin;
-- Older installations created these names without quotes. Normalize the legacy case only.
do $$
declare col text;
begin
 if to_regprocedure('public.update_sos_location()') is not null then
  alter function public.update_sos_location() set search_path=pg_catalog,extensions,public;
 end if;
 foreach col in array array['sosId','protocolVersion','createdAt','deviceIdentifier','locationTimestamp',
 'locationAccuracy','severityCode','peopleCount','medicalRequired','hopCount','deliveryState','serverReceivedAt'] loop
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name='sos_events' and column_name=lower(col))
   and not exists(select 1 from information_schema.columns where table_schema='public' and table_name='sos_events' and column_name=col)
  then execute format('alter table public.sos_events rename column %I to %I',lower(col),col); end if;
 end loop;
end $$;
create table public.regions (
 code text primary key, state_code text not null, district_code text,
 parent_code text references public.regions(code), name text not null,
 level text not null check(level in ('state','district','subdistrict','authority','locality','ward')),
 boundary geometry(MultiPolygon,4326), source_url text not null, revision text not null
);
create index region_lookup on public.regions(state_code,district_code);
create index region_geo on public.regions using gist(boundary);
alter table public.citizen_presence add column home_code text references public.regions(code),
 add column watch_code text references public.regions(code);
create function public.sync_regional_profile(p_name text,p_language text,p_home text,p_watch text,p_fix jsonb default null)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare stamp timestamptz;
begin
 if exists(select 1 from unnest(array[p_home,p_watch]) c where c is not null and not exists(
   select 1 from public.regions r where r.code=c and r.level='district'))
 then raise exception 'Unknown district'; end if;
 stamp=public.sync_citizen(p_name,p_language,p_fix);
 if stamp is not null then
   update public.citizen_presence set home_code=p_home,watch_code=p_watch where id=auth.jwt()->>'sub';
 end if;
 return stamp;
end $$;
revoke all on function public.sync_regional_profile(text,text,text,text,jsonb) from public;
grant execute on function public.sync_regional_profile(text,text,text,text,jsonb) to anon,authenticated;
create table public.operator_regions (
 operator_id uuid references auth.users(id), region_code text references public.regions(code),
 primary key(operator_id,region_code)
);
alter table public.operator_regions enable row level security;
revoke all on public.operator_regions from public,anon,authenticated;
create function public.region_access(s text,d text,a text) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((auth.jwt()->'app_metadata'->>'pransetu_role'='SUPER_ADMIN') or
 (auth.jwt()->'app_metadata'->>'pransetu_role' in ('EOC_OPERATOR','RESCUE_COORDINATOR') and exists(
 select 1 from public.operator_regions g where g.operator_id=auth.uid() and
 g.region_code in (s,d,a))),false)
$$;
create table public.regional_resources (
 id uuid primary key default gen_random_uuid(), region_code text references public.regions(code) not null,
 kind text not null, name text not null, latitude double precision check(latitude between -90 and 90),
 longitude double precision check(longitude between -180 and 180), phone text,
 verified_until timestamptz not null, source_url text not null check(source_url like 'https://%')
);
create table public.response_endpoints(
 id uuid primary key default gen_random_uuid(),region_code text not null references public.regions(code),
 hazard text not null, organization text not null, endpoint_url text check(endpoint_url like 'https://%'),
 authorization_ref text, verified_until timestamptz, enabled boolean default false,
 check(not enabled or (authorization_ref is not null and verified_until is not null and endpoint_url is not null))
);
alter table public.response_endpoints enable row level security;
revoke all on public.response_endpoints from public,anon,authenticated;
alter table public.regions enable row level security;
alter table public.regional_resources enable row level security;
revoke all on public.regions,public.regional_resources from public,anon,authenticated;
grant select on public.regions,public.regional_resources to authenticated,anon;
create policy region_read on public.regions for select using(true);
create policy valid_resources on public.regional_resources for select using(verified_until>now());
-- A privileged verifier must independently record an official bulletin first.
create table public.verified_bulletins(
 source_id text not null, district_code text not null references public.regions(code),
 source_url text not null, hazard text not null, starts_on date not null,
 severe_days integer not null, severity integer not null, valid_until timestamptz not null,
 evidence_digest text not null check(evidence_digest ~ '^[a-f0-9]{64}$'),
 reviewed_by text not null check(length(trim(reviewed_by))>0),
 primary key(source_id,district_code)
);
alter table public.verified_bulletins enable row level security;
revoke all on public.verified_bulletins from public,anon,authenticated;
create table public.regional_warnings(
 id uuid primary key default gen_random_uuid(), source_id text not null check(length(trim(source_id))>0), unique(source_id,district_code), source_url text not null,
 district_code text not null references public.regions(code), hazard text not null,
 starts_on date not null, severe_days integer not null, severity integer not null check(severity in(4,5)),
 message text not null check(length(trim(message)) between 1 and 1000),
 issued_ms bigint not null default floor(extract(epoch from clock_timestamp())*1000),
 expires_ms bigint not null, verified_by uuid not null default auth.uid(),
 cancelled boolean not null default false,
 check(hazard in ('cyclone','heavy_rain','storm','extreme_heat','extreme_cold','flood','snow','wind')),
 check((hazard='cyclone' and severe_days between 1 and 7) or severe_days between 5 and 7),
 check(expires_ms>issued_ms and expires_ms-issued_ms<=604800000),
 check(source_url ~ '^https://(mausam[.]imd[.]gov[.]in|rsmcnewdelhi[.]imd[.]gov[.]in|sachet[.]ndma[.]gov[.]in|cwc[.]gov[.]in|incois[.]gov[.]in)/')
);
create function public.confirm_bulletin() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.verified_bulletins b where
 (b.source_id,b.district_code,b.source_url,b.hazard,b.starts_on,b.severe_days,b.severity)=
 (new.source_id,new.district_code,new.source_url,new.hazard,new.starts_on,new.severe_days,new.severity)
 and b.valid_until>now()) then raise exception 'No matching verified bulletin'; end if;
 new.expires_ms=least(new.expires_ms,
   (select floor(extract(epoch from b.valid_until)*1000) from public.verified_bulletins b
    where b.source_id=new.source_id and b.district_code=new.district_code),
   floor(extract(epoch from ((new.starts_on+new.severe_days)::timestamp at time zone 'Asia/Kolkata'))*1000));
 return new;
end $$;
create trigger verify_warning before insert on public.regional_warnings for each row execute function public.confirm_bulletin();
alter table public.regional_warnings enable row level security;
revoke all on public.regional_warnings from public,anon,authenticated;
grant select(id,source_id,source_url,district_code,hazard,starts_on,severe_days,severity,message,issued_ms,expires_ms,cancelled) on public.regional_warnings to anon,authenticated;
grant insert(source_id,source_url,district_code,hazard,starts_on,severe_days,severity,message,expires_ms) on public.regional_warnings to authenticated;
grant update(cancelled) on public.regional_warnings to authenticated;
create policy public_active on public.regional_warnings for select using(
 not cancelled and expires_ms>extract(epoch from now())*1000);
create policy publish_warning on public.regional_warnings for insert to authenticated with check(
 auth.jwt()->'app_metadata'->>'pransetu_role'='SUPER_ADMIN'
 and starts_on >= (now() at time zone 'Asia/Kolkata')::date
 and starts_on + severe_days <= (now() at time zone 'Asia/Kolkata')::date + 7
 and exists(select 1 from public.regions r where r.code=regional_warnings.district_code and r.level='district'));
create policy withdraw_warning on public.regional_warnings for update to authenticated
 using(auth.jwt()->'app_metadata'->>'pransetu_role'='SUPER_ADMIN') with check(cancelled);
-- Disable publication through the former nationwide channel. Preserve old records.
revoke insert on public.weather_warnings from authenticated;
revoke insert(message,severity) on public.weather_warnings from authenticated;
alter table public.sos_events add column state_code text references public.regions(code),
 add column district_code text references public.regions(code),add column authority_code text references public.regions(code),
 add column route_source text not null default 'unclassified', add column endpoint_id uuid references public.response_endpoints(id);
create index sos_region on public.sos_events(state_code,district_code,authority_code);
create table public.routing_audit(
 id bigint generated always as identity primary key, incident_id uuid not null, actor text,
 happened_at timestamptz default now(), action text not null, old_region text, new_region text
);
alter table public.routing_audit enable row level security;
revoke all on public.routing_audit from public,anon,authenticated;
create function public.classify_incident() returns trigger language plpgsql security definer
set search_path=public,extensions,pg_catalog as $$
declare point geometry; district public.regions%rowtype; authority text;
begin
 new.state_code=null; new.district_code=null; new.authority_code=null; new.endpoint_id=null;
 new.route_source='manual_review';
 if new.latitude between -90 and 90 and new.longitude between -180 and 180 and
 new."locationAccuracy">0 and new."locationAccuracy"<=1000 and
 new."createdAt"-new."locationTimestamp" between 0 and 60000 then
   point=st_setsrid(st_makepoint(new.longitude,new.latitude),4326);
   select * into district from public.regions r where level='district' and st_contains(r.boundary,point)
    and st_distance(st_boundary(r.boundary)::geography,point::geography)>new."locationAccuracy"
    and not exists(select 1 from public.regions t where t.level='district' and t.code<>r.code and st_covers(t.boundary,point));
   if found then
    new.state_code=district.state_code; new.district_code=district.code; new.route_source='incident_fix';
    select case when count(*)=1 then min(code) end into authority from public.regions
      where level='authority' and district_code=district.code and st_contains(boundary,point)
      and st_distance(st_boundary(boundary)::geography,point::geography)>new."locationAccuracy";
    new.authority_code=authority;
    select id into new.endpoint_id from public.response_endpoints
     where enabled and verified_until>now() and region_code in (authority,district.code,district.state_code)
     and hazard in ('all',case when new."medicalRequired" then 'medical' else 'rescue' end)
     order by (region_code=authority) desc nulls last,(region_code=district.code) desc,(hazard='all') asc limit 1;
   end if;
 end if;
 return new;
end $$;
create trigger incident_geo before insert on public.sos_events for each row execute function public.classify_incident();
create function public.audit_route() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.routing_audit(incident_id,actor,action,old_region,new_region)
 values(new."sosId"::uuid,auth.jwt()->>'sub',new."deliveryState",old.district_code,new.district_code);
 return new;
end $$;
create trigger log_route after insert or update on public.sos_events for each row execute function public.audit_route();
alter table public.sos_events enable row level security;
do $$
declare name text;
begin
 foreach name in array array['incidents','realtime_events'] loop
  if to_regclass('public.'||name) is not null then
    execute format('alter table public.%I enable row level security',name);
    execute format('create policy restrict_legacy on public.%I as restrictive for all using (auth.jwt()->''app_metadata''->>''pransetu_role''=''SUPER_ADMIN'')',name);
  end if;
 end loop;
end $$;
create policy region_gate on public.sos_events as restrictive for select using(
 public.region_access(state_code,district_code,authority_code));
create policy regional_read on public.sos_events for select to authenticated using(true);
create policy region_change on public.sos_events as restrictive for update using(
 public.region_access(state_code,district_code,authority_code));
create policy valid_changes on public.sos_events as restrictive for update to authenticated
 with check("deliveryState" in ('ACKNOWLEDGED','DISPATCHED','CLOSED'));
create policy allow_scoped_update on public.sos_events for update to authenticated using(true)
 with check("deliveryState" in ('ACKNOWLEDGED','DISPATCHED','CLOSED'));
grant select on public.sos_events to authenticated;
revoke insert,update,delete on public.sos_events from anon,authenticated,public;
grant update("deliveryState") on public.sos_events to authenticated;
-- Existing receipts remain addressable only by their random incident UUID, without personal fields.
create function public.incident_receipt(incident uuid)
returns table("sosId" uuid,"deliveryState" text,state_code text,district_code text)
language sql stable security definer set search_path='' as $$
 select s."sosId"::uuid,s."deliveryState"::text,s.state_code,s.district_code from public.sos_events s where s."sosId"::text=incident::text
$$;
create function public.submit_incident(payload jsonb)
returns table("sosId" uuid,"deliveryState" text,state_code text,district_code text)
language plpgsql security definer set search_path='' as $$
declare incident uuid:=(payload->>'sosId')::uuid;
begin
 insert into public.sos_events("sosId","createdAt",source,"deviceIdentifier",latitude,longitude,
 "locationTimestamp","locationAccuracy","severityCode","peopleCount","medicalRequired","hopCount",ttl,
 "deliveryState",message,"userName","userPhone","userEmail")
 select incident,(payload->>'createdAt')::bigint,'android_app',payload->>'deviceIdentifier',
 (payload->>'latitude')::float8,(payload->>'longitude')::float8,(payload->>'locationTimestamp')::bigint,
 (payload->>'locationAccuracy')::real,(payload->>'severityCode')::int,(payload->>'peopleCount')::int,
 (payload->>'medicalRequired')::boolean,(payload->>'hopCount')::int,(payload->>'ttl')::int,'SERVER_RECEIVED',
 payload->>'message',payload->>'userName',payload->>'userPhone',payload->>'userEmail'
 on conflict do nothing;
 return query select * from public.incident_receipt(incident);
end $$;
grant execute on function public.incident_receipt(uuid),public.submit_incident(jsonb) to anon,authenticated;
-- Prevent cross-region leakage through older registry and telemetry paths.
create policy scoped_presence on public.citizen_presence as restrictive for select using(
 auth.jwt()->'app_metadata'->>'pransetu_role'='SUPER_ADMIN' or exists(
 select 1 from public.sos_events s where s."sosId"::text=citizen_presence.incident_id::text and s."userPhone"=citizen_presence.phone_number));
commit;
