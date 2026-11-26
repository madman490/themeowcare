-- =====================================================================
-- The Meowcare: database setup
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Profiles: one row per account, created automatically on sign-up
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 80),
  phone text check (phone is null or phone ~ '^[0-9]{8,15}$'),
  language text not null default 'sq' check (language in ('sq', 'en')),
  email_notifications boolean not null default true,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, language)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 80), ''),
    case when new.raw_user_meta_data ->> 'language' = 'en' then 'en' else 'sq' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- people can change their own details, never their admin flag
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone, language, email_notifications) on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- Sitters: the public sitter profile, one per account that offers care
-- ---------------------------------------------------------------------
create table public.sitters (
  id uuid primary key references public.profiles (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  tagline text not null default '' check (char_length(tagline) <= 60),
  bio text not null default '' check (char_length(bio) <= 1000),
  city text not null check (city in ('Tiranë', 'Durrës', 'Vlorë', 'Shkodër', 'Elbasan', 'Korçë', 'Fier', 'Berat',
                                      'Sarandë', 'Lushnjë', 'Kavajë', 'Pogradec', 'Gjirokastër', 'Lezhë', 'Kamëz')),
  areas text not null default '' check (char_length(areas) <= 80),
  whatsapp text not null check (whatsapp ~ '^[0-9]{10,15}$'),
  years_experience int not null default 0 check (years_experience between 0 and 60),
  max_cats int not null default 3 check (max_cats between 1 and 10),
  languages text[] not null default '{sq}' check (languages <@ array['sq', 'en', 'it', 'el', 'de']),
  skills text[] not null default '{}' check (skills <@ array['pills', 'drops', 'injections', 'fluids']),
  has_own_cats boolean not null default false,
  works_holidays boolean not null default false,
  is_listed boolean not null default true,
  price_short int check (price_short between 100 and 100000),
  price_long int check (price_long between 100 and 100000),
  price_night int check (price_night between 100 and 100000),
  price_meds int check (price_meds between 0 and 100000),
  extra_cat_price int not null default 0 check (extra_cat_price between 0 and 100000),
  weekdays int[] not null default '{0,1,2,3,4,5,6}' check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]),
  verified boolean not null default false,
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sitter_offers_a_service check (coalesce(price_short, price_long, price_night) is not null)
);

create index sitters_city_idx on public.sitters (city) where is_listed;

-- only admins can set "verified"; everyone else keeps the current value
create or replace function public.sitters_protect()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.verified := false;
    else
      new.verified := old.verified;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger sitters_protect
  before insert or update on public.sitters
  for each row execute function public.sitters_protect();

alter table public.sitters enable row level security;

create policy "sitters: public read" on public.sitters
  for select to anon, authenticated using (is_listed or id = auth.uid() or public.is_admin());
create policy "sitters: create own" on public.sitters
  for insert to authenticated with check (id = auth.uid());
create policy "sitters: update own or admin" on public.sitters
  for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy "sitters: delete own or admin" on public.sitters
  for delete to authenticated using (id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------
-- Days a sitter is unavailable (holidays, days off)
-- ---------------------------------------------------------------------
create table public.sitter_blocked_dates (
  sitter_id uuid not null references public.sitters (id) on delete cascade,
  day date not null,
  primary key (sitter_id, day)
);

alter table public.sitter_blocked_dates enable row level security;

create policy "blocked dates: public read" on public.sitter_blocked_dates
  for select to anon, authenticated using (true);
create policy "blocked dates: add own" on public.sitter_blocked_dates
  for insert to authenticated with check (sitter_id = auth.uid());
create policy "blocked dates: remove own" on public.sitter_blocked_dates
  for delete to authenticated using (sitter_id = auth.uid());

-- ---------------------------------------------------------------------
-- Bookings: visible only to the client, the sitter and admins
-- ---------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  sitter_id uuid not null references public.sitters (id) on delete cascade,
  service text not null check (service in ('short', 'long', 'night')),
  start_date date not null,
  end_date date not null,
  cats int not null default 1 check (cats between 1 and 10),
  visits_per_day int not null default 1 check (visits_per_day between 0 and 2),
  medication boolean not null default false,
  client_name text not null check (char_length(client_name) between 1 and 80),
  client_phone text not null check (client_phone ~ '^[0-9]{8,15}$'),
  notes text not null default '' check (char_length(notes) <= 1000),
  estimated_total int not null default 0,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_dates_in_order check (end_date >= start_date),
  constraint booking_max_length check (end_date - start_date <= 90),
  constraint booking_night_needs_two_dates check (service <> 'night' or end_date > start_date)
);

create index bookings_client_idx on public.bookings (client_id, created_at desc);
create index bookings_sitter_idx on public.bookings (sitter_id, created_at desc);

-- checks availability and computes the price on the server, so the browser cannot fake either
create or replace function public.bookings_before_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  s public.sitters;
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

create trigger bookings_before_insert
  before insert on public.bookings
  for each row execute function public.bookings_before_insert();

alter table public.bookings enable row level security;

