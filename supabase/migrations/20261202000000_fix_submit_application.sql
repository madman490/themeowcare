-- Fix: submit_application ran as the applicant, so the protecting triggers undid its changes
-- (status stayed 'draft', submitted_at stayed empty) while the notifications still went out.
-- The function now marks its own updates as trusted for the rest of the transaction only;
-- the app can't set this flag (set_config isn't reachable through the API).

create or replace function public.trusted_change()
returns boolean
language sql stable
as $$ select coalesce(current_setting('meowcare.trusted', true), '') = 'on' $$;

create or replace function public.sitters_protect()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() and not public.trusted_change() then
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

create or replace function public.provider_applications_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if not public.is_admin() and not public.trusted_change() then
    -- only the submit function and admins set these
    new.submitted_at := case when tg_op = 'UPDATE' then old.submitted_at else null end;
    new.interview_at := case when tg_op = 'UPDATE' then old.interview_at else null end;
  end if;
  return new;
end;
$$;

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
  perform set_config('meowcare.trusted', 'on', true);
  update public.sitters set approval_status = 'pending', approval_note = null, reviewed_at = null where id = s.id;
  update public.provider_applications set submitted_at = now(), interview_at = null where id = s.id;
  perform set_config('meowcare.trusted', 'off', true);

  -- if the triggers still blocked it, fail loudly instead of sending notifications for nothing
  if (select approval_status from public.sitters where id = s.id) <> 'pending' then
    raise exception 'Could not submit the application.' using errcode = 'P0001';
  end if;

  insert into public.notifications (user_id, kind, data)
  values (s.id, 'application_received', jsonb_build_object('sitter_name', s.display_name));
  perform public.notify_admins(case when was_rejected then 'admin_application_resubmitted' else 'admin_new_application' end,
    jsonb_build_object('sitter_name', s.display_name, 'city', s.city, 'sitter_id', s.id,
                       'grooming', s.offers_grooming, 'sitting', s.offers_sitting));
end;
$$;
revoke execute on function public.submit_application() from public, anon;
grant execute on function public.submit_application() to authenticated;
