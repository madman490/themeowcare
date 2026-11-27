-- =====================================================================
-- The Meowcare: the suspension email reaches the person
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- Once an account is suspended (banned from logging in), the email function could no
-- longer look up its address and answered "no email". The suspension and reactivation
-- notices now carry the address and language themselves, like the deletion notice does.
-- =====================================================================

create or replace function public.admin_set_suspended(p_user uuid, p_suspended boolean, p_reason text default null)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  was_suspended boolean;
  reason text := nullif(left(trim(coalesce(p_reason, '')), 500), '');
  addr text;
  lang text;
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

  select p.suspended_at is not null, u.email, p.language into was_suspended, addr, lang
  from public.profiles p join auth.users u on u.id = p.id
  where p.id = p_user;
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
    values (p_user, 'account_suspended', jsonb_build_object('reason', reason, 'email', addr, 'language', lang));
  elsif not p_suspended and was_suspended then
    insert into public.notifications (user_id, kind, data)
    values (p_user, 'account_reactivated', jsonb_build_object('email', addr, 'language', lang));
  end if;
end;
$$;
