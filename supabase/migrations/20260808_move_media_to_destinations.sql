begin;

drop policy if exists "Users can read media for their own posts" on public.post_media;
drop policy if exists "Users can create media for their own posts" on public.post_media;
drop policy if exists "Users can update media for their own posts" on public.post_media;
drop policy if exists "Users can delete media for their own posts" on public.post_media;

drop index if exists public.post_media_post_id_idx;

alter table public.post_media
drop constraint if exists post_media_post_display_order_key;

alter table public.post_media
drop constraint if exists post_media_post_id_fkey;

alter table public.post_media
drop constraint if exists post_media_display_order_check;

alter table public.post_media
drop column if exists post_id;

alter table public.post_media
add column post_destination_id uuid not null
references public.post_destinations (id) on delete cascade;

alter table public.post_media
alter column storage_path drop not null;

alter table public.post_media
add column generation_prompt text,
add column generation_status text not null default 'ready',
add column error_message text,
add column updated_at timestamptz not null default now();

alter table public.post_media
add constraint post_media_display_order_check check (display_order >= 1),
add constraint post_media_generation_status_check
  check (generation_status in ('draft', 'generating', 'ready', 'failed')),
add constraint post_media_destination_display_order_key
  unique (post_destination_id, display_order);

create index post_media_post_destination_id_idx
on public.post_media (post_destination_id);

create trigger post_media_set_updated_at
before update on public.post_media
for each row execute function public.set_updated_at();

create policy "Users can read media for their own destinations"
on public.post_media
for select
to authenticated
using (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    join public.social_accounts
      on social_accounts.id = post_destinations.social_account_id
    where post_destinations.id = post_media.post_destination_id
      and posts.user_id = (select auth.uid())
      and social_accounts.user_id = (select auth.uid())
  )
);

create policy "Users can create media for their own destinations"
on public.post_media
for insert
to authenticated
with check (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    join public.social_accounts
      on social_accounts.id = post_destinations.social_account_id
    where post_destinations.id = post_media.post_destination_id
      and posts.user_id = (select auth.uid())
      and social_accounts.user_id = (select auth.uid())
  )
);

create policy "Users can update media for their own destinations"
on public.post_media
for update
to authenticated
using (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    join public.social_accounts
      on social_accounts.id = post_destinations.social_account_id
    where post_destinations.id = post_media.post_destination_id
      and posts.user_id = (select auth.uid())
      and social_accounts.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    join public.social_accounts
      on social_accounts.id = post_destinations.social_account_id
    where post_destinations.id = post_media.post_destination_id
      and posts.user_id = (select auth.uid())
      and social_accounts.user_id = (select auth.uid())
  )
);

create policy "Users can delete media for their own destinations"
on public.post_media
for delete
to authenticated
using (
  exists (
    select 1
    from public.post_destinations
    join public.posts on posts.id = post_destinations.post_id
    join public.social_accounts
      on social_accounts.id = post_destinations.social_account_id
    where post_destinations.id = post_media.post_destination_id
      and posts.user_id = (select auth.uid())
      and social_accounts.user_id = (select auth.uid())
  )
);

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'post-media',
  'post-media',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can read their own post media files" on storage.objects;
drop policy if exists "Users can upload their own post media files" on storage.objects;
drop policy if exists "Users can delete their own post media files" on storage.objects;

create policy "Users can read their own post media files"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'post-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users can upload their own post media files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'post-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users can delete their own post media files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'post-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

commit;
