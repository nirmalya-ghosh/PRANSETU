-- Provision the one owner privately with SET LOCAL pransetu.owner_email before this script in a transaction.
-- Fail before making changes if run without a private bootstrap address.
do $$ begin
 if nullif(trim(current_setting('pransetu.owner_email',true)),'') is null then
  raise exception 'Owner bootstrap address required';
 end if;
end $$;
create schema if not exists pransetu_private;
revoke all on schema pransetu_private from public,anon,authenticated;
create table pransetu_private.owner (
 singleton boolean primary key default true check(singleton),
 email text not null check(email like '%@%'),
 account uuid unique
);
insert into pransetu_private.owner(email) values(lower(trim(current_setting('pransetu.owner_email'))));
create table pransetu_private.requests(
 account uuid primary key references auth.users(id) on delete cascade,
 email text not null, status text not null default 'pending' check(status in ('pending','approved','denied','revoked')),
 requested_at timestamptz not null default now()
);
create table pransetu_private.decisions(
 actor uuid not null, subject uuid not null, outcome text not null, decided_at timestamptz default clock_timestamp()
);
revoke all on all tables in schema pransetu_private from public,anon,authenticated;

-- Live check on each statement, independent of token expiry. Firebase subjects may be non-UUID strings.
create function public.command_role() returns text language sql stable security definer set search_path='' as $$
 select case when o.account=u.id and o.email=lower(u.email) then 'SUPER_ADMIN'
             when r.status='approved' and r.email=lower(u.email) then 'EOC_OPERATOR' end
 from auth.users u cross join pransetu_private.owner o
 left join pransetu_private.requests r on r.account=u.id
 where u.id::text=auth.jwt()->>'sub' and u.email_confirmed_at is not null
 and lower(u.email)=lower(auth.jwt()->>'email') and auth.jwt()->>'role'='authenticated'
$$;

create function public.command_access(request_access boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid; address text; assigned text; result text;
begin
 select id,lower(email) into who,address from auth.users where id::text=auth.jwt()->>'sub'
 and email_confirmed_at is not null and lower(email)=lower(auth.jwt()->>'email')
 and auth.jwt()->>'role'='authenticated';
 if who is null then raise exception 'Verified email required' using errcode='42501'; end if;
 update pransetu_private.owner set account=who where email=address and account is null;
 assigned=public.command_role();
 if assigned is not null then
   update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)||jsonb_build_object('pransetu_role',assigned)
    where id=who and raw_app_meta_data->>'pransetu_role' is distinct from assigned;
   return jsonb_build_object('status','approved','role',assigned);
 end if;
 if request_access then
   insert into pransetu_private.requests(account,email) values(who,address) on conflict(account) do nothing;
 end if;
 select status into result from pransetu_private.requests where account=who and email=address;
 return jsonb_build_object('status',coalesce(result,'unrequested'));
end $$;

create function public.command_queue() returns table(account uuid,email text,status text,requested_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 if public.command_role() is distinct from 'SUPER_ADMIN' then raise exception 'Owner only' using errcode='42501'; end if;
 return query select r.account,r.email,r.status,r.requested_at from pransetu_private.requests r
 order by (r.status='pending') desc,r.requested_at desc;
end $$;

create function public.command_decide(subject uuid,decision text,expected text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.command_role() is distinct from 'SUPER_ADMIN' then raise exception 'Owner only' using errcode='42501'; end if;
 if decision is null or not ((decision='approved' and expected in ('pending','denied','revoked'))
    or (decision='denied' and expected='pending') or (decision='revoked' and expected='approved'))
 then raise exception 'Invalid decision'; end if;
 update pransetu_private.requests r set status=decision from auth.users u where r.account=subject and u.id=subject
 and r.status=expected and (decision<>'approved' or (lower(u.email)=r.email and u.email_confirmed_at is not null));
 if not found then raise exception 'Request changed'; end if;
 update auth.users set raw_app_meta_data=case when decision='approved'
 then coalesce(raw_app_meta_data,'{}'::jsonb)||'{"pransetu_role":"EOC_OPERATOR"}'::jsonb
 else raw_app_meta_data-'pransetu_role' end where id=subject;
 insert into pransetu_private.decisions values(auth.uid(),subject,decision,clock_timestamp());
end $$;
revoke execute on function public.command_access(boolean),public.command_queue(),public.command_decide(uuid,text,text),public.command_role() from public,anon,authenticated;
grant execute on function public.command_access(boolean),public.command_queue(),public.command_decide(uuid,text,text) to authenticated;
grant execute on function public.command_role() to authenticated,anon;

-- Existing permissive policies still determine what an approved account may do.
do $$
declare tab text;
begin
 foreach tab in array array['sos_events','citizen_presence','incidents','realtime_events','voice_calls'] loop
   if to_regclass('public.'||tab) is null then continue; end if;
   execute format('alter table public.%I enable row level security',tab);
   execute format('create policy require_operator_read on public.%I as restrictive for select using ((select public.command_role()) is not null)',tab);
   execute format('create policy require_operator_update on public.%I as restrictive for update using ((select public.command_role()) is not null)',tab);
   execute format('create policy require_owner_delete on public.%I as restrictive for delete using ((select public.command_role())=''SUPER_ADMIN'')',tab);
 end loop;
 foreach tab in array array['weather_warnings','regional_warnings'] loop
   if to_regclass('public.'||tab) is null then continue; end if;
   execute format('create policy require_owner_post on public.%I as restrictive for insert with check ((select public.command_role())=''SUPER_ADMIN'')',tab);
   execute format('create policy require_owner_edit on public.%I as restrictive for update using ((select public.command_role())=''SUPER_ADMIN'')',tab);
 end loop;
end $$;
