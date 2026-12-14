-- =============================================================================
-- Dummy data for LOCAL development only. Never run against production.
--
--   npm run db:dummy        (pipes this file into the local database container)
--
-- Adds fictional shops (each with an owner login, staff, services, working
-- hours and time off), ~150 customers, and bookings from 45 days ago to 21
-- days ahead, also for the seed's Demo Barbershop. Dates are relative to
-- "today" in Asia/Tbilisi, so re-running gives fresh data.
--
-- Re-runnable: it first deletes everything it created before, and only that:
--   shops whose slug is in the dummy list, auth users with an @dummy.test
--   email, customers with a +9955990… phone, bookings whose cancel_token
--   starts with 'dummy'. Hand-made shops and the seed data are untouched.
--
-- Owner logins: owner@<slug>.dummy.test / dummy-owner-pass (listed in
-- docs/local-dummy-data.md). Randomness is seeded, so a run on the same day
-- gives the same data.
-- =============================================================================

begin;

-- --- 1. Remove the previous run -------------------------------------------------

create temporary table dummy_shop_slugs (slug text primary key) on commit drop;
insert into dummy_shop_slugs values
  ('gentlemen'), ('ia-salon'), ('barber-bros'), ('lux-beauty'), ('fade-studio'),
  ('naira'), ('oldtown'), ('kids-cuts'), ('mega-salon');

delete from public.bookings
where cancel_token like 'dummy%'
   or shop_id in (select id from public.shops where slug in (select slug from dummy_shop_slugs));
delete from public.shops where slug in (select slug from dummy_shop_slugs); -- cascades staff, services, hours, members
delete from auth.users where email like '%@%.dummy.test';                     -- cascades identities, shop_members
delete from public.customers where phone like '+9955990%';

select setseed(0.42);

-- Stable ids from a name, shaped as valid v4 UUIDs (version 4, RFC variant):
-- the app validates ids with z.uuid(), which rejects a raw md5 cast.
create function pg_temp.dummy_uuid(p_name text) returns uuid language sql immutable as $f$
  select (substr(h, 1, 12) || '4' || substr(h, 14, 3) || '8' || substr(h, 18, 15))::uuid
  from md5(p_name) h
$f$;

-- --- 2. Shops, owners, staff, services, hours -----------------------------------

create temporary table dummy_staff (
  id uuid primary key, shop_id uuid, idx int, active boolean
) on commit drop;

do $$
declare
  -- slug, name, kind (barber | salon | kids), staff count, status, custom domain, domain status, address
  v_shops constant text[][] := array[
    ['gentlemen',   'Gentlemen''s Cut',          'barber', '5',  'active',   '',               '',         'რუსთაველის გამზ. 12, თბილისი'],
    ['ia-salon',    'სალონი „ია“',                'salon',  '6',  'active',   '',               '',         'ვაჟა-ფშაველას გამზ. 45, თბილისი'],
    ['barber-bros', 'Barber Bros',               'barber', '3',  'active',   '',               '',         'პეკინის ქ. 8, თბილისი'],
    ['lux-beauty',  'Lux Beauty',                'salon',  '4',  'active',   'luxbeauty.ge',   'verified', 'ჭავჭავაძის გამზ. 70, თბილისი'],
    ['fade-studio', 'Fade Studio',               'barber', '2',  'active',   'fadestudio.ge',  'pending',  'გორგასლის ქ. 3, ბათუმი'],
    ['naira',       'ნაირას სილამაზის სახლი',      'salon',  '1',  'active',   '',               '',         'წერეთლის ქ. 21, ქუთაისი'],
    ['oldtown',     'Old Town Barber',           'barber', '2',  'inactive', '',               '',         'ლესელიძის ქ. 5, თბილისი'],
    ['kids-cuts',   'Kids Cuts',                 'kids',   '2',  'active',   'kidscuts.ge',    'misconfigured', 'სანაპიროს ქ. 2, თბილისი'],
    ['mega-salon',  'Mega Salon',                'salon',  '10', 'active',   '',               '',         'აღმაშენებლის გამზ. 100, თბილისი']
  ];
  v_barbers constant text[] := array['გიორგი','ლუკა','ნიკა','დავით','ლევანი','ირაკლი','საბა','ზურა','ბექა','ალექსანდრე','თორნიკე','გიგა'];
  v_stylists constant text[] := array['ნინო','მარიამ','ანა','თამარ','ელენე','სოფო','ნათია','ქეთი','ლიკა','ეკა','მაკა','ნანა'];
  -- name, price, minutes
  v_barber_services constant text[][] := array[
    ['თმის შეჭრა','30','30'], ['წვერის კორექცია','20','20'], ['თმა + წვერი','45','50'],
    ['ბავშვის თმის შეჭრა','25','30'], ['თავის გაპარსვა','25','25'],
    ['ცხელი პირსახოცით გაპარსვა','35','40'], ['თმის შეღებვა','60','60']];
  v_salon_services constant text[][] := array[
    ['ქალის თმის შეჭრა','50','45'], ['თმის შეღებვა','120','120'], ['მელირება','150','150'],
    ['მანიკური','40','45'], ['პედიკური','60','60'], ['გელ-ლაკი','45','60'],
    ['წარბების კორექცია','20','20'], ['მაკიაჟი','80','60'], ['ვარცხნილობა','70','60'],
    ['სახის წმენდა','90','75']];
  v_kids_services constant text[][] := array[
    ['ბავშვის თმის შეჭრა','20','25'], ['ბავშვის შეჭრა + დაბანა','30','35'], ['პირველი შეჭრა','25','30']];
  v_services text[][];
  v_shop_id uuid;
  v_user_id uuid;
  v_staff_id uuid;
  v_service_id uuid;
  v_email text;
  v_count int;
  v_names text[];
  i int; j int; k int;
