import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { HomeTiles } from "@/components/dashboard/NavLinks";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard.home");
  return { title: t("title") };
}

/**
 * Home screen "/": where the owner lands after signing in. Four tiles, one
 * per section (calendar, services, staff, settings); the bottom tab bar is
 * left out here (NavLinks) and appears on every section page. Old calendar
 * links ("/?view=…&date=…", before the calendar moved to /calendar) are
 * forwarded there.
 */
export default async function DashboardHome({ searchParams }: PageProps<"/dashboard">) {
  const params = await searchParams;
  if (params.view || params.date) {
    const query = new URLSearchParams();
    for (const key of ["view", "date", "hide"]) {
      const value = params[key];
      if (typeof value === "string") query.set(key, value);
    }
    redirect(`/calendar?${query.toString()}`);
  }
  const t = await getTranslations("dashboard.home");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t("heading")}</h1>
      <HomeTiles />
    </div>
  );
}
