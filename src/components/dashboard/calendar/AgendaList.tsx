"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { CalendarBooking, CalendarStaff, LocalDate } from "@/lib/dashboard-contract";
import { useDashboardFormat } from "../format";
import { EmptyState, PlusIcon } from "../ui";
import {
  SHOP_TZ,
  STATUS_BADGE,
  STATUS_STYLES,
  bookingsStartingOn,
  minutesOnDate,
} from "./calendar-utils";
import { useNowMinute } from "./useNowMinute";
import { localDateOf } from "@/core/availability/time";

/**
 * List view of one day: every booking in time order as a readable row (time,
 * customer, service, staff, price), plus each staff member's time off. The
 * quickest way to see "who comes next" on a phone. On today a red line marks
 * now: bookings that already ended are faded above it.
 */
export function AgendaList({
  date,
  staff,
  bookings,
  showStaff,
  newBookingHref,
  onOpen,
}: {
  date: LocalDate;
  staff: CalendarStaff[];
  bookings: CalendarBooking[];
  showStaff: boolean;
  newBookingHref: string;
  onOpen: (bookingId: string) => void;
}) {
  const t = useTranslations("dashboard.calendar");
  const ts = useTranslations("dashboard.status");
  const f = useDashboardFormat();
  const staffName = new Map(staff.map((s) => [s.id, s.name]));
  const day = bookingsStartingOn(bookings, date);
  const nowMinute = useNowMinute();
  const now = nowMinute === null ? null : nowMinute * 60_000;
  const isToday = now !== null && day.length > 0 && isSameShopDay(now, date);
  // The line goes before the first booking that has not started yet.
  const nowIndex = now !== null && isToday ? day.findIndex((b) => Date.parse(b.startAt) > now) : -1;
  const off = staff.flatMap((s) =>
    s.timeOff
      .filter((o) => minutesOnDate(o.startAt, o.endAt, date))
      .map((o) => ({ ...o, staffName: s.name })),
  );

  return (
    <div className="flex flex-col gap-2">
      {off.map((o) => (
        <p
          key={o.id}
          className="rounded-xl bg-[repeating-linear-gradient(135deg,#ededed_0,#ededed_6px,#f7f7f7_6px,#f7f7f7_12px)] px-3 py-2 text-sm text-neutral-700"
        >
          {t("timeOff")} · {o.staffName} · {f.instantTime(o.startAt)}–{f.instantTime(o.endAt)}
          {o.reason ? ` · ${o.reason}` : ""}
        </p>
      ))}
      {day.length === 0 ? (
        <EmptyState>
          <span className="block">{t("noBookingsDay")}</span>
          <Link
            href={newBookingHref}
            className="mt-3 inline-flex min-h-11 items-center gap-1 rounded-full bg-neutral-900 px-4 text-sm font-semibold text-white active:bg-neutral-700"
          >
            <PlusIcon />
            {t("newBooking")}
          </Link>
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {day.map((b, i) => (
            <li key={b.id}>
              {isToday && i === (nowIndex === -1 ? day.length : nowIndex) && (
                <NowLine label={t("now")} />
              )}
              <button
                type="button"
                onClick={() => onOpen(b.id)}
                className={`flex w-full items-stretch gap-3 rounded-xl border-l-4 px-3 py-2.5 text-left shadow-sm active:brightness-95 ${STATUS_STYLES[b.status]} ${now !== null && isToday && Date.parse(b.endAt) <= now ? "opacity-55" : ""}`}
              >
                <span className="flex w-12 shrink-0 flex-col tabular-nums">
                  <span className="text-base font-semibold">{f.instantTime(b.startAt)}</span>
                  <span className="text-xs opacity-70">{f.instantTime(b.endAt)}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base font-semibold">
                    {b.customerName || t("walkIn")}
                  </span>
                  <span className="truncate text-sm opacity-80">
                    {b.serviceName}
                    {showStaff && ` · ${staffName.get(b.staffId) ?? ""}`}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end justify-between gap-1">
                  <span className="text-sm font-medium tabular-nums">{f.price(b.priceGel)}</span>
                  {b.status !== "booked" && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium no-underline ${STATUS_BADGE[b.status]}`}
                    >
                      {ts(b.status)}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
          {isToday && nowIndex === -1 && (
            <li>
              <NowLine label={t("now")} />
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function isSameShopDay(instantMs: number, date: LocalDate) {
  return localDateOf(new Date(instantMs), SHOP_TZ) === date;
}

function NowLine({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 py-1" role="separator" aria-label={label}>
      <span className="text-xs font-semibold text-red-600">{label}</span>
      <span className="h-0.5 flex-1 rounded bg-red-500" />
    </div>
  );
}
