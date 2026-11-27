-- =====================================================================
-- The Meowcare: chat between clients and sitters
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- - A conversation opens automatically when a client sends a sitter a booking
--   request, or when a sitter applies to a client's job request. Nobody can
--   start one any other way.
-- - Until the two have an accepted booking, phone numbers, WhatsApp/Telegram
--   links and email addresses in messages are replaced with "[•••]".
-- - Photos and videos go to the private "chat-files" bucket; only the two
--   people in the conversation (and admins) can open them.
-- - Admins can read every conversation. Either side can block it or report it.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Conversations: one per client + sitter pair
-- ---------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  sitter_id uuid not null references public.sitters (id) on delete cascade,
  blocked_by uuid references public.profiles (id) on delete set null,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (client_id, sitter_id),
  constraint conversation_two_people check (client_id <> sitter_id)
);

create index conversations_client_idx on public.conversations (client_id);
create index conversations_sitter_idx on public.conversations (sitter_id);

create or replace function public.open_conversation(p_client uuid, p_sitter uuid)
returns void
language sql security definer
set search_path = public
as $$
  insert into public.conversations (client_id, sitter_id)
  select p_client, p_sitter
  where p_client <> p_sitter
  on conflict (client_id, sitter_id) do nothing;
$$;

revoke execute on function public.open_conversation(uuid, uuid) from public, anon, authenticated;

-- a booking request (client -> sitter) opens the conversation
create or replace function public.bookings_open_conversation()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  perform public.open_conversation(new.client_id, new.sitter_id);
  return new;
end;
$$;

create trigger bookings_open_conversation
  after insert on public.bookings
  for each row execute function public.bookings_open_conversation();

-- a sitter applying to a job request opens the conversation
create or replace function public.job_applications_open_conversation()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  perform public.open_conversation((select client_id from public.job_requests where id = new.request_id), new.sitter_id);
  return new;
end;
$$;

create trigger job_applications_open_conversation
  after insert on public.job_applications
  for each row execute function public.job_applications_open_conversation();

-- pairs that already have a booking or an application get their conversation now
insert into public.conversations (client_id, sitter_id)
select distinct client_id, sitter_id from public.bookings where client_id <> sitter_id
on conflict do nothing;
insert into public.conversations (client_id, sitter_id)
select distinct r.client_id, a.sitter_id
from public.job_applications a join public.job_requests r on r.id = a.request_id
where r.client_id <> a.sitter_id
on conflict do nothing;

create or replace function public.in_conversation(p_conversation uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.conversations
                 where id = p_conversation and auth.uid() in (client_id, sitter_id));
$$;

-- contact details are shared once the two have an accepted booking (same rule as the profile pages)
create or replace function public.contact_allowed(p_client uuid, p_sitter uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.bookings
                 where client_id = p_client and sitter_id = p_sitter and status = 'accepted');
$$;

alter table public.conversations enable row level security;

create policy "conversations: the two people or admin" on public.conversations
  for select to authenticated using (auth.uid() in (client_id, sitter_id) or public.is_admin());

-- conversations are only created by the triggers above and changed by block_conversation()
revoke insert, update, delete on public.conversations from anon, authenticated;

-- ---------------------------------------------------------------------
-- Messages
-- ---------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null default '' check (char_length(body) <= 2000),
  attachment_path text check (attachment_path is null or char_length(attachment_path) <= 300),
  attachment_type text check (attachment_type in ('image', 'video')),
  contact_hidden boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint message_not_empty check (char_length(trim(body)) > 0 or attachment_path is not null),
  constraint attachment_has_type check ((attachment_path is null) = (attachment_type is null))
);

create index messages_conversation_idx on public.messages (conversation_id, created_at);

create or replace function public.messages_before_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  c public.conversations;
  original text;
