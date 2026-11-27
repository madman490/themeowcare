-- =====================================================================
-- The Meowcare: job requests
-- Clients post what they need ("2 cats, 3-7 Dec, Tiranë"); sitters apply with a price
-- and a message; the client accepts one application, which becomes an accepted booking.
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Job requests posted by clients
-- ---------------------------------------------------------------------
create table public.job_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  client_first_name text not null default '',
  service text not null check (service in ('short', 'long', 'night')),
  city text not null check (city in ('Tiranë', 'Durrës', 'Vlorë', 'Shkodër', 'Elbasan', 'Korçë', 'Fier', 'Berat',
                                      'Sarandë', 'Lushnjë', 'Kavajë', 'Pogradec', 'Gjirokastër', 'Lezhë', 'Kamëz')),
  area text not null default '' check (char_length(area) <= 80),
  start_date date not null,
  end_date date not null,
  cats int not null default 1 check (cats between 1 and 10),
  visits_per_day int not null default 1 check (visits_per_day between 0 and 2),
  medication boolean not null default false,
  budget int check (budget between 100 and 10000000),
  notes text not null default '' check (char_length(notes) <= 1000),
  status text not null default 'open' check (status in ('open', 'filled', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_dates_in_order check (end_date >= start_date),
  constraint job_max_length check (end_date - start_date <= 90),
  constraint job_night_needs_two_dates check (service <> 'night' or end_date > start_date)
);

create index job_requests_open_idx on public.job_requests (start_date) where status = 'open';
create index job_requests_client_idx on public.job_requests (client_id, created_at desc);

create or replace function public.job_requests_before_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.start_date < current_date then
    raise exception 'The start date is in the past.' using errcode = 'P0001';
  end if;
  -- sitters only ever see the client's first name
  new.client_first_name := split_part(coalesce((select full_name from public.profiles where id = new.client_id), ''), ' ', 1);
  new.visits_per_day := case when new.service = 'night' then 0 else greatest(new.visits_per_day, 1) end;
  new.status := 'open';
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

create trigger job_requests_before_insert
  before insert on public.job_requests
  for each row execute function public.job_requests_before_insert();

-- ---------------------------------------------------------------------
-- Applications from sitters
-- ---------------------------------------------------------------------
create table public.job_applications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.job_requests (id) on delete cascade,
  sitter_id uuid not null references public.sitters (id) on delete cascade,
  price int not null check (price between 100 and 10000000),
  message text not null default '' check (char_length(message) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, sitter_id)
);

create index job_applications_sitter_idx on public.job_applications (sitter_id, created_at desc);

create or replace function public.job_applications_before_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  r public.job_requests;
begin
  select * into r from public.job_requests where id = new.request_id;
  if not found or r.status <> 'open' or r.start_date < current_date then
    raise exception 'This job request is no longer open.' using errcode = 'P0001';
  end if;
  if r.client_id = new.sitter_id then
    raise exception 'You cannot apply to your own request.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.sitters where id = new.sitter_id and is_listed) then
    raise exception 'Make your sitter profile visible before applying.' using errcode = 'P0001';
  end if;
  new.status := 'pending';
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

create trigger job_applications_before_insert
  before insert on public.job_applications
  for each row execute function public.job_applications_before_insert();

-- ---------------------------------------------------------------------
-- Who can see what. The helpers are security definer so the two tables'
-- policies can refer to each other without recursing.
-- ---------------------------------------------------------------------
create or replace function public.is_sitter()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.sitters where id = auth.uid());
$$;

create or replace function public.owns_job_request(p_request uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.job_requests where id = p_request and client_id = auth.uid());
$$;

create or replace function public.applied_to_job(p_request uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.job_applications where request_id = p_request and sitter_id = auth.uid());
$$;

alter table public.job_requests enable row level security;
alter table public.job_applications enable row level security;

-- open requests are visible to signed-in sitters only, never to logged-out visitors
create policy "job requests: owner, sitters (open), applicants, admin" on public.job_requests
  for select to authenticated using (
    client_id = auth.uid()
    or public.is_admin()
    or (status = 'open' and start_date >= current_date and public.is_sitter())
    or public.applied_to_job(id)
  );
