create role vector_member nologin;
create role vector_reviewer nologin;
create role vector_gateway nologin noinherit;
grant vector_atlas, vector_member, vector_reviewer to vector_gateway;
alter table bromo_vector.observations add column reporter_id uuid not null,
  add column consent_at timestamptz not null;
create index observations_reporter on bromo_vector.observations(reporter_id,received_at desc);
create table bromo_vector.reviewers (user_id uuid primary key);
alter table bromo_vector.reviewers enable row level security;
revoke all on bromo_vector.reviewers from public,anon,authenticated,service_role;
grant usage on schema bromo_vector to vector_member,vector_reviewer;
grant select on bromo_vector.cities,bromo_vector.observations,bromo_vector.photos,bromo_vector.reviews to vector_member,vector_reviewer;
grant select on bromo_vector.reviewers to vector_member;
grant insert on bromo_vector.observations,bromo_vector.photos to vector_member;
grant insert on bromo_vector.reviews to vector_reviewer;
grant usage on sequence bromo_vector.reviews_revision_seq to vector_reviewer;

create policy cities_reference on bromo_vector.cities for select to vector_member,vector_reviewer using (true);
create policy current_membership on bromo_vector.reviewers for select to vector_member
  using(user_id=(select nullif(current_setting('vector.actor',true),'')::uuid));
create policy my_observations on bromo_vector.observations for select to vector_member
  using(reporter_id=(select nullif(current_setting('vector.actor',true),'')::uuid));
create policy submit_as_self on bromo_vector.observations for insert to vector_member
  with check(reporter_id=(select nullif(current_setting('vector.actor',true),'')::uuid));
create policy my_photos on bromo_vector.photos for select to vector_member
  using(exists(select 1 from bromo_vector.observations where id=observation_id));
create policy attach_as_self on bromo_vector.photos for insert to vector_member
  with check(exists(select 1 from bromo_vector.observations where id=observation_id));
create policy my_status on bromo_vector.reviews for select to vector_member
  using(exists(select 1 from bromo_vector.observations where id=observation_id));
create policy review_reports on bromo_vector.observations for select to vector_reviewer using(true);
create policy review_photos on bromo_vector.photos for select to vector_reviewer using(true);
create policy review_history on bromo_vector.reviews for select to vector_reviewer using(true);
create policy review_as_self on bromo_vector.reviews for insert to vector_reviewer
  with check(reviewer_id=(select nullif(current_setting('vector.actor',true),'')::uuid)
    and exists(select 1 from bromo_vector.observations where id=observation_id and reporter_id<>reviewer_id));
create table bromo_vector.reporters(user_id uuid primary key);
alter table bromo_vector.reporters enable row level security;
revoke all on bromo_vector.reporters from public,anon,authenticated,service_role;
grant select on bromo_vector.reporters to vector_member;
create policy current_reporter on bromo_vector.reporters for select to vector_member
  using(user_id=(select nullif(current_setting('vector.actor',true),'')::uuid));
create policy invited_reports on bromo_vector.observations as restrictive for all to vector_member
  using((select exists(select from bromo_vector.reporters)))
  with check((select exists(select from bromo_vector.reporters)) and not (select exists(select from bromo_vector.reviewers)));
create policy review_membership on bromo_vector.reviewers for select to vector_reviewer
  using(user_id=(select nullif(current_setting('vector.actor',true),'')::uuid));
grant select on bromo_vector.reviewers to vector_reviewer;
create policy current_reviewer on bromo_vector.observations as restrictive for select to vector_reviewer
  using((select exists(select from bromo_vector.reviewers)) and reporter_id<>(select nullif(current_setting('vector.actor',true),'')::uuid));
create policy authorized_photos on bromo_vector.photos as restrictive for select to vector_reviewer
  using(exists(select from bromo_vector.observations o where o.id=observation_id));
create policy authorized_history on bromo_vector.reviews as restrictive for select to vector_reviewer
  using(exists(select from bromo_vector.observations o where o.id=observation_id));
grant vector_gateway to postgres;
