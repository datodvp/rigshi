"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  localDateOf,
  localMinutesOf,
  minutesToTime,
  timeToMinutes,
} from "@/core/availability/time";
import type { CalendarBooking, CalendarStaff, LocalDate } from "@/lib/dashboard-contract";
import { useDashboardFormat } from "../format";
import { SHOP_TZ, STATUS_STYLES, minutesOnDate } from "./calendar-utils";
import { useNowMinute } from "./useNowMinute";

/** Pixels per minute of the timeline (72 px per hour: a 30-minute booking is 36 px, two lines). */
const PX = 1.2;
const HOUR_PX = 60 * PX;

/** Small round staff photo or initial for the column header. */
function StaffMark({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  return photoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photoUrl}
      alt=""
      width={24}
      height={24}
      className="size-6 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden
      className="hidden size-6 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-xs font-semibold text-neutral-700 sm:flex"
    >
      {name.charAt(0)}
    </span>
  );
}

/**
 * Day view: one column per staff member (up to three fit a phone screen;
 * more scroll sideways), a sticky time gutter and staff header. Grey =
 * outside working hours, hatched = time off. It opens scrolled to "now"
 * (today) or to the first booking. Tapping empty space marks a 15-minute
 * slot with a "+ time" chip; tapping the chip opens the manual booking form
 * there (two steps, so scrolling taps never start a booking by accident).
 */
