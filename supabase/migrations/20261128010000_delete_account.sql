-- =====================================================================
-- The Meowcare: people can delete their own account
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- Deleting the login removes everything that belongs to it through the existing
-- "on delete cascade" links: profile, sitter profile, availability, bookings
-- (on both sides), reviews, job requests, applications and notifications.
-- The app removes the sitter's photo files from storage before calling this.
-- =====================================================================

create or replace function public.delete_my_account()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You need to log in first.' using errcode = 'P0001';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
