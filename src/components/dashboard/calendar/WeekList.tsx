"use client";

import { useTranslations } from "next-intl";
import type {
  CalendarBooking,
  CalendarQuery,
  CalendarStaff,
  LocalDate,
} from "@/lib/dashboard-contract";
import { useDashboardFormat } from "../format";
import { CalendarLink } from "./calendar-nav";
import {
  STATUS_STYLES,
  bookingsStartingOn,
  calendarHref,
  dayFullness,
  minutesOnDate,
} from "./calendar-utils";

/**
 * Week view: Monday–Sunday. Phones get one compact row per day (date, number
 * of bookings, a bar for how full the day is, the first start times); a row
 * opens that day's list. Wider screens get the full bookings per day in 2, 4
 * or 7 columns. With a staff filter it also shows that person's hours and
 * time off for each day.
 */
export function WeekList({
  query,
  dates,
  today,
  staff,
  bookings,
  onOpen,
}: {
  query: CalendarQuery;
  dates: LocalDate[];
  today: LocalDate;
  staff: CalendarStaff[];
  bookings: CalendarBooking[];
  onOpen: (bookingId: string) => void;
}) {
  const t = useTranslations("dashboard.calendar");
  const f = useDashboardFormat();
  const staffName = new Map(staff.map((s) => [s.id, s.name]));
  // Only one person shown: their hours, day off and time off per day.
  const filtered = staff.length === 1 ? staff[0] : undefined;

  return (
    <>
      <ol className="flex flex-col gap-1.5 md:hidden">
        {dates.map((date) => {
          const day = bookingsStartingOn(bookings, date).filter((b) => b.status !== "cancelled");
          const fullness = dayFullness(staff, bookings, date);
          const isToday = date === today;
          const closed = fullness === null;
          return (
            <li key={date}>
              <CalendarLink
                href={calendarHref(query, { view: "list", date })}
                className={`flex min-h-16 items-center gap-3 rounded-xl border px-3 py-2 active:bg-neutral-100 ${isToday ? "border-neutral-900" : "border-neutral-200"}`}
              >
                <span className="flex w-10 shrink-0 flex-col items-center">
                  <span className={`text-[11px] ${isToday ? "font-semibold" : "text-neutral-500"}`}>
                    {f.weekdayShort(date)}
                  </span>
                  <span className="text-lg leading-6 font-semibold tabular-nums">
                    {f.dayOfMonth(date)}
                  </span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex items-baseline justify-between gap-2 text-sm">
                    <span className={day.length ? "font-medium" : "text-neutral-500"}>
                      {closed && day.length === 0
                        ? t("dayOff")
                        : t("bookingCount", { count: day.length })}
                    </span>
                    {day.length > 0 && (
                      <span className="truncate text-xs text-neutral-500 tabular-nums">
                        {day
                          .slice(0, 3)
                          .map((b) => f.instantTime(b.startAt))
                          .join(" · ")}
                        {day.length > 3 ? " …" : ""}
                      </span>
                    )}
                  </span>
                  {!closed && (
                    <span
                      role="img"
                      aria-label={t("busy", { percent: Math.round(fullness * 100) })}
                      className="block h-1.5 overflow-hidden rounded-full bg-neutral-100"
                    >
                      <span
                        className="block h-full rounded-full bg-sky-600"
                        style={{ width: `${Math.round(fullness * 100)}%` }}
                      />
                    </span>
                  )}
                </span>
              </CalendarLink>
            </li>
          );
        })}
      </ol>
      <ol className="hidden gap-3 md:grid md:grid-cols-2 md:items-start xl:grid-cols-4 2xl:grid-cols-7 2xl:gap-2">
        {dates.map((date) => {
          const day = bookingsStartingOn(bookings, date);
          const hours = filtered?.hours.filter((h) => h.date === date) ?? [];
          const off =
            filtered?.timeOff.filter((o) => minutesOnDate(o.startAt, o.endAt, date)) ?? [];
          const isToday = date === today;
          return (
            <li
              key={date}
              className={`flex min-w-0 flex-col gap-2 rounded-xl border p-2 ${isToday ? "border-neutral-900" : "border-neutral-200"}`}
            >
              <CalendarLink
                href={calendarHref(query, { view: "day", date })}
                className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 active:bg-neutral-100"
              >
                <span className="font-semibold">{f.localDate(date)}</span>
                {isToday ? (
                  <span className="rounded-full bg-neutral-900 px-2 py-0.5 text-xs font-medium text-white">
                    {t("today")}
                  </span>
                ) : (
                  <span className="text-sm text-neutral-500">
                    {t("bookingCount", { count: day.length })}
                  </span>
                )}
              </CalendarLink>
              {filtered && (
                <p className="px-2 text-xs text-neutral-600">
                  {hours.length
                    ? hours.map((h) => f.timeRange(h.start, h.end)).join(", ")
                    : t("dayOff")}
                  {off.length > 0 && ` · ${t("timeOff")}`}
                </p>
              )}
              {day.length === 0 ? (
                <p className="px-2 pb-1 text-sm text-neutral-500">{t("noBookingsShort")}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {day.map((b) => (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(b.id)}
                        className={`flex min-h-11 w-full flex-col justify-center rounded-md border-l-4 px-2 py-1 text-left text-sm ${STATUS_STYLES[b.status]}`}
                      >
                        <span className="flex w-full gap-2">
                          <span className="shrink-0 font-semibold tabular-nums">
                            {f.instantTime(b.startAt)}
                          </span>
                          <span className="min-w-0 truncate">{b.serviceName}</span>
                        </span>
                        <span className="block w-full truncate text-xs">
                          {b.customerName || t("walkIn")}
                          {staff.length > 1 && ` · ${staffName.get(b.staffId) ?? ""}`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
