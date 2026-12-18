-- Apply after enabling Firebase third-party auth for pransetu-f4a23.
begin;
create table public.citizen_presence (
 id text primary key,
 full_name text not null check (length(full_name) between 1 and 160),
 phone_number text not null,
 language text not null check(length(language) between 2 and 20),
 registered_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 incident_id uuid,
 latitude double precision,
 longitude double precision,
 accuracy_m double precision,
 fixed_at timestamptz,
 check ((incident_id is null and num_nonnulls(latitude,longitude,accuracy_m,fixed_at)=0)
 or (incident_id is not null and num_nonnulls(latitude,longitude,accuracy_m,fixed_at)=4
 and latitude between -90 and 90 and longitude between -180 and 180
 and (latitude<>0 or longitude<>0) and accuracy_m>0 and accuracy_m<=10000))
);
alter table public.citizen_presence enable row level security;
revoke all on public.citizen_presence from public, anon, authenticated;
grant select on public.citizen_presence to authenticated;
create policy operators_read on public.citizen_presence for select to authenticated
 using ((select auth.jwt())->'app_metadata'->>'pransetu_role' in ('SUPER_ADMIN','EOC_OPERATOR','RESCUE_COORDINATOR'));
-- Firebase identities are text, never cast their subjects to Supabase UUIDs.
create function public.sync_citizen(p_name text,p_language text,p_fix jsonb default null)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare
 claims jsonb := auth.jwt();
 uid text := claims->>'sub';
 phone text := claims->>'phone_number';
 stamp timestamptz := to_timestamp((p_fix->>'time')::double precision / 1000);
 accepted timestamptz;
begin
 if claims->>'iss' is distinct from 'https://securetoken.google.com/pransetu-f4a23'
 or claims->>'aud' is distinct from 'pransetu-f4a23'
 or claims->'firebase'->>'sign_in_provider' is distinct from 'phone'
 or coalesce(uid,'')='' or coalesce(phone,'') !~ '^\+[1-9][0-9]{7,14}$'
 then raise exception 'Verified phone session required' using errcode='42501'; end if;
 if p_fix is not null and (stamp is null or stamp < now()-interval '45 seconds' or stamp>now()+interval '5 seconds')
 then raise exception 'Invalid fix time'; end if;
 insert into public.citizen_presence as c
 (id,full_name,phone_number,language,incident_id,latitude,longitude,accuracy_m,fixed_at)
 values(uid,btrim(p_name),phone,p_language,(p_fix->>'incident')::uuid,
 (p_fix->>'lat')::double precision,(p_fix->>'lon')::double precision,(p_fix->>'accuracy')::double precision,stamp)
 on conflict(id) do update set full_name=excluded.full_name,phone_number=excluded.phone_number,
 language=excluded.language,updated_at=clock_timestamp(),incident_id=excluded.incident_id,
 latitude=excluded.latitude,longitude=excluded.longitude,accuracy_m=excluded.accuracy_m,fixed_at=excluded.fixed_at
 where c.fixed_at is null or excluded.fixed_at is null or excluded.fixed_at>=c.fixed_at
 returning updated_at into accepted;
 return accepted;
end $$;
revoke all on function public.sync_citizen(text,text,jsonb) from public;
grant execute on function public.sync_citizen(text,text,jsonb) to authenticated,anon;
alter publication supabase_realtime add table public.citizen_presence;
commit;