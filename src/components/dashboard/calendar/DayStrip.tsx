"use client";

import { useTranslations } from "next-intl";
import { addDays } from "@/core/availability/time";
import type { CalendarData } from "@/lib/dashboard-contract";
import { useDashboardFormat } from "../format";
import { CalendarLink, useCalendarNav, usePendingCalendarQuery } from "./calendar-nav";
import { calendarHref } from "./calendar-utils";
import { useSwipe } from "./useSwipe";

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden
    >
      <path
        d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Monday–Sunday strip: weekday, day number and a dot per booked day (up to
 * three dots for busy days). Tapping a day selects it (week view switches to
 * the day view); the arrows and a horizontal swipe move a whole week, keeping
 * the weekday.
 */
export function DayStrip({ data }: { data: CalendarData }) {
  const t = useTranslations("dashboard.calendar");
  const f = useDashboardFormat();
  const { go } = useCalendarNav();
  // While a tapped day loads, mark it selected already.
  const pending = usePendingCalendarQuery();
  const { query, week, today } = data;
  const isWeek = query.view === "week";
  const weekHref = (direction: -1 | 1) =>
    calendarHref(query, { date: addDays(query.date, direction * 7) });
  const swipe = useSwipe((direction) => go(weekHref(direction)));

  return (
    <nav aria-label={t("weekStrip")} className="flex items-stretch gap-1" {...swipe}>
      <CalendarLink
        href={weekHref(-1)}
        aria-label={t("prevWeek")}
        className="flex w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 active:bg-neutral-100"
      >
        <Chevron dir="left" />
      </CalendarLink>
      <ol className="grid min-w-0 flex-1 grid-cols-7 gap-0.5">
        {week.map(({ date, count }) => {
          const selectedDate = pending?.view !== "week" ? (pending?.date ?? query.date) : null;
          const selected = (pending ? pending.view !== "week" : !isWeek) && date === selectedDate;
          const isToday = date === today;
          const dots = Math.min(3, Math.ceil(count / 3));
          return (
            <li key={date}>
              <CalendarLink
                href={calendarHref(query, { date, view: isWeek ? "day" : query.view })}
                aria-current={selected ? "date" : undefined}
                aria-label={`${f.localDate(date)}${isToday ? ` · ${t("today")}` : ""} · ${t("bookingCount", { count })}`}
                className="group flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl active:bg-neutral-100"
              >
                <span
                  className={`text-[11px] leading-none ${isToday ? "font-semibold text-neutral-900" : "text-neutral-500"}`}
                >
                  {f.weekdayShort(date)}
                </span>
                <span
                  className={`flex size-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                    selected
                      ? "bg-neutral-900 text-white"
                      : isToday
                        ? "text-neutral-900 ring-2 ring-neutral-900 ring-inset"
                        : "text-neutral-800"
                  }`}
                >
                  {f.dayOfMonth(date)}
                </span>
                <span aria-hidden className="flex h-1.5 items-center gap-0.5">
                  {Array.from({ length: dots }, (_, i) => (
                    <span key={i} className="size-1 rounded-full bg-sky-600" />
                  ))}
                </span>
              </CalendarLink>
            </li>
          );
        })}
      </ol>
      <CalendarLink
        href={weekHref(1)}
        aria-label={t("nextWeek")}
        className="flex w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 active:bg-neutral-100"
      >
        <Chevron dir="right" />
      </CalendarLink>
    </nav>
  );
}
