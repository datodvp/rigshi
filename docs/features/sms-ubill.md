# SMS through uBill

**Status:** done in code, not yet live (needs the uBill account, sender name and key) · **Milestone:** 7 · **Last updated:** 2026-12-14

## Specification

- Every SMS the app sends (customer login codes and booking reminders) goes through one provider,
  chosen by `SMS_PROVIDER`: `console` (only logs) or `ubill` (real SMS through
  [uBill](https://ubill.ge), a Georgian SMS service).
- `ubill` needs two more variables, both server-only:
  - `UBILL_API_KEY`: the company API key from the uBill account (company settings → API). Secret.
  - `UBILL_BRAND_ID`: the numeric id of the approved sender name (the name the customer sees
    instead of a number, e.g. "Rigshi"). Ids, not names, are what the API takes.
- One HTTP request per SMS. The text is sent as is. Every SMS is English GSM-7 with names transliterated
  (D-49): `Madmen: your code is 1234` (`otpSmsText`) and
  `Madmen: reminder - 16 Dec 15:30, tmis shechra` (`reminderSmsText`, no link). Each is one SMS.
- Login codes are sent with `otp: true`, so uBill applies its own per-number protection on top of
  ours (`otpSendRules`).
- Failure handling is the callers', unchanged: a failed login code returns `sms_failed` to the
  booking page ("couldn't send the code, try again"); a failed reminder is logged and not
  retried (D-26).

**Cost:** uBill charges from a prepaid balance: 0.01 ₾ per SMS at small volume, no minimum, no
monthly fee, bought SMS never expire (price page checked 2026-12-14; 50,000+ packs are cheaper).
At pilot volume that is roughly 1 ₾ per 100 messages.

## Context

The brief needs real SMS for login codes and one reminder per booking, at minimal cost. Until now
only `console` existed and production ran with `SMS_PROVIDER=console` (D-41), so nothing was sent.
The user compared Georgian providers and picked uBill (D-48): cheapest found (0.01 ₾ vs 0.03 ₾ at
smsoffice with a 150 ₾ minimum pack), pay as you go, JSON API, own sender name. WhatsApp / Viber
were considered and postponed: both paid, more setup (Meta business verification, partner
contract) and still need SMS as a fallback.

## Technical details

- **Files:**
  - `src/server/sms/ubill.ts`: `UbillSmsProvider` (`send(to, text, { otp })`), `UBILL_SEND_URL`.
  - `src/server/sms/types.ts`: `SmsProvider.send(to, text, options?)`, `SmsSendOptions { otp? }`.
  - `src/server/sms/index.ts`: `SMS_PROVIDERS = ["console", "ubill"]`; `createSmsProvider(name,
nodeEnv, { ubillApiKey, ubillBrandId })`; `getSmsProvider()` reads the env once and caches.
  - `src/server/env.ts`: `SMS_PROVIDER` enum, `UBILL_API_KEY` (trimmed, blank = unset),
    `UBILL_BRAND_ID` (positive int, garbage = unset; never fails the schema), and
    `PRODUCTION_SMS_PROVIDERS = ["ubill"]` (no ALERT log line for it).
  - `src/server/otp.ts`: passes `{ otp: true }`.
  - `.env.example`: the three variables.
- **Request** (uBill docs: https://ubill.ge/api-docs): `POST https://api.ubill.dev/v1/sms/send`,
  headers `key: <UBILL_API_KEY>`, `Content-Type: application/json`, body
  `{ "brandID": <id>, "numbers": ["995555123456"], "text": "…", "stopList": false, "otp": true? }`.
  Numbers are E.164 without `+`. `stopList: false` because these are service messages, not
  marketing, so uBill's opt-out list must not drop them. 10 s timeout (`AbortSignal.timeout`).
- **Success:** HTTP 2xx and `statusID` 0 with an `smsID`. That means accepted and queued, not
  delivered to the phone (delivery reports are not used yet).
- **Errors:** everything else throws `ubill: send failed (HTTP <n>, statusID <id> <name>)`, or
  `ubill: network error` / `ubill: timeout` / `ubill: invalid recipient number`. Names: 10
  `brand_not_found`, 20 `numbers_not_found`, 30 `empty_text`, 40 `not_enough_sms` (balance empty),
  47 `otp_limit`, 50 `no_valid_numbers`, 60 `bad_send_time`, 90 `json_error`, 99 `general_error`.
  Messages never contain the key, the number or the text (they end up in logs).
- **Missing configuration:** `SMS_PROVIDER=ubill` without key or brand id throws
  `SMS_PROVIDER=ubill needs UBILL_API_KEY and UBILL_BRAND_ID` on the first send (the site itself
  keeps working; login codes return `sms_failed`, reminders log the error).

## Tests and verification

- `src/server/sms/ubill.test.ts`: request shape (URL, method, key header, body without `+`),
  `otp: true`, status 40 / 47 / 99 / non-JSON / missing `smsID` all throw with the right name, no
  secret or number in messages, network error and timeout, malformed number refused before any
  request.
- `src/server/sms/index.test.ts`: `ubill` builds `UbillSmsProvider` with no ALERT in production;
  missing key or brand id throws.
- Not yet verified against the real API: needs the account. Before the pilot, send one login code
  and one reminder to a real phone (deployment.md section 4).

## Setup (the owner of the uBill account)

1. Register at ubill.ge and top up the balance (10–20 ₾ is plenty to start).
2. Add the sender name (2–11 Latin characters, e.g. `Rigshi`) with a short description of use;
   wait until uBill approves it, then note its numeric id (brand id).
3. Copy the API key from company settings → API.
4. In Vercel (project `rigshi` → Settings → Environment Variables, Production): `SMS_PROVIDER=ubill`,
   `UBILL_API_KEY=<key>`, `UBILL_BRAND_ID=<id>`; redeploy. Locally the same three lines can go in
   `.env.local` to test with your own phone (real SMS, real cost).

## Known gaps / follow-ups

- No delivery reports (`GET /v1/sms/report/{smsID}` or the delivery callback): we only know uBill
  accepted a message.
- No balance alert: when the balance runs out every send fails with `not_enough_sms` (logged). Check
  the balance in the uBill account; an automatic check (`GET /v1/sms/balance`) could be added.
- The API docs' examples are partly inconsistent (numbers as JSON numbers vs strings); we send
  strings as the prose says. Confirm with the first real send.
