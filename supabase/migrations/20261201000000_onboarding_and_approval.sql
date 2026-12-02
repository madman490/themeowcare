-- =====================================================================
-- The Meowcare: onboarding, provider approval and admin alerts
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- (Then redeploy the notify-email edge function, which has the new emails.)
--
-- 1. Onboarding: after verifying their email, people choose what they're here
--    for. Clients fill in their profile (phone required); providers apply.
--    Accounts that already exist count as onboarded.
-- 2. Approval: a provider's profile is public, bookable and can apply to jobs
--    only after an admin approves it. Existing providers are approved now.
-- 3. Admins get a notification (and email) for new sign-ups, new or
--    resubmitted applications and accounts deleted by their owners
--    (chat reports and booking problems already notify them).
-- =====================================================================

-- ---------------------------------------------------------------------
-- New notification kinds
-- ---------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('booking_new', 'booking_accepted', 'booking_declined', 'booking_completed',
                  'booking_cancelled', 'announcement', 'sitter_verified',
                  'job_application', 'job_hired', 'job_declined',
                  'message_new', 'chat_report',
                  'account_suspended', 'account_reactivated', 'account_deleted',
                  'booking_done_by_sitter', 'booking_done_by_client', 'booking_problem',
                  'welcome_client', 'application_received', 'application_approved', 'application_rejected',
                  'admin_new_user', 'admin_new_application', 'admin_application_resubmitted', 'admin_account_deleted'));

-- one notice to every admin
create or replace function public.notify_admins(p_kind text, p_data jsonb)
returns void
language sql security definer
set search_path = public
as $$
  insert into public.notifications (user_id, kind, data)
  select p.id, p_kind, p_data from public.profiles p where p.is_admin;
$$;

revoke execute on function public.notify_admins(text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. Onboarding
-- ---------------------------------------------------------------------
alter table public.profiles add column account_type text check (account_type in ('client', 'provider'));
alter table public.profiles add column onboarded_at timestamptz;

-- everyone who already has an account is set up
update public.profiles p
set account_type = case when exists (select 1 from public.sitters s where s.id = p.id) then 'provider' else 'client' end,
    onboarded_at = coalesce(p.onboarded_at, now());

-- finishing onboarding: clients need a phone number, providers an application
create or replace function public.complete_onboarding(p_type text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  pr public.profiles;
begin
  select * into pr from public.profiles where id = auth.uid();
  if not found then
    raise exception 'You need to log in first.' using errcode = 'P0001';
  end if;
  if p_type = 'client' then
    if pr.phone is null then
      raise exception 'Add your phone number first.' using errcode = 'P0001';
    end if;
  elsif p_type = 'provider' then
    if not exists (select 1 from public.sitters where id = auth.uid()) then
      raise exception 'Fill in your application first.' using errcode = 'P0001';
    end if;
  else
    raise exception 'Choose what you are here for.' using errcode = 'P0001';
  end if;

  -- a provider's account phone is the WhatsApp number from their application, unless they already had one
  update public.profiles
  set account_type = p_type,
      onboarded_at = coalesce(onboarded_at, now()),
      phone = coalesce(phone, case when p_type = 'provider' then (select whatsapp from public.sitters where id = auth.uid()) end)
  where id = auth.uid();

  -- a welcome for clients (providers get "application received" when they apply)
  if p_type = 'client' and pr.onboarded_at is null then
    insert into public.notifications (user_id, kind, data)
    values (auth.uid(), 'welcome_client', jsonb_build_object('name', split_part(pr.full_name, ' ', 1)));
  end if;
end;
$$;

revoke execute on function public.complete_onboarding(text) from public, anon;
grant execute on function public.complete_onboarding(text) to authenticated;

-- new sign-up: tell the admins (the profile row is created when the login is)
create or replace function public.profiles_notify_admins()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  perform public.notify_admins('admin_new_user', jsonb_build_object(
    'name', new.full_name,
    'email', (select email from auth.users where id = new.id)));
  return new;
end;
$$;

create trigger profiles_notify_admins
  after insert on public.profiles
  for each row execute function public.profiles_notify_admins();

-- ---------------------------------------------------------------------
-- 2. Provider approval
-- ---------------------------------------------------------------------
alter table public.sitters add column approval_status text not null default 'pending'
  check (approval_status in ('pending', 'approved', 'rejected'));
alter table public.sitters add column approval_note text check (approval_note is null or char_length(approval_note) <= 500);
alter table public.sitters add column reviewed_at timestamptz;

-- providers who are already on the site stay on it
update public.sitters set approval_status = 'approved', reviewed_at = now();

grant select (approval_status, approval_note, reviewed_at) on public.sitters to anon, authenticated;

-- only admins decide approval (and the verified badge); a new profile always starts as an application
create or replace function public.sitters_protect()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.verified := false;
      new.approval_status := 'pending';
      new.approval_note := null;
      new.reviewed_at := null;
    else
      new.verified := old.verified;
      new.approval_status := old.approval_status;
      new.approval_note := old.approval_note;
      new.reviewed_at := old.reviewed_at;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- a new application: tell the applicant and the admins
create or replace function public.sitters_after_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.approval_status = 'pending' then
    insert into public.notifications (user_id, kind, data)
    values (new.id, 'application_received', jsonb_build_object('sitter_name', new.display_name));
    perform public.notify_admins('admin_new_application', jsonb_build_object(
      'sitter_name', new.display_name, 'city', new.city, 'sitter_id', new.id,
      'grooming', new.offers_grooming, 'sitting', new.offers_sitting));
  end if;
  return new;
end;
$$;

create trigger sitters_after_insert
  after insert on public.sitters
  for each row execute function public.sitters_after_insert();

-- the public sees approved, listed, not suspended providers; owners and admins see their own / all
drop policy "sitters: public read" on public.sitters;
create policy "sitters: public read" on public.sitters
  for select to anon, authenticated
  using ((is_listed and approval_status = 'approved' and not public.is_suspended(id)) or id = auth.uid() or public.is_admin());

-- "is a sitter" (seeing job requests and client profiles) now means an approved one
create or replace function public.is_sitter()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.sitters where id = auth.uid() and approval_status = 'approved');
$$;

-- nobody books, or gets applications from, a provider that isn't approved
create or replace function public.require_approved_provider()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.sitters where id = new.sitter_id and approval_status = 'approved') then
    raise exception 'This profile is waiting for approval by The Meowcare team.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger bookings_require_approved_provider before insert on public.bookings
  for each row execute function public.require_approved_provider();
