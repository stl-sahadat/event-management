import React from "react";
import nextDynamic from "next/dynamic";
import { getLocale, setRequestLocale } from "next-intl/server";
import Hero, { HeroEvent } from "@/components/Hero";
import NoticeTickerSection, {
  NoticeItem,
} from "@/components/home/NoticeTickerSection";
import type { CalendarEvent } from "@/components/home/CalendarPanelSection";
import type { TrainerItem } from "@/components/home/TrainersSection";
import type { GalleryPhoto } from "@/components/home/GalleryPreviewSection";
import type { ArticleItem } from "@/components/home/BlogPreviewSection";
import { Reveal } from "@/components/motion/Reveal";
import { parseDhakaEpoch, toBengaliDigits } from "@/lib/date-utils";
import {
  formatEventTypeLocalized,
  localizeAlbum,
  localizeArticle,
  localizeEvent,
  localizeNotice,
  localizeText,
  localizeTrainer,
} from "@/lib/localize-content";

// Code-split below-the-fold sections while preserving full SSR HTML for SEO
const IntroStatsSection = nextDynamic(
  () => import("@/components/home/IntroStatsSection"),
  { ssr: true },
);
const FeatureGridSection = nextDynamic(
  () => import("@/components/home/FeatureGridSection"),
  { ssr: true },
);
const CalendarPanelSection = nextDynamic(
  () => import("@/components/home/CalendarPanelSection"),
  { ssr: true },
);
const FeaturedPastEventsSection = nextDynamic(
  () => import("@/components/home/FeaturedPastEventsSection"),
  { ssr: true },
);
const ChairmanMessageSection = nextDynamic(
  () => import("@/components/home/ChairmanMessageSection"),
  { ssr: true },
);
const TrainersSection = nextDynamic(
  () => import("@/components/home/TrainersSection"),
  { ssr: true },
);
const GalleryPreviewSection = nextDynamic(
  () => import("@/components/home/GalleryPreviewSection"),
  { ssr: true },
);
const BlogPreviewSection = nextDynamic(
  () => import("@/components/home/BlogPreviewSection"),
  { ssr: true },
);
const ContactCtaSection = nextDynamic(
  () => import("@/components/home/ContactCtaSection"),
  { ssr: true },
);

interface RawEvent {
  id?: string;
  title?: string;
  scheduleStart?: string;
  scheduleEnd?: string;
  applicationWindowEnd?: string;
  state?: string;
  venue?: string;
  capacity?: number;
  [key: string]: unknown;
}

const getApiUrl = () =>
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  `http://localhost:${process.env.API_PORT || process.env.PORT || "3001"}`;

export const revalidate = 30;

