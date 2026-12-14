"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CalendarData } from "@/lib/dashboard-contract";
import { primaryButton } from "../ui";
import { useCalendarNav } from "./calendar-nav";
import { calendarHref } from "./calendar-utils";

type Option = CalendarData["staffOptions"][number];

/**
 * Which specialists the calendar shows: one button ("All professionals",
 * a single name, or "3 / 10") that opens a sheet with an "All" checkbox and
 * one checkbox per person. Ticks are a local draft; "Show" applies them as
 * one navigation (?hide=…), so the calendar does not reload on every tap.
 * At least one person must stay ticked.
 */
export function StaffPicker({
  data,
  hidden,
}: {
  data: CalendarData;
  /** Currently hidden ids (already the pending ones while a change loads). */
  hidden: string[];
}) {
  const t = useTranslations("dashboard.calendar");
  const { go } = useCalendarNav();
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Set<string>>(new Set());

  const options = data.staffOptions;
  const shown = options.filter((s) => !hidden.includes(s.id));
  const label =
    shown.length === options.length
      ? t("staffAll")
      : shown.length === 1
        ? shown[0].name
        : t("staffSome", { shown: shown.length, total: options.length });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function openPicker() {
    setDraft(new Set(shown.map((s) => s.id)));
    setOpen(true);
  }

  function toggle(id: string) {
    setDraft((d) => {
      const next = new Set(d);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allTicked = draft.size === options.length;
  const noneTicked = draft.size === 0;

  function apply() {
    const nextHidden = options.filter((s) => !draft.has(s.id)).map((s) => s.id);
    setOpen(false);
    go(calendarHref(data.query, { hidden: nextHidden.length ? nextHidden : undefined }));
  }

  return (
    <>
      <button
        type="button"
        onClick={openPicker}
        aria-haspopup="dialog"
        aria-label={`${t("staffFilter")}: ${label}`}
        className={`flex min-h-10 max-w-full items-center gap-2 self-start rounded-full border pr-3 pl-2 text-sm font-medium active:bg-neutral-100 ${
          shown.length === options.length
            ? "border-neutral-300 bg-white text-neutral-900"
            : "border-neutral-900 bg-neutral-900 text-white active:bg-neutral-700"
        }`}
      >
        <PeopleIcon />
        <span className="truncate">{label}</span>
        <svg
          viewBox="0 0 24 24"
          className="size-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          // A tap on the backdrop closes the sheet without applying.
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        aria-labelledby="staff-picker-title"
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overscroll-none rounded-t-2xl bg-white p-0 text-neutral-900 backdrop:bg-black/40 sm:m-auto sm:max-w-sm sm:rounded-2xl"
      >
        {open && (
          <div className="flex max-h-[85dvh] flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-100 px-4 py-3">
              <h2 id="staff-picker-title" className="text-base font-semibold">
                {t("staffPickerTitle")}
              </h2>
              <button
                type="button"
                onClick={() => ref.current?.close()}
                aria-label={t("staffPickerClose")}
                className="flex size-9 items-center justify-center rounded-full active:bg-neutral-100"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden
                >
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <ul className="flex-1 overflow-y-auto overscroll-contain px-2 py-2">
              <li>
                <Row
                  checked={allTicked}
                  mixed={!allTicked && !noneTicked}
                  onChange={() =>
                    setDraft(allTicked ? new Set() : new Set(options.map((s) => s.id)))
                  }
                  label={<span className="font-semibold">{t("staffSelectAll")}</span>}
                />
              </li>
              <li aria-hidden className="mx-2 my-1 border-t border-neutral-100" />
              {options.map((s) => (
                <li key={s.id}>
                  <Row
                    checked={draft.has(s.id)}
                    onChange={() => toggle(s.id)}
                    label={
                      <>
                        <Avatar option={s} />
                        <span className="truncate">{s.name}</span>
                      </>
                    }
                  />
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-2 border-t border-neutral-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {noneTicked && (
                <p role="status" className="text-center text-sm text-neutral-500">
                  {t("staffPickAtLeastOne")}
                </p>
              )}
              <button type="button" onClick={apply} disabled={noneTicked} className={primaryButton}>
                {t("staffApply")}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

function Row({
  checked,
  mixed = false,
  onChange,
  label,
}: {
  checked: boolean;
  mixed?: boolean;
  onChange: () => void;
  label: ReactNode;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixed ? "mixed" : checked}
      onClick={onChange}
      className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-base active:bg-neutral-100"
    >
      <span
        aria-hidden
        className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 ${
          checked || mixed ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"
        }`}
      >
        {checked ? (
          <svg
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : mixed ? (
          <span className="h-0.5 w-3 rounded bg-white" />
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2.5">{label}</span>
    </button>
  );
}

function Avatar({ option }: { option: Option }) {
  return option.photoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={option.photoUrl}
      alt=""
      width={32}
      height={32}
      className="size-8 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-sm font-semibold text-neutral-700"
    >
      {option.name.charAt(0)}
    </span>
  );
}

function PeopleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      aria-hidden
    >
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" strokeLinecap="round" />
      <path d="M16 4.8a3.3 3.3 0 010 6.4M18 14.8c2 .7 3.2 2.4 3.6 5.2" strokeLinecap="round" />
    </svg>
  );
}
