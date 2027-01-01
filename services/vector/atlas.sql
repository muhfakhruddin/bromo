create role vector_atlas nologin;
create table bromo_vector.releases (
  period text not null check(period in ('all','30','90','365')),
  city text not null references bromo_vector.cities(code),
  reported integer not null check(reported >= 0),
  pending integer not null check(pending >= 0),
  verified integer not null check(verified >= 0),
  total integer generated always as (reported + pending + verified) stored,
  published_at timestamptz not null default now(),
  primary key (period, city),
  check (reported + pending + verified > 0)
);
create index releases_city on bromo_vector.releases(city);
alter table bromo_vector.releases enable row level security;
revoke all on bromo_vector.releases from public,anon,authenticated,service_role;
grant usage on schema bromo_vector to vector_atlas;
grant select on bromo_vector.releases to vector_atlas;
create policy released_totals on bromo_vector.releases for select to vector_atlas using (true);
