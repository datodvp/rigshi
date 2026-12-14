"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { CalendarData } from "@/lib/dashboard-contract";
import { useDashboardFormat } from "../format";
import { EmptyState, PlusIcon } from "../ui";
import { AgendaList } from "./AgendaList";
import { BookingSheet } from "./BookingSheet";
import { DayStrip } from "./DayStrip";
import { DayTimeline } from "./DayTimeline";
import { WeekList } from "./WeekList";
import {
  CalendarLink,
  CalendarNavProvider,
  useCalendarNav,
  usePendingCalendarQuery,
} from "./calendar-nav";
import {
  calendarHref,
  dayFullness,
  minutesOnDate,
  shiftDate,
  visibleHours,
} from "./calendar-utils";
import { useSwipe } from "./useSwipe";

const chip =
  "flex min-h-9 shrink-0 items-center rounded-full border px-3 text-sm font-medium whitespace-nowrap aria-[current=true]:border-neutral-900 aria-[current=true]:bg-neutral-900 aria-[current=true]:text-white border-neutral-300 text-neutral-800 active:bg-neutral-100";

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

/** Staff toggle chip: solid when shown, dashed and grey when hidden. */
function staffChip(visible: boolean) {
  return `flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border pr-3 pl-1.5 text-sm font-medium whitespace-nowrap active:bg-neutral-100 ${
    visible
      ? "border-neutral-300 bg-white text-neutral-900"
      : "border-dashed border-neutral-300 text-neutral-400"
  }`;
}

