-- =====================================================================
-- The Meowcare: notify sitters when they get the verified badge
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- =====================================================================

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('booking_new', 'booking_accepted', 'booking_declined', 'booking_completed',
                  'booking_cancelled', 'announcement', 'sitter_verified'));

create or replace function public.notify_sitter_verified()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.verified and not old.verified then
    insert into public.notifications (user_id, kind, data)
    values (new.id, 'sitter_verified', jsonb_build_object('sitter_name', new.display_name));
  end if;
  return new;
end;
$$;

create trigger sitters_notify_verified
  after update of verified on public.sitters
  for each row execute function public.notify_sitter_verified();

-- sitters verified before this change get their notification now
insert into public.notifications (user_id, kind, data)
select s.id, 'sitter_verified', jsonb_build_object('sitter_name', s.display_name)
from public.sitters s
where s.verified
  and not exists (select 1 from public.notifications n where n.user_id = s.id and n.kind = 'sitter_verified');
