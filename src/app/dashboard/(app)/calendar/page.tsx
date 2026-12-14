import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CalendarView } from "@/components/dashboard/calendar/CalendarView";
import { getCalendar } from "@/server/dashboard/calendar";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard.nav");
  return { title: t("calendar") };
}

/** Calendar: /calendar?view=day|list|week&date=YYYY-MM-DD&hide=<id>,<id> (parsed by getCalendar). */
export default async function CalendarPage({ searchParams }: PageProps<"/dashboard/calendar">) {
  const data = await getCalendar(await searchParams);
  return <CalendarView data={data} />;
}