create policy "job requests: clients create their own" on public.job_requests
  for insert to authenticated with check (client_id = auth.uid());

-- status changes only through the functions below
revoke update, delete on public.job_requests from anon, authenticated;

create policy "job applications: sitter, request owner, admin" on public.job_applications
  for select to authenticated using (sitter_id = auth.uid() or public.owns_job_request(request_id) or public.is_admin());
create policy "job applications: sitters apply as themselves" on public.job_applications
  for insert to authenticated with check (sitter_id = auth.uid());
create policy "job applications: sitters withdraw pending ones" on public.job_applications
  for delete to authenticated using (sitter_id = auth.uid() and status = 'pending');

revoke update on public.job_applications from anon, authenticated;

-- ---------------------------------------------------------------------
-- Bookings can now come from an accepted job application
-- ---------------------------------------------------------------------
alter table public.bookings add column request_id uuid unique references public.job_requests (id) on delete set null;

create or replace function public.bookings_before_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  s public.sitters;
  r public.job_requests;
  agreed int;
  price int;
  units int;
  days int;
  bad_days int;
begin
  select * into s from public.sitters where id = new.sitter_id;
  if not found or not s.is_listed then
    raise exception 'This sitter is not taking bookings right now.' using errcode = 'P0001';
  end if;
  if new.client_id = new.sitter_id then
    raise exception 'You cannot book yourself.' using errcode = 'P0001';
  end if;

  -- from a job request: the details come from the request and the price is the one the sitter applied with
  if new.request_id is not null then
    select * into r from public.job_requests where id = new.request_id and client_id = new.client_id;
    select a.price into agreed from public.job_applications a
    where a.request_id = new.request_id and a.sitter_id = new.sitter_id and a.status = 'accepted';
    if r.id is null or agreed is null then
      raise exception 'This job request has no accepted application from this sitter.' using errcode = 'P0001';
    end if;
    new.service := r.service;
    new.start_date := r.start_date;
    new.end_date := r.end_date;
    new.cats := r.cats;
    new.visits_per_day := r.visits_per_day;
    new.medication := r.medication;
    new.estimated_total := agreed;
    new.status := 'accepted';
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  if new.start_date < current_date then
    raise exception 'The start date is in the past.' using errcode = 'P0001';
  end if;
  if new.cats > s.max_cats then
    raise exception 'This sitter takes at most % cats.', s.max_cats using errcode = 'P0001';
  end if;

  price := case new.service when 'short' then s.price_short when 'long' then s.price_long else s.price_night end;
  if price is null then
    raise exception 'This sitter does not offer this service.' using errcode = 'P0001';
  end if;
  if new.medication and s.price_meds is null then
    raise exception 'This sitter does not give medication.' using errcode = 'P0001';
  end if;

  select count(*) into bad_days
  from generate_series(new.start_date, new.end_date, interval '1 day') as d
  where not (extract(dow from d)::int = any (s.weekdays))
     or exists (select 1 from public.sitter_blocked_dates b where b.sitter_id = s.id and b.day = d::date);
  if bad_days > 0 then
    raise exception 'The sitter is not available on some of these dates.' using errcode = 'P0001';
  end if;

  days := new.end_date - new.start_date + 1;
  if new.service = 'night' then
    units := days - 1;
    new.visits_per_day := 0;
  else
    new.visits_per_day := greatest(new.visits_per_day, 1);
    units := days * new.visits_per_day;
  end if;

  new.estimated_total := units * (price + (new.cats - 1) * s.extra_cat_price)
                         + case when new.medication then units * s.price_meds else 0 end;
  new.status := 'pending';
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- The client accepts one application: it becomes an accepted booking,
-- the request is marked filled and the other applications are declined.
-- ---------------------------------------------------------------------
create or replace function public.accept_job_application(p_application uuid, p_name text, p_phone text)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  a public.job_applications;
  r public.job_requests;
  booking uuid;
