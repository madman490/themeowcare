-- =====================================================================
-- The Meowcare: email people when their account is suspended, reactivated or deleted
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- (Then redeploy the notify-email edge function, which has the new emails.)
--
-- These go out even if the person turned booking emails off. For a deletion, the
-- email address travels in the notification itself, because the account is gone
-- by the time the email is sent.
-- =====================================================================

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('booking_new', 'booking_accepted', 'booking_declined', 'booking_completed',
                  'booking_cancelled', 'announcement', 'sitter_verified',
                  'job_application', 'job_hired', 'job_declined',
                  'message_new', 'chat_report',
                  'account_suspended', 'account_reactivated', 'account_deleted'));

-- ---------------------------------------------------------------------
-- Suspend / lift: now also notifies the person (only when the state really changes)
-- ---------------------------------------------------------------------
create or replace function public.admin_set_suspended(p_user uuid, p_suspended boolean, p_reason text default null)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  was_suspended boolean;
  reason text := nullif(left(trim(coalesce(p_reason, '')), 500), '');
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

  select suspended_at is not null into was_suspended from public.profiles where id = p_user;
  if not found then
    raise exception 'Account not found.' using errcode = 'P0001';
  end if;

  update public.profiles
  set suspended_at = case when p_suspended then coalesce(suspended_at, now()) else null end,
      suspended_reason = case when p_suspended then reason else null end
  where id = p_user;

  -- a banned login can't sign in or refresh its session (an open session ends within the hour)
  update auth.users
  set banned_until = case when p_suspended then 'infinity'::timestamptz else null end
  where id = p_user;

  if p_suspended and not was_suspended then
    insert into public.notifications (user_id, kind, data)
    values (p_user, 'account_suspended', jsonb_build_object('reason', reason));
  elsif not p_suspended and was_suspended then
    insert into public.notifications (user_id, kind, data)
    values (p_user, 'account_reactivated', '{}'::jsonb);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Delete by an admin: now takes a reason and emails the person first
-- ---------------------------------------------------------------------
drop function if exists public.admin_delete_account(uuid);

create or replace function public.admin_delete_account(p_user uuid, p_reason text default null)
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

  -- the email is queued now (with the address in it) and sent after the account is gone
  insert into public.notifications (user_id, kind, data)
  select p.id, 'account_deleted', jsonb_build_object(
           'email', u.email, 'language', p.language, 'by_admin', true,
           'reason', nullif(left(trim(coalesce(p_reason, '')), 500), ''))
  from public.profiles p join auth.users u on u.id = p.id
  where p.id = p_user;

  delete from auth.users where id = p_user;
end;
$$;

revoke execute on function public.admin_delete_account(uuid, text) from public, anon;
grant execute on function public.admin_delete_account(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Deleting your own account: a confirmation email
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You need to log in first.' using errcode = 'P0001';
  end if;

  insert into public.notifications (user_id, kind, data)
  select p.id, 'account_deleted', jsonb_build_object('email', u.email, 'language', p.language, 'by_admin', false)
  from public.profiles p join auth.users u on u.id = p.id
  where p.id = auth.uid();

  delete from auth.users where id = auth.uid();
end;
$$;