function CheckMark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-5 items-center justify-center rounded-full ${on ? "bg-neutral-900 text-white" : "border border-neutral-300"}`}
    >
      {on && (
        <svg
          viewBox="0 0 24 24"
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

const iconButton =
  "flex size-11 shrink-0 items-center justify-center rounded-full border border-neutral-300 active:bg-neutral-100";

/**
 * Calendar page (client part): a compact top bar (date with picker, Today,
 * Day / List / Week), the week's day strip, staff chips, then the view. All
 * navigation is URL-based (?view&date&staff), so the server loader stays the
 * single source of data; only the booking sheet is local state. Phones: swipe the strip for weeks, the list (and the day
 * grid when its columns fit) for days. Navigation runs as a transition
 * (calendar-nav.tsx): while the next day loads the content dims, a thin bar
 * runs on top, and the tapped day / view is marked at once.
 */
export function CalendarView({ data }: { data: CalendarData }) {
  return (
    <CalendarNavProvider>
      <CalendarScreen data={data} />
    </CalendarNavProvider>
  );
}

function CalendarScreen({ data }: { data: CalendarData }) {
  const t = useTranslations("dashboard.calendar");
  const f = useDashboardFormat();
  const { go, pendingHref } = useCalendarNav();
  const pending = usePendingCalendarQuery();
  const dateInput = useRef<HTMLInputElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const { query, dates, today } = data;

  const bookings = data.bookings;
  const open = data.bookings.find((b) => b.id === openId) ?? null;
  const staffName = new Map(data.staff.map((s) => [s.id, s.name]));

  const label =
    query.view !== "week" ? f.localDate(query.date) : weekLabel(dates[0], dates[dates.length - 1]);
  // Phones: the day strip already shows the weekday, so "15 დეკ" is enough.
  const shortLabel =
    query.view !== "week"
      ? `${f.dayOfMonth(query.date)} ${f.monthShort(query.date)}`
      : weekLabel(dates[0], dates[dates.length - 1]);
  /** "14 – 20 დეკ", or "29 დეკ – 4 იან" across months. */
  function weekLabel(first: string, last: string) {
    const m1 = f.monthShort(first);
    const m2 = f.monthShort(last);
    return m1 === m2
      ? `${f.dayOfMonth(first)} – ${f.dayOfMonth(last)} ${m2}`
      : `${f.dayOfMonth(first)} ${m1} – ${f.dayOfMonth(last)} ${m2}`;
  }
  const newBookingHref = `/bookings/new?date=${query.view !== "week" ? query.date : today}${
    data.staff.length === 1 && data.staffOptions.length > 1 ? `&staff=${data.staff[0].id}` : ""
  }`;
  const dayHasBookings =
    query.view === "day" && bookings.some((b) => minutesOnDate(b.startAt, b.endAt, query.date));

  const swipeDay = useSwipe((direction) =>
    go(calendarHref(query, { date: shiftDate(query, direction) })),
  );
  const shownView = pending?.view ?? query.view;
  // Hidden staff, already as tapped while the new URL loads.
  const hidden = pending ? pending.hidden : (query.hidden ?? []);
  const visibleCount = data.staffOptions.filter((s) => !hidden.includes(s.id)).length;
  // Nobody works this day (shop closed or everybody off): say so instead of
  // leaving the owner to read an all-grey grid.
  const closed = query.view !== "week" && dayFullness(data.staff, bookings, query.date) === null;
  // Day grid columns fit a phone with up to 3 staff; then a sideways swipe
  // can change the day. With more, sideways is for scrolling the columns.
  const daySwipe = data.staff.length <= 3 ? swipeDay : {};

  return (
    <div className="flex flex-col gap-2">
      <h1 className="sr-only">{t("title")}</h1>
      <div
        aria-hidden
        className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden transition-opacity duration-200 ${pendingHref ? "opacity-100 delay-100" : "opacity-0"}`}
      >
        <div className="h-full w-1/3 animate-[calendar-progress_1s_ease-in-out_infinite] bg-neutral-900" />
      </div>

      {/* Top bar: date (opens a date picker), Today, view switch, new booking (md+) */}
      <div className="flex items-center gap-2">
        <CalendarLink
          href={calendarHref(query, { date: shiftDate(query, -1) })}
          aria-label={query.view === "week" ? t("prevWeek") : t("prevDay")}
          className={`${iconButton} hidden md:flex`}
        >
          <Chevron dir="left" />
        </CalendarLink>
        <div className="relative shrink-0 md:flex-none">
          <button
            type="button"
            onClick={() => dateInput.current?.showPicker?.()}
            className="flex min-h-11 max-w-full items-center gap-1 rounded-lg px-1 text-left text-base font-semibold active:bg-neutral-100 md:px-2 md:text-lg"
            aria-label={t("pickDate", { date: label })}
          >
            <span className="truncate md:hidden">{shortLabel}</span>
            <span className="hidden truncate md:inline">{label}</span>
            <svg
              viewBox="0 0 24 24"
              className="size-4 shrink-0 text-neutral-500"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              aria-hidden
            >
              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <input
            ref={dateInput}
            type="date"
            tabIndex={-1}
            aria-hidden
            value={query.date}
            onChange={(e) => {
              if (e.target.value) go(calendarHref(query, { date: e.target.value }));
            }}
            className="pointer-events-none absolute inset-0 opacity-0"
          />
        </div>
        <CalendarLink
          href={calendarHref(query, { date: shiftDate(query, 1) })}
          aria-label={query.view === "week" ? t("nextWeek") : t("nextDay")}
          className={`${iconButton} hidden md:flex`}
        >
          <Chevron dir="right" />
        </CalendarLink>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {!dates.includes(today) && (
            <CalendarLink
              href={calendarHref(query, { date: today })}
              aria-label={t("today")}
              className="flex size-9 items-center justify-center rounded-full border border-neutral-300 text-sm font-medium active:bg-neutral-100 md:size-auto md:min-h-9 md:px-3"
            >
              {/* Phones: a calendar icon with today's day number (room for the date label). */}
              <span aria-hidden className="relative flex md:hidden">
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                >
                  <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
                  <path d="M3.5 9.5h17M8 3v4M16 3v4" strokeLinecap="round" />
                </svg>
                <span className="absolute inset-x-0 bottom-[3px] text-center text-[9px] leading-none font-bold tabular-nums">
                  {f.dayOfMonth(today)}
                </span>
              </span>
              <span className="hidden md:inline">{t("today")}</span>
            </CalendarLink>
          )}
          <div
            role="group"
            aria-label={t("viewLabel")}
            className="flex rounded-full bg-neutral-100 p-0.5"
          >
            {(
              [
                ["day", "viewDay"],
                ["list", "viewList"],
                ["week", "viewWeek"],
              ] as const
            ).map(([v, key]) => (
              <CalendarLink
                key={v}
                href={calendarHref(query, { view: v })}
                aria-current={shownView === v}
                className="flex min-h-9 items-center rounded-full px-2.5 text-sm font-medium text-neutral-600 aria-[current=true]:bg-white aria-[current=true]:text-neutral-900 aria-[current=true]:shadow-sm md:px-3"
              >
                {t(key)}
              </CalendarLink>
            ))}
          </div>
          <Link
            href={newBookingHref}
            className="hidden min-h-11 items-center gap-1 rounded-full bg-neutral-900 px-4 text-sm font-semibold text-white active:bg-neutral-700 md:flex"
          >
            <PlusIcon />
            {t("newBooking")}
          </Link>
        </div>
      </div>

      <DayStrip data={data} />

      {/* Staff show/hide toggles (only with several staff) */}
      {data.staffOptions.length > 1 && (
        <nav
          aria-label={t("staffFilter")}
          className="-mx-4 [scrollbar-width:none] overflow-x-auto px-4 md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
        >
          <ul className="flex items-center gap-1.5">
            {data.staffOptions.length > 1 && (
              <>
                {data.staffOptions.map((s) => {
                  const visible = !hidden.includes(s.id);
                  const lastVisible = visible && visibleCount === 1;
                  const content = (
                    <>
                      <CheckMark on={visible} />
                      {s.name}
                    </>
                  );
                  return (
                    <li key={s.id}>
                      {lastVisible ? (
                        // At least one person stays shown.
                        <span aria-disabled className={staffChip(true)}>
                          {content}
                        </span>
                      ) : (
                        <CalendarLink
                          href={calendarHref(query, {
                            hidden: visible
                              ? [...hidden, s.id]
                              : hidden.filter((id) => id !== s.id),
                          })}
                          role="checkbox"
                          aria-checked={visible}
                          aria-label={t(visible ? "hideStaff" : "showStaff", { name: s.name })}
                          className={staffChip(visible)}
                        >
                          {content}
                        </CalendarLink>
                      )}
                    </li>
                  );
                })}
                {/* After the chips, so showing it never moves the chip just tapped. */}
                {hidden.length > 0 && (
                  <li>
                    <CalendarLink
                      href={calendarHref(query, { hidden: undefined })}
                      className={chip}
                    >
                      {t("showAllStaff")}
                    </CalendarLink>
                  </li>
                )}
              </>
            )}
          </ul>
        </nav>
      )}

      <div
        aria-busy={pendingHref ? true : undefined}
        className={`flex flex-col gap-2 transition-opacity ${pendingHref ? "opacity-50 delay-100 duration-200" : "duration-0"}`}
      >
        {closed && data.staff.length > 0 && (
          <p className="rounded-xl bg-neutral-100 px-3 py-2 text-sm text-neutral-700">
            {t("closedDay")}
          </p>
        )}
        {data.staff.length === 0 ? (
          <EmptyState>
            {t("noStaff")}{" "}
            <Link href="/staff/new" className="font-semibold underline underline-offset-2">
              {t("addStaff")}
            </Link>
          </EmptyState>
        ) : query.view === "day" ? (
          <>
            {!dayHasBookings && !closed && (
              <p className="text-xs text-neutral-600">
                {t("noBookingsDay")} {t("tapHint")}
              </p>
            )}
            <div {...daySwipe}>
              <DayTimeline
                key={query.date}
                date={query.date}
                today={today}
                staff={data.staff}
                bookings={bookings}
                range={visibleHours(data.staff, bookings, query.date)}
                onOpen={setOpenId}
                onEmptyTap={(staffId, time) =>
                  go(`/bookings/new?date=${query.date}&time=${time}&staff=${staffId}`)
                }
              />
            </div>
          </>
        ) : query.view === "list" ? (
          <div {...swipeDay} className="min-h-[50dvh]">
            <AgendaList
              date={query.date}
              staff={data.staff}
              bookings={bookings}
              showStaff={data.staff.length > 1}
              newBookingHref={newBookingHref}
              onOpen={setOpenId}
            />
          </div>
        ) : (
          <WeekList
            query={query}
            dates={dates}
            today={today}
            staff={data.staff}
            bookings={bookings}
            onOpen={setOpenId}
          />
        )}
      </div>

      {/* New booking: floating button on phones (above the tab bar) */}
      <Link
        href={newBookingHref}
        aria-label={t("newBooking")}
        className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex size-14 items-center justify-center rounded-full bg-neutral-900 text-white shadow-lg active:bg-neutral-700 md:hidden"
      >
        <PlusIcon className="size-7" />
      </Link>

      <BookingSheet
        booking={open}
        staffName={open ? (staffName.get(open.staffId) ?? "") : ""}
        onClose={() => setOpenId(null)}
      />
    </div>
  );
}
