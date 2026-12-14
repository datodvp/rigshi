# Local dummy data and the fake barbershop team

Two tools: `npm run db:dummy` (lots of data, local only) and `npm run fake-shop` (one realistic
team in one existing shop, also usable on production for a temporary demo; see the end).

`supabase/dummy-data.sql` fills the **local** database with realistic test data, so every screen
(customer booking sites, owner dashboards, the admin panel) has something to show. It never
belongs in production: production starts empty and gets real shops through the admin panel.

## Run it

```powershell
npm.cmd run db:dummy
```

The script pipes the SQL file into the `supabase_db_rigshi` container with `docker exec` (Docker
Desktop must be running, and `docker` on PATH; see the Windows notes in `/CLAUDE.md`). It runs in
one transaction and takes about 5 seconds. Unlike `npm run db:reset`, it keeps everything else,
including hand-made test shops.

## What it creates

| What      | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shops     | 9: `gentlemen` (5 barbers, one inactive with past bookings), `ia-salon` (6 stylists), `barber-bros` (3), `lux-beauty` (custom domain `luxbeauty.ge`, verified), `fade-studio` (`fadestudio.ge`, pending), `naira` (1 person), `oldtown` (shop status inactive), `kids-cuts` (`kidscuts.ge`, misconfigured), `mega-salon` (10 staff: the day grid scrolls sideways; one service switched off). Settings vary (slot step 15/30, buffer 0/10, booking window 14/30 days). Open each at `http://<slug>.localhost:3000`. |
| Owners    | One per shop: `owner@<slug>.dummy.test`, password `dummy-owner-pass`. Sign in at `http://localhost:3000`.                                                                                                                                                                                                                                                                                                                                                                                                           |
| Staff     | Georgian names, four working-hour patterns (Mon–Sat 10–19, Tue–Sun 11–20, Mon–Fri split 09–14 + 15–19, Wed–Sun 12–21), each with a random subset of the shop's services. About a third have time off: a past or upcoming vacation week, or an afternoon off.                                                                                                                                                                                                                                                        |
| Services  | Barber, salon or kids catalogues with real-looking prices and durations.                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Customers | 150, phones `+9955990 00001` … `+9955990 00150`, first name + surname.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Bookings  | From 45 days ago to 21 days ahead, for every dummy shop **and the seed's Demo Barbershop** (~16,500 in total; the busiest week, Mega Salon, has ~385). Busy in the past, thinner further ahead, busier on Fridays and Saturdays. 60 % online (linked customer), 25 % manual with name and phone, 15 % walk-in. Past: done, ~7 % no-show, ~8 % cancelled; future: booked, ~10 % cancelled. Never during time off; slots already taken are skipped (`on conflict do nothing` on `bookings_no_overlap`).               |

## Re-running and clean-up

The script first deletes what it created in an earlier run, and nothing else:

- shops whose slug is in its list (cascades staff, services, hours, time off, members);
- auth users whose email ends in `.dummy.test`;
- customers whose phone starts with `+9955990`;
- bookings whose `cancel_token` starts with `dummy` (that is how dummy bookings in the Demo
  Barbershop are told apart from the seed's own).

So re-run it any time for fresh dates. Randomness uses `setseed(0.42)`, so a run on the same day
gives the same data. To remove it without adding new data, run only section 1 of the file.

## Notes

- `npm run test:race` needs a day (today+2 … today+9) on which the demo shop's Giorgi has no
  bookings. The script keeps the first such Mon–Sat day free of dummy bookings for him, so the race
  test still passes with the dummy data loaded.

- Bookings are inserted directly, not through `create_booking()`: this is test data, and the
  exclusion constraint still prevents overlaps. Some dummy customers may have more upcoming online
  bookings than the customer cap allows; that only matters when you book online as one of them.
- Ids are md5-derived but shaped as valid v4 UUIDs (`pg_temp.dummy_uuid`): the app validates
  ids with `z.uuid()`, which rejects a raw `md5(…)::uuid` (staff toggles and edit links would fail).
- Owner accounts are inserted into `auth.users` / `auth.identities` the same way as in
  `supabase/seed.sql` (token columns `''`, not null).

## Fake barbershop team (`npm run fake-shop`), also for production

`scripts/fake-shop.ts` fills **one existing shop** (create it and its owner in the admin panel
first) with a realistic barbershop: 10 specialists (names that don't clash with the seed's
გიორგი / ლუკა / ნიკა), 8 barber services, who does what (haircut for everyone, each other
service with 70 %), five weekly working-hour patterns (some split shifts), a vacation next week
and an afternoon off, and walk-in bookings from yesterday to 13 days ahead (~900; ones that
already ended are marked done or no-show).

```powershell
npm.cmd run fake-shop -- --shop <slug>                                    # local (.env.local)
npm.cmd run fake-shop -- --shop <slug> --env .env.vercel-production --yes # production
npm.cmd run fake-shop -- --shop <slug> --remove --env .env.vercel-production --yes
```

- Needs `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SECRET_KEY` in the env file (service role).
  Against anything but `localhost` / `127.0.0.1` it prints the target and refuses without
  `--yes`.
- Its rows have ids derived from `fake:<shop id>:…` (valid v4 UUIDs). A re-run replaces them;
  `--remove` deletes only them plus every booking on the fake staff or services (also real ones
  made meanwhile). The shop row, its owner and its own staff/services are never touched.
- Bookings go through `create_booking()` (the only allowed write path) as `manual` walk-ins with a
  name and **no phone**, so no reminder SMS can reach a real number. `create_booking` accepts
  manual bookings from now − 1 day, so there is no longer history. Status changes to done /
  no-show are plain updates (allowed by `bookings_status_guard`).
- `--no-bookings` adds only the team, services and hours.
- **Remove it before launch** (roadmap open item).
