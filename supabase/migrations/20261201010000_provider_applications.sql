-- =====================================================================
-- The Meowcare: a full application for sitters and groomers
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- (Then redeploy notify-email: it has the interview email.)
--
-- Steps: profile & services -> identity (date of birth 18+, ID, selfie with ID,
-- criminal record certificate) -> experience answers (+ optional certificates)
-- -> at least 3 work photos -> proposed interview times -> agreements -> submit.
--
-- Statuses: draft -> pending (submitted) -> interview (time confirmed by an
-- admin) -> approved / rejected. Nothing reaches the admins until the applicant
-- submits, and submit_application() checks everything is complete.
-- Documents live in the private "applicant-docs" bucket: applicant and admins only.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Statuses: a new profile is a draft until the application is submitted
-- ---------------------------------------------------------------------
alter table public.sitters drop constraint sitters_approval_status_check;
alter table public.sitters add constraint sitters_approval_status_check
  check (approval_status in ('draft', 'pending', 'interview', 'approved', 'rejected'));
alter table public.sitters alter column approval_status set default 'draft';

create or replace function public.sitters_protect()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.verified := false;
      new.approval_status := 'draft';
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

-- creating the profile no longer counts as applying (submit_application does)
drop trigger if exists sitters_after_insert on public.sitters;
drop function if exists public.sitters_after_insert();
drop function if exists public.resubmit_application();

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('booking_new', 'booking_accepted', 'booking_declined', 'booking_completed',
                  'booking_cancelled', 'announcement', 'sitter_verified',
                  'job_application', 'job_hired', 'job_declined',
                  'message_new', 'chat_report',
                  'account_suspended', 'account_reactivated', 'account_deleted',
                  'booking_done_by_sitter', 'booking_done_by_client', 'booking_problem',
                  'welcome_client', 'application_received', 'application_approved', 'application_rejected',
                  'application_interview',
                  'admin_new_user', 'admin_new_application', 'admin_application_resubmitted', 'admin_account_deleted'));

