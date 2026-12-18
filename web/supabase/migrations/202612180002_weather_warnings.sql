begin;
create table public.weather_warnings (
 id uuid primary key default gen_random_uuid(),
 issued_ms bigint not null default floor(extract(epoch from clock_timestamp())*1000),
 category text not null default 'WEATHER' check(category='WEATHER'),
 message text not null check(length(btrim(message)) between 1 and 1000),
 severity integer not null check(severity in (4,5))
);
alter table public.weather_warnings enable row level security;
revoke all on public.weather_warnings from anon,authenticated,public;
grant select on public.weather_warnings to anon,authenticated;
grant insert(message,severity) on public.weather_warnings to authenticated;
create policy public_weather on public.weather_warnings for select using(true);
create policy weather_authors on public.weather_warnings for insert to authenticated
 with check ((select auth.jwt())->'app_metadata'->>'pransetu_role' = 'SUPER_ADMIN');
alter publication supabase_realtime add table public.weather_warnings;
commit;
