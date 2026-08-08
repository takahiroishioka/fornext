begin;

alter table public.post_destinations
  add column sequence_no integer not null default 1;

alter table public.post_destinations
  add constraint post_destinations_sequence_no_check
  check (sequence_no >= 1);

alter table public.post_destinations
  drop constraint post_destinations_post_social_account_key;

alter table public.post_destinations
  add constraint post_destinations_post_account_sequence_key
  unique (post_id, social_account_id, sequence_no);

create table public.post_destination_sections (
  id uuid primary key default gen_random_uuid(),
  post_destination_id uuid not null
    references public.post_destinations (id) on delete cascade,
  section_order integer not null,
  content text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint post_destination_sections_order_check
    check (section_order between 1 and 9),
  constraint post_destination_sections_destination_order_key
    unique (post_destination_id, section_order)
);

create index post_destination_sections_destination_id_idx
  on public.post_destination_sections (post_destination_id);

create trigger post_destination_sections_set_updated_at
before update on public.post_destination_sections
for each row execute function public.set_updated_at();

alter table public.post_destination_sections enable row level security;

create policy "Users can read sections for their own destinations"
on public.post_destination_sections
for select
to authenticated
using (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    where post_destinations.id = post_destination_sections.post_destination_id
      and posts.user_id = (select auth.uid())
  )
);

create policy "Users can create sections for their own destinations"
on public.post_destination_sections
for insert
to authenticated
with check (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    where post_destinations.id = post_destination_sections.post_destination_id
      and posts.user_id = (select auth.uid())
  )
);

create policy "Users can update sections for their own destinations"
on public.post_destination_sections
for update
to authenticated
using (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    where post_destinations.id = post_destination_sections.post_destination_id
      and posts.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    where post_destinations.id = post_destination_sections.post_destination_id
      and posts.user_id = (select auth.uid())
  )
);

create policy "Users can delete sections for their own destinations"
on public.post_destination_sections
for delete
to authenticated
using (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    where post_destinations.id = post_destination_sections.post_destination_id
      and posts.user_id = (select auth.uid())
  )
);

revoke all on table public.post_destination_sections from anon;
grant select, insert, update, delete
  on table public.post_destination_sections to authenticated;

commit;
