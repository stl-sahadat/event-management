export const revalidate = 30;

import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Event } from "@as-sunnah/shared";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import EventSubNav from "@/components/events/EventSubNav";
import { parseDhakaEpoch } from "@/lib/date-utils";
import { localizeEvent } from "@/lib/localize-content";
import EventsCalendarClient from "@/components/events/EventsCalendarClient";
import { EventWithDeadline } from "@/components/events/EventsListClient";

async function getEvents(): Promise<EventWithDeadline[]> {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";
  try {
    const res = await fetch(`${apiUrl}/events`, { next: { revalidate: 30 } });
    if (!res.ok) return [];
    const events: Event[] = await res.json();
    const now = Date.now();
    return events.map((e) => {
      const deadlineMs = parseDhakaEpoch(e.applicationWindowEnd);
      const isDeadlinePassed = deadlineMs > 0 ? now > deadlineMs : false;
      const diffHours = deadlineMs > 0 ? (deadlineMs - now) / 3600000 : 999;
      const isClosingSoon =
        !isDeadlinePassed && diffHours > 0 && diffHours <= 48;
      return {
        ...e,
        isDeadlinePassed,
        isClosingSoon,
      };
    });
  } catch {
    return [];
  }
}

export default async function CalendarPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Events" });
  const rawEvents = await getEvents();
  const events = rawEvents.map((ev) => localizeEvent(ev, locale));

  return (
    <div className="bg-off-white min-h-[calc(100vh-140px)]">
      <PageHeaderBanner
        title={t("calendarTitle")}
        subtitle={t("calendarSubtitle")}
        imageSrc="/assets/images/training-workshop.jpg"
        imageAlt={t("calendarTitle")}
        actions={
          <>
            <Link
              href={`${locale === "bn" ? "" : `/${locale}`}/events`}
              className="btn-glint-primary bg-white/10 hover:bg-white/20 border border-white/25 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[44px] inline-flex items-center justify-center gap-2 backdrop-blur-xs"
            >
              <span>←</span>
              <span>{t("upcomingEvents")}</span>
            </Link>
            <Link
              href={`${locale === "bn" ? "" : `/${locale}`}/events/archive`}
              className="btn-glint-primary bg-accent-500 hover:bg-accent-300 text-brand-950 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold min-h-[44px] inline-flex items-center justify-center gap-2 shadow-xs"
            >
              <span>{t("archiveLink")}</span>
            </Link>
          </>
        }
      />

      <EventSubNav locale={locale} />

      <div className="section-padding">
        <div className="container-site">
          {/* Interactive Calendar & Events */}
          <EventsCalendarClient events={events} locale={locale} />
        </div>
      </div>
    </div>
  );
}
