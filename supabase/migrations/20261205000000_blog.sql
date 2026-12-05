-- =====================================================================
-- Blog: posts written by the admins in the admin panel, in Albanian and English.
-- - Everyone (signed in or not) reads published posts; only admins see drafts and write.
-- - A post is published when published_at is set and not in the future.
-- - Cover photos go to the public "blog-covers" bucket; only admins upload.
-- =====================================================================

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title_sq text not null check (char_length(title_sq) between 1 and 140),
  title_en text not null default '' check (char_length(title_en) <= 140),
  excerpt_sq text not null default '' check (char_length(excerpt_sq) <= 300),
  excerpt_en text not null default '' check (char_length(excerpt_en) <= 300),
  body_sq text not null default '' check (char_length(body_sq) <= 30000),
  body_en text not null default '' check (char_length(body_en) <= 30000),
  cover_path text check (cover_path is null or char_length(cover_path) <= 300),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index blog_posts_published_idx on public.blog_posts (published_at desc);

alter table public.blog_posts enable row level security;

create policy "blog: read published" on public.blog_posts
  for select to anon, authenticated
  using ((published_at is not null and published_at <= now()) or public.is_admin());
create policy "blog: admins write" on public.blog_posts
  for insert to authenticated with check (public.is_admin());
create policy "blog: admins update" on public.blog_posts
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "blog: admins delete" on public.blog_posts
  for delete to authenticated using (public.is_admin());

create or replace function public.blog_posts_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger blog_posts_touch before update on public.blog_posts
  for each row execute function public.blog_posts_touch();

grant select on public.blog_posts to anon, authenticated;
grant insert, update, delete on public.blog_posts to authenticated;

-- cover photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog-covers', 'blog-covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "blog covers: admins upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'blog-covers' and public.is_admin());
create policy "blog covers: admins replace" on storage.objects
  for update to authenticated using (bucket_id = 'blog-covers' and public.is_admin());
create policy "blog covers: admins delete" on storage.objects
  for delete to authenticated using (bucket_id = 'blog-covers' and public.is_admin());