begin
  for i in 1 .. array_length(v_shops, 1) loop
    v_shop_id := pg_temp.dummy_uuid('dummy:shop:' || v_shops[i][1]);
    insert into public.shops (id, name, slug, address, phone, status, custom_domain, custom_domain_status, settings)
    values (
      v_shop_id, v_shops[i][2], v_shops[i][1], v_shops[i][8],
      '+9955990' || lpad((900 + i)::text, 5, '0'),
      v_shops[i][5],
      nullif(v_shops[i][6], ''), nullif(v_shops[i][7], ''),
      jsonb_build_object(
        'slot_step', case when i % 3 = 0 then 30 else 15 end,
        'buffer_min', case when v_shops[i][3] = 'salon' then 10 else 0 end,
        'default_locale', 'ka',
        'max_days_ahead', case when i % 2 = 0 then 30 else 14 end,
        'min_notice_min', 60, 'cancel_cutoff_min', 120, 'reminder_before_min', 120)
    );

    -- Owner login (same auth.users shape as supabase/seed.sql).
    v_user_id := pg_temp.dummy_uuid('dummy:owner:' || v_shops[i][1]);
    v_email := 'owner@' || v_shops[i][1] || '.dummy.test';
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_user_id, 'authenticated', 'authenticated', v_email,
      extensions.crypt('dummy-owner-pass', extensions.gen_salt('bf')), now(),
      '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
      '', '', '', '', '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (v_user_id, v_user_id, v_user_id::text, 'email',
            jsonb_build_object('sub', v_user_id, 'email', v_email, 'email_verified', true),
            now(), now(), now());
    insert into public.shop_members (user_id, shop_id, role) values (v_user_id, v_shop_id, 'owner');

    -- Services.
    v_services := case v_shops[i][3]
      when 'barber' then v_barber_services when 'salon' then v_salon_services else v_kids_services end;
    for j in 1 .. array_length(v_services, 1) loop
      insert into public.services (id, shop_id, name, price_gel, duration_min, sort_order, active)
      values (pg_temp.dummy_uuid('dummy:service:' || v_shops[i][1] || ':' || j), v_shop_id,
              v_services[j][1], v_services[j][2]::numeric, v_services[j][3]::int, j,
              -- the last service of the big salon is switched off
              not (v_shops[i][1] = 'mega-salon' and j = array_length(v_services, 1)));
    end loop;

    -- Staff, each with a working-hours pattern and a random subset of services.
    v_count := v_shops[i][4]::int;
    v_names := case when v_shops[i][3] = 'salon' then v_stylists else v_barbers end;
    for j in 1 .. v_count loop
      v_staff_id := pg_temp.dummy_uuid('dummy:staff:' || v_shops[i][1] || ':' || j);
      insert into public.staff (id, shop_id, name, sort_order, active)
      values (v_staff_id, v_shop_id, v_names[1 + ((j - 1 + i) % array_length(v_names, 1))], j,
              -- one former barber at Gentlemen's Cut: inactive, but has past bookings
              not (v_shops[i][1] = 'gentlemen' and j = v_count));
      insert into dummy_staff values (v_staff_id, v_shop_id, j, true);

      -- Patterns (weekday 0 = Sunday): Mon–Sat 10–19 / Tue–Sun 11–20 /
      -- Mon–Fri split 09–14 + 15–19 / Wed–Sun 12–21.
      case j % 4
        when 1 then
          insert into public.working_hours (shop_id, staff_id, weekday, start_time, end_time)
          select v_shop_id, v_staff_id, d, '10:00', '19:00' from generate_series(1, 6) d;
        when 2 then
          insert into public.working_hours (shop_id, staff_id, weekday, start_time, end_time)
          select v_shop_id, v_staff_id, d, '11:00', '20:00' from unnest(array[0, 2, 3, 4, 5, 6]) d;
        when 3 then
          insert into public.working_hours (shop_id, staff_id, weekday, start_time, end_time)
          select v_shop_id, v_staff_id, d, r.s, r.e
          from generate_series(1, 5) d, (values (time '09:00', time '14:00'), (time '15:00', time '19:00')) r(s, e);
        else
          insert into public.working_hours (shop_id, staff_id, weekday, start_time, end_time)
          select v_shop_id, v_staff_id, d, '12:00', '21:00' from unnest(array[0, 3, 4, 5, 6]) d;
      end case;

      -- Every staff member does the first service; each other one with 70 %.
      for k in 1 .. array_length(v_services, 1) loop
        v_service_id := pg_temp.dummy_uuid('dummy:service:' || v_shops[i][1] || ':' || k);
        if k = 1 or random() < 0.7 then
          insert into public.staff_services (shop_id, staff_id, service_id) values (v_shop_id, v_staff_id, v_service_id);
        end if;
      end loop;
    end loop;
  end loop;