export function DayTimeline({
  date,
  today,
  staff,
  bookings,
  range,
  onOpen,
  onEmptyTap,
}: {
  date: LocalDate;
  today: LocalDate;
  staff: CalendarStaff[];
  bookings: CalendarBooking[];
  range: { startMin: number; endMin: number };
  onOpen: (bookingId: string) => void;
  onEmptyTap: (staffId: string, time: string) => void;
}) {
  const t = useTranslations("dashboard.calendar");
  const f = useDashboardFormat();
  const nowMinute = useNowMinute();
  const scroller = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<{ staffId: string; min: number } | null>(null);

  const height = (range.endMin - range.startMin) * PX;
  const top = (min: number) => (min - range.startMin) * PX;
  const hours: number[] = [];
  for (let m = range.startMin; m < range.endMin; m += 60) hours.push(m);

  let nowTop: number | null = null;
  if (nowMinute !== null && date === today) {
    const now = new Date(nowMinute * 60_000);
    if (localDateOf(now, SHOP_TZ) === date) {
      const m = localMinutesOf(now, SHOP_TZ);
      if (m >= range.startMin && m <= range.endMin) nowTop = top(m);
    }
  }

  // Scroll to the interesting part once per day shown: now (today), else the
  // first booking, else the start of the grid. 30 minutes of context above.
  const firstBookingMin = bookings
    .map((b) => minutesOnDate(b.startAt, b.endAt, date)?.start)
    .filter((m): m is number => m !== undefined)
    .reduce((a, b) => Math.min(a, b), Infinity);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let target = Number.isFinite(firstBookingMin) ? firstBookingMin : range.startMin;
    if (date === today) {
      const now = new Date();
      if (localDateOf(now, SHOP_TZ) === date) target = localMinutesOf(now, SHOP_TZ);
    }
    el.scrollTop = Math.max(0, (target - 30 - range.startMin) * PX);
    // Only when the day changes, not on every booking update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const columnMin = staff.length === 1 ? "0" : staff.length <= 3 ? "5.5rem" : "7rem";

  return (
    <div
      ref={scroller}
      className="h-[calc(100dvh-17.5rem)] min-h-72 overflow-auto overscroll-none rounded-xl border border-neutral-200 md:h-[calc(100dvh-13rem)]"
    >
      <div
        className="grid"
        style={{
          gridTemplateColumns: `2.75rem repeat(${staff.length}, minmax(${columnMin}, 1fr))`,
        }}
      >
        {/* Header row */}
        <div className="sticky top-0 left-0 z-30 border-b border-neutral-200 bg-white" />
        {staff.map((s) => (
          <div
            key={s.id}
            className="sticky top-0 z-20 flex min-w-0 items-center justify-center gap-1.5 border-b border-l border-neutral-200 bg-white px-1.5 py-1.5"
          >
            <StaffMark name={s.name} photoUrl={s.photoUrl} />
            <span className="min-w-0 truncate text-sm font-semibold">
              {s.name}
              {!s.active && (
                <span className="font-normal text-neutral-500"> · {t("inactiveStaff")}</span>
              )}
            </span>
          </div>
        ))}

        {/* Time gutter */}
        <div className="sticky left-0 z-10 bg-white" style={{ height }}>
          {hours.map((m) => (
            <span
              key={m}
              className="absolute right-1 -translate-y-1/2 text-[11px] text-neutral-500 tabular-nums first:translate-y-0"
              style={{ top: top(m) }}
            >
              {minutesToTime(m)}
            </span>
          ))}
        </div>

        {/* Staff columns */}
        {staff.map((s) => {
          const working = s.hours.filter((h) => h.date === date);
          const off = s.timeOff
            .map((o) => ({ ...o, m: minutesOnDate(o.startAt, o.endAt, date) }))
            .filter((o) => o.m);
          const mine = bookings
            .filter((b) => b.staffId === s.id)
            // Cancelled first, so live bookings are drawn on top of them.
            .sort((a, b) => Number(b.status === "cancelled") - Number(a.status === "cancelled"));

          return (
            <div
              key={s.id}
              className="relative cursor-pointer border-l border-neutral-200 bg-neutral-100"
              style={{ height }}
              onClick={(e) => {
                const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
                const min = range.startMin + Math.floor(y / PX / 15) * 15;
                setGhost({ staffId: s.id, min: Math.min(Math.max(min, 0), 1425) });
              }}
            >
              {working.map((h) => {
                const start = Math.max(timeToMinutes(h.start), range.startMin);
                const end = Math.min(timeToMinutes(h.end), range.endMin);
                return (
                  <div
                    key={h.start}
                    className="absolute inset-x-0 bg-white"
                    style={{ top: top(start), height: (end - start) * PX }}
                  />
                );
              })}
              {off.map((o) => (
                <div
                  key={o.id}
                  className="absolute inset-x-0 overflow-hidden bg-[repeating-linear-gradient(135deg,#e5e5e5_0,#e5e5e5_6px,#f5f5f5_6px,#f5f5f5_12px)] px-2 py-1 text-xs text-neutral-600"
                  style={{
                    top: top(Math.max(o.m!.start, range.startMin)),
                    height:
                      (Math.min(o.m!.end, range.endMin) - Math.max(o.m!.start, range.startMin)) *
                      PX,
                  }}
                >
                  {t("timeOff")}
                  {o.reason ? ` · ${o.reason}` : ""}
                </div>
              ))}
              {/* Hour lines */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: `repeating-linear-gradient(to bottom, #e5e5e5 0, #e5e5e5 1px, transparent 1px, transparent ${HOUR_PX}px)`,
                }}
              />
              {nowTop !== null && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 z-[2] h-0.5 bg-red-500"
                  style={{ top: nowTop }}
                />
              )}
              {ghost?.staffId === s.id && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEmptyTap(s.id, minutesToTime(ghost.min));
                  }}
                  aria-label={t("addAt", { time: minutesToTime(ghost.min) })}
                  className="absolute inset-x-1 z-[3] flex items-center justify-center gap-1 rounded-md border-2 border-dashed border-neutral-900 bg-white/90 text-xs font-semibold text-neutral-900 tabular-nums shadow-sm"
                  style={{ top: top(ghost.min) + 1, height: 30 * PX - 2 }}
                >
                  + {minutesToTime(ghost.min)}
                </button>
              )}
              {mine.map((b) => {
                const m = minutesOnDate(b.startAt, b.endAt, date);
                if (!m) return null;
                const start = Math.max(m.start, range.startMin);
                const end = Math.min(m.end, range.endMin);
                const h = Math.max((end - start) * PX, 18);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(b.id);
                    }}
                    className={`absolute inset-x-0.5 overflow-hidden rounded-md border-l-4 px-1 py-0.5 text-left text-xs leading-4 shadow-sm ${STATUS_STYLES[b.status]} ${b.status === "cancelled" ? "z-0" : "z-[1]"}`}
                    style={{ top: top(start) + 1, height: h - 2 }}
                  >
                    {/* No start time on the block: its position on the grid shows it, and
                        the name gets the space. Screen readers still hear the time. */}
                    <span className="block truncate font-semibold">
                      <span className="sr-only">{f.instantTime(b.startAt)} </span>
                      {b.customerName || t("walkIn")}
                    </span>
                    {h >= 32 && <span className="block truncate opacity-80">{b.serviceName}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
