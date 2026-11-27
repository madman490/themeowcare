-- =====================================================================
-- The Meowcare: admin accounts manage everything; accounts can be suspended
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- - admin_accounts(): every account with its email, for the admin Clients / Sitters lists
-- - admins can edit anyone's details, sitter profile, photo and availability
-- - admin_set_suspended(): a suspended account can't log in (Supabase "ban"), its sitter
--   profile and job requests disappear from the site, and nobody can book, apply to,
--   or message it. Lifting the suspension restores everything.
-- - admin_delete_account(): deletes an account and everything that belongs to it
-- =====================================================================

alter table public.profiles add column suspended_at timestamptz;
alter table public.profiles add column suspended_reason text check (suspended_reason is null or char_length(suspended_reason) <= 500);

create or replace function public.is_suspended(p_user uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce((select suspended_at is not null from public.profiles where id = p_user), false);
$$;

-- ---------------------------------------------------------------------
-- Admins can change anyone's details (people still change only their own)
-- ---------------------------------------------------------------------
create policy "profiles: admins update" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "blocked dates: admins add" on public.sitter_blocked_dates
  for insert to authenticated with check (public.is_admin());
create policy "blocked dates: admins remove" on public.sitter_blocked_dates
  for delete to authenticated using (public.is_admin());

create policy "sitter photos: admins upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'sitter-photos' and public.is_admin());
create policy "sitter photos: admins replace" on storage.objects
  for update to authenticated using (bucket_id = 'sitter-photos' and public.is_admin());
create policy "sitter photos: admins delete" on storage.objects
  for delete to authenticated using (bucket_id = 'sitter-photos' and public.is_admin());

-- ---------------------------------------------------------------------
-- Every account, for the admin lists
-- ---------------------------------------------------------------------
create or replace function public.admin_accounts()
returns table (
  id uuid, email text, full_name text, phone text, language text, created_at timestamptz,
  last_sign_in_at timestamptz, is_admin boolean, suspended_at timestamptz, suspended_reason text,
  is_sitter boolean, sitter_name text, sitter_city text, verified boolean, is_listed boolean,
  bookings_as_client int, bookings_as_sitter int
)
language plpgsql stable security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this.' using errcode = 'P0001';
  end if;
  return query
  select p.id, u.email::text, p.full_name, p.phone, p.language, p.created_at,
         u.last_sign_in_at, p.is_admin, p.suspended_at, p.suspended_reason,
         s.id is not null, s.display_name, s.city, coalesce(s.verified, false), coalesce(s.is_listed, false),
         (select count(*)::int from public.bookings b where b.client_id = p.id),
         (select count(*)::int from public.bookings b where b.sitter_id = p.id)
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.sitters s on s.id = p.id
  order by p.created_at desc;
end;
$$;

-- ---------------------------------------------------------------------
-- Suspend / lift a suspension
-- ---------------------------------------------------------------------
create or replace function public.admin_set_suspended(p_user uuid, p_suspended boolean, p_reason text default null)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this.' using errcode = 'P0001';
  end if;
  if p_user = auth.uid() then
    raise exception 'You cannot suspend your own account.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.profiles where id = p_user and is_admin) then
    raise exception 'Admin accounts cannot be suspended.' using errcode = 'P0001';
  end if;

  update public.profiles
  set suspended_at = case when p_suspended then now() else null end,
      suspended_reason = case when p_suspended then nullif(left(trim(coalesce(p_reason, '')), 500), '') else null end
  where id = p_user;

  -- a banned login can't sign in or refresh its session (an open session ends within the hour)
  update auth.users
  set banned_until = case when p_suspended then 'infinity'::timestamptz else null end
  where id = p_user;
end;
$$;

-- ---------------------------------------------------------------------
-- Delete any account (not your own here: use "My account" for that)
-- ---------------------------------------------------------------------
create or replace function public.admin_delete_account(p_user uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this.' using errcode = 'P0001';
  end if;
  if p_user = auth.uid() then
    raise exception 'Delete your own account from My account.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.profiles where id = p_user and is_admin) then
    raise exception 'Admin accounts cannot be deleted here.' using errcode = 'P0001';
  end if;
  delete from auth.users where id = p_user;
end;
$$;

revoke execute on function public.admin_accounts() from public, anon;
revoke execute on function public.admin_set_suspended(uuid, boolean, text) from public, anon;
revoke execute on function public.admin_delete_account(uuid) from public, anon;
grant execute on function public.admin_accounts() to authenticated;
grant execute on function public.admin_set_suspended(uuid, boolean, text) to authenticated;
grant execute on function public.admin_delete_account(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- What a suspension hides and stops
-- ---------------------------------------------------------------------
drop policy "sitters: public read" on public.sitters;
create policy "sitters: public read" on public.sitters
  for select to anon, authenticated
  using ((is_listed and not public.is_suspended(id)) or id = auth.uid() or public.is_admin());

drop policy "job requests: owner, sitters (open), applicants, admin" on public.job_requests;
create policy "job requests: owner, sitters (open), applicants, admin" on public.job_requests
  for select to authenticated using (
    client_id = auth.uid()
    or public.is_admin()
    or (status = 'open' and start_date >= current_date and public.is_sitter() and not public.is_suspended(client_id))
    or public.applied_to_job(id)
  );

create or replace function public.stop_if_suspended()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  a uuid;
  b uuid;
begin
  if tg_table_name = 'bookings' then
    a := new.client_id; b := new.sitter_id;
  elsif tg_table_name = 'job_requests' then
    a := new.client_id; b := null;
  elsif tg_table_name = 'job_applications' then
    a := new.sitter_id; b := (select client_id from public.job_requests where id = new.request_id);
  elsif tg_table_name = 'messages' then
    select client_id, sitter_id into a, b from public.conversations where id = new.conversation_id;
  end if;
  if public.is_suspended(a) or public.is_suspended(b) then
    raise exception 'This account is suspended.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger bookings_stop_if_suspended before insert on public.bookings
  for each row execute function public.stop_if_suspended();
create trigger job_requests_stop_if_suspended before insert on public.job_requests
  for each row execute function public.stop_if_suspended();
create trigger job_applications_stop_if_suspended before insert on public.job_applications
  for each row execute function public.stop_if_suspended();
create trigger messages_stop_if_suspended before insert on public.messages
  for each row execute function public.stop_if_suspended();