end;
$$;

-- The seed's Demo Barbershop gets dummy bookings too (its own staff).
insert into dummy_staff (id, shop_id, idx, active)
select s.id, s.shop_id, row_number() over (order by s.sort_order), s.active
from public.staff s join public.shops sh on sh.id = s.shop_id
where sh.slug = 'demo';

-- --- 3. Time off ---------------------------------------------------------------

-- Roughly every third staff member: a one-week vacation (past or upcoming) or
-- a half day. Bookings below skip these times.
insert into public.time_off (shop_id, staff_id, start_at, end_at, reason)
select ds.shop_id, ds.id,
       ((now() at time zone 'Asia/Tbilisi')::date + o.from_day)::timestamp at time zone 'Asia/Tbilisi'
         + o.from_hour * interval '1 hour',
       ((now() at time zone 'Asia/Tbilisi')::date + o.to_day)::timestamp at time zone 'Asia/Tbilisi'
         + o.to_hour * interval '1 hour',
       o.reason
from dummy_staff ds
join public.shops sh on sh.id = ds.shop_id and sh.slug <> 'demo'
cross join lateral (
  select * from (values
    (0, -20, 0, -13, 0, 'შვებულება'),
    (1,   6, 0,  13, 0, 'შვებულება'),
    (2,   2, 14,  2, 24, 'ექიმთან ვიზიტი')
  ) v(kind, from_day, from_hour, to_day, to_hour, reason)
  where v.kind = (ds.idx + length(sh.slug)) % 3
) o
where (ds.idx + length(sh.slug)) % 3 = 0 or ds.idx % 3 = 0;

-- --- 4. Customers -----------------------------------------------------------------

insert into public.customers (phone, name)
select '+9955990' || lpad(n::text, 5, '0'),
       (case when n % 2 = 0
          then (array['დავით','გიორგი','ლევან','ნიკოლოზ','ირაკლი','ზურაბ','ალექსანდრე','ლაშა','ბექა','თემური','გია','ვახტანგ'])[1 + n % 12]
          else (array['ნინო','მარიამ','ანა','თამარ','ელენე','სოფიო','ნათია','ქეთევან','ლიკა','ეკატერინე','მაია','ხატია'])[1 + n % 12]
        end) || ' ' ||
       (array['ბერიძე','კაპანაძე','გელაშვილი','მაისურაძე','ლომიძე','ჯავახიშვილი','წერეთელი','ხარაიშვილი','ნოზაძე','აბაშიძე','დოლიძე','ქავთარაძე','ჩიქოვანი'])[1 + (n * 7) % 13]
from generate_series(1, 150) n;

-- --- 5. Bookings ------------------------------------------------------------------

do $$
declare
  v_today date := (now() at time zone 'Asia/Tbilisi')::date;
  v_now timestamptz := now();
  v_customers uuid[];
  v_day date;
  v_staff record;
  v_range record;
  v_service record;
  v_t time;
  v_start timestamptz;
  v_end timestamptz;
  v_fill float;
  v_status text;
  v_source text;
  v_customer uuid;
  v_name text;
  v_phone text;
  v_roll float;
  v_seq int := 0;
  v_race_day date;
