# Roadmap and status

Keep this in sync with the milestone checklist in `/README.md`.

## Milestones (from the brief)

| #   | Milestone                                                                                         | Status              | Notes                                |
| --- | ------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------ |
| 1   | Foundation: schema, RLS, seed, host routing, i18n, env, README                                    | ✅ done (`b5885b9`) | docs: architecture.md, data-model.md |
| 2   | Availability engine: pure logic, tests, exclusion constraint, transactional booking               | ✅ done (`b5885b9`) | docs: availability-engine.md         |
| 3   | Customer booking page: 3 paths, "any", OTP, 180-day device, confirmation, cancel link, SMS limits | ✅ done (`4e46bbc`) | docs: features/customer-booking.md   |
| 4   | Shop dashboard (`app.` host; root domain since D-42)                                              | ✅ done (`ad8088d`) | docs: features/shop-dashboard.md     |
| 5   | Reminders                                                                                         | ✅ done (`ec3f92f`) | docs: features/reminders.md          |
| 6   | Super admin and domains (`admin.` host)                                                           | ✅ done (`b6f35b3`) | docs: features/super-admin.md        |
| 7   | Pilot polish                                                                                      | ✅ done (`3499c5c`) | docs: deployment.md, D-34 … D-37     |

### Milestone 4: shop dashboard

Done. See features/shop-dashboard.md:

- login;
- day, list and week calendar per staff member (redesigned phone-first, D-44);
- manual bookings and booking status actions;
- services, staff, working hours and time off;
- settings with logo upload, plus staff photos.

Security review fixes are in `20261207000002_dashboard_hardening.sql`.

Milestones 5 to 7 are done; next is the pilot (deployment.md). SMS goes out through uBill (D-48, live since 2026-12-14). Before the pilot,
set the production Auth settings (password length 12+, optional captcha); see security.md. Admin TOTP is on in production (enrolled 2026-12-15).

- Owner login with Supabase Auth (email + password; signup disabled; accounts created by admin).
- Today/week calendar of bookings per staff member, and status changes (done, no-show,
  cancelled).
- Manual booking and walk-in via `create_booking(..., 'manual', ...)`.
- CRUD for staff, services, staff_services, working hours and time off.
- Shop settings form (validated by `shopSettingsSchema` + `shop_settings_valid`).
- Touching working ranges: forbidden by `working_hours_no_overlap` (D-20). Done.

### Milestone 5: reminders

Done. See features/reminders.md, D-25 … D-27, D-49:

- pg_cron `rigshi-reminders` (every 5 min) → `trigger_reminder_job()` → pg_net POST
  `/api/cron/reminders` (bearer `CRON_SECRET` = Vault `reminder_job_secret`) →
  `runReminderJob` → `claim_due_reminders()` (stamps `reminder_sent_at` first: at-most-once) →
  one English GSM-7 SMS (≤ 160 chars, no link since D-49) via `SmsProvider`.
- Caps: 5000 reminders/day platform (block → run stops, rows released for the next tick), 500/day
  per shop (block → that reminder is lost), 500 per run. Nothing is claimed without an SMS provider. Owner-supplied names are stripped of link characters
  (`smsName`).
- Cleanup: pg_cron `rigshi-cleanup` (03:00 UTC) runs `cleanup_expired()` (OTP codes, rate-limit
  windows, expired device sessions).
- Production setup: Vault secrets `reminder_job_url` / `reminder_job_secret` and `CRON_SECRET`
  in Vercel (same value).

### Milestone 6: super admin and domains

- `admin.` host. Create shops and owners, set slug, custom domain and status.
- Custom domain provisioning via the Vercel domains API (HTTPS automatic).
- Done. Migrations `20261209000001_admin.sql` and `20261209000002_admin_hardening.sql`; server
  layer (admin auth, loaders, shop / owner / domain actions, invite + password links,
  `DomainProvider` with Vercel and a local simulation, verified-domain rule for links, stale-domain
  re-check); admin UI pages; dashboard `/auth/confirm` (button POST) and `/set-password`. See
  docs/features/super-admin.md. Security review done, findings fixed except admin MFA (deferred to
  Milestone 7; security.md "M6 review"). Verified: gates, race test, build, admin login and
  overview in the browser.
- Open: a live test of the Vercel API with a real token (needs the first deployment), production
  Supabase auth settings (security.md).

### Milestone 7: pilot polish

Done (`3499c5c`). Contract `src/lib/pilot-contract.ts`, migration `20261210000001_pilot.sql`,
D-34 … D-37, production checklist in deployment.md:

