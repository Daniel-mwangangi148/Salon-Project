-- Add owner-managed service lengths and reject overlapping active bookings.
-- Existing styles and bookings receive a temporary 60-minute duration.

alter table public.hairstyles
  add column if not exists duration_minutes integer not null default 60
  check (duration_minutes between 30 and 720);

alter table public.bookings
  add column if not exists duration_minutes integer not null default 60
  check (duration_minutes between 30 and 720);

alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings
  add constraint bookings_status_check
  check (status in ('requested', 'confirmed', 'in_progress', 'completed', 'cancelled'));

update public.bookings as booking
set duration_minutes = coalesce(style.duration_minutes, 60)
from public.hairstyles as style
where booking.hairstyle_id = style.id;

drop function if exists public.request_booking(text, text, text, date, time, text);
drop function if exists public.get_available_slots(date);

create or replace function public.get_available_slots(
  p_booking_date date,
  p_hairstyle_id text
)
returns table (slot time)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_open time;
  v_close time;
  v_timezone text;
  v_local_now timestamp without time zone;
  v_slot_count integer;
  v_duration integer;
begin
  if p_booking_date is null or p_hairstyle_id is null then return; end if;

  select style.duration_minutes into v_duration
  from public.hairstyles as style
  where style.id = p_hairstyle_id and style.is_active;
  if not found then return; end if;

  -- A single-owner salon cannot take another same-day client while a service is underway.
  if exists (
    select 1 from public.bookings as booking
    where booking.booking_date = p_booking_date and booking.status = 'in_progress'
  ) then return; end if;

  select hours.open_time, hours.close_time into v_open, v_close
  from public.working_hours as hours
  where hours.day_of_week = extract(dow from p_booking_date)::smallint and hours.is_open;
  if not found then return; end if;

  select settings.timezone into v_timezone
  from public.salon_settings as settings where settings.id;
  v_local_now := pg_catalog.timezone(coalesce(v_timezone, 'Australia/Sydney'), now());
  if p_booking_date < v_local_now::date then return; end if;

  v_slot_count := floor(extract(epoch from (v_close - v_open)) / 1800)::integer;
  return query
  select candidate.slot
  from pg_catalog.generate_series(0, v_slot_count - 1) as series(n)
  cross join lateral (
    select (v_open + (series.n * interval '30 minutes'))::time as slot
  ) as candidate
  where candidate.slot + pg_catalog.make_interval(mins => v_duration) <= v_close
    and (
      p_booking_date > v_local_now::date
      or candidate.slot > v_local_now::time
    )
    and not exists (
      select 1
      from public.bookings as booking
      where booking.booking_date = p_booking_date
        and booking.status in ('requested', 'confirmed', 'in_progress')
        and booking.booking_time < candidate.slot + pg_catalog.make_interval(mins => v_duration)
        and candidate.slot < booking.booking_time + pg_catalog.make_interval(mins => booking.duration_minutes)
    );
end;
$$;

create or replace function private.prevent_overlapping_active_bookings()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status in ('requested', 'confirmed', 'in_progress') then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('appointment-overlap:' || new.booking_date::text, 0)
    );

    if exists (
      select 1
      from public.bookings as booking
      where booking.booking_date = new.booking_date
        and booking.status in ('requested', 'confirmed', 'in_progress')
        and booking.id is distinct from new.id
        and booking.booking_time < new.booking_time + pg_catalog.make_interval(mins => new.duration_minutes)
        and new.booking_time < booking.booking_time + pg_catalog.make_interval(mins => booking.duration_minutes)
    ) then
      raise exception using
        errcode = 'P0001',
        message = 'This time overlaps another appointment. Choose another time.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.prevent_overlapping_active_bookings() from public, anon, authenticated;
drop trigger if exists bookings_prevent_active_overlap on public.bookings;
create trigger bookings_prevent_active_overlap
  before insert or update of booking_date, booking_time, duration_minutes, status
  on public.bookings
  for each row execute function private.prevent_overlapping_active_bookings();

create or replace function public.request_booking(
  p_hairstyle_id text,
  p_client_name text,
  p_phone text,
  p_booking_date date,
  p_booking_time time,
  p_email text default null
)
returns table (booking_id uuid, status text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_style_name text;
  v_price numeric(10,2);
  v_duration integer;
  v_customer_id uuid;
  v_booking_id uuid;
  v_phone_key text;
begin
  if char_length(btrim(coalesce(p_client_name, ''))) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'Enter a valid client name.';
  end if;

  v_phone_key := regexp_replace(btrim(coalesce(p_phone, '')), '[^0-9]', '', 'g');
  if char_length(v_phone_key) = 11 and left(v_phone_key, 2) = '61' then
    v_phone_key := '0' || substring(v_phone_key from 3);
  end if;
  if char_length(v_phone_key) not between 5 and 30 then
    raise exception using errcode = '22023', message = 'Enter a valid phone number.';
  end if;
  if p_email is not null and char_length(p_email) > 254 then
    raise exception using errcode = '22023', message = 'Email address is too long.';
  end if;

  select style.name, style.price_aud, style.duration_minutes
  into v_style_name, v_price, v_duration
  from public.hairstyles as style
  where style.id = p_hairstyle_id and style.is_active;
  if not found then
    raise exception using errcode = '22023', message = 'That hairstyle is unavailable.';
  end if;

  if p_booking_date is null then
    raise exception using errcode = '22023', message = 'Choose a booking date.';
  end if;

  -- Serialize same-day requests so availability checks remain atomic.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('appointment-overlap:' || p_booking_date::text, 0)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_phone_key || ':' || p_booking_date::text, 0)
  );

  if exists (
    select 1
    from public.bookings as booking
    join public.customers as customer on customer.id = booking.customer_id
    where booking.booking_date = p_booking_date
      and booking.status in ('requested', 'confirmed', 'in_progress')
      and case
        when char_length(regexp_replace(customer.phone, '[^0-9]', '', 'g')) = 11
          and left(regexp_replace(customer.phone, '[^0-9]', '', 'g'), 2) = '61'
        then '0' || substring(regexp_replace(customer.phone, '[^0-9]', '', 'g') from 3)
        else regexp_replace(customer.phone, '[^0-9]', '', 'g')
      end = v_phone_key
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'You already have an active booking on this date. Please choose another date or contact the salon.';
  end if;

  if not exists (
    select 1
    from public.get_available_slots(p_booking_date, p_hairstyle_id) as available
    where available.slot = p_booking_time
  ) then
    raise exception using errcode = 'P0001', message = 'That appointment time is unavailable or overlaps another appointment.';
  end if;

  insert into public.customers (name, phone, email)
  values (btrim(p_client_name), btrim(p_phone), nullif(btrim(coalesce(p_email, '')), ''))
  returning id into v_customer_id;

  insert into public.bookings (
    customer_id, hairstyle_id, hairstyle_name, price_aud, duration_minutes,
    booking_date, booking_time, status
  ) values (
    v_customer_id, p_hairstyle_id, v_style_name, v_price, v_duration,
    p_booking_date, p_booking_time, 'requested'
  ) returning id into v_booking_id;

  return query select v_booking_id, 'requested'::text;
end;
$$;

revoke all on function public.get_available_slots(date, text) from public;
revoke all on function public.request_booking(text, text, text, date, time, text) from public;
grant execute on function public.get_available_slots(date, text) to anon, authenticated;
grant execute on function public.request_booking(text, text, text, date, time, text) to anon, authenticated;
