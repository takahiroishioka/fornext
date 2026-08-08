begin;

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  source_content text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.social_platforms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint social_platforms_slug_format_check
    check (slug ~ '^[a-z0-9][a-z0-9_-]*$')
);

create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform_id uuid not null references public.social_platforms (id) on delete restrict,
  account_name text not null,
  account_handle text,
  external_account_id text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index social_accounts_user_platform_handle_key
  on public.social_accounts (user_id, platform_id, lower(account_handle))
  where account_handle is not null;

create unique index social_accounts_platform_external_account_id_key
  on public.social_accounts (platform_id, external_account_id)
  where external_account_id is not null;

create table public.post_destinations (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  social_account_id uuid not null references public.social_accounts (id) on delete restrict,
  body text not null default '',
  status text not null default 'draft',
  scheduled_at timestamptz,
  external_post_id text,
  published_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint post_destinations_status_check
    check (status in ('draft', 'scheduled', 'publishing', 'published', 'failed')),
  constraint post_destinations_post_social_account_key
    unique (post_id, social_account_id)
);

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  storage_path text not null,
  display_order integer not null,
  alt_text text,
  created_at timestamptz not null default now(),
  constraint post_media_display_order_check check (display_order >= 0),
  constraint post_media_post_display_order_key unique (post_id, display_order)
);

create index posts_user_id_created_at_idx
  on public.posts (user_id, created_at desc);

create index social_accounts_user_id_idx
  on public.social_accounts (user_id);

create index social_accounts_platform_id_idx
  on public.social_accounts (platform_id);

create index post_destinations_post_id_idx
  on public.post_destinations (post_id);

create index post_destinations_social_account_id_idx
  on public.post_destinations (social_account_id);

create index post_destinations_status_scheduled_at_idx
  on public.post_destinations (status, scheduled_at)
  where scheduled_at is not null;

create index post_media_post_id_idx
  on public.post_media (post_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger posts_set_updated_at
before update on public.posts
for each row execute function public.set_updated_at();

create trigger social_accounts_set_updated_at
before update on public.social_accounts
for each row execute function public.set_updated_at();

create trigger post_destinations_set_updated_at
before update on public.post_destinations
for each row execute function public.set_updated_at();

insert into public.social_platforms (slug, name)
values
  ('x', 'X'),
  ('instagram', 'Instagram')
on conflict (slug) do update
set name = excluded.name,
    is_active = true;

alter table public.posts enable row level security;
alter table public.social_platforms enable row level security;
alter table public.social_accounts enable row level security;
alter table public.post_destinations enable row level security;
alter table public.post_media enable row level security;

create policy "Authenticated users can read active platforms"
on public.social_platforms
for select
to authenticated
using (is_active);

create policy "Users can read their own posts"
on public.posts
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can create their own posts"
on public.posts
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can update their own posts"
on public.posts
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their own posts"
on public.posts
for delete
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can read their own social accounts"
on public.social_accounts
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can create their own social accounts"
on public.social_accounts
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can update their own social accounts"
on public.social_accounts
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their own social accounts"
on public.social_accounts
for delete
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can read destinations for their own posts and accounts"
on public.post_destinations
for select
to authenticated
using (
  exists (
    select 1
    from public.posts
    where posts.id = post_destinations.post_id
      and posts.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.social_accounts
    where social_accounts.id = post_destinations.social_account_id
      and social_accounts.user_id = (select auth.uid())
  )
);

create policy "Users can create destinations for their own posts and accounts"
on public.post_destinations
for insert
to authenticated
with check (
  exists (
    select 1
    from public.posts
    where posts.id = post_destinations.post_id
      and posts.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.social_accounts
    where social_accounts.id = post_destinations.social_account_id
      and social_accounts.user_id = (select auth.uid())
  )
);

create policy "Users can update destinations for their own posts and accounts"
on public.post_destinations
for update
to authenticated
using (
  exists (
    select 1
    from public.posts
    where posts.id = post_destinations.post_id
      and posts.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.social_accounts
    where social_accounts.id = post_destinations.social_account_id
      and social_accounts.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.posts
    where posts.id = post_destinations.post_id
      and posts.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.social_accounts
    where social_accounts.id = post_destinations.social_account_id
      and social_accounts.user_id = (select auth.uid())
  )
);

create policy "Users can delete destinations for their own posts and accounts"
on public.post_destinations
for delete
to authenticated
using (
  exists (
    select 1
    from public.posts
    where posts.id = post_destinations.post_id
      and posts.user_id = (select auth.uid())
  )
  and exists (
    select 1
    from public.social_accounts
    where social_accounts.id = post_destinations.social_account_id
      and social_accounts.user_id = (select auth.uid())
  )
);

create policy "Users can read media for their own posts"
on public.post_media
for select
to authenticated
using (
  exists (
    select 1
    from public.posts
    where posts.id = post_media.post_id
      and posts.user_id = (select auth.uid())
  )
);

create policy "Users can create media for their own posts"
on public.post_media
for insert
to authenticated
with check (
  exists (
    select 1
    from public.posts
    where posts.id = post_media.post_id
      and posts.user_id = (select auth.uid())
  )
);

create policy "Users can update media for their own posts"
on public.post_media
for update
to authenticated
using (
  exists (
    select 1
    from public.posts
    where posts.id = post_media.post_id
      and posts.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.posts
    where posts.id = post_media.post_id
      and posts.user_id = (select auth.uid())
  )
);

create policy "Users can delete media for their own posts"
on public.post_media
for delete
to authenticated
using (
  exists (
    select 1
    from public.posts
    where posts.id = post_media.post_id
      and posts.user_id = (select auth.uid())
  )
);

revoke all on table public.posts from anon;
revoke all on table public.social_platforms from anon;
revoke all on table public.social_accounts from anon;
revoke all on table public.post_destinations from anon;
revoke all on table public.post_media from anon;

grant select, insert, update, delete on table public.posts to authenticated;
grant select on table public.social_platforms to authenticated;
grant select, insert, update, delete on table public.social_accounts to authenticated;
grant select, insert, update, delete on table public.post_destinations to authenticated;
grant select, insert, update, delete on table public.post_media to authenticated;

commit;
