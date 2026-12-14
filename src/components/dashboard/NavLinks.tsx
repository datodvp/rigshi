"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

export type NavItem = {
  href: string;
  key: "calendar" | "services" | "staff" | "settings";
  icon: ReactNode;
};

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className: "size-6 shrink-0",
  "aria-hidden": true,
};

/** The four dashboard sections: bottom bar, sidebar and the home screen tiles. */
export const NAV_ITEMS: NavItem[] = [
  {
    href: "/calendar",
    key: "calendar",
    icon: (
      <svg {...iconProps}>
        <rect x="3.5" y="5" width="17" height="15" rx="2" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </svg>
    ),
  },
  {
    href: "/services",
    key: "services",
    icon: (
      <svg {...iconProps}>
        <circle cx="6" cy="7" r="2.5" />
        <circle cx="6" cy="17" r="2.5" />
        <path d="M8 8.5L20 17M8 15.5L20 7" />
      </svg>
    ),
  },
  {
    href: "/staff",
    key: "staff",
    icon: (
      <svg {...iconProps}>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M15.5 4.6a3.5 3.5 0 010 6.8M18 14.4c2.2.8 3.5 2.9 3.5 5.6" />
      </svg>
    ),
  },
  {
    href: "/settings",
    key: "settings",
    icon: (
      <svg {...iconProps}>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
      </svg>
    ),
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/calendar") return pathname === "/calendar" || pathname.startsWith("/bookings");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Main navigation: bottom tab bar on phones (left out on the home screen "/",
 * whose tiles are the navigation there), vertical list in the sidebar on wide
 * screens.
 */
export function NavLinks({ variant, label }: { variant: "bottom" | "side"; label: string }) {
  const t = useTranslations("dashboard.nav");
  const pathname = usePathname();

  if (variant === "bottom") {
    if (pathname === "/") return null;
    return (
      <nav
        aria-label={label}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] leading-tight font-medium text-neutral-500 aria-[current=page]:text-neutral-900"
                >
                  {item.icon}
                  <span className="max-w-full truncate">{t(item.key)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label={label}>
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium text-neutral-700 hover:bg-neutral-100 aria-[current=page]:bg-neutral-900 aria-[current=page]:text-white"
              >
                {item.icon}
                {t(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Home screen ("/"): the four sections as one centred column of large buttons. */
export function HomeTiles() {
  const t = useTranslations("dashboard.nav");
  const th = useTranslations("dashboard.home");
  return (
    <ul className="flex w-full flex-col gap-3">
      {NAV_ITEMS.map((item) => (
        <li key={item.key}>
          <Link
            href={item.href}
            className="group flex min-h-20 items-center gap-4 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm transition active:scale-[0.98] active:bg-neutral-50 md:hover:border-neutral-400 md:hover:shadow-md"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white">
              {item.icon}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-lg leading-tight font-semibold">{t(item.key)}</span>
              <span className="text-sm leading-snug text-neutral-500">{th(item.key)}</span>
            </span>
            <svg
              viewBox="0 0 24 24"
              className="size-5 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden
            >
              <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        </li>
      ))}
    </ul>
  );
}
