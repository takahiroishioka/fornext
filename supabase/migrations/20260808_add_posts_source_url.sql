begin;

alter table public.posts
add column if not exists source_url text;

alter table public.posts
add constraint posts_source_url_http_check
check (source_url is null or source_url ~ '^https?://');

commit;
