-- =====================================================================
-- The Meowcare: photos of past work on sitter / groomer profiles
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- - A provider can publish up to 30 photos from past jobs, each with an
--   optional caption and a service tag (sitting or grooming).
-- - Anyone who can see the provider's profile can see the photos (so not
--   for hidden or suspended providers). Admins can remove any photo.
-- - Files live in the existing public "sitter-photos" bucket, under
--   "<provider id>/gallery/", which the provider can already write to.
-- =====================================================================

create table public.provider_photos (
  id uuid primary key default gen_random_uuid(),
  sitter_id uuid not null references public.sitters (id) on delete cascade,
  path text not null check (char_length(path) <= 300),
  caption text not null default '' check (char_length(caption) <= 140),
  service text check (service in ('sitting', 'grooming')),
  created_at timestamptz not null default now()
);

create index provider_photos_sitter_idx on public.provider_photos (sitter_id, created_at desc);

alter table public.provider_photos enable row level security;

-- visible exactly when the provider's profile is (the sitters policy decides that)
create policy "provider photos: with the profile" on public.provider_photos
  for select to anon, authenticated
  using (exists (select 1 from public.sitters s where s.id = provider_photos.sitter_id));
create policy "provider photos: own or admin add" on public.provider_photos
  for insert to authenticated with check (sitter_id = auth.uid() or public.is_admin());
create policy "provider photos: own or admin change" on public.provider_photos
  for update to authenticated using (sitter_id = auth.uid() or public.is_admin()) with check (sitter_id = auth.uid() or public.is_admin());
create policy "provider photos: own or admin remove" on public.provider_photos
  for delete to authenticated using (sitter_id = auth.uid() or public.is_admin());

-- the file must be in the provider's own gallery folder; at most 30 photos each
create or replace function public.provider_photos_before_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.path not like new.sitter_id::text || '/gallery/%' then
    raise exception 'This photo is not in your gallery folder.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.provider_photos where sitter_id = new.sitter_id) >= 30 then
    raise exception 'You can show at most 30 photos. Delete one to add another.' using errcode = 'P0001';
  end if;
  new.created_at := now();
  return new;
end;
$$;

create trigger provider_photos_before_insert
  before insert on public.provider_photos
  for each row execute function public.provider_photos_before_insert();