// Safe SSR fetch with ISR revalidation (offloads high concurrency to Next.js / CDN cache)
async function safeFetch<T>(endpoint: string, fallback: T): Promise<T> {
  const apiUrl = getApiUrl();
  try {
    const res = await fetch(`${apiUrl}${endpoint}`, {
      next: { revalidate: 30 },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return fallback;
    const data = await res.json();
    if (!data) return fallback;
    return data;
  } catch {
    return fallback;
  }
}

function selectNextUpcomingEvent(
  res: RawEvent[] | { data?: RawEvent[] },
): HeroEvent | null {
  const events = Array.isArray(res) ? res : res?.data || [];
  if (!Array.isArray(events) || events.length === 0) {
    return null;
  }

  const now = Date.now();
  const upcoming = events
    .filter(
      (e) =>
        e.state !== "COMPLETED" &&
        e.state !== "ARCHIVED" &&
        Boolean(e.scheduleStart),
    )
    .map((e) => ({
      ...e,
      startTime: parseDhakaEpoch(e.scheduleStart),
    }))
    .filter((e) => e.startTime > 0)
    .sort((a, b) => a.startTime - b.startTime);

  if (upcoming.length === 0) {
    return (events[0] as HeroEvent) || null;
  }

  const isOpenState = (state?: string) => {
    const s = (state || "").toUpperCase();
    return s === "OPEN" || s === "APPLICATIONS_OPEN" || s === "PUBLISHED";
  };

  const nextOpenFuture = upcoming.find(
    (e) => e.startTime > now && isOpenState(e.state),
  );
  if (nextOpenFuture) {
    return nextOpenFuture as HeroEvent;
  }

  const nextFuture = upcoming.find((e) => e.startTime > now);
  return (nextFuture || upcoming[0] || null) as HeroEvent | null;
}

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: paramLocale } = await params;
  setRequestLocale(paramLocale);
  const locale = paramLocale || (await getLocale());
  const isEn = locale === "en";
  // Concurrent SSR data fetching with real API responses and honest empty fallbacks
  const [
    rawNotices,
    rawEvents,
    rawTrainers,
    rawArticles,
    rawGallery,
  ] = await Promise.all([
    safeFetch<NoticeItem[] | { data?: NoticeItem[] }>("/notices?limit=5", []),
    safeFetch<RawEvent[] | { data?: RawEvent[] }>("/events", []),
    safeFetch<TrainerItem[] | { data?: TrainerItem[] }>(
      "/trainers?limit=4",
      [],
    ),
    safeFetch<ArticleItem[] | { items?: ArticleItem[]; data?: ArticleItem[] }>(
      "/articles?limit=3",
      [],
    ),
    safeFetch<GalleryPhoto[] | { data?: GalleryPhoto[] }>(
      "/gallery/albums",
      [],
    ),
  ]);

  const rawNextEvent = selectNextUpcomingEvent(rawEvents);

  const nextEvent = rawNextEvent
    ? localizeEvent(rawNextEvent as unknown as Record<string, unknown>, locale)
    : null;

  const notices: NoticeItem[] = (
    Array.isArray(rawNotices) ? rawNotices : rawNotices?.data || []
  ).map((n) => localizeNotice(n as unknown as Record<string, unknown>, locale) as unknown as NoticeItem);

  const events: CalendarEvent[] = (
    Array.isArray(rawEvents) ? rawEvents : rawEvents?.data || []
  ).map((e) => localizeEvent(e as unknown as Record<string, unknown>, locale) as unknown as CalendarEvent);

  const pastEvents = events
    .filter((e) => e.state === "COMPLETED" || e.state === "ARCHIVED")
    .slice(0, 3)
    .map((e) => {
      const rec = e as unknown as Record<string, unknown>;
      const count = Number(rec.attendeeCount || rec.seats || 0);
      return {
        id: e.id,
        title: String(e.title || ""),
        summary: String(rec.reportText || rec.objective || ""),
        dateStr: e.scheduleStart
          ? new Date(e.scheduleStart).toLocaleDateString(
              isEn ? "en-US" : "bn-BD",
              {
                month: "long",
                year: "numeric",
              },
            )
          : "",
        category: formatEventTypeLocalized(
          typeof rec.type === "string" ? rec.type : undefined,
          locale,
        ),
        traineesCount:
          count > 0
            ? isEn
              ? `${count} Participants`
              : `${toBengaliDigits(count)} জন অংশগ্রহণকারী`
            : undefined,
        bannerUrl: typeof rec.bannerUrl === "string" ? rec.bannerUrl : null,
      };
    });

  const trainers: TrainerItem[] = (
    Array.isArray(rawTrainers) ? rawTrainers : rawTrainers?.data || []
  ).map((tr) =>
    localizeTrainer(tr as unknown as Record<string, unknown>, locale) as unknown as TrainerItem,
  );

  const articles: ArticleItem[] = (
    Array.isArray(rawArticles)
      ? rawArticles
      : rawArticles?.items || rawArticles?.data || []
  ).map((art) =>
    localizeArticle(art as unknown as Record<string, unknown>, locale) as unknown as ArticleItem,
  );

  const gallery: GalleryPhoto[] = (
    Array.isArray(rawGallery) ? rawGallery : rawGallery?.data || []
  ).map((gal) => {
    const localized = localizeAlbum(
      gal as unknown as Record<string, unknown>,
      locale,
    ) as unknown as GalleryPhoto & {
      category?: string;
    };
    if (typeof localized.category === "string") {
      localized.category = localizeText(localized.category, locale);
    }
    return localized;
  });

  const getEventSeats = (e: CalendarEvent) =>
    Number(e.attendeeCount || e.seats || e.capacity || 0);

  const totalParticipants = events.reduce((sum, e) => sum + getEventSeats(e), 0);
  const imamParticipants = events
    .filter((e) => (e.type || "").toUpperCase().includes("IMAM"))
    .reduce((sum, e) => sum + getEventSeats(e), 0);
  const madrasaParticipants = events
    .filter((e) => (e.type || "").toUpperCase().includes("MADRASA"))
    .reduce((sum, e) => sum + getEventSeats(e), 0);
  const otherParticipants = Math.max(
    0,
    totalParticipants - imamParticipants - madrasaParticipants,
  );

  return (
    <div className="flex flex-col w-full bg-off-white">
      {/* 1. Hero Section */}
      <section className="w-full">
        {/* QA-001 Hook: data-testid="hero-countdown" */}
        <Hero event={nextEvent as HeroEvent | null} />
      </section>

      {/* 2. Important Updates Ticker */}
      <NoticeTickerSection notices={notices} />

      {/* Below-the-fold sections */}
      <div>
        {/* 3. Introduction & Statistics */}
        <Reveal distance={20} duration={700}>
          <IntroStatsSection
            stats={{
              eventsCount: events.length > 0 ? events.length : undefined,
              participantsCount:
                totalParticipants > 0 ? totalParticipants : undefined,
              imamParticipants:
                imamParticipants > 0 ? imamParticipants : undefined,
              madrasaParticipants:
                madrasaParticipants > 0 ? madrasaParticipants : undefined,
              otherParticipants:
                otherParticipants > 0 ? otherParticipants : undefined,
              trainersCount: trainers.length > 0 ? trainers.length : undefined,
              districtsCount: 64,
            }}
          />
        </Reveal>

        {/* 4. Numbered Feature Grid (01..04) */}
        <Reveal distance={20} duration={700}>
          <FeatureGridSection />
        </Reveal>

        {/* 5. Interactive Event Calendar Panel */}
        <Reveal distance={20} duration={700}>
          <CalendarPanelSection events={events} />
        </Reveal>

        {/* 6. Featured Past Events */}
        <Reveal distance={20} duration={700}>
          <FeaturedPastEventsSection events={pastEvents} />
        </Reveal>

        {/* 7. Chairman Message Block */}
        <Reveal distance={20} duration={700}>
          <ChairmanMessageSection />
        </Reveal>

        {/* 8. Instructors & Trainers Strip */}
        <Reveal distance={20} duration={700}>
          <TrainersSection trainers={trainers} />
        </Reveal>

        {/* 9. Training Activities Gallery Mosaic */}
        <Reveal distance={20} duration={700}>
          <GalleryPreviewSection photos={gallery} />
        </Reveal>

        {/* 10. Educational Articles & Blog Previews */}
        <Reveal distance={20} duration={700}>
          <BlogPreviewSection articles={articles} />
        </Reveal>

        {/* 11. Contact CTA & Inquiry Form */}
        <Reveal distance={20} duration={700}>
          <ContactCtaSection />
        </Reveal>
      </div>
    </div>
  );
}
