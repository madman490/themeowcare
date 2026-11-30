-- =====================================================================
-- The Meowcare: fix grooming bookings ("column reference price is ambiguous")
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- The grooming price lookup used "price", which is both a column of
-- provider_services and a variable in this function. It now names the column.
-- Nothing else changes.
-- =====================================================================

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
