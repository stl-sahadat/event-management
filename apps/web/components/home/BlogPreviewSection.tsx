"use client";

import React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { SectionHeader } from "../ui/SectionHeader";
import { toBengaliDigits } from "../../lib/date-utils";
import { localizeArticle } from "../../lib/localize-content";
import { ArrowRightIcon, ClockIcon } from "./IslamicMotifs";

export interface ArticleItem {
  id: string;
  title: string;
  summary?: string;
  content?: string;
  category?: string;
  publishedAt?: string | Date;
  readTime?: string;
}

interface BlogPreviewSectionProps {
  articles?: ArticleItem[] | { data?: ArticleItem[]; items?: ArticleItem[] };
}

export default function BlogPreviewSection({
  articles,
}: BlogPreviewSectionProps) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = locale === "bn" ? "" : `/${locale}`;
  const rawItems: ArticleItem[] = Array.isArray(articles)
    ? articles
    : articles?.data || articles?.items || [];
  const items: ArticleItem[] = rawItems.map(
    (art) =>
      localizeArticle(
        art as unknown as Record<string, unknown>,
        locale,
      ) as unknown as ArticleItem,
  );

  const formatDate = (dateStr?: string | Date) => {
    if (!dateStr) return "";
    try {
      const d = new Date(dateStr);
      if (isEn || isAr) {
        return d.toLocaleDateString(isAr ? "ar-EG" : "en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
      }
      const day = toBengaliDigits(d.getDate());
      const months = [
        "জানুয়ারি",
        "ফেব্রুয়ারি",
        "মার্চ",
        "এপ্রিল",
        "মে",
        "জুন",
        "জুলাই",
        "আগস্ট",
        "সেপ্টেম্বর",
        "অক্টোবর",
        "নভেম্বর",
        "ডিসেম্বর",
      ];
      return `${day} ${months[d.getMonth()]}, ${toBengaliDigits(d.getFullYear())}`;
    } catch {
      return "";
    }
  };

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
          title={t("blogTitle")}
          subtitle={t("blogSubtitle")}
          badge={isEn ? "Thought & Research" : isAr ? "الفكر والبحث" : "চিন্তা ও গবেষণা"}
          className="mb-12"
        />

        {items.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-sand text-center text-sm text-muted">
            {isEn
              ? "No articles have been published yet."
              : "এখনো কোনো প্রবন্ধ প্রকাশিত হয়নি।"}
          </div>
        ) : (
          <div className="flex overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-4 p-3 -m-3 md:p-0 md:m-0 md:grid md:grid-cols-3 md:gap-6">
            {items.map((art) => (
              <div
                key={art.id}
                className="min-w-[82vw] sm:min-w-[58vw] md:min-w-0 snap-start group relative overflow-hidden flex flex-col justify-between p-6 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition-shadow duration-300"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 pattern-islamic opacity-55 [mask-image:radial-gradient(circle_at_85%_15%,black_0%,transparent_72%)]"
                />
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <span className="text-xs font-semibold text-amber-600">
                      {art.category || (isEn ? "Article" : isAr ? "مقال" : "প্রবন্ধ")}
                    </span>
                    <span className="text-xs text-muted font-medium">
                      {formatDate(art.publishedAt)}
                    </span>
                  </div>

                  <h3 className="text-lg font-semibold font-sans text-ink leading-snug line-clamp-2">
                    {art.title}
                  </h3>

                  <p className="mt-2.5 text-[15px] text-muted leading-relaxed font-sans line-clamp-3">
                    {art.summary}
                  </p>

                  {art.readTime && (
                    <div className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted">
                      <ClockIcon className="w-3.5 h-3.5 text-brand-600" />
                      <span>{art.readTime}</span>
                    </div>
                  )}
                </div>

                <div className="mt-6 relative z-10">
                  <Link
                    href={`${prefix}/blog/${art.id}`}
                    className="group/btn btn-sweep-emerald"
                  >
                    <span>{t("readArticle")}</span>
                    <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover/btn:translate-x-1" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-10 text-center">
          <Link
            href={`${prefix}/blog`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-brand-800 hover:text-brand-600 hover:underline transition-colors min-h-[44px] px-4 py-2"
          >
            <span>
              {isEn
                ? "Read All Blog Articles"
                : isAr
                  ? "اقرأ جميع مقالات المدونة"
                  : `${t("allEvents")} এবং সকল ব্লগ নিবন্ধ পড়ুন`}
            </span>
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
