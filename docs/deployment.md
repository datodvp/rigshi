# Production deployment checklist

What has to be set up by hand before the pilot runs on real domains. The code never does these
steps itself. Each item links to the doc with the details. The dated **Progress** entries below
are the history; the two sections right here are the current state.

## Production right now (keep this current)

| What        | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Site        | `rigshi.ge` (owner dashboard), `admin.rigshi.ge` (super admin), `<slug>.rigshi.ge` (shop booking pages). Vercel project `rigshi/rigshi`, functions in `fra1` (D-43). Every push to `main` deploys. Project domains (2026-12-14): `rigshi.ge`, `www.rigshi.ge`, `admin.rigshi.ge`, `*.rigshi.ge` (`app.rigshi.ge` and `urigod.vercel.app` removed). **No Vercel-level redirect on `rigshi.ge`**: the app itself sends `www` to the bare domain (`src/proxy.ts`), so Vercel's suggested "`rigshi.ge` → `www`" redirect makes an endless loop (happened 2026-12-14 after editing the domain list; fixed by setting `rigshi.ge` to serve the project directly). |
| **IP lock** | **Vercel Firewall rule "Only owner IP": every request not from the owner's home IP is denied**, on all domains, also the reminder cron call and uptime monitors. Change it in Vercel → project `rigshi` → Firewall. **Delete it at launch.**                                                                                                                                                                                                                                                                                                                                                                                                                |
| Database    | Supabase project `Rigshi`, ref `ypvkubgssqparygzjaad`, Frankfurt. Keys for scripts in the untracked `.env.vercel-production` (never commit it).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| SMS         | `SMS_PROVIDER=ubill` (D-48), live since 2026-12-14: real SMS, English (D-49). The owner set `UBILL_API_KEY` / `UBILL_BRAND_ID` in Vercel; a real login code arrived. Reminders don't go out yet: the cron call is blocked by the IP lock (and its Vault secrets / `CRON_SECRET` are not confirmed set).                                                                                                                                                                                                                                                                                                                                                     |
| Admin       | Platform admin exists; Supabase MFA → TOTP is on: the owner signed in on `admin.rigshi.ge` and enrolled the authenticator app (QR code) on 2026-12-15. Still to check: exactly one verified row in `auth.mfa_factors` (SQL in section 1).                                                                                                                                                                                                                                                                                                                                                                                                                   |
| rigshi.com  | Bought 2026-12-15 (domenebi.ge, Vercel nameservers). Since 2026-12-15 `rigshi.com` and `www.rigshi.com` are project domains with a Vercel-level **308 redirect to `rigshi.ge`** (Settings → Domains), and `PLATFORM_DOMAINS=rigshi.com` (Production) so no shop can claim it or its subdomains. It was detached from shop `madmen` after the domain test. Moving the platform to `.com` later would need `ROOT_DOMAIN`, the wildcard and cookies changed (not planned).                                                                                                                                                                                     |
| Test data   | Shop `madmen` has the fake 10-person team from `npm run fake-shop` (local-dummy-data.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Plans       | Vercel Hobby, Supabase Free. Pro plans before paying shops.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Before launch (checklist)

1. Delete the Vercel Firewall rule "Only owner IP" (above).
2. Remove the fake team: `npm run fake-shop -- --shop madmen --remove --env .env.vercel-production --yes`.
3. Delete other test shops, owners and bookings made while testing.
4. Reminders: set the Vault secrets and `CRON_SECRET` (section 1), then check `GET /api/health` is 200. (SMS is already on uBill, section 4.)
5. Vercel / Supabase Pro (Vercel Hobby allows 50 domains per project, i.e. ~23 shops with their own domain; D-50), backups, an uptime monitor (section 3; it needs step 1 first).
6. Custom domains: `VERCEL_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` set in Vercel by the owner (2026-12-15); live test passed 2026-12-15: the owner bought `rigshi.com` (domenebi.ge, Vercel nameservers), attached it to shop `madmen` in the admin; within ~30 min `https://rigshi.com` served the shop with HTTPS and `www` 308-redirected to the apex, also with the IP lock on. Vercel showed "Invalid configuration" until its nameservers picked up the zone (normal, wait). Done (D-50). (D-50; features/super-admin.md).
7. Run section 5 "After going live".

**Progress:** 2026-12-14 (later): the first Supabase project (`cynpojrgvzwandhhtlzn`) was in Mumbai,
which made every page ~1 s slow (D-43). Replaced by project `Rigshi`, ref `ypvkubgssqparygzjaad`,
region `eu-central-1` (Frankfurt): all 14 migrations pushed, checked (14 tables with RLS, cron jobs
`rigshi-reminders` / `rigshi-cleanup`, bucket `media`, no users), auth settings set by hand, the
three Supabase variables in Vercel switched to it. The admin account has to be created again there.

2026-12-14: product renamed Urigod → Rigshi (D-40). Domain `rigshi.ge` bought at domenebi.ge. GitHub repo is now `github.com/datodvp/rigshi` (remote `origin`), Vercel team/project `rigshi/rigshi`, Supabase project "Rigshi"; `ROOT_DOMAIN=rigshi.ge` set in Vercel; `SMS_PROVIDER=console` added (D-41). Live: `rigshi.ge` and `www` 200, `app` and `admin` redirect to `/login`. **Pre-launch lock:** Vercel Firewall custom rule "Only owner IP" (deny when the IP is not the owner's home IP) on project `rigshi`, set with `vercel firewall rules add` + `publish`. It blocks every domain of the project, including the reminder cron call from Supabase (`/api/cron/reminders`) and any uptime monitor. If the owner's IP changes, edit the rule (Vercel → project → Firewall); delete it at launch. Domains `rigshi.ge`, `www`, `app`, `admin` and `*.rigshi.ge` added to the Vercel project; they work once the nameservers at domenebi.ge are `ns1.vercel-dns.com` / `ns2.vercel-dns.com` (needed for the wildcard certificate). The 2026-12-08 entry below uses the names from before the rename.

2026-12-08: Supabase project `Urigod` (ref `cynpojrgvzwandhhtlzn`, linked in
`supabase/.temp`) created; all 12 migrations pushed with `npx supabase db push --remote`;
checked: 14 public tables, all with RLS, cron jobs `urigod-reminders` and `urigod-cleanup` (renamed to `rigshi-*` by `20261214000001_rename_rigshi.sql`), bucket
`media`, no seed data, no users. `supabase db advisors` reports 3 expected warnings (SECURITY
DEFINER functions callable by `authenticated`: `create_booking` for owner manual bookings,
`has_shop_access` and `is_platform_admin` used by RLS policies). Auth settings set by hand.
Vercel: project `urigod` on the personal Hobby account (the Hobby plan can't deploy the
organization's private repo; since 2026-12-08 the project deploys from the personal
repository `github.com/datodvp/urigod` (git remote `origin`; the organization repo is the remote
`org`): every push to `main` deploys to production; `.vercelignore` keeps `.env*` out of CLI uploads), 6 production variables, live at `https://urigod.vercel.app`
(answers 404 there: that host is no shop). First request failed with 42501 until
`20261211000001_explicit_grants.sql` (D-39); production privileges now equal local ones. Still to
do: domain setup, admin user, Vault secrets, SMS provider, Pro plan before paying shops.

## 1. Supabase project

- Create the project in **Central EU (Frankfurt), `eu-central-1`**, the same region as the Vercel
  functions (`vercel.json`, D-43); check it with `npx supabase projects list`. Apply migrations with
  `npx supabase link` + `npx supabase db push`. **Never run `seed.sql` in production** (it creates
  the local test logins).
- **Auth settings** (dashboard → Authentication): see security.md "Production auth settings"
  (signup off, Site URL `https://rigshi.ge`, redirect URLs, `otp_expiry` 86400, confirm email
  off, minimum password length 12+, **MFA → TOTP enabled**, D-34, **Require current password on
  update = on** (Authentication → Providers → Email; without it any owner or admin access token can
  change the password without knowing the old one, M7 review finding 1). Raise `PASSWORD_MIN_LENGTH` in
  `src/lib/dashboard-contract.ts` to match.
- **Platform admin**: create the user in Authentication → Users (a long unique password), then
  `insert into public.platform_admins (user_id) values ('<uuid>');` in the SQL editor. **Right
  away, from a trusted device**, sign in on `https://admin.rigshi.ge` and enroll the authenticator
  app (`/mfa`): until then anyone with the password can enroll their own factor. Then check in the
  SQL editor that exactly one verified factor exists, and repeat this check from time to time (a
  stolen aal2 session could add a second one):

  ```sql
  select id, friendly_name, status, created_at from auth.mfa_factors
  where user_id = '<uuid>';  -- expect exactly 1 row, status 'verified'
  ```

- **Vault secrets** for the reminder job: data-model.md "Vault secrets"
  (`reminder_job_url` = `https://rigshi.ge/api/cron/reminders`, `reminder_job_secret` = a
  random 32+ char value, the same as `CRON_SECRET`).
- **Backups:** the Pro plan keeps daily backups for 7 days. Point-in-time recovery is a paid
  add-on; decide before the pilot (roadmap.md open items).

## 2. Vercel project

- Environment variables (architecture.md "Environment", template `.env.example`):
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`,
  `ROOT_DOMAIN=rigshi.ge`, `OTP_SECRET` (new random value, never the local one), `CRON_SECRET`,
  `SMS_PROVIDER` (see 4), `VERCEL_TOKEN` + `VERCEL_PROJECT_ID` (+ `VERCEL_TEAM_ID`) for custom
  domains, optional `PLATFORM_DOMAINS`.
- Domains: `rigshi.ge` (owner dashboard, D-42), `www.rigshi.ge`, `admin.rigshi.ge` and the wildcard
  `*.rigshi.ge` (shop subdomains; needs Vercel nameservers for the wildcard certificate). Shops'
  own domains are added by the admin panel through the Vercel API (features/super-admin.md).
- The Vercel domains API was tested live on 2026-12-15 with `rigshi.com` (nameserver path; see
  "Before launch" step 6). The A/CNAME path is not tested live yet.

## 3. Monitoring (free)

- Add an uptime monitor (any free service, e.g. UptimeRobot) for
  `https://rigshi.ge/api/health` every 5 minutes. It answers 503 when the reminder job has
  not run for 15 minutes or the database is unreachable (D-36, features/reminders.md).
- The admin overview shows a red banner in the same case.
- Search Vercel logs for `ALERT:` lines from time to time (SMS caps hit, broken config).

## 4. SMS provider (uBill, D-48)

**Done 2026-12-14:** production sends through uBill (`SMS_PROVIDER=ubill`, features/sms-ubill.md);
the owner set the variables in Vercel, redeployed, and a real login code arrived. Before that,
production ran with `SMS_PROVIDER=console` (D-41). The steps, for reference or a new environment:

1. uBill account: register at ubill.ge, top up (10–20 ₾ to start), add the sender name and wait
   for approval, note its brand id, copy the API key (company settings → API).
2. Vercel → project `rigshi` → Environment Variables (Production): `SMS_PROVIDER=ubill`,
   `UBILL_API_KEY`, `UBILL_BRAND_ID`. Redeploy.
3. Test with one real phone: book on a shop page (login code arrives, sender name shows), and a
   booking more than the reminder lead time ahead (reminder arrives once). Note: the IP lock also
   blocks the reminder cron call until launch.
4. Keep an eye on the uBill balance: when it is empty every send fails (`not_enough_sms` in the
   Vercel log).

## 5. After going live

- If a shop was filled with the fake barbershop team (`npm run fake-shop`, see
  local-dummy-data.md), remove it first: `npm run fake-shop -- --shop <slug> --remove --env
.env.vercel-production --yes`.

- Book once on a shop page with a real phone, cancel with the SMS link, and check that a reminder
  arrives (bookings more than the reminder lead time ahead).
- Check `https://rigshi.ge/api/health` answers 200 a few minutes after deployment.
