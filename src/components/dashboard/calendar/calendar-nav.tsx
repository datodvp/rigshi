"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";

/**
 * Calendar navigation as a React transition. Every day/week/view change is a
 * server round trip (the page reads the URL), and the dashboard route has no
 * per-day prefetch, so without this the old screen just sits there for
 * 0.2–1 s. Inside the provider, `go(href)` and `CalendarLink` run
 * `router.push` in `startTransition`; `pendingHref` is the target while it
 * loads, so the UI can dim the content and mark the tapped day at once.
 */
const CalendarNavContext = createContext<{
  go: (href: string) => void;
  pendingHref: string | null;
}>({ go: () => {}, pendingHref: null });

export function CalendarNavProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const go = useCallback(
    (href: string) => {
      setTarget(href);
      startTransition(() => router.push(href));
    },
    [router],
  );
  const value = useMemo(
    () => ({ go, pendingHref: isPending ? target : null }),
    [go, isPending, target],
  );
  return <CalendarNavContext value={value}>{children}</CalendarNavContext>;
}

export function useCalendarNav() {
  return useContext(CalendarNavContext);
}

/**
 * The `?date`, `?view` and `?hide` the calendar is heading to while a
 * navigation is pending, else null (also when leaving the calendar, e.g. for
 * the booking form).
 */
export function usePendingCalendarQuery(): {
  date: string | null;
  view: string | null;
  hidden: string[];
} | null {
  const { pendingHref } = useCalendarNav();
  if (!pendingHref?.startsWith("/calendar?")) return null;
  const params = new URL(pendingHref, "http://x").searchParams;
  const hide = params.get("hide");
  return {
    date: params.get("date"),
    view: params.get("view"),
    hidden: hide ? hide.split(",") : [],
  };
}

/**
 * `next/link` that navigates through the calendar transition. Modified clicks
 * (new tab, etc.) keep the browser's default.
 */
export function CalendarLink({
  href,
  onClick,
  ...props
}: ComponentProps<typeof Link> & { href: string }) {
  const { go } = useCalendarNav();
  return (
    <Link
      href={href}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey
        ) {
          return;
        }
        e.preventDefault();
        go(href);
      }}
    />
  );
}