begin
  select * into a from public.job_applications where id = p_application for update;
  if not found then
    raise exception 'Application not found.' using errcode = 'P0001';
  end if;
  select * into r from public.job_requests where id = a.request_id for update;
  if r.client_id is distinct from auth.uid() then
    raise exception 'This change is not allowed.' using errcode = 'P0001';
  end if;
  if r.status <> 'open' or a.status <> 'pending' then
    raise exception 'This job request is no longer open.' using errcode = 'P0001';
  end if;
  if r.start_date < current_date then
    raise exception 'The start date is in the past.' using errcode = 'P0001';
  end if;

  update public.job_applications set status = 'accepted', updated_at = now() where id = a.id;

  insert into public.bookings (client_id, sitter_id, service, start_date, end_date, cats, visits_per_day,
                               medication, client_name, client_phone, notes, request_id)
  values (r.client_id, a.sitter_id, r.service, r.start_date, r.end_date, r.cats, r.visits_per_day,
          r.medication, trim(p_name), p_phone, r.notes, r.id)
  returning id into booking;

  update public.job_requests set status = 'filled', updated_at = now() where id = r.id;
  update public.job_applications set status = 'declined', updated_at = now()
  where request_id = r.id and id <> a.id and status = 'pending';
  return booking;
end;
$$;

-- The client takes the request down; pending applications are declined.
create or replace function public.close_job_request(p_request uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  r public.job_requests;
begin
  select * into r from public.job_requests where id = p_request for update;
  if not found or (r.client_id is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'This change is not allowed.' using errcode = 'P0001';
  end if;
  if r.status <> 'open' then
    raise exception 'This job request is no longer open.' using errcode = 'P0001';
  end if;
  update public.job_requests set status = 'closed', updated_at = now() where id = r.id;
  update public.job_applications set status = 'declined', updated_at = now()
  where request_id = r.id and status = 'pending';
end;
$$;

revoke execute on function public.accept_job_application(uuid, text, text) from public, anon;
revoke execute on function public.close_job_request(uuid) from public, anon;
grant execute on function public.accept_job_application(uuid, text, text) to authenticated;
grant execute on function public.close_job_request(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Notifications (in the app and by email)
--   job_application  -> client: a sitter applied
--   job_hired        -> sitter: the client chose them (a booking was created)
--   job_declined     -> sitter: the client chose someone else or closed the request
-- ---------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('booking_new', 'booking_accepted', 'booking_declined', 'booking_completed',
                  'booking_cancelled', 'announcement', 'sitter_verified',
                  'job_application', 'job_hired', 'job_declined'));

create or replace function public.notify_job_application()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  r public.job_requests;
  payload jsonb;
begin
  select * into r from public.job_requests where id = new.request_id;
  payload := jsonb_build_object(
    'request_id', r.id,
    'client_name', r.client_first_name,
    'sitter_name', (select display_name from public.sitters where id = new.sitter_id),
    'service', r.service,
    'start_date', r.start_date,
    'end_date', r.end_date,
    'cats', r.cats,
    'price', new.price
  );
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, kind, data) values (r.client_id, 'job_application', payload);
  elsif new.status = 'declined' and old.status = 'pending' then
    insert into public.notifications (user_id, kind, data) values (new.sitter_id, 'job_declined', payload);
  end if;
  return new;
end;
$$;

create trigger job_applications_notify
  after insert or update of status on public.job_applications
  for each row execute function public.notify_job_application();

create or replace function public.notify_booking()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  payload jsonb;
begin
  payload := jsonb_build_object(
    'client_name', new.client_name,
    'sitter_name', (select display_name from public.sitters where id = new.sitter_id),
    'service', new.service,
    'start_date', new.start_date,
    'end_date', new.end_date,
    'cats', new.cats,
    'estimated_total', new.estimated_total
  );
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, kind, data, booking_id)
    values (new.sitter_id, case when new.request_id is null then 'booking_new' else 'job_hired' end, payload, new.id);
  elsif new.status is distinct from old.status then
    if new.status in ('accepted', 'declined', 'completed') then
      insert into public.notifications (user_id, kind, data, booking_id)
      values (new.client_id, 'booking_' || new.status, payload, new.id);
    elsif new.status = 'cancelled' then
      insert into public.notifications (user_id, kind, data, booking_id)
      values (new.sitter_id, 'booking_cancelled', payload, new.id);
    end if;
  end if;
  return new;
end;
$$;

-- live updates on the "My requests" and job board pages
alter publication supabase_realtime add table public.job_requests, public.job_applications;
