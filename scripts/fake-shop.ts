/**
 * Fills ONE existing shop with a realistic fake barbershop team: 10
 * specialists, a barber service menu, who does what, weekly working hours,
 * some time off and walk-in bookings for the next two weeks. Meant for a
 * temporary demo, also on production; `--remove` takes exactly that data out
 * again.
 *
 *   npm run fake-shop -- --shop <slug>                     # local (.env.local)
 *   npm run fake-shop -- --shop <slug> --env .env.vercel-production --yes
 *   npm run fake-shop -- --shop <slug> --remove [--env … --yes]
 *   options: --no-bookings
 *
 * Create the shop and its owner first, the normal way (admin panel). The
 * script never touches the shop row, its owner, or staff/services it did not
 * create: its own rows have ids derived from "fake:<shop id>:…", so a re-run
 * replaces them and --remove deletes only them (plus every booking on them).
 *
 * Bookings go through public.create_booking() (the only allowed write path),
 * as manual walk-ins with a name and NO phone number: no reminder SMS can ever
 * reach a real person. Ones that already ended are marked done / no-show.
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in the env file.
 * Against anything but localhost it refuses to run without --yes.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { addDays, localDateOf, weekdayOf } from "../src/core/availability/time";

const TZ = "Asia/Tbilisi";

// --- Arguments and environment ---------------------------------------------------

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const slug = option("shop");
const envFile = option("env") ?? ".env.local";
if (!slug) {
  console.error(
    "Usage: npm run fake-shop -- --shop <slug> [--env <file>] [--remove] [--no-bookings] [--yes]",
  );
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .filter((line) => /^[A-Z0-9_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).trim()]),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error(`${envFile} needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.`);
  process.exit(1);
}
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url);

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

// --- Fake data ---------------------------------------------------------------------

// Not the seed demo team's names (გიორგი, ლუკა, ნიკა), so a shop never shows two of one name.
const STAFF = [
  "დავით",
  "ლევანი",
  "ირაკლი",
  "საბა",
  "ზურა",
  "ბექა",
  "თორნიკე",
  "ალექსანდრე",
  "გიგა",
  "ოთარი",
];

// name, price ₾, minutes
const SERVICES: [string, number, number][] = [
  ["თმის შეჭრა", 30, 30],
  ["წვერის კორექცია", 20, 20],
  ["თმა + წვერი", 45, 50],
  ["ბავშვის თმის შეჭრა", 25, 30],
  ["თავის გაპარსვა", 25, 25],
  ["ცხელი პირსახოცით გაპარსვა", 35, 40],
  ["თმის შეღებვა", 60, 60],
  ["წარბების კორექცია", 15, 15],
];

// Weekly patterns (weekday 0 = Sunday), rotated over the staff.
const PATTERNS: { days: number[]; ranges: [string, string][] }[] = [
  { days: [1, 2, 3, 4, 5, 6], ranges: [["10:00", "19:00"]] },
  { days: [0, 2, 3, 4, 5, 6], ranges: [["11:00", "20:00"]] },
  {
    days: [1, 2, 3, 4, 5],
    ranges: [
      ["09:00", "14:00"],
      ["15:00", "19:00"],
    ],
  },
  { days: [0, 3, 4, 5, 6], ranges: [["12:00", "21:00"]] },
  {
    days: [1, 2, 4, 5, 6],
    ranges: [
      ["10:00", "15:00"],
      ["16:00", "20:00"],
    ],
  },
];

const CLIENTS = [
  "დავით ბ.",
  "გიორგი მ.",
  "ლევან კ.",
  "ნიკოლოზ ჯ.",
  "ირაკლი წ.",
  "ზურაბ ლ.",
  "ალექსანდრე ნ.",
  "ლაშა ხ.",
  "ბექა დ.",
  "თემური ა.",
  "გია ქ.",
  "ვახტანგ ჩ.",
  "სანდრო გ.",
  "ოთარ ფ.",
  "მიშა ტ.",
  "ტატო რ.",
];

/** Stable id from a name, shaped as a valid v4 UUID (the app validates ids with z.uuid()). */
function fakeId(name: string): string {
  const h = createHash("md5").update(name).digest("hex");
  const v = `${h.slice(0, 12)}4${h.slice(13, 16)}8${h.slice(17, 32)}`;
  return `${v.slice(0, 8)}-${v.slice(8, 12)}-${v.slice(12, 16)}-${v.slice(16, 20)}-${v.slice(20)}`;
}

