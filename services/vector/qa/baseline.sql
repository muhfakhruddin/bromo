create role anon;
create role authenticated;
create role service_role bypassrls;
begin;
set local lock_timeout='5s';
create schema bromo_vector;
revoke all on schema bromo_vector from public, anon, authenticated, service_role;
set local search_path = bromo_vector, pg_catalog;

create table provinces (
  code text primary key check (code ~ '^[0-9]{2}$'),
  name text not null check (btrim(name) <> '')
);
create table cities (
  code text primary key check (code ~ '^[0-9]{2}\.[0-9]{2}$'),
  province text generated always as (left(code,2)) stored references provinces(code),
  name text not null check (btrim(name) <> '')
);
create index cities_province_idx on cities(province);

-- Administrative index from BROMO assets/maps/indonesia.js, revision 5be2fa1.
-- NOTICE.txt accompanies this script. No map geometries or observations are imported.
create table observations (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique,
  city text not null references cities(code),
  observed_on date not null check (isfinite(observed_on)),
  kind text not null check (kind in ('adult_mosquito','larvae','breeding_site')),
  latitude numeric(8,6) check (latitude between -90 and 90),
  longitude numeric(9,6) check (longitude between -180 and 180),
  notes text check (char_length(notes) <= 1000),
  received_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null)),
  check (observed_on <= (received_at at time zone 'Asia/Jayapura')::date)
);
create index observations_city_date_idx on observations(city,observed_on desc);
create index observations_date_idx on observations(observed_on desc);

create table reviews (
  revision bigint generated always as identity primary key,
  observation_id uuid not null references observations(id) on delete cascade,
  reviewer_id uuid not null,
  status text not null check(status in ('pending','verified','rejected')),
  reviewed_at timestamptz not null default now()
);
create index reviews_current_idx on reviews(observation_id,revision desc) include (status);

-- Object metadata only. The Storage bucket must stay private.
create table photos (
  id uuid primary key default gen_random_uuid(),
  observation_id uuid not null unique references observations(id) on delete restrict,
  mime text not null check(mime in ('image/jpeg','image/webp','image/png')),
  byte_size integer not null check(byte_size between 1 and 2097152),
  object_key text generated always as (observation_id::text || '/' || id::text) stored unique,
  created_at timestamptz not null default now()
);

alter table provinces enable row level security;
alter table cities enable row level security;
alter table observations enable row level security;
alter table reviews enable row level security;
alter table photos enable row level security;

-- Internal dashboard query only. Dates are inclusive and use the observation day.
create function summary(
  p_as_of date,
  p_period text default 'all',
  p_province text default null,
  p_city text default null
) returns table(province text, city text, total bigint, verified bigint, pending bigint, reported bigint)
language plpgsql stable security invoker set search_path = pg_catalog, bromo_vector
as $$
declare first_day date;
begin
  if p_as_of is null or not isfinite(p_as_of) or p_period is null or p_period not in ('all','30','90','365') then
    raise exception 'Invalid period' using errcode='22023';
  end if;
  if (p_province is not null and not exists (select 1 from provinces p where p.code=p_province))
    or (p_city is not null and not exists (select 1 from cities c where c.code=p_city and (p_province is null or c.province=p_province))) then
    raise exception 'Invalid region' using errcode='22023';
  end if;
  first_day := case p_period
    when '30' then p_as_of - 29
    when '90' then (p_as_of - interval '3 months')::date + 1
    when '365' then (p_as_of - interval '12 months')::date + 1
    else '-infinity'::date end;
  return query
    select c.province, o.city, count(*),
      count(*) filter (where r.status='verified'),
      count(*) filter (where r.status='pending'),
      count(*) filter (where r.status is null)
    from observations o join cities c on c.code=o.city
    left join lateral (
      select v.status from reviews v where v.observation_id=o.id
      order by v.revision desc limit 1
    ) r on true
    where o.observed_on between first_day and p_as_of
      and (p_province is null or c.province=p_province)
      and (p_city is null or o.city=p_city)
      and r.status is distinct from 'rejected'
    group by c.province,o.city order by c.province,o.city;
end
$$;
revoke all on all tables in schema bromo_vector from public, anon, authenticated, service_role;
revoke all on all sequences in schema bromo_vector from public, anon, authenticated, service_role;
revoke all on all functions in schema bromo_vector from public, anon, authenticated, service_role;
create policy block_direct_client_access on bromo_vector.provinces as restrictive for all to anon, authenticated using (false) with check (false);
create policy block_direct_client_access on bromo_vector.cities as restrictive for all to anon, authenticated using (false) with check (false);
create policy block_direct_client_access on bromo_vector.observations as restrictive for all to anon, authenticated using (false) with check (false);
create policy block_direct_client_access on bromo_vector.reviews as restrictive for all to anon, authenticated using (false) with check (false);
create policy block_direct_client_access on bromo_vector.photos as restrictive for all to anon, authenticated using (false) with check (false);
commit;