begin
  -- scripts/race-test.ts (npm run test:race) needs a day from today+2 to
  -- today+9 on which the demo shop's Giorgi (…a1) has no bookings at all.
  -- Keep the first such Mon–Sat day free of dummy bookings for him.
  select d::date into v_race_day
  from generate_series(v_today + 2, v_today + 9, interval '1 day') d
  where extract(dow from d) between 1 and 6
    and not exists (select 1 from public.bookings b
                    where b.staff_id = '00000000-0000-4000-8000-0000000000a1'
                      and b.status <> 'cancelled'
                      and (b.start_at at time zone 'Asia/Tbilisi')::date = d::date)
  order by d limit 1;

  select array_agg(id order by phone) into v_customers from public.customers where phone like '+9955990%';

  for v_day in select d::date from generate_series(v_today - 45, v_today + 21, interval '1 day') d loop
    -- Busy in the past, fewer bookings the further ahead (people book late).
    v_fill := case
      when v_day < v_today then 0.62
      when v_day = v_today then 0.6
      else greatest(0.12, 0.55 - (v_day - v_today) * 0.02)
    end;
    -- Fridays and Saturdays are busier.
    if extract(dow from v_day) in (5, 6) then v_fill := least(0.85, v_fill + 0.15); end if;

    for v_staff in select * from dummy_staff loop
      continue when v_staff.id = '00000000-0000-4000-8000-0000000000a1' and v_day = v_race_day;
      for v_range in
        select start_time, end_time from public.working_hours
        where staff_id = v_staff.id and weekday = extract(dow from v_day)
        order by start_time
      loop
        v_t := v_range.start_time;
        while v_t < v_range.end_time loop
          if random() >= v_fill then
            v_t := v_t + (case when random() < 0.5 then 15 else 30 end) * interval '1 minute';
            continue;
          end if;

          select sv.id, sv.duration_min, sv.price_gel into v_service
          from public.staff_services ss join public.services sv on sv.id = ss.service_id
          where ss.staff_id = v_staff.id and sv.active
          order by random() limit 1;
          exit when v_service.id is null;

          v_start := (v_day + v_t) at time zone 'Asia/Tbilisi';
          v_end := v_start + v_service.duration_min * interval '1 minute';
          exit when (v_t + v_service.duration_min * interval '1 minute') > v_range.end_time
                 or v_t + v_service.duration_min * interval '1 minute' < v_t; -- past midnight

          -- Not during time off.
          if exists (select 1 from public.time_off o
                     where o.staff_id = v_staff.id and o.start_at < v_end and o.end_at > v_start) then
            v_t := v_t + interval '30 minutes';
            continue;
          end if;

          -- Who: 60 % online (a customer), else manual (named or walk-in).
          v_roll := random();
          v_customer := null; v_name := null; v_phone := null;
          if v_roll < 0.6 then
            v_source := 'online';
            v_customer := v_customers[1 + floor(random() * array_length(v_customers, 1))::int];
            select name, phone into v_name, v_phone from public.customers where id = v_customer;
          elsif v_roll < 0.85 then
            v_source := 'manual';
            v_customer := v_customers[1 + floor(random() * array_length(v_customers, 1))::int];
            select name, phone into v_name, v_phone from public.customers where id = v_customer;
            v_customer := null;  -- manual bookings carry name/phone, no customer link
          else
            v_source := 'manual';  -- walk-in
          end if;

          -- Status: past mostly done; future mostly booked; some cancelled.
          v_roll := random();
          if v_end <= v_now then
            v_status := case when v_roll < 0.07 then 'no_show' when v_roll < 0.15 then 'cancelled' else 'done' end;
          else
            v_status := case when v_roll < 0.1 then 'cancelled' else 'booked' end;
          end if;

          v_seq := v_seq + 1;
          insert into public.bookings (
            shop_id, staff_id, service_id, customer_id, customer_name, customer_phone,
            price_gel, duration_min, start_at, end_at, status, source, cancel_token,
            cancelled_at, reminder_sent_at, created_at
          ) values (
            v_staff.shop_id, v_staff.id, v_service.id, v_customer, v_name, v_phone,
            v_service.price_gel, v_service.duration_min, v_start, v_end, v_status, v_source,
            'dummy' || md5(v_seq::text || v_start::text || v_staff.id::text),
            case when v_status = 'cancelled' then least(v_now, v_start - interval '1 day') end,
            case when v_source = 'online' and v_start < v_now + interval '2 hours'
                 then v_start - interval '2 hours' end,
            least(v_now, v_start - (1 + floor(random() * 6)) * interval '1 day')
          )
          -- Skip a slot already taken (e.g. by the seed's own demo bookings).
          on conflict do nothing;

          v_t := v_t + v_service.duration_min * interval '1 minute';
        end loop;
      end loop;
    end loop;
  end loop;
end;
$$;

-- --- 6. Summary --------------------------------------------------------------------

select sh.slug, sh.status,
       (select count(*) from public.staff s where s.shop_id = sh.id) as staff,
       (select count(*) from public.services s where s.shop_id = sh.id) as services,
       (select count(*) from public.bookings b where b.shop_id = sh.id and b.cancel_token like 'dummy%') as dummy_bookings
from public.shops sh
where sh.slug in (select slug from dummy_shop_slugs) or sh.slug = 'demo'
order by sh.slug;

commit;