/** Small seeded PRNG, so a re-run on the same day gives the same data. */
function prng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** Tbilisi is UTC+4 all year (no DST). */
const instant = (date: string, min: number) =>
  new Date(
    `${date}T${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}:00+04:00`,
  );

function check<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

// --- Main ----------------------------------------------------------------------------

async function main() {
  const shops = check(
    await db.from("shops").select("id, name, slug, status").eq("slug", slug!),
    "read shop",
  );
  const shop = shops?.[0];
  if (!shop)
    throw new Error(`No shop with slug "${slug}" at ${url}. Create it in the admin panel first.`);

  const action = flag("remove") ? "REMOVE the fake team from" : "fill";
  console.log(
    `Target: ${new URL(url!).host}  shop: ${shop.name} (${shop.slug})  action: ${action}`,
  );
  if (!isLocal && !flag("yes")) {
    console.error("This is not a local database. Re-run with --yes to go ahead.");
    process.exit(1);
  }

  const staffIds = STAFF.map((_, i) => fakeId(`fake:${shop.id}:staff:${i}`));
  const serviceIds = SERVICES.map((_, i) => fakeId(`fake:${shop.id}:service:${i}`));

  // 1. Remove an earlier run: bookings on fake staff/services, then staff
  //    (cascades hours, time off, staff_services), then services.
  check(
    await db.from("bookings").delete().eq("shop_id", shop.id).in("staff_id", staffIds),
    "delete bookings",
  );
  check(
    await db.from("bookings").delete().eq("shop_id", shop.id).in("service_id", serviceIds),
    "delete bookings",
  );
  check(await db.from("staff").delete().eq("shop_id", shop.id).in("id", staffIds), "delete staff");
  check(
    await db.from("services").delete().eq("shop_id", shop.id).in("id", serviceIds),
    "delete services",
  );
  if (flag("remove")) {
    console.log("Removed the fake team, its services and their bookings.");
    return;
  }

  // 2. Services and staff after the shop's own (sort order).
  const maxOrder = async (table: "staff" | "services") => {
    const rows = check(
      await db
        .from(table)
        .select("sort_order")
        .eq("shop_id", shop.id)
        .order("sort_order", { ascending: false })
        .limit(1),
      `read ${table}`,
    );
    return rows?.[0]?.sort_order ?? 0;
  };
  const serviceBase = await maxOrder("services");
  const staffBase = await maxOrder("staff");

  check(
    await db.from("services").insert(
      SERVICES.map(([name, price, duration], i) => ({
        id: serviceIds[i],
        shop_id: shop.id,
        name,
        price_gel: price,
        duration_min: duration,
        sort_order: serviceBase + i + 1,
      })),
    ),
    "insert services",
  );
  check(
    await db.from("staff").insert(
      STAFF.map((name, i) => ({
        id: staffIds[i],
        shop_id: shop.id,
        name,
        sort_order: staffBase + i + 1,
      })),
    ),
    "insert staff",
  );

  const random = prng(42);
  const offers = new Map<string, number[]>(); // staff id → service indexes
  const links: { shop_id: string; staff_id: string; service_id: string }[] = [];
  const hours: {
    shop_id: string;
    staff_id: string;
    weekday: number;
    start_time: string;
    end_time: string;
  }[] = [];
  staffIds.forEach((staffId, i) => {
    // Haircut for everyone; each other service with 70 %; kids only for some.
    const mine = SERVICES.map((_, k) => k).filter((k) => k === 0 || random() < 0.7);
    offers.set(staffId, mine);
    for (const k of mine)
      links.push({ shop_id: shop.id, staff_id: staffId, service_id: serviceIds[k] });
    const pattern = PATTERNS[i % PATTERNS.length];
    for (const day of pattern.days) {
      for (const [start, end] of pattern.ranges) {
        hours.push({
          shop_id: shop.id,
          staff_id: staffId,
          weekday: day,
          start_time: start,
          end_time: end,
        });
      }
    }
  });
  check(await db.from("staff_services").insert(links), "insert staff_services");
  check(await db.from("working_hours").insert(hours), "insert working_hours");

  // 3. Time off: a vacation next week for one, an afternoon off for another.
  const today = localDateOf(new Date(), TZ);
  const timeOff = [
    {
      staff_id: staffIds[3],
      start_at: instant(addDays(today, 7), 0),
      end_at: instant(addDays(today, 12), 0),
      reason: "შვებულება",
    },
    {
      staff_id: staffIds[6],
      start_at: instant(addDays(today, 2), 14 * 60),
      end_at: instant(addDays(today, 3), 0),
      reason: "ექიმთან ვიზიტი",
    },
  ];
  check(
    await db.from("time_off").insert(timeOff.map((t) => ({ ...t, shop_id: shop.id }))),
    "insert time_off",
  );
  const isOff = (staffId: string, start: Date, end: Date) =>
    timeOff.some((t) => t.staff_id === staffId && t.start_at < end && t.end_at > start);

  console.log(
    `Added ${SERVICES.length} services, ${STAFF.length} specialists, ${hours.length} working-hour ranges, ${timeOff.length} time-off entries.`,
  );
  if (flag("no-bookings")) return;

  // 4. Walk-in bookings from yesterday to +13 days, one staff member at a time
  //    (create_booking locks per staff), staff in parallel.
  const now = Date.now();
  const earliest = now - 23 * 3_600_000; // create_booking: manual ≥ now − 1 day
  let created = 0;
  let skipped = 0;
  const finished: string[] = [];

  await Promise.all(
    staffIds.map(async (staffId, i) => {
      const rnd = prng(1000 + i);
      const pattern = PATTERNS[i % PATTERNS.length];
      const mine = offers.get(staffId)!;
      for (let d = -1; d <= 13; d++) {
        const date = addDays(today, d);
        if (!pattern.days.includes(weekdayOf(date))) continue;
        // Busier now than in two weeks; Fridays and Saturdays busier.
        let fill = d <= 2 ? 0.6 : Math.max(0.15, 0.6 - d * 0.035);
        if ([5, 6].includes(weekdayOf(date))) fill = Math.min(0.8, fill + 0.15);
        for (const [startTime, endTime] of pattern.ranges) {
          let t = minutes(startTime);
          const end = minutes(endTime);
          while (t < end) {
            if (rnd() >= fill) {
              t += rnd() < 0.5 ? 15 : 30;
              continue;
            }
            const k = mine[Math.floor(rnd() * mine.length)];
            const duration = SERVICES[k][2];
            if (t + duration > end) break;
            const start = instant(date, t);
            const stop = instant(date, t + duration);
            if (start.getTime() < earliest || isOff(staffId, start, stop)) {
              t += 30;
              continue;
            }
            const { data, error } = await db.rpc("create_booking", {
              p_shop_id: shop.id,
              p_staff_id: staffId,
              p_service_id: serviceIds[k],
              p_start_at: start.toISOString(),
              p_source: "manual",
              p_customer_id: null,
              p_customer_name: CLIENTS[Math.floor(rnd() * CLIENTS.length)],
              p_customer_phone: null,
            });
            if (error) {
              skipped++;
            } else {
              created++;
              if (stop.getTime() <= now) finished.push((data as { id: string }).id);
            }
            t += duration;
          }
        }
      }
    }),
  );

  // Bookings that already ended: mostly done, a few no-shows.
  const noShows = finished.filter((_, i) => i % 12 === 5);
  const done = finished.filter((id) => !noShows.includes(id));
  if (done.length)
    check(await db.from("bookings").update({ status: "done" }).in("id", done), "mark done");
  if (noShows.length)
    check(
      await db.from("bookings").update({ status: "no_show" }).in("id", noShows),
      "mark no-show",
    );

  console.log(
    `Added ${created} walk-in bookings (${done.length} done, ${noShows.length} no-show); ${skipped} slots skipped.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
