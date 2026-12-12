import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { parseDhakaEpoch } from "@/lib/date-utils";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import EventSubNav from "@/components/events/EventSubNav";
import { Event } from "@as-sunnah/shared";
import {
  formatEventTypeLocalized,
  localizeEvent,
} from "@/lib/localize-content";
import EventsListClient, {
  EventWithDeadline,
} from "@/components/events/EventsListClient";
import { isDistrictCircularsEnabled } from "@/lib/circular-flag";
import CircularBreakingTicker, {
  type CircularTickerItem,
} from "@/components/circulars/CircularBreakingTicker";
import HomeCircularBanner from "@/components/circulars/HomeCircularBanner";

export const revalidate = 30;

export function formatEventType(type?: string, locale = "bn"): string {
  return formatEventTypeLocalized(type, locale);
}

async function getUpcomingEvents(): Promise<EventWithDeadline[]> {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";
  try {
    const res = await fetch(`${apiUrl}/events`, { next: { revalidate: 30 } });
    if (!res.ok) return [];
    const events: Event[] = await res.json();
    const now = Date.now();
    return events
      .filter((e) => e.state !== "COMPLETED" && e.state !== "ARCHIVED")
      .map((e) => {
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
      })
      .sort((a, b) => {
        const timeA = parseDhakaEpoch(a.scheduleStart);
        const timeB = parseDhakaEpoch(b.scheduleStart);
        return timeA - timeB;
      });
  } catch {
    return [];
  }
}

async function getCircularTickerItems(): Promise<CircularTickerItem[]> {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:3001";
  try {
    const res = await fetch(`${apiUrl}/circulars/ticker`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export default async function UpcomingEventsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const isEn = locale === "en";
  const t = await getTranslations({ locale, namespace: "Events" });
  const circularsEnabled = isDistrictCircularsEnabled();
  const [rawEvents, tickerItems] = await Promise.all([
    getUpcomingEvents(),
    circularsEnabled ? getCircularTickerItems() : Promise.resolve([]),
  ]);
  const events = rawEvents.map((ev) => localizeEvent(ev, locale));

  return (
    <div className="bg-off-white min-h-[calc(100vh-140px)]">
      {circularsEnabled && (
        <>
          <CircularBreakingTicker items={tickerItems} />
          <div className="pt-4">
            <HomeCircularBanner items={tickerItems} />
          </div>
        </>
      )}

      <PageHeaderBanner
        title={t("upcomingEvents")}
        subtitle={t("subtitle")}
        imageSrc="/images/events/sheikh-ahmadullah-dawah-training.jpg"
        imageAlt={t("upcomingEvents")}
        actions={
          <>
            <Link
              href={`${locale === "bn" ? "" : `/${locale}`}/events/calendar`}
              className="btn-glint-primary border border-white/25 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[44px] inline-flex items-center justify-center gap-2 backdrop-blur-xs"
            >
              <span>{t("calendarLink")}</span>
            </Link>
            <Link
              href={`${locale === "bn" ? "" : `/${locale}`}/events/archive`}
              className="btn-glint-primary border border-white/25 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[44px] inline-flex items-center justify-center gap-2 backdrop-blur-xs"
            >
              <span>{t("archiveLink")}</span>
            </Link>
            {circularsEnabled && (
              <Link
                href={`${locale === "bn" ? "" : `/${locale}`}/circulars`}
                className="btn-glint-primary bg-[#EC9C24] hover:bg-[#d88b17] text-[#0F2920] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold min-h-[44px] inline-flex items-center justify-center gap-2 shadow-sm"
              >
                <span>{isEn ? "Training Circulars" : "প্রশিক্ষণ বিজ্ঞপ্তি"}</span>
              </Link>
            )}
          </>
        }
      />

      <EventSubNav locale={locale} />

      <div className="section-padding">
        <div className="container-site">
          {/* Client Interactivity: Filters & Events Grid */}
          {/* QA-001 Hook: data-testid={`event-card-${event.id}`} */}
          <EventsListClient initialEvents={events} locale={locale} />
        </div>
      </div>
    </div>
  );
}
