"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/Card";
import { FilterSelector } from "@/components/ui/FilterSelector";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import { Skeleton } from "@/components/ui/Skeleton";
import { Stagger } from "@/components/motion/Stagger";
import { toBengaliDigits } from "@/lib/date-utils";
import { localizeArticle, localizeText } from "@/lib/localize-content";

export interface ArticleItem {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  status: string;
  publishedAt: string | null;
  createdAt: string;
}

interface BlogListClientProps {
  locale: string;
  initialArticles?: ArticleItem[];
  initialCategories?: string[];
  initialTotalPages?: number;
}

export default function BlogListClient({
  locale,
  initialArticles,
  initialCategories,
  initialTotalPages = 1,
}: BlogListClientProps) {
  const t = useTranslations("Blog");
  const isEn = locale === "en";
  const [articles, setArticles] = useState<ArticleItem[]>(
    initialArticles || [],
  );
  const [categories, setCategories] = useState<string[]>(
    initialCategories || [],
  );
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [loading, setLoading] = useState(!initialArticles);
  const isInitialLoadRef = useRef(Boolean(initialArticles));

  useEffect(() => {
    if (initialCategories && initialCategories.length > 0) return;
    let ignore = false;
    fetch("/api/articles/categories")
      .then((res) => (res.ok ? res.json() : []))
      .then((cats) => {
        if (!ignore) {
          setCategories(
            Array.isArray(cats)
              ? cats.map((c: string) => localizeText(c, locale))
              : [],
          );
        }
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [initialCategories, locale]);

  useEffect(() => {
    if (
      isInitialLoadRef.current &&
      page === 1 &&
      !selectedCategory &&
      !search.trim()
    ) {
      isInitialLoadRef.current = false;
      return;
    }
    let ignore = false;
    const fetchArticles = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "9",
        });
        if (selectedCategory) params.append("category", selectedCategory);
        if (search.trim()) params.append("search", search.trim());

        const res = await fetch(`/api/articles?${params.toString()}`);
        if (!ignore && res.ok) {
          const json = await res.json();
          const rawList: ArticleItem[] = json.data || [];
          setArticles(
            rawList.map(
              (a) =>
                localizeArticle(
                  a as unknown as Record<string, unknown>,
                  locale,
                ) as unknown as ArticleItem,
            ),
          );
          setTotalPages(json.totalPages || 1);
        }
      } catch {
        // ignore
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchArticles();
    return () => {
      ignore = true;
    };
  }, [page, selectedCategory, search, locale]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
  };

  const handleCategorySelect = (cat: string) => {
    setSelectedCategory(cat);
    setPage(1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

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
        imageSrc="/assets/images/training-workshop.jpg"
        imageAlt={t("title")}
        className="mb-10"
      />

      <div className="container-site pb-16">

        {/* Filter and Search Bar (Screenshot 6 Style) */}
        <div className="mb-8 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Search Box (Left) */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center gap-2 w-full md:w-auto"
          >
            <div className="relative flex-1 md:w-72">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="w-full bg-white border border-gray-200 focus:border-[#008E48] focus:ring-2 focus:ring-[#008E48]/15 rounded-xl px-4 py-2.5 text-xs sm:text-sm shadow-[0_2px_10px_-2px_rgba(0,0,0,0.05)] outline-hidden transition-all min-h-[44px] pr-8"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground text-xs"
                  aria-label={isEn ? "Clear search" : "অনুসন্ধান মুছুন"}
                >
                  ✕
                </button>
              )}
            </div>
            <button
              type="submit"
              className="btn-glint-primary px-4 py-2.5 bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white text-xs sm:text-sm font-bold rounded-xl min-h-[44px] flex items-center justify-center shadow-[0_4px_14px_rgba(0,122,61,0.22)] cursor-pointer"
            >
              {t("search")}
            </button>
          </form>

          {/* Categories Navigation (Inline Pills on Desktop, Compact Popup Dropdown on Mobile) */}
          <FilterSelector
            options={[
              { id: "", label: t("allCategories") },
              ...categories.map((cat) => ({ id: cat, label: cat })),
            ]}
            value={selectedCategory}
            onChange={handleCategorySelect}
            ariaLabel={t("allCategories")}
          />
        </div>

        {/* Articles Grid (Featured Split Card + 3-Col Clean Grid) */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="p-6 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-4"
              >
                <Skeleton className="aspect-[16/10] w-full rounded-xl" />
                <Skeleton className="h-6 w-5/6 rounded-lg" />
                <Skeleton className="h-4 w-full rounded" />
                <Skeleton className="h-4 w-3/4 rounded" />
              </div>
            ))}
          </div>
        ) : articles.length === 0 ? (
          <Card
            variant="outline"
            className="p-12 text-center max-w-lg mx-auto bg-surface-elevated"
          >
            <h3 className="text-lg font-bold font-serif text-foreground mb-1">
              {t("noPosts")}
            </h3>
            <p className="text-xs text-foreground-muted leading-relaxed">
              {isEn
                ? "No articles found in the selected category right now."
                : "নির্বাচিত ক্যাটাগরিতে এই মুহূর্তে কোনো প্রবন্ধ পাওয়া যায়নি।"}
            </p>
          </Card>
        ) : (
          (() => {
            const coverFallbacks = [
              "/images/events/imam-training-closing-ceremony.jpg",
              "/images/events/sheikh-ahmadullah-dawah-training.jpg",
              "/images/events/islamic-economics-multimedia-class.jpg",
              "/images/events/trainee-interactive-workshop.jpg",
            ];
            const featured = articles[0];
            const rest = articles.slice(1);
            return (
              <div className="space-y-8">
                {featured && (
                  <Link
                    href={`${locale === "bn" ? "" : `/${locale}`}/blog/${featured.id}`}
                    className="group grid grid-cols-1 md:grid-cols-12 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition-shadow duration-300 overflow-hidden"
                  >
                    <div className="md:col-span-6 aspect-[16/10] md:aspect-auto md:min-h-[280px] overflow-hidden bg-brand-950">
                      <img
                        src={coverFallbacks[0]}
                        alt={featured.title}
                        className="w-full h-full object-cover photo-zoom group-hover:brightness-95"
                      />
                    </div>
                    <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-center">
                      <h2 className="text-xl sm:text-2xl font-bold font-sans text-ink leading-snug line-clamp-2">
                        {featured.title}
                      </h2>
                      <div
                        className="mt-3 text-muted text-sm line-clamp-3 leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: featured.content }}
                      />
                      <span className="mt-5 text-xs font-medium text-muted">
                        {formatDateBn(featured.publishedAt || featured.createdAt)}
                      </span>
                    </div>
                  </Link>
                )}

                {rest.length > 0 && (
                  <Stagger
                    delayStep={60}
                    className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                  >
                    {rest.map((article, idx) => (
                      <Link
                        key={article.id}
                        href={`${locale === "bn" ? "" : `/${locale}`}/blog/${article.id}`}
                        className="group rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition-shadow duration-300 overflow-hidden flex flex-col"
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-brand-950">
                          <img
                            src={coverFallbacks[(idx + 1) % coverFallbacks.length]}
                            alt={article.title}
                            loading="lazy"
                            className="w-full h-full object-cover photo-zoom group-hover:brightness-95"
                          />
                        </div>
                        <div className="p-6 flex-1 flex flex-col justify-between">
                          <div>
                            <h2 className="text-lg font-bold font-sans text-ink leading-snug line-clamp-2">
                              {article.title}
                            </h2>
                            <div
                              className="mt-2.5 text-muted text-xs sm:text-sm line-clamp-3 leading-relaxed"
                              dangerouslySetInnerHTML={{ __html: article.content }}
                            />
                          </div>
                          <span className="mt-4 text-xs font-medium text-muted">
                            {formatDateBn(article.publishedAt || article.createdAt)}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </Stagger>
                )}
              </div>
            );
          })()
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
