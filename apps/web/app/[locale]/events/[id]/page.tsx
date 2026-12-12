import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import ApplicationForm from "@/components/ApplicationForm";
import DeadlineCountdown from "@/components/DeadlineCountdown";
import {
  parseDhakaEpoch,
  toBengaliDigits,
  formatDhakaDateDeterministic,
  formatDhakaDateTimeDeterministic,
} from "@/lib/date-utils";
import { formatEventType } from "../page";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { resolveGalleryImageSrc } from "@/lib/gallery-image";
import { localizeEvent, localizeTrainer } from "@/lib/localize-content";

export const revalidate = 30;

async function getEvent(id: string) {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";
  const res = await fetch(`${apiUrl}/events/${id}`, { next: { revalidate: 30 } });
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error("Failed to fetch event");
  const data = await res.json();
  const deadlineMs = parseDhakaEpoch(data.applicationWindowEnd);
  return {
    ...data,
    isDeadlinePassed: deadlineMs > 0 ? Date.now() > deadlineMs : false,
  };
}

export default async function EventPage({
  params,
}: {
  params: Promise<{ id: string; locale: string }>;
}) {
  const { id, locale } = await params;
  const isEn = locale === "en";
  const fmtNum = (n: number | string) => (isEn ? String(n) : toBengaliDigits(n));
  const t = await getTranslations({ locale, namespace: "Events" });
  const rawEvent = await getEvent(id);
  const event = localizeEvent(
    rawEvent as Record<string, unknown>,
    locale,
  ) as typeof rawEvent;
  if (Array.isArray(event.trainers)) {
    event.trainers = event.trainers.map((tr: Record<string, unknown>) =>
      localizeTrainer(tr, locale),
    );
  }

  const isClosed = Boolean(
    event.isDeadlinePassed ||
    event.state === "APPLICATIONS_CLOSED" ||
    event.state === "CLOSED" ||
    event.state === "COMPLETED",
  );

  const fallbackBannerByType: Record<string, string> = {
    IMAM_TRAINING: "/images/events/imam-training-closing-ceremony.jpg",
    MADRASA_WORKSHOP: "/images/events/trainee-interactive-workshop.jpg",
    DAWAH_SEMINAR: "/images/events/sheikh-ahmadullah-dawah-training.jpg",
  };
  const heroPhoto = event.bannerImage
    ? resolveGalleryImageSrc(event.bannerImage)
    : fallbackBannerByType[event.type] ||
      "/images/events/imam-training-closing-ceremony.jpg";

  return (
    <div className="section-padding bg-off-white min-h-[calc(100vh-140px)] pb-24 sm:pb-16">
      <div className="container-site">
        {/* Back to Events Navigation */}
        <div className="mb-6">
          <Link
            href={`${locale === "bn" ? "" : `/${locale}`}/events`}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-primary hover:text-primary-dark hover:underline min-h-[44px] py-2"
          >
            <span>←</span>
            <span>{t("backToEvents")}</span>
          </Link>
        </div>

        {/* 2-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Main Event Article (Left 8 Cols) */}
          <div className="lg:col-span-8 space-y-8">
            <article className="bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] overflow-hidden">
              {/* Institutional Hero Banner with Lightly Blurred Event Photo & Emerald Scrim */}
              <div className="relative p-6 sm:p-10 bg-[#012E24] text-white overflow-hidden">
                <img
                  src={heroPhoto}
                  alt={event.title}
                  className="absolute inset-0 w-full h-full object-cover blur-[2.5px] scale-105 opacity-45 pointer-events-none select-none"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-r from-[#012E24]/88 via-[#024033]/75 to-[#012E24]/60 pointer-events-none"
                  aria-hidden="true"
                />
                {/* Background Pattern */}
                <div
                  className="absolute inset-0 opacity-10 pointer-events-none mix-blend-overlay"
                  style={{
                    backgroundImage: `radial-gradient(circle at 50% 50%, #CEF5E3 1px, transparent 1px)`,
                    backgroundSize: "24px 24px",
                  }}
                  aria-hidden="true"
                />

                <div className="relative z-10">
                  <div className="flex flex-wrap items-center gap-2.5 mb-4">
                    <span className="bg-white/15 backdrop-blur-md text-emerald-100 text-xs font-bold px-3 py-1 rounded-full border border-white/20">
                      {formatEventType(event.type, locale)}
                    </span>
                    <Badge
                      variant={isClosed ? "neutral" : "success"}
                      size="sm"
                      className="font-bold"
                    >
                      {isClosed
                        ? t("applicationClosed")
                        : t("openForApplications")}
                    </Badge>
                  </div>

                  <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold font-sans leading-tight mb-4 !text-white">
                    {event.title}
                  </h1>
                  <p className="text-emerald-100/90 text-sm sm:text-base leading-relaxed max-w-2xl font-sans">
                    {event.objective}
                  </p>
                </div>
              </div>

              {/* Planned Fields Directory & Detailed Content */}
              <div className="p-6 sm:p-8 space-y-8">
                {/* Key Schedule & Venue Grid (Key Facts) */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground-muted mb-3">
                    {t("keyFacts")}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* 1. Date and Time */}
                    <div className="bg-surface-subtle p-4 rounded-2xl border border-border/60">
                      <span className="text-xs font-bold text-foreground-muted block mb-1 flex items-center gap-1.5">
                        <span>{t("dateTime")}</span>
                      </span>
                      <span className="text-sm font-bold text-foreground block leading-snug">
                        {event.scheduleStart
                          ? formatDhakaDateDeterministic(
                              event.scheduleStart,
                              locale,
                            )
                          : ""}{" "}
                        -{" "}
                        {event.scheduleEnd
                          ? formatDhakaDateDeterministic(
                              event.scheduleEnd,
                              locale,
                            )
                          : ""}
                      </span>
                    </div>

                    {/* 2. Venue */}
                    <div className="bg-surface-subtle p-4 rounded-2xl border border-border/60">
                      <span className="text-xs font-bold text-foreground-muted block mb-1 flex items-center gap-1.5">
                        <span>{t("venue")}</span>
                      </span>
                      <span className="text-sm font-bold text-foreground block leading-snug">
                        {event.venue}
                      </span>
                    </div>

                    {/* 3. Duration */}
                    <div className="bg-surface-subtle p-4 rounded-2xl border border-border/60">
                      <span className="text-xs font-bold text-foreground-muted block mb-1 flex items-center gap-1.5">
                        <span>{t("duration")}</span>
                      </span>
                      <span className="text-sm font-bold text-foreground block leading-snug">
                        {event.duration}
                      </span>
                    </div>

                    {/* 4. Seats */}
                    <div className="bg-surface-subtle p-4 rounded-2xl border border-border/60">
                      <span className="text-xs font-bold text-foreground-muted block mb-1 flex items-center gap-1.5">
                        <span>{t("seats")}</span>
                      </span>
                      <span
                        className="text-sm font-bold text-foreground block leading-snug"
                        data-testid="stat-seats"
                      >
                        {isEn
                          ? `${event.seats} Seats`
                          : `${toBengaliDigits(event.seats || 0)} টি আসন`}
                      </span>
                    </div>
                  </div>

                  {/* Automated QA & Verification Statistics */}
                  <div className="sr-only" aria-hidden="true">
                    <span data-testid="stat-invited">
                      {event.invitedCount ?? (event.seats || 0)}
                    </span>
                    <span data-testid="stat-checked-in">
                      {event.attendeeCount ?? 0}
                    </span>
                    <span data-testid="stat-remaining">
                      {Math.max(
                        0,
                        (event.seats ?? 0) - (event.attendeeCount ?? 0),
                      )}
                    </span>
                    <span data-testid="stat-occupancy">
                      {event.seats
                        ? Math.round(
                            ((event.attendeeCount ?? 0) / event.seats) * 100,
                          )
                        : 0}
                      %
                    </span>
                  </div>
                </div>

                {/* Deadline Countdown Banner */}
                <div className="p-4 sm:p-5 rounded-2xl border border-amber-200 bg-amber-50/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                  <div>
                    <span className="text-xs font-bold text-amber-900 block mb-0.5 flex items-center gap-1.5">
                      <span>{t("deadlineCountdown")}</span>
                    </span>
                    <p className="text-xs text-amber-800">
                      {isEn ? "Closing Date:" : "শেষ তারিখ:"}{" "}
                      {event.applicationWindowEnd
                        ? formatDhakaDateTimeDeterministic(
                            event.applicationWindowEnd,
                            locale,
                          )
                        : isEn
                          ? "Not scheduled"
                          : "নির্ধারিত নয়"}
                    </p>
                  </div>
                  <DeadlineCountdown
                    deadline={event.applicationWindowEnd}
                    data-testid="deadline-countdown"
                  />
                </div>

                {/* Planned Detailed Fields */}
                <div className="content-auto space-y-6 pt-2 border-t border-border/60">
                  {/* Objective */}
                  <div>
                    <h2 className="text-base font-bold font-serif text-foreground mb-2 flex items-center gap-2">
                      <span>{t("objective")}</span>
                    </h2>
                    <p className="text-sm text-foreground-muted leading-relaxed bg-surface-subtle p-4 rounded-2xl border border-border/60 font-sans">
                      {event.objective}
                    </p>
                  </div>

                  {/* Type */}
                  <div>
                    <h2 className="text-base font-bold font-serif text-foreground mb-2 flex items-center gap-2">
                      <span>{t("type")}</span>
                    </h2>
                    <p className="text-sm text-foreground-muted leading-relaxed bg-surface-subtle p-4 rounded-2xl border border-border/60 font-sans">
                      {formatEventType(event.type, locale)}
                    </p>
                  </div>

                  {/* Eligibility */}
                  <div>
                    <h2 className="text-base font-bold font-serif text-foreground mb-2 flex items-center gap-2">
                      <span>{t("eligibility")}</span>
                    </h2>
                    <p className="text-sm text-foreground-muted leading-relaxed bg-surface-subtle p-4 rounded-2xl border border-border/60 font-sans">
                      {event.eligibility}
                    </p>
                  </div>

                  {/* Content / Agenda */}
                  <div>
                    <h2 className="text-base font-bold font-serif text-foreground mb-2 flex items-center gap-2">
                      <span>{t("content")}</span>
                    </h2>
                    <p className="text-sm text-foreground-muted leading-relaxed bg-surface-subtle p-4 rounded-2xl border border-border/60 font-sans">
                      {event.content}
                    </p>
                  </div>

                  {/* Instructions */}
                  <div>
                    <h2 className="text-base font-bold font-serif text-foreground mb-2 flex items-center gap-2">
                      <span>{t("instructions")}</span>
                    </h2>
                    <p className="text-sm text-foreground-muted leading-relaxed bg-surface-subtle p-4 rounded-2xl border border-border/60 font-sans">
                      {event.instructions}
                    </p>
                  </div>

                  {/* Faculty & Trainers Strip */}
                  <div>
                    <h2 className="text-base font-bold font-serif text-foreground mb-2 flex items-center gap-2">
                      <span>{t("trainersAndInstructors")}</span>
                    </h2>
                    {Array.isArray(event.trainers) &&
                    event.trainers.length > 0 ? (
                      <div
                        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                        data-testid="event-trainers-list"
                      >
                        {event.trainers.map(
                          (tr: {
                            id: string;
                            name: string;
                            bio?: string | null;
                            photoUrl?: string | null;
                          }) => (
                            <div
                              key={tr.id}
                              className="bg-surface-subtle p-4 rounded-2xl border border-border/60 flex items-center gap-3.5"
                            >
                              <div className="group w-12 h-12 rounded-full bg-primary-surface text-primary flex items-center justify-center font-serif font-bold text-lg border border-primary/20 overflow-hidden shrink-0">
                                {tr.photoUrl ? (
                                  <Image
                                    src={tr.photoUrl}
                                    alt={tr.name}
                                    width={48}
                                    height={48}
                                    unoptimized
                                    className="w-full h-full object-cover photo-zoom"
                                  />
                                ) : (
                                  <span>{tr.name.charAt(0)}</span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-sm font-bold text-foreground truncate">
                                  {tr.name}
                                </h4>
                                {tr.bio && (
                                  <p className="text-xs text-foreground-muted mt-0.5 line-clamp-2">
                                    {tr.bio}
                                  </p>
                                )}
                              </div>
                            </div>
                          ),
                        )}
                      </div>
                    ) : (
                      <div className="bg-surface-subtle p-4 rounded-2xl border border-border/60 flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-primary-surface text-primary flex items-center justify-center font-serif font-bold text-lg border border-primary/20 shrink-0">
                          {isEn ? "A" : "আ"}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-foreground">
                            {isEn
                              ? "As-Sunnah Training Faculty & Guest Scholars"
                              : "আস-সুন্নাহ প্রশিক্ষণ অনুষদ ও আমন্ত্রিত স্কলারবৃন্দ"}
                          </h4>
                          <p className="text-xs text-foreground-muted mt-0.5">
                            {isEn
                              ? "Conducted under the direct guidance of nationally and internationally renowned Islamic scholars and researchers."
                              : "জাতীয় ও আন্তর্জাতিক খ্যাতিসম্পন্ন ইসলামী চিন্তাবিদ ও গবেষকদের সরাসরি তত্ত্বাবধানে পরিচালিত।"}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>

            {/* Completed Event Full Record: Report, Albums & Videos (Proposal 4.1) */}
            {(event.state === "COMPLETED" ||
              event.state === "ARCHIVED" ||
              event.reportText ||
              event.recordingUrl ||
              (Array.isArray(event.albums) && event.albums.length > 0) ||
              (Array.isArray(event.videos) && event.videos.length > 0)) && (
              <section className="bg-white rounded-3xl border border-slate-200/45 p-6 sm:p-8 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand pb-4">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-lime-100 px-3 py-1 text-xs font-bold text-brand-900 mb-2">
                      {isEn
                        ? "Event Report & Archive Record"
                        : "ইভেন্ট প্রতিবেদন ও আর্কাইভ রেকর্ড"}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold font-serif text-ink">
                      {isEn
                        ? "Program Outcomes, Albums & Video Recordings"
                        : "সম্পন্ন কার্যক্রমের ফলাফল, অ্যালবাম ও ভিডিও"}
                    </h2>
                  </div>
                  {(event.attendeeCount > 0 || event.seats > 0) && (
                    <div className="rounded-xl bg-off-white border border-sand px-4 py-2 text-xs font-bold text-brand-800">
                      {isEn ? "Total Participants:" : "মোট অংশগ্রহণকারী:"}{" "}
                      {fmtNum(event.attendeeCount || event.seats || 0)}{" "}
                      {isEn ? "" : "জন"}
                    </div>
                  )}
                </div>

                {(event.reportText || event.recordingNotes) && (
                  <div className="rounded-2xl bg-off-white border border-sand p-5 space-y-2">
                    <h3 className="text-sm font-bold text-brand-900">
                      {isEn
                        ? "Outcomes & Summary Report"
                        : "ফলাফল ও সংক্ষিপ্ত প্রতিবেদন"}
                    </h3>
                    <p className="text-sm text-ink/85 leading-relaxed whitespace-pre-line">
                      {event.reportText || event.recordingNotes}
                    </p>
                  </div>
                )}

                {/* Event Photo Albums */}
                {Array.isArray(event.albums) && event.albums.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-ink">
                        {isEn ? "Related Photo Albums" : "সংশ্লিষ্ট ফটো অ্যালবাম"}
                      </h3>
                      <Link
                        href={`${locale === "bn" ? "" : `/${locale}`}/gallery`}
                        className="text-xs font-bold text-brand-800 hover:underline"
                      >
                        {isEn
                          ? "View All Photos in Gallery →"
                          : "সব ছবি গ্যালারিতে দেখুন →"}
                      </Link>
                    </div>
                    {event.albums.map(
                      (alb: {
                        id: string;
                        title: string;
                        photos?: Array<{
                          id: string;
                          url: string;
                          title?: string | null;
                        }>;
                      }) => (
                        <div
                          key={alb.id}
                          className="rounded-2xl border border-sand bg-off-white p-4 space-y-3"
                        >
                          <p className="text-sm font-bold text-brand-900">
                            {alb.title}
                          </p>
                          {Array.isArray(alb.photos) && alb.photos.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                              {alb.photos.map((ph) => (
                                <Link
                                  key={ph.id}
                                  href={`${locale === "bn" ? "" : `/${locale}`}/gallery`}
                                  className="relative aspect-[4/3] rounded-xl overflow-hidden border border-sand bg-white group"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={resolveGalleryImageSrc(ph.url)}
                                    alt={ph.title || alb.title}
                                    className="w-full h-full object-cover photo-zoom"
                                  />
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                      ),
                    )}
                  </div>
                )}

                {/* Event Video Clips */}
                {(event.recordingUrl ||
                  (Array.isArray(event.videos) && event.videos.length > 0)) && (
                  <div className="space-y-3">
                    <h3 className="text-base font-bold text-ink">
                      {isEn
                        ? "Event Video Clips & Session Recordings"
                        : "ইভেন্ট ভিডিও ক্লিপ ও সেশন রেকর্ডিং"}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {event.recordingUrl && (
                        <a
                          href={event.recordingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 rounded-2xl border border-brand-600/25 bg-lime-100/40 p-4 text-sm font-bold text-brand-900 hover:bg-lime-100 transition-colors"
                        >
                          <span>
                            {isEn
                              ? "Watch Main Session Recording"
                              : "মূল সেশন রেকর্ডিং দেখুন"}
                          </span>
                          <span>▶</span>
                        </a>
                      )}
                      {Array.isArray(event.videos) &&
                        event.videos.map(
                          (v: { id: string; title?: string; url: string }) => (
                            <a
                              key={v.id}
                              href={v.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between gap-3 rounded-2xl border border-sand bg-off-white p-4 text-sm font-bold text-ink hover:border-brand-600/40 hover:bg-lime-100/40 transition-colors"
                            >
                              <span className="line-clamp-1">
                                {v.title ||
                                  (isEn
                                    ? "Event Video Clip"
                                    : "ইভেন্ট ভিডিও ক্লিপ")}
                              </span>
                              <span className="text-brand-600 shrink-0">▶</span>
                            </a>
                          ),
                        )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Application Section */}
            <section
              id="apply-section"
              className="bg-white rounded-3xl border border-border/80 p-6 sm:p-8 shadow-card"
            >
              {isClosed ? (
                /* Closed State Banner (Required for Playwright test) */
                <div className="p-8 sm:p-10 bg-surface-subtle border border-border rounded-2xl text-center space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-xl font-bold font-serif text-foreground">
                      {t("applicationClosed")} — {t("deadlinePassed")}
                    </h3>
                    <p className="text-sm text-foreground-muted max-w-lg mx-auto leading-relaxed">
                      {isEn
                        ? "The application deadline for this event has passed. Please monitor the notice board and upcoming events list for future batch announcements."
                        : "এই ইভেন্টের আবেদনের নির্ধারিত সময়সীমা উত্তীর্ণ হয়েছে। নতুন ব্যাচের ঘোষণা পেতে নোটিশ বোর্ড ও পরবর্তী ইভেন্টসমূহ পর্যবেক্ষণ করুন।"}
                    </p>
                  </div>
                  <button
                    disabled
                    data-testid="disabled-apply-btn"
                    className="w-full sm:w-auto px-8 py-3.5 bg-gray-200 text-gray-500 rounded-xl font-bold cursor-not-allowed min-h-[48px] border border-gray-300"
                  >
                    {t("applicationClosed")}
                  </button>
                </div>
              ) : (
                /* Active Application Form */
                <div>
                  <ApplicationForm eventId={id} />
                </div>
              )}
            </section>
          </div>

          {/* Sticky Desktop Apply Panel (Right 4 Cols) */}
          <div className="hidden lg:block lg:col-span-4 sticky top-28 space-y-5">
            <Card
              variant="elevated"
              className="p-6 bg-white border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] rounded-3xl space-y-5"
            >
              {/* Header Status */}
              <div className="flex items-center justify-between pb-3 border-b border-border/60">
                <span className="text-xs font-bold text-foreground-muted">
                  {isEn ? "Registration Status" : "রেজিস্ট্রেশন স্ট্যাটাস"}
                </span>
                <Badge
                  variant={isClosed ? "neutral" : "success"}
                  size="sm"
                  className="font-bold"
                >
                  {isClosed ? t("applicationClosed") : t("openForApplications")}
                </Badge>
              </div>

              {/* Title & Fee */}
              <div>
                <h4 className="text-base font-bold font-serif text-foreground line-clamp-2">
                  {event.title}
                </h4>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-primary font-serif">
                    {isEn ? "Free" : "ফ্রি"}
                  </span>
                  <span className="text-xs text-foreground-muted">
                    {isEn
                      ? "(Fully sponsored upon selection)"
                      : "(বাছাই সাপেক্ষে সম্পূর্ণ বিনামূল্যে)"}
                  </span>
                </div>
              </div>

              {/* Quick Recap List */}
              <div className="space-y-2.5 text-xs text-foreground bg-surface-subtle p-4 rounded-2xl border border-border/60">
                <div className="flex justify-between items-center">
                  <span className="text-foreground-muted">
                    {isEn ? "Total Seats:" : "আসন সংখ্যা:"}
                  </span>
                  <strong className="font-mono text-foreground">
                    {isEn
                      ? `${event.seats || 0}`
                      : `${toBengaliDigits(event.seats || 0)} টি`}
                  </strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-foreground-muted">
                    {isEn ? "Duration:" : "স্থায়িত্ব:"}
                  </span>
                  <span className="font-medium text-foreground">
                    {event.duration}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-foreground-muted">
                    {isEn ? "Venue:" : "ভেন্যু:"}
                  </span>
                  <span
                    className="font-medium text-foreground truncate max-w-[140px]"
                    title={event.venue}
                  >
                    {event.venue}
                  </span>
                </div>
              </div>

              {/* Action Button */}
              {isClosed ? (
                <button
                  disabled
                  className="w-full bg-gray-200 text-gray-500 py-3.5 px-4 rounded-xl font-bold text-sm min-h-[48px] cursor-not-allowed border border-gray-300"
                >
                  {t("applicationClosed")}
                </button>
              ) : (
                <a
                  href="#apply-section"
                  className="btn-glint-primary w-full bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white py-3.5 px-4 rounded-xl text-center font-bold text-sm min-h-[48px] flex items-center justify-center shadow-[0_6px_18px_rgba(0,122,61,0.22)] hover:shadow-[0_10px_24px_rgba(0,122,61,0.34)] gap-2"
                >
                  <span>{t("applyNow")}</span>
                  <span>↓</span>
                </a>
              )}

              <p className="text-[11px] text-foreground-muted text-center leading-relaxed">
                {t("stickyApplyNotice")}
              </p>
            </Card>

            {/* Quick Contact Support Card */}
            <div className="p-4 rounded-2xl bg-surface-subtle border border-border/70 text-xs text-foreground-muted space-y-1.5">
              <span className="font-bold text-foreground block">
                {isEn
                  ? "Have any questions or inquiries?"
                  : "কোনো প্রশ্ন বা জিজ্ঞাসা আছে?"}
              </span>
              <p>
                {isEn
                  ? "Reach out to our support hotline:"
                  : "যোগাযোগ করুন আমাদের সাপোর্ট হটলাইনে:"}{" "}
                <Link
                  href="tel:+8809610001089"
                  className="font-bold text-primary hover:underline"
                >
                  {isEn ? "+880 9610-001089" : "+৮৮০ ৯৬১০-০০১০৮৯"}
                </Link>
              </p>
            </div>
          </div>
        </div>

        {/* Mobile Sticky Bottom Bar */}
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-border/80 px-4 py-3 shadow-lg flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <span className="text-xs font-bold text-foreground block truncate">
              {event.title}
            </span>
            <span className="text-[11px] text-foreground-muted block">
              {isClosed
                ? t("applicationClosed")
                : isEn
                  ? `Seats: ${event.seats || 0}`
                  : `আসন: ${toBengaliDigits(event.seats || 0)} টি`}
            </span>
          </div>

          {isClosed ? (
            <button
              disabled
              className="bg-gray-200 text-gray-500 py-2.5 px-4 rounded-xl text-xs font-bold min-h-[44px] cursor-not-allowed shrink-0"
            >
              {t("applicationClosed")}
            </button>
          ) : (
            <a
              href="#apply-section"
              className="btn-glint-primary bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white py-2.5 px-5 rounded-xl text-xs font-bold min-h-[44px] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(0,122,61,0.25)]"
            >
              {t("applyNow")}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
