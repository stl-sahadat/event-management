"use client";

import React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { SectionHeader } from "../ui/SectionHeader";
import { ArrowRightIcon } from "./IslamicMotifs";
import {
  formatEventTypeLocalized,
  localizeText,
} from "../../lib/localize-content";

export interface PastEventItem {
  id?: string;
  title: string;
  summary: string;
  dateStr?: string;
  category?: string;
  traineesCount?: string;
  bannerUrl?: string | null;
}

interface FeaturedPastEventsProps {
  events?: PastEventItem[] | { data?: PastEventItem[] };
}

export default function FeaturedPastEventsSection({
  events: propEvents,
}: FeaturedPastEventsProps) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = locale === "bn" ? "" : `/${locale}`;

  const rawItems: PastEventItem[] = Array.isArray(propEvents)
    ? propEvents
    : propEvents?.data || [];

  const items: PastEventItem[] = rawItems.map((ev) => ({
    ...ev,
    title: localizeText(ev.title, locale),
    summary: localizeText(ev.summary, locale),
    dateStr: ev.dateStr ? localizeText(ev.dateStr, locale) : ev.dateStr,
    category: ev.category
      ? formatEventTypeLocalized(localizeText(ev.category, locale), locale)
      : ev.category,
    traineesCount: ev.traineesCount
      ? localizeText(ev.traineesCount, locale)
      : ev.traineesCount,
  }));

  return (
    <section
      className="section-padding relative overflow-hidden bg-off-white border-b border-sand"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 pattern-islamic [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_90%)]"
      />
      <div className="container-site relative z-10">
        <SectionHeader
          title={t("pastEventsTitle")}
          subtitle={t("pastEventsSubtitle")}
          badge={isEn ? "Completed" : isAr ? "مكتمل" : "সফল আয়োজন"}
          className="mb-12"
        />

        {items.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-sand text-center text-sm text-muted">
            {isEn
              ? "No completed training archive records have been added yet."
              : "এখনো কোনো সম্পন্ন প্রশিক্ষণের আর্কাইভ যুক্ত করা হয়নি।"}
          </div>
        ) : (
          <div className="flex overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-4 p-3 -m-3 md:p-0 md:m-0 md:grid md:grid-cols-3 md:gap-6">
            {items.map((event, idx) => (
              <div
                key={event.id || idx}
                className="min-w-[82vw] sm:min-w-[58vw] md:min-w-0 snap-start group relative flex flex-col justify-between overflow-hidden rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition-shadow duration-300"
              >
                {event.bannerUrl && (
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-brand-950">
                    <img
                      src={event.bannerUrl}
                      alt={event.title}
                      loading="lazy"
                      className="h-full w-full object-cover photo-zoom"
                    />
                  </div>
                )}
                <div className="p-6 flex flex-col flex-1 justify-between">
                <div>
                  <span className="inline-block text-xs font-semibold text-amber-600 mb-2">
                    {event.category || (isEn ? "Regular Programs" : isAr ? "برامج منتظمة" : "নিয়মিত কার্যক্রম")}
                  </span>

                  <h3 className="text-lg font-bold font-sans text-ink leading-snug line-clamp-1">
                    {event.title}
                  </h3>

                  <p className="mt-2 text-sm text-muted leading-relaxed font-sans line-clamp-2">
                    {event.summary}
                  </p>
                </div>

                <div className="mt-5">
                  <Link
                    href={
                      event.id
                        ? `${prefix}/events/${event.id}`
                        : `${prefix}/events/archive`
                    }
                    className="group/btn btn-sweep-emerald"
                  >
                    <span>{t("viewDetails")}</span>
                  </Link>
                </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-10 text-center">
          <Link
            href={`${prefix}/events/archive`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-brand-800 hover:text-brand-600 hover:underline transition-colors min-h-[44px] px-4 py-2"
          >
            <span>
              {isEn
                ? "View Full Archive & Past Event Albums"
                : isAr
                  ? "عرض الأرشيف الكامل وألبومات الفعاليات"
                  : `${t("allEvents")} এবং সম্পন্ন প্রশিক্ষণ অ্যালবাম দেখুন`}
            </span>
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
