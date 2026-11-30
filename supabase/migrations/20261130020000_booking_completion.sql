-- =====================================================================
-- The Meowcare: a booking is completed only when both sides say so
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- - From the end date on, the sitter and the client each "mark as done".
--   When both have, the booking becomes Completed (and the client can review).
-- - If only one side marked it, it completes automatically 3 days after the end
--   date, unless the client reported a problem (then an admin decides).
-- - The client can "report a problem" instead of confirming; admins are notified.
-- - set_booking_status no longer lets a sitter complete a booking alone, and no
--   longer returns the booking row (that row included the client's phone).
-- =====================================================================

alter table public.bookings add column sitter_done_at timestamptz;
alter table public.bookings add column client_done_at timestamptz;
alter table public.bookings add column problem_at timestamptz;
alter table public.bookings add column problem_reason text check (problem_reason is null or char_length(problem_reason) <= 1000);

grant select (sitter_done_at, client_done_at, problem_at, problem_reason) on public.bookings to authenticated;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('booking_new', 'booking_accepted', 'booking_declined', 'booking_completed',
                  'booking_cancelled', 'announcement', 'sitter_verified',
                  'job_application', 'job_hired', 'job_declined',
                  'message_new', 'chat_report',
                  'account_suspended', 'account_reactivated', 'account_deleted',
                  'booking_done_by_sitter', 'booking_done_by_client', 'booking_problem'));

-- ---------------------------------------------------------------------
-- Status changes: the sitter can no longer complete a booking alone
-- ---------------------------------------------------------------------
drop function if exists public.set_booking_status(uuid, text);

create or replace function public.set_booking_status(p_booking uuid, p_status text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0001';
  end if;

  if auth.uid() = b.sitter_id and b.status = 'pending' and p_status in ('accepted', 'declined') then
    null;
  elsif auth.uid() = b.client_id and b.status in ('pending', 'accepted') and p_status = 'cancelled' then
    null;
  elsif public.is_admin() and p_status in ('pending', 'accepted', 'declined', 'cancelled', 'completed') then
    null;
  else
    raise exception 'This change is not allowed.' using errcode = 'P0001';
  end if;

  update public.bookings set status = p_status, updated_at = now() where id = p_booking;
end;
$$;

revoke execute on function public.set_booking_status(uuid, text) from public, anon;
grant execute on function public.set_booking_status(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- "Mark as done": each side once; both -> Completed
-- ---------------------------------------------------------------------
create or replace function public.mark_booking_done(p_booking uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  b public.bookings;
  payload jsonb;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or auth.uid() not in (b.client_id, b.sitter_id) then
    raise exception 'Booking not found.' using errcode = 'P0001';
  end if;
  if b.status <> 'accepted' then
    raise exception 'Only an accepted booking can be marked as done.' using errcode = 'P0001';
  end if;
  if b.end_date > current_date then
    raise exception 'You can mark it as done from the last day of the booking.' using errcode = 'P0001';
  end if;

  if auth.uid() = b.sitter_id then
    b.sitter_done_at := coalesce(b.sitter_done_at, now());
  else
    b.client_done_at := coalesce(b.client_done_at, now());
  end if;

  if b.sitter_done_at is not null and b.client_done_at is not null then
    -- both agree: complete it (the status trigger tells the client and asks for a review)
    update public.bookings
    set sitter_done_at = b.sitter_done_at, client_done_at = b.client_done_at, status = 'completed', updated_at = now()
    where id = b.id;
  else
    update public.bookings
    set sitter_done_at = b.sitter_done_at, client_done_at = b.client_done_at, updated_at = now()
    where id = b.id;
    -- ask the other side to confirm
    payload := jsonb_build_object(
      'client_name', b.client_name,
      'sitter_name', (select display_name from public.sitters where id = b.sitter_id),
      'service', b.service, 'start_date', b.start_date, 'end_date', b.end_date,
      'auto_complete_on', b.end_date + 3);
    if auth.uid() = b.sitter_id then
      insert into public.notifications (user_id, kind, data, booking_id) values (b.client_id, 'booking_done_by_sitter', payload, b.id);
    else
      insert into public.notifications (user_id, kind, data, booking_id) values (b.sitter_id, 'booking_done_by_client', payload, b.id);
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- The client says it did not happen as agreed: flagged for the admins
-- ---------------------------------------------------------------------
create or replace function public.report_booking_problem(p_booking uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  b public.bookings;
  reason text := left(trim(coalesce(p_reason, '')), 1000);
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or auth.uid() <> b.client_id then
    raise exception 'Booking not found.' using errcode = 'P0001';
  end if;
  if b.status <> 'accepted' then
    raise exception 'You can report a problem only on an accepted booking.' using errcode = 'P0001';
  end if;
  if reason = '' then
    raise exception 'Tell us briefly what went wrong.' using errcode = 'P0001';
  end if;

  update public.bookings set problem_at = now(), problem_reason = reason, updated_at = now() where id = b.id;

  insert into public.notifications (user_id, kind, data, booking_id)
  select p.id, 'booking_problem', jsonb_build_object(
           'client_name', b.client_name,
           'sitter_name', (select display_name from public.sitters where id = b.sitter_id),
           'service', b.service, 'start_date', b.start_date, 'end_date', b.end_date, 'reason', reason), b.id
  from public.profiles p where p.is_admin;
end;
$$;

revoke execute on function public.mark_booking_done(uuid) from public, anon;
revoke execute on function public.report_booking_problem(uuid, text) from public, anon;
grant execute on function public.mark_booking_done(uuid) to authenticated;
grant execute on function public.report_booking_problem(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Auto-complete: one side marked it done, 3 days have passed since the end
-- date, and no problem was reported. Runs every day at 03:15 (UTC).
-- ---------------------------------------------------------------------
create or replace function public.auto_complete_bookings()
returns int
language plpgsql security definer
set search_path = public
as $$
declare
  n int;
begin
  update public.bookings
  set status = 'completed', updated_at = now()
  where status = 'accepted'
    and problem_at is null
    and (sitter_done_at is not null or client_done_at is not null)
    and end_date + 3 <= current_date;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.auto_complete_bookings() from public, anon, authenticated;

-- The daily schedule needs Supabase's pg_cron extension. If it isn't enabled yet, the rest of this
-- file still applies and a notice says so: enable pg_cron under Database -> Extensions, then run
-- this block again on its own.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('meowcare-auto-complete-bookings', '15 3 * * *', 'select public.auto_complete_bookings()');
exception when others then
  raise notice 'Auto-complete is NOT scheduled (%). Enable pg_cron under Database -> Extensions, then run this block again.', sqlerrm;
end;
$$;
