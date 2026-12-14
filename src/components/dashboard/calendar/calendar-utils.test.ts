import { describe, expect, it } from "vitest";
import type { CalendarBooking, CalendarStaff } from "@/lib/dashboard-contract";
import { dayFullness } from "./calendar-utils";

const DATE = "2026-12-15";

function staff(id: string, hours: CalendarStaff["hours"]): CalendarStaff {
  return { id, name: id, photoUrl: null, active: true, hours, timeOff: [] };
}

function booking(
  staffId: string,
  startAt: string,
  endAt: string,
  status: CalendarBooking["status"] = "booked",
): CalendarBooking {
  return {
    id: `${staffId}-${startAt}`,
    staffId,
    serviceId: "s",
    serviceName: "Cut",
    customerName: null,
    customerPhone: null,
    startAt,
    endAt,
    priceGel: 30,
    status,
    source: "manual",
  };
}

// Tbilisi is UTC+4: 10:00 local = 06:00Z.
describe("dayFullness", () => {
  it("is null when nobody works that day (the calendar shows a day-off notice)", () => {
    expect(dayFullness([staff("a", [])], [], DATE)).toBeNull();
    expect(
      dayFullness([staff("a", [{ date: "2026-12-16", start: "10:00", end: "18:00" }])], [], DATE),
    ).toBeNull();
  });

  it("is booked minutes over working minutes, ignoring cancelled bookings", () => {
    const a = staff("a", [{ date: DATE, start: "10:00", end: "14:00" }]);
    const bookings = [
      booking("a", "2026-12-15T06:00:00Z", "2026-12-15T07:00:00Z"),
      booking("a", "2026-12-15T08:00:00Z", "2026-12-15T09:00:00Z", "cancelled"),
    ];
    expect(dayFullness([a], bookings, DATE)).toBe(0.25);
  });

  it("only counts bookings of the shown staff and caps at 1", () => {
    const a = staff("a", [{ date: DATE, start: "10:00", end: "11:00" }]);
    const bookings = [
      booking("a", "2026-12-15T06:00:00Z", "2026-12-15T08:00:00Z"),
      booking("b", "2026-12-15T06:00:00Z", "2026-12-15T07:00:00Z"),
    ];
    expect(dayFullness([a], bookings, DATE)).toBe(1);
  });
});