create policy "bookings: client, sitter or admin can read" on public.bookings
  for select to authenticated using (client_id = auth.uid() or sitter_id = auth.uid() or public.is_admin());
create policy "bookings: clients create their own" on public.bookings
  for insert to authenticated with check (client_id = auth.uid());

-- status changes only through this function, which enforces who may do what
revoke update, delete on public.bookings from anon, authenticated;

create or replace function public.set_booking_status(p_booking uuid, p_status text)
returns public.bookings
language plpgsql security definer
set search_path = public
as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0001';
  end if;

  if auth.uid() = b.sitter_id
     and ((b.status = 'pending' and p_status in ('accepted', 'declined'))
       or (b.status = 'accepted' and p_status = 'completed')) then
    null;
  elsif auth.uid() = b.client_id and b.status in ('pending', 'accepted') and p_status = 'cancelled' then
    null;
  elsif public.is_admin() and p_status in ('pending', 'accepted', 'declined', 'cancelled', 'completed') then
    null;
  else
    raise exception 'This change is not allowed.' using errcode = 'P0001';
  end if;

  update public.bookings set status = p_status, updated_at = now() where id = p_booking returning * into b;
  return b;
end;
$$;

revoke execute on function public.set_booking_status(uuid, text) from public, anon;
grant execute on function public.set_booking_status(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Reviews: only after a completed booking, one per booking
-- ---------------------------------------------------------------------
create table public.reviews (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  sitter_id uuid not null references public.sitters (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  reviewer_name text not null default '',
  stars int not null check (stars between 1 and 5),
  body text not null default '' check (char_length(body) <= 1000),
  created_at timestamptz not null default now()
);

create index reviews_sitter_idx on public.reviews (sitter_id, created_at desc);

create or replace function public.reviews_before_write()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = new.booking_id;
  if not found or b.client_id <> new.client_id or b.status <> 'completed' then
    raise exception 'You can review a sitter after a completed booking.' using errcode = 'P0001';
  end if;
  new.sitter_id := b.sitter_id;
  -- first name only, so reviews never show a full name
  new.reviewer_name := split_part(coalesce(nullif(b.client_name, ''), (select full_name from public.profiles where id = b.client_id), ''), ' ', 1);
  if tg_op = 'INSERT' then
    new.created_at := now();
  end if;
  return new;
end;
$$;

create trigger reviews_before_write
  before insert or update on public.reviews
  for each row execute function public.reviews_before_write();

alter table public.reviews enable row level security;

create policy "reviews: public read" on public.reviews
  for select to anon, authenticated using (true);
create policy "reviews: clients write their own" on public.reviews
  for insert to authenticated with check (client_id = auth.uid());
create policy "reviews: clients edit their own" on public.reviews
  for update to authenticated using (client_id = auth.uid()) with check (client_id = auth.uid());
create policy "reviews: delete own or admin" on public.reviews
  for delete to authenticated using (client_id = auth.uid() or public.is_admin());

revoke update on public.reviews from anon, authenticated;
grant update (stars, body) on public.reviews to authenticated;

create view public.sitter_ratings
with (security_invoker = true)
as
  select sitter_id, round(avg(stars)::numeric, 1) as average, count(*)::int as count
  from public.reviews
  group by sitter_id;

grant select on public.sitter_ratings to anon, authenticated;

-- ---------------------------------------------------------------------
-- Announcements from The Meowcare team to sitters
-- ---------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 4000),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.announcements enable row level security;

create policy "announcements: signed-in read" on public.announcements
  for select to authenticated using (true);
create policy "announcements: admins write" on public.announcements
  for insert to authenticated with check (public.is_admin());
create policy "announcements: admins delete" on public.announcements
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Notifications: in-app list per person; each new row can also trigger an email
-- ---------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('booking_new', 'booking_accepted', 'booking_declined', 'booking_completed',
                                     'booking_cancelled', 'announcement')),
  data jsonb not null default '{}',
  booking_id uuid references public.bookings (id) on delete cascade,
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

create policy "notifications: read own" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "notifications: mark own as read" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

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
    values (new.sitter_id, 'booking_new', payload, new.id);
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

create trigger bookings_notify
  after insert or update of status on public.bookings
  for each row execute function public.notify_booking();

create or replace function public.notify_announcement()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, kind, data)
  select s.id, 'announcement', jsonb_build_object('announcement_id', new.id, 'title', new.title, 'body', new.body)
  from public.sitters s;
  return new;
end;
$$;

create trigger announcements_notify
  after insert on public.announcements
  for each row execute function public.notify_announcement();

-- live updates in the app for notifications and bookings
alter publication supabase_realtime add table public.notifications, public.bookings;

-- ---------------------------------------------------------------------
-- Sitter photos: public to view, each sitter uploads only into their own folder
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sitter-photos', 'sitter-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "sitter photos: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'sitter-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "sitter photos: replace own" on storage.objects
  for update to authenticated
  using (bucket_id = 'sitter-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "sitter photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'sitter-photos' and (storage.foldername(name))[1] = auth.uid()::text);