begin
  select * into c from public.conversations where id = new.conversation_id;
  if not found or auth.uid() not in (c.client_id, c.sitter_id) then
    raise exception 'You are not part of this conversation.' using errcode = 'P0001';
  end if;
  if c.blocked_by is not null then
    raise exception 'This conversation is blocked.' using errcode = 'P0001';
  end if;
  if new.attachment_path is not null and new.attachment_path not like c.id::text || '/%' then
    raise exception 'This file does not belong to this conversation.' using errcode = 'P0001';
  end if;

  -- until there is an accepted booking, hide phone numbers (9+ digits), messenger links and emails
  if not public.contact_allowed(c.client_id, c.sitter_id) then
    original := new.body;
    new.body := regexp_replace(new.body, '(\+?\d[\s().-]*){8,}\d', '[•••]', 'g');
    new.body := regexp_replace(new.body, '(https?://)?(www\.)?(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|telegram\.me|viber\.click|m\.me)/\S*', '[•••]', 'gi');
    new.body := regexp_replace(new.body, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[•••]', 'g');
    new.contact_hidden := new.body is distinct from original;
  else
    new.contact_hidden := false;
  end if;

  new.sender_id := auth.uid();
  new.read_at := null;
  new.created_at := now();
  return new;
end;
$$;

create trigger messages_before_insert
  before insert on public.messages
  for each row execute function public.messages_before_insert();

-- after a message: bump the conversation and tell the other person (one notification, and so one
-- email, per conversation until they've read it, not one per message)
create or replace function public.messages_after_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  c public.conversations;
  recipient uuid;
  sender_name text;
begin
  select * into c from public.conversations where id = new.conversation_id;
  update public.conversations set last_message_at = new.created_at where id = c.id;

  if new.sender_id = c.sitter_id then
    recipient := c.client_id;
    sender_name := (select display_name from public.sitters where id = c.sitter_id);
  else
    recipient := c.sitter_id;
    sender_name := split_part(coalesce((select full_name from public.profiles where id = c.client_id), ''), ' ', 1);
  end if;

  if not exists (select 1 from public.notifications
                 where user_id = recipient and kind = 'message_new' and read_at is null
                   and data ->> 'conversation_id' = c.id::text) then
    insert into public.notifications (user_id, kind, data)
    values (recipient, 'message_new', jsonb_build_object('conversation_id', c.id, 'sender_name', sender_name));
  end if;
  return new;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.messages_after_insert();

alter table public.messages enable row level security;

create policy "messages: the two people or admin" on public.messages
  for select to authenticated using (public.in_conversation(conversation_id) or public.is_admin());
create policy "messages: the two people write as themselves" on public.messages
  for insert to authenticated with check (sender_id = auth.uid() and public.in_conversation(conversation_id));

-- messages can't be edited or deleted; "read" is set by mark_conversation_read()
revoke update, delete on public.messages from anon, authenticated;

-- ---------------------------------------------------------------------
-- Reading, blocking
-- ---------------------------------------------------------------------
create or replace function public.mark_conversation_read(p_conversation uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.in_conversation(p_conversation) then
    return;  -- admins reading a conversation don't mark anything as read
  end if;
  update public.messages set read_at = now()
  where conversation_id = p_conversation and sender_id is distinct from auth.uid() and read_at is null;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and kind = 'message_new' and read_at is null
    and data ->> 'conversation_id' = p_conversation::text;
end;
$$;

-- p_block true: block (only if nobody has yet); false: unblock (only the person who blocked)
create or replace function public.block_conversation(p_conversation uuid, p_block boolean)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.in_conversation(p_conversation) then
    raise exception 'You are not part of this conversation.' using errcode = 'P0001';
  end if;
  if p_block then
    update public.conversations set blocked_by = auth.uid() where id = p_conversation and blocked_by is null;
  else
    update public.conversations set blocked_by = null where id = p_conversation and blocked_by = auth.uid();
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- The conversation list and header, with names and photos
-- (people can't read each other's profiles directly)
-- ---------------------------------------------------------------------
create or replace function public.conversation_details(p_conversation uuid default null)
returns table (
  id uuid, client_id uuid, sitter_id uuid, client_name text, sitter_name text, sitter_photo text,
  blocked_by uuid, contact_allowed boolean, last_message_at timestamptz,
  last_body text, last_has_attachment boolean, last_sender uuid, unread int
)
language sql stable security definer
set search_path = public
as $$
  select c.id, c.client_id, c.sitter_id,
         split_part(coalesce(p.full_name, ''), ' ', 1),
         s.display_name, s.photo_path,
         c.blocked_by, public.contact_allowed(c.client_id, c.sitter_id), c.last_message_at,
         m.body, m.attachment_path is not null, m.sender_id,
         (select count(*)::int from public.messages u
          where u.conversation_id = c.id and u.read_at is null and u.sender_id is distinct from auth.uid()
            and auth.uid() in (c.client_id, c.sitter_id))
  from public.conversations c
  join public.sitters s on s.id = c.sitter_id
  left join public.profiles p on p.id = c.client_id
  left join lateral (select body, attachment_path, sender_id from public.messages
                     where conversation_id = c.id order by created_at desc limit 1) m on true
  where (p_conversation is null and auth.uid() in (c.client_id, c.sitter_id))
     or (p_conversation is not null and c.id = p_conversation
         and (auth.uid() in (c.client_id, c.sitter_id) or public.is_admin()))
  order by coalesce(c.last_message_at, c.created_at) desc;
$$;

revoke execute on function public.mark_conversation_read(uuid) from public, anon;
revoke execute on function public.block_conversation(uuid, boolean) from public, anon;
revoke execute on function public.conversation_details(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.block_conversation(uuid, boolean) to authenticated;
grant execute on function public.conversation_details(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Reports: either side can report a conversation; admins see them
-- ---------------------------------------------------------------------
create table public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null default auth.uid(),
  reason text not null check (char_length(trim(reason)) between 1 and 1000),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.chat_reports enable row level security;

create policy "chat reports: reporter or admin" on public.chat_reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
create policy "chat reports: the two people report as themselves" on public.chat_reports
  for insert to authenticated with check (reporter_id = auth.uid() and public.in_conversation(conversation_id));
create policy "chat reports: admins resolve" on public.chat_reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

revoke update, delete on public.chat_reports from anon, authenticated;
grant update (resolved_at) on public.chat_reports to authenticated;

-- ---------------------------------------------------------------------
-- Notifications: new message (to the other person), report (to admins)
-- ---------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('booking_new', 'booking_accepted', 'booking_declined', 'booking_completed',
                  'booking_cancelled', 'announcement', 'sitter_verified',
                  'job_application', 'job_hired', 'job_declined',
                  'message_new', 'chat_report'));

create or replace function public.notify_chat_report()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  new.reporter_id := auth.uid();
  new.resolved_at := null;
  new.created_at := now();
  insert into public.notifications (user_id, kind, data)
  select p.id, 'chat_report', jsonb_build_object('conversation_id', new.conversation_id, 'reason', left(new.reason, 200))
  from public.profiles p where p.is_admin;
  return new;
end;
$$;

create trigger chat_reports_notify
  before insert on public.chat_reports
  for each row execute function public.notify_chat_report();

-- ---------------------------------------------------------------------
-- Photos and videos: private bucket, one folder per conversation
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-files', 'chat-files', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do nothing;

create policy "chat files: the two people upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'chat-files'
              and (storage.foldername(name))[1] in (select id::text from public.conversations
                                                    where auth.uid() in (client_id, sitter_id) and blocked_by is null));
create policy "chat files: the two people or admin open" on storage.objects
  for select to authenticated
  using (bucket_id = 'chat-files'
         and ((storage.foldername(name))[1] in (select id::text from public.conversations
                                                where auth.uid() in (client_id, sitter_id))
              or public.is_admin()));

-- ---------------------------------------------------------------------
-- Live updates: new messages appear without reloading
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.messages, public.conversations;
