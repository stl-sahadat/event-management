"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/Card";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import { Skeleton } from "@/components/ui/Skeleton";
import { Stagger } from "@/components/motion/Stagger";
import { toBengaliDigits } from "@/lib/date-utils";
import { localizeNotice } from "@/lib/localize-content";

export interface NoticeItem {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  isPublished: boolean;
  expiresAt: string | null;
  eventId: string | null;
  link: string | null;
  createdAt: string;
}

interface NoticeListClientProps {
  locale: string;
  initialNotices?: NoticeItem[];
  initialTotalPages?: number;
  initialCategory?: string;
}

export default function NoticeListClient({
  locale,
  initialNotices,
  initialTotalPages = 1,
}: NoticeListClientProps) {
  const t = useTranslations("Notice");
  const isEn = locale === "en";
  const [notices, setNotices] = useState<NoticeItem[]>(initialNotices || []);
  const [loading, setLoading] = useState(!initialNotices);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [search, setSearch] = useState("");
  const isInitialLoadRef = useRef(Boolean(initialNotices));

  useEffect(() => {
    if (isInitialLoadRef.current && page === 1 && !search.trim()) {
      isInitialLoadRef.current = false;
      return;
    }
    let ignore = false;
    const fetchNotices = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "12",
        });
        if (search.trim()) {
          params.append("search", search.trim());
        }
        const res = await fetch(`/api/notices?${params.toString()}`);
        if (!ignore && res.ok) {
          const json = await res.json();
          const rawData: NoticeItem[] = json.data || [];
          setNotices(
            rawData.map(
              (n) =>
                localizeNotice(
                  n as unknown as Record<string, unknown>,
                  locale,
                ) as unknown as NoticeItem,
            ),
          );
          setTotalPages(json.totalPages || 1);
        }
      } catch {
        // ignore network error
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchNotices();
    return () => {
      ignore = true;
    };
  }, [page, search, locale]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const sortedNotices = useMemo(() => {
    const pinned = notices.filter((n) => n.isPinned);
    const regular = notices.filter((n) => !n.isPinned);
    return [...pinned, ...regular];
  }, [notices]);

  const formatDateBn = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      if (isEn) {
        return d.toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
      }
      const day = toBengaliDigits(d.getDate());
      const monthNames = [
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
      const month = monthNames[d.getMonth()];
      const year = toBengaliDigits(d.getFullYear());
      return `${day} ${month}, ${year}`;
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="min-h-screen bg-off-white">
      <PageHeaderBanner
        title={t("title")}
        subtitle={t("subtitle")}
        imageSrc="/assets/images/hero-auditorium.jpg"
        imageAlt={t("title")}
        className="mb-10"
      />

      <div className="container-site pb-16">

        {/* Search Bar Only (All notices are important, no category filter clutter) */}
        <div className="bg-white rounded-3xl border border-slate-200/45 p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)] mb-8">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row items-center gap-3"
          >
            <div className="relative flex-1 w-full">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="w-full bg-surface-subtle border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-4 py-2.5 text-sm outline-hidden transition-all min-h-[44px] pr-10"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground text-xs p-1"
                  aria-label={isEn ? "Clear search" : "অনুসন্ধান মুছুন"}
                >
                  ✕
                </button>
              )}
            </div>
            <button
              type="submit"
              className="btn-glint-primary w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white text-sm font-bold rounded-xl min-h-[44px] flex items-center justify-center gap-2 shadow-[0_4px_14px_rgba(0,122,61,0.22)] cursor-pointer"
            >
              <span>{t("search")}</span>
            </button>
          </form>
        </div>

        {/* Content Area */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="p-6 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-3"
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-4 w-32" />
                </div>
                <Skeleton className="h-6 w-3/4 rounded-lg" />
                <Skeleton className="h-4 w-full rounded" />
              </div>
            ))}
          </div>
        ) : sortedNotices.length === 0 ? (
          <Card
            variant="outline"
            className="p-12 text-center max-w-lg mx-auto bg-surface-elevated"
          >
            <h3 className="text-lg font-bold font-serif text-foreground mb-1">
              {t("noNotices")}
            </h3>
            <p className="text-xs text-foreground-muted leading-relaxed">
              {isEn
                ? "No notices match your search query. Please try a different keyword."
                : "অনুসন্ধানের ফলাফলে কোনো নোটিশ পাওয়া যায়নি। দয়া করে ভিন্ন শব্দ দিয়ে অনুসন্ধান করুন।"}
            </p>
          </Card>
        ) : (
          <Stagger delayStep={30} className="space-y-4">
            {sortedNotices.map((notice) => (
              <Card
                key={notice.id}
                variant="elevated"
                className={`relative overflow-hidden p-5 sm:p-6 rounded-3xl bg-white border shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition-shadow duration-300 group flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  notice.isPinned
                    ? "border-[#008E48]/30"
                    : "border-slate-200/45"
                }`}
              >
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {notice.isPinned && (
                      <span className="inline-flex items-center gap-1 font-bold text-[#006648]">
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          className="w-3.5 h-3.5 text-[#008E48]"
                        >
                          <path d="M9.653 2.587a1 1 0 0 1 1.414 0l6.346 6.346a1 1 0 0 1-1.414 1.414l-.707-.707-3.536 3.536v3.172a1 1 0 0 1-1.707.707l-2.475-2.475-3.182 3.182a.75.75 0 1 1-1.06-1.06l3.181-3.182-2.475-2.475a1 1 0 0 1 .707-1.707h3.172l3.536-3.536-.707-.707a1 1 0 0 1 0-1.414Z" />
                        </svg>
                        <span>{t("pinned")}</span>
                      </span>
                    )}
                    <span className="text-slate-500 font-medium">
                      {formatDateBn(notice.createdAt)}
                    </span>
                    {notice.eventId && (
                      <Link
                        href={`${locale === "bn" ? "" : `/${locale}`}/events/${notice.eventId}`}
                        className="inline-flex items-center gap-1 text-[#006648] hover:text-[#008E48] hover:underline underline-offset-4 font-bold transition-colors"
                      >
                        <span>{t("eventLink")}</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    )}
                  </div>

                  <h2 className="text-base sm:text-xl font-bold font-serif text-[#0F2920] leading-snug">
                    <Link
                      href={`${locale === "bn" ? "" : `/${locale}`}/notice/${notice.id}`}
                      className="hover:text-[#006648] transition-colors"
                    >
                      {notice.title}
                    </Link>
                  </h2>

                  <div
                    className="text-foreground-muted text-xs sm:text-sm line-clamp-2 leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: notice.content }}
                  />
                </div>

                <div className="sm:shrink-0 flex items-center justify-between sm:justify-end gap-4 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <span className="sm:hidden text-[11px] text-foreground-subtle font-mono">
                    #{notice.id.slice(0, 8)}
                  </span>
                  <Link
                    href={`${locale === "bn" ? "" : `/${locale}`}/notice/${notice.id}`}
                    className="btn-sweep-emerald !w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-xs font-bold min-h-[44px] gap-1.5"
                  >
                    <span>{t("readMore")}</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </Card>
            ))}
          </Stagger>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex justify-center items-center gap-3 mt-10 pt-6 border-t border-border/60">
            <button
              type="button"
              onClick={() => handlePageChange(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="px-4 py-2 border border-border rounded-xl text-xs sm:text-sm font-semibold disabled:opacity-40 hover:bg-surface-subtle transition-colors min-h-[44px] cursor-pointer"
            >
              ← {t("prevPage")}
            </button>
            <span className="text-xs sm:text-sm text-foreground-muted px-2 font-mono">
              {isEn
                ? `Page ${page} / ${totalPages}`
                : `পাতা ${toBengaliDigits(page)} / ${toBengaliDigits(totalPages)}`}
            </span>
            <button
              type="button"
              onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              className="px-4 py-2 border border-border rounded-xl text-xs sm:text-sm font-semibold disabled:opacity-40 hover:bg-surface-subtle transition-colors min-h-[44px] cursor-pointer"
            >
              {t("nextPage")} →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
