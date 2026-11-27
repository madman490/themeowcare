-- =====================================================================
-- The Meowcare: contact details only after a confirmed booking
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- A sitter's WhatsApp number and a client's phone number can no longer be read
-- directly from the tables. They are handed out by two functions, and only to:
--   - the person themselves and admins, and
--   - the other side of a booking whose status is 'accepted'.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Column access: every column except the contact number stays readable
-- (row-level policies still decide which rows each person sees)
-- ---------------------------------------------------------------------
revoke select on public.sitters from anon, authenticated;
grant select (id, display_name, tagline, bio, city, areas, years_experience, max_cats, languages, skills,
              has_own_cats, works_holidays, is_listed, price_short, price_long, price_night, price_meds,
              extra_cat_price, weekdays, verified, photo_path, created_at, updated_at)
  on public.sitters to anon, authenticated;

revoke select on public.bookings from anon, authenticated;
grant select (id, client_id, sitter_id, service, start_date, end_date, cats, visits_per_day, medication,
              client_name, notes, estimated_total, status, request_id, created_at, updated_at)
  on public.bookings to authenticated;

-- Live updates sent whole rows, phone number included, so bookings leave the realtime feed.
-- The app refreshes bookings when a notification arrives instead (every booking change creates one).
alter publication supabase_realtime drop table public.bookings;

-- ---------------------------------------------------------------------
-- Sitters' WhatsApp numbers: own, admin, or a client with an accepted booking
-- ---------------------------------------------------------------------
create or replace function public.sitter_contacts(p_sitters uuid[])
returns table (sitter_id uuid, whatsapp text)
language sql stable security definer
set search_path = public
as $$
  select s.id, s.whatsapp
  from public.sitters s
  where s.id = any (p_sitters)
    and (
      s.id = auth.uid()
      or public.is_admin()
      or exists (select 1 from public.bookings b
                 where b.sitter_id = s.id and b.client_id = auth.uid() and b.status = 'accepted')
    );
$$;

-- ---------------------------------------------------------------------
-- Clients' phone numbers: own, admin, or the sitter once they've accepted
-- ---------------------------------------------------------------------
create or replace function public.booking_phones(p_bookings uuid[])
returns table (booking_id uuid, phone text)
language sql stable security definer
set search_path = public
as $$
  select b.id, b.client_phone
  from public.bookings b
  where b.id = any (p_bookings)
    and (
      b.client_id = auth.uid()
      or public.is_admin()
      or (b.sitter_id = auth.uid() and b.status = 'accepted')
    );
$$;

revoke execute on function public.sitter_contacts(uuid[]) from public, anon;
revoke execute on function public.booking_phones(uuid[]) from public, anon;
grant execute on function public.sitter_contacts(uuid[]) to authenticated;
grant execute on function public.booking_phones(uuid[]) to authenticated;