-- ---------------------------------------------------------------------
-- The application itself (one per provider)
-- ---------------------------------------------------------------------
create table public.provider_applications (
  id uuid primary key references public.sitters (id) on delete cascade,
  date_of_birth date,
  answers jsonb not null default '{}',
  id_front_path text check (id_front_path is null or char_length(id_front_path) <= 300),
  id_back_path text check (id_back_path is null or char_length(id_back_path) <= 300),
  selfie_path text check (selfie_path is null or char_length(selfie_path) <= 300),
  record_path text check (record_path is null or char_length(record_path) <= 300),
  cert_paths text[] not null default '{}',
  interview_slots timestamptz[] not null default '{}',
  interview_mode text check (interview_mode in ('in_person', 'video')),
  agreed_conduct boolean not null default false,
  agreed_truth boolean not null default false,
  agreed_checks boolean not null default false,
  submitted_at timestamptz,
  interview_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.provider_applications enable row level security;

create or replace function public.application_editable(p_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.sitters where id = p_id and approval_status in ('draft', 'rejected'));
$$;

create policy "applications: own or admin read" on public.provider_applications
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "applications: own add" on public.provider_applications
  for insert to authenticated with check (id = auth.uid() and public.application_editable(id));
-- applicants edit only while it's a draft or after a rejection; admins always
create policy "applications: own (while editable) or admin change" on public.provider_applications
  for update to authenticated
  using ((id = auth.uid() and public.application_editable(id)) or public.is_admin())
  with check ((id = auth.uid() and public.application_editable(id)) or public.is_admin());

create or replace function public.provider_applications_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if not public.is_admin() then
    -- only the submit function and admins set these
    new.submitted_at := case when tg_op = 'UPDATE' then old.submitted_at else null end;
    new.interview_at := case when tg_op = 'UPDATE' then old.interview_at else null end;
  end if;
  return new;
end;
$$;

create trigger provider_applications_touch
  before insert or update on public.provider_applications
  for each row execute function public.provider_applications_touch();

-- ---------------------------------------------------------------------
-- Submitting: everything is checked here, then the admins are told
-- ---------------------------------------------------------------------
create or replace function public.submit_application()
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  s public.sitters;
  a public.provider_applications;
  was_rejected boolean;
  k text;
begin
  select * into s from public.sitters where id = auth.uid() for update;
  if not found then
    raise exception 'Fill in your profile first.' using errcode = 'P0001';
  end if;
  if s.approval_status not in ('draft', 'rejected') then
    raise exception 'Your application has already been submitted.' using errcode = 'P0001';
  end if;
  select * into a from public.provider_applications where id = s.id;
  if not found then
    raise exception 'Fill in your application first.' using errcode = 'P0001';
  end if;

  if a.date_of_birth is null or a.date_of_birth > current_date - interval '18 years' then
    raise exception 'You must be at least 18 years old.' using errcode = 'P0001';
  end if;
  if a.id_front_path is null or a.selfie_path is null or a.record_path is null then
    raise exception 'Upload your ID, the selfie with your ID and your criminal record certificate.' using errcode = 'P0001';
  end if;
  if a.id_front_path not like s.id::text || '/%' or a.selfie_path not like s.id::text || '/%'
     or a.record_path not like s.id::text || '/%' or (a.id_back_path is not null and a.id_back_path not like s.id::text || '/%') then
    raise exception 'A document is not in your folder.' using errcode = 'P0001';
  end if;
  foreach k in array array['experience', 'not_eating', 'medication', 'escape']
           || case when s.offers_grooming then array['grooming_stress'] else array[]::text[] end loop
    if char_length(trim(coalesce(a.answers ->> k, ''))) < 40 then
      raise exception 'Answer every experience question (at least a few sentences each).' using errcode = 'P0001';
    end if;
  end loop;
  if (select count(*) from public.provider_photos where sitter_id = s.id) < 3 then
    raise exception 'Add at least 3 photos of your work.' using errcode = 'P0001';
  end if;
  if coalesce(array_length(a.interview_slots, 1), 0) = 0 or a.interview_mode is null
     or exists (select 1 from unnest(a.interview_slots) t where t <= now()) then
    raise exception 'Propose at least one future time for the interview, and how you want to meet.' using errcode = 'P0001';
  end if;
  if not (a.agreed_conduct and a.agreed_truth and a.agreed_checks) then
    raise exception 'Accept the code of conduct and the declarations.' using errcode = 'P0001';
  end if;

  was_rejected := s.approval_status = 'rejected';
  update public.sitters set approval_status = 'pending', approval_note = null, reviewed_at = null where id = s.id;
  update public.provider_applications set submitted_at = now(), interview_at = null where id = s.id;

  insert into public.notifications (user_id, kind, data)
  values (s.id, 'application_received', jsonb_build_object('sitter_name', s.display_name));
  perform public.notify_admins(case when was_rejected then 'admin_application_resubmitted' else 'admin_new_application' end,
    jsonb_build_object('sitter_name', s.display_name, 'city', s.city, 'sitter_id', s.id,
                       'grooming', s.offers_grooming, 'sitting', s.offers_sitting));
end;
$$;

-- an admin confirms one of the proposed times (or another agreed one)
create or replace function public.admin_schedule_interview(p_sitter uuid, p_at timestamptz)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  s public.sitters;
  mode text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this.' using errcode = 'P0001';
  end if;
  select * into s from public.sitters where id = p_sitter for update;
  if not found or s.approval_status not in ('pending', 'interview') then
    raise exception 'This application is not waiting for an interview.' using errcode = 'P0001';
  end if;
  update public.sitters set approval_status = 'interview' where id = s.id;
  update public.provider_applications set interview_at = p_at where id = s.id returning interview_mode into mode;
  insert into public.notifications (user_id, kind, data)
  values (s.id, 'application_interview', jsonb_build_object('sitter_name', s.display_name, 'at', p_at, 'mode', mode));
end;
$$;

revoke execute on function public.submit_application() from public, anon;
revoke execute on function public.admin_schedule_interview(uuid, timestamptz) from public, anon;
grant execute on function public.submit_application() to authenticated;
grant execute on function public.admin_schedule_interview(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------
-- Documents: private; the applicant's own folder, admins can open all
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('applicant-docs', 'applicant-docs', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "applicant docs: own upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'applicant-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "applicant docs: own or admin open" on storage.objects
  for select to authenticated
  using (bucket_id = 'applicant-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "applicant docs: own replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'applicant-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "applicant docs: own or admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'applicant-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
