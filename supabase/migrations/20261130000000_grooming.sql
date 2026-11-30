-- =====================================================================
-- The Meowcare: cat grooming, next to cat sitting
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- - A provider (the "sitters" table) can offer sitting, grooming or both.
-- - Grooming prices are one row per service in provider_services, so more
--   services can be added later without changing the table.
-- - Groomers say where they work (client's home, their own place, or both);
--   the client picks one of those when booking.
-- - A grooming booking or job request is one appointment: a date and a time.
-- Existing sitters, prices and bookings keep working as cat sitting.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Providers: which services, and where they groom
-- ---------------------------------------------------------------------
alter table public.sitters add column offers_sitting boolean not null default true;
alter table public.sitters add column offers_grooming boolean not null default false;
alter table public.sitters add column groom_at_home boolean not null default false;
alter table public.sitters add column groom_at_place boolean not null default false;
alter table public.sitters add column groom_place_area text not null default '' check (char_length(groom_place_area) <= 80);

-- a profile offers at least one service; groomers say where they groom
alter table public.sitters drop constraint sitter_offers_a_service;
alter table public.sitters add constraint sitter_offers_a_service check (
  (offers_sitting and coalesce(price_short, price_long, price_night) is not null) or offers_grooming
);
alter table public.sitters add constraint groomer_has_a_location check (
  not offers_grooming or groom_at_home or groom_at_place
);

-- the new columns are public, like the rest of the profile (only WhatsApp stays private)
grant select (offers_sitting, offers_grooming, groom_at_home, groom_at_place, groom_place_area)
  on public.sitters to anon, authenticated;

-- ---------------------------------------------------------------------
-- Grooming prices, one row per service
-- ---------------------------------------------------------------------
create table public.provider_services (
  sitter_id uuid not null references public.sitters (id) on delete cascade,
  service text not null check (service in ('groom_full', 'groom_bath', 'groom_cut', 'groom_nails', 'groom_ears', 'groom_brush')),
  price int not null check (price between 100 and 1000000),
  primary key (sitter_id, service)
);

alter table public.provider_services enable row level security;

create policy "provider services: public read" on public.provider_services
  for select to anon, authenticated using (true);
create policy "provider services: own or admin add" on public.provider_services
  for insert to authenticated with check (sitter_id = auth.uid() or public.is_admin());
create policy "provider services: own or admin change" on public.provider_services
  for update to authenticated using (sitter_id = auth.uid() or public.is_admin()) with check (sitter_id = auth.uid() or public.is_admin());
create policy "provider services: own or admin remove" on public.provider_services
  for delete to authenticated using (sitter_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------
-- Bookings and job requests: grooming is one appointment
-- ---------------------------------------------------------------------
alter table public.bookings drop constraint bookings_service_check;
alter table public.bookings add constraint bookings_service_check check (service in ('short', 'long', 'night', 'grooming'));
alter table public.bookings add column appointment_time time;
alter table public.bookings add column grooming_services text[] not null default '{}'
  check (grooming_services <@ array['groom_full', 'groom_bath', 'groom_cut', 'groom_nails', 'groom_ears', 'groom_brush']);
alter table public.bookings add column location text check (location in ('client_home', 'provider_place'));

grant select (appointment_time, grooming_services, location) on public.bookings to authenticated;

alter table public.job_requests drop constraint job_requests_service_check;
alter table public.job_requests add constraint job_requests_service_check check (service in ('short', 'long', 'night', 'grooming'));
alter table public.job_requests add column appointment_time time;
alter table public.job_requests add column grooming_services text[] not null default '{}'
  check (grooming_services <@ array['groom_full', 'groom_bath', 'groom_cut', 'groom_nails', 'groom_ears', 'groom_brush']);
alter table public.job_requests add column location_pref text not null default 'either'
  check (location_pref in ('client_home', 'provider_place', 'either'));

-- ---------------------------------------------------------------------
-- Job requests: grooming requests need a time and at least one service
-- ---------------------------------------------------------------------
create or replace function public.job_requests_before_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.start_date < current_date then
    raise exception 'The start date is in the past.' using errcode = 'P0001';
  end if;
  if new.service = 'grooming' then
    if new.appointment_time is null or coalesce(array_length(new.grooming_services, 1), 0) = 0 then
      raise exception 'Choose a time and at least one grooming service.' using errcode = 'P0001';
    end if;
    new.end_date := new.start_date;
    new.visits_per_day := 0;
    new.medication := false;
  else
    new.appointment_time := null;
    new.grooming_services := '{}';
    new.location_pref := 'either';
    new.visits_per_day := case when new.service = 'night' then 0 else greatest(new.visits_per_day, 1) end;
  end if;
  -- sitters only ever see the client's first name
  new.client_first_name := split_part(coalesce((select full_name from public.profiles where id = new.client_id), ''), ' ', 1);
  new.status := 'open';
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

-- providers can only apply to requests for a service they offer
create or replace function public.job_applications_before_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  r public.job_requests;
  s public.sitters;
begin
  select * into r from public.job_requests where id = new.request_id;
  if not found or r.status <> 'open' or r.start_date < current_date then
    raise exception 'This job request is no longer open.' using errcode = 'P0001';
  end if;
  if r.client_id = new.sitter_id then
    raise exception 'You cannot apply to your own request.' using errcode = 'P0001';
  end if;
  select * into s from public.sitters where id = new.sitter_id;
  if not found or not s.is_listed then
    raise exception 'Make your profile visible before applying.' using errcode = 'P0001';
  end if;
  if r.service = 'grooming' and not s.offers_grooming then
    raise exception 'Add grooming to your services before applying to grooming requests.' using errcode = 'P0001';
  end if;
  if r.service <> 'grooming' and not s.offers_sitting then
    raise exception 'Add cat sitting to your services before applying to sitting requests.' using errcode = 'P0001';
  end if;
  new.status := 'pending';
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Bookings: checks and price on the server, now for grooming too
-- ---------------------------------------------------------------------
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
  groom_total int;
  priced int;
begin
  select * into s from public.sitters where id = new.sitter_id;
  if not found or not s.is_listed then
    raise exception 'This sitter is not taking bookings right now.' using errcode = 'P0001';
  end if;
  if new.client_id = new.sitter_id then
    raise exception 'You cannot book yourself.' using errcode = 'P0001';
  end if;

  -- from a job request: the details come from the request and the price is the one the provider applied with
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
    new.appointment_time := r.appointment_time;
    new.grooming_services := r.grooming_services;
    new.location := case when r.location_pref = 'either' then null else r.location_pref end;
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

  -- ---- grooming: one appointment, priced per grooming service and per cat
  if new.service = 'grooming' then
    if not s.offers_grooming then
      raise exception 'This provider does not offer grooming.' using errcode = 'P0001';
    end if;
    if new.appointment_time is null or coalesce(array_length(new.grooming_services, 1), 0) = 0 then
      raise exception 'Choose a time and at least one grooming service.' using errcode = 'P0001';
    end if;
    if new.location is null
       or (new.location = 'client_home' and not s.groom_at_home)
       or (new.location = 'provider_place' and not s.groom_at_place) then
      raise exception 'This provider does not groom at that location.' using errcode = 'P0001';
    end if;
    select count(*), sum(ps.price) into priced, groom_total from public.provider_services ps
    where ps.sitter_id = s.id and ps.service = any (new.grooming_services);
    if priced <> (select count(distinct x) from unnest(new.grooming_services) x) then
      raise exception 'This provider does not offer some of these grooming services.' using errcode = 'P0001';
    end if;
    new.end_date := new.start_date;
    if not (extract(dow from new.start_date)::int = any (s.weekdays))
       or exists (select 1 from public.sitter_blocked_dates b where b.sitter_id = s.id and b.day = new.start_date) then
      raise exception 'The provider is not available on this date.' using errcode = 'P0001';
    end if;
    new.visits_per_day := 0;
    new.medication := false;
    new.estimated_total := groom_total * new.cats;
    new.status := 'pending';
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  -- ---- sitting
  if not s.offers_sitting then
    raise exception 'This provider does not offer cat sitting.' using errcode = 'P0001';
  end if;
  new.appointment_time := null;
  new.grooming_services := '{}';
  new.location := null;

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