- **Admin MFA:** Supabase TOTP; `getPlatformAdmin` requires `aal2`; `/mfa` enrolls on the first
  login, then asks for a 6-digit code each sign-in (features/super-admin.md, D-34).
- **Owner password change** on the dashboard settings page (`changePasswordAction`).
- **Rate limit on availability lookups** (per IP, `availabilityRules`).
- **Reminder heartbeat:** `job_heartbeats`, red banner in the admin, public `GET /api/health` for
  a free uptime monitor (D-36).
- **Security headers** (HSTS in production without includeSubDomains, nosniff, frame DENY,
  referrer, permissions; D-37).
- **Fixes:** invalid cancel token now answers 404 (booking page moved into the `(book)` route
  group so its `loading.tsx` doesn't cover `/c/[token]`); the booking summary bar stays one row
  at 360px.
- **SMS provider:** uBill, built and live 2026-12-14 (D-48, features/sms-ubill.md); all SMS in
  English since 2026-12-15 (D-49).

Security review done; all findings fixed (security.md "M7 review"), including GoTrue's
`require_current_password`. Verified: 377 tests, typecheck, lint, prettier, race test, build,
admin login → /mfa in the browser, cancel 404, health 200, headers.

Still open before the pilot: production setup (deployment.md: auth settings
(TOTP done 2026-12-15; password length 12+, optional captcha), Vault secrets, uptime monitor, backups / PITR decision), a live Vercel domain test.

### Rename to Rigshi (2026-12-14)

The product is now **Rigshi** on `rigshi.ge` (D-40): code, texts, docs, seed, tests and the new
migration `20261214000001_rename_rigshi.sql` (cron job names). The GitHub repo, Vercel
team/project and Supabase project are renamed too (the GitHub organization is not); `rigshi.ge`
is connected (deployment.md "Progress").

Since D-42 the owner login and dashboard live on `rigshi.ge` itself (`www.` redirects there,
`app.` is gone, no landing page).

## Open items / known gaps

| Item                                                                                                         | Where                                                |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| Reminders on production: Vault secrets + `CRON_SECRET` not confirmed, and the IP lock blocks the cron call   | docs/deployment.md "Before launch"                   |
| Reminder sends are not retried and there are no delivery reports (at-most-once, D-26)                        | uBill report API, features/sms-ubill.md "Known gaps" |
| No Content-Security-Policy (D-37); no MFA recovery codes (D-34)                                              | after pilot                                          |
| Password change doesn't sign out other devices                                                               | `src/server/dashboard/password.ts`                   |
| `database.types.ts` generated but not wired into the Supabase clients                                        | `src/server/db/`                                     |
| **Production is IP-locked** (Vercel Firewall rule "Only owner IP"): delete the rule at launch                | docs/deployment.md "Before launch"                   |
| Fake barbershop team is on production shop `madmen` (added 2026-12-14): remove with `--remove` before launch | docs/local-dummy-data.md                             |
| Custom domains: Vercel token set (2026-12-15); first live domain test pending (D-50)                         | docs/deployment.md "Before launch"                   |
| Backups / PITR plan                                                                                          | before pilot                                         |

## Ideas and proposals (discussed, not decided)

Talked through with the user on 2026-12-14/15. Nothing here is built or agreed; ask the user
before starting any of it.

- **Specialist schedule link** (recommended option for "specialists see their calendar"; staff
  logins are out of scope for v1). The owner copies a private read-only link per specialist from
  the dashboard and sends it (e.g. WhatsApp). The page shows that specialist's own bookings for
  today and the next days (time, service, client name); no account, no editing, no other staff.
  The link carries a long random token (like `bookings.cancel_token`); the owner can regenerate
  it, which kills the old link. No SMS, no cost. Awaiting the user's go-ahead.
- **Gaps the user may want next** (from the review of what v1 lacks, 2026-12-15):
  1. moving a booking to another time (owner and/or customer); today it is cancel + book again;
  2. telling the owner about a new online booking (now only visible in the calendar);
  3. a client list in the dashboard (the `customers` table exists, no page);
  4. several services in one visit (each is booked separately now).
- **WhatsApp / Viber instead of SMS:** considered and postponed (paid per message, business
  verification, still needs SMS as fallback; D-48).
- **SMS in the customer's page language:** built and dropped by the user as too much for the
  gain (D-49). If it comes back: `bookings.locale` + a `create_booking` parameter + the locale in
  `claim_due_reminders`.
- Out of scope for v1 by the brief (don't build unasked): marketplace, payments, reviews,
  galleries, loyalty, native apps, staff logins, statistics, Russian, chat.