create trigger job_applications_require_approved_provider before insert on public.job_applications
  for each row execute function public.require_approved_provider();

-- admins approve or reject (with a reason); the provider is told by email
create or replace function public.admin_review_provider(p_sitter uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
  name text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this.' using errcode = 'P0001';
  end if;
  update public.sitters
  set approval_status = case when p_approve then 'approved' else 'rejected' end,
      approval_note = case when p_approve then null else note end,
      reviewed_at = now()
  where id = p_sitter
  returning display_name into name;
  if not found then
    raise exception 'Profile not found.' using errcode = 'P0001';
  end if;
  insert into public.notifications (user_id, kind, data)
  values (p_sitter, case when p_approve then 'application_approved' else 'application_rejected' end,
          jsonb_build_object('sitter_name', name, 'reason', note));
end;
$$;

-- after a rejection the provider fixes their profile and sends it again
create or replace function public.resubmit_application()
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  s public.sitters;
begin
  select * into s from public.sitters where id = auth.uid();
  if not found or s.approval_status <> 'rejected' then
    raise exception 'There is no rejected application to resubmit.' using errcode = 'P0001';
  end if;
  update public.sitters set approval_status = 'pending', approval_note = null, reviewed_at = null where id = s.id;
  perform public.notify_admins('admin_application_resubmitted', jsonb_build_object(
    'sitter_name', s.display_name, 'city', s.city, 'sitter_id', s.id));
end;
$$;

revoke execute on function public.admin_review_provider(uuid, boolean, text) from public, anon;
revoke execute on function public.resubmit_application() from public, anon;
grant execute on function public.admin_review_provider(uuid, boolean, text) to authenticated;
grant execute on function public.resubmit_application() to authenticated;

-- ---------------------------------------------------------------------
-- 3. Accounts deleted by their owners: tell the admins too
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

  perform public.notify_admins('admin_account_deleted', (
    select jsonb_build_object('name', p.full_name, 'email', u.email,
                              'was_provider', exists (select 1 from public.sitters s where s.id = p.id))
    from public.profiles p join auth.users u on u.id = p.id where p.id = auth.uid()));

  delete from auth.users where id = auth.uid();
end;
$$;
