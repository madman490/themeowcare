-- =====================================================================
-- The Meowcare: client profiles (photo, city, about, their cats)
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- - Clients fill in a public profile: photo, city and area, a few lines about
--   themselves, their cats, and the languages they speak.
-- - Sitters/groomers (signed in) and admins can see it, with the client's first
--   name only; logged-out visitors and other clients can't. Phone, email and
--   full name are never part of it.
-- - Photos go to the public "profile-photos" bucket, one folder per person.
-- =====================================================================

create table public.client_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  city text check (city is null or city in ('Tiranë', 'Durrës', 'Vlorë', 'Shkodër', 'Elbasan', 'Korçë', 'Fier', 'Berat',
                                             'Sarandë', 'Lushnjë', 'Kavajë', 'Pogradec', 'Gjirokastër', 'Lezhë', 'Kamëz')),
  area text not null default '' check (char_length(area) <= 80),
  about text not null default '' check (char_length(about) <= 600),
  cats int check (cats between 1 and 10),
  cats_about text not null default '' check (char_length(cats_about) <= 600),
  languages text[] not null default '{}' check (languages <@ array['sq', 'en', 'it', 'el', 'de']),
  updated_at timestamptz not null default now()
);

alter table public.client_profiles enable row level security;

-- the row itself: only its owner and admins (others go through client_public below)
create policy "client profiles: own or admin read" on public.client_profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "client profiles: own add" on public.client_profiles
  for insert to authenticated with check (id = auth.uid() or public.is_admin());
create policy "client profiles: own or admin change" on public.client_profiles
  for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

create or replace function public.client_profiles_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger client_profiles_touch
  before insert or update on public.client_profiles
  for each row execute function public.client_profiles_touch();

-- ---------------------------------------------------------------------
-- What sitters see: first name + the public fields, for the clients asked for.
-- Works for clients who haven't filled anything in yet (just the first name).
-- ---------------------------------------------------------------------
create or replace function public.client_public(p_ids uuid[])
returns table (
  id uuid, first_name text, photo_path text, city text, area text, about text,
  cats int, cats_about text, languages text[], member_since timestamptz
)
language sql stable security definer
set search_path = public
as $$
  select p.id, split_part(coalesce(p.full_name, ''), ' ', 1), c.photo_path, c.city, coalesce(c.area, ''),
         coalesce(c.about, ''), c.cats, coalesce(c.cats_about, ''), coalesce(c.languages, '{}'), p.created_at
  from public.profiles p
  left join public.client_profiles c on c.id = p.id
  where p.id = any (p_ids)
    and (p.id = auth.uid() or public.is_admin() or public.is_sitter());
$$;

revoke execute on function public.client_public(uuid[]) from public, anon;
grant execute on function public.client_public(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- Profile photos: public to view; each person uploads into their own folder
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "profile photos: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "profile photos: replace own" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "profile photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
