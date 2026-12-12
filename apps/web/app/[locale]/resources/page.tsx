"use client";

// Module: Trainee & Member Resource Library
// Purpose: Public/authenticated participant view of assigned digital library resources with PDF previews and signed expiring access
// Key Features: Card grid, category filtering, PDF preview modal, signed URL generation for view & download actions

import React, { useState, useEffect } from "react";
import { useLocale } from "next-intl";
import { traineeFetch } from "../../../lib/trainee-auth";
import { toBengaliDigits } from "@/lib/date-utils";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import { FilterSelector } from "@/components/ui/FilterSelector";

const PAGE_BATCH_SIZE = 10;

type ResourceCopy = {
  title: string;
  subtitle: string;
  filterAria: string;
  all: string;
  emptyTitle: string;
  emptyDesc: string;
  topicPrefix: string;
  previewCta: string;
  readLabel: string;
  readBtn: string;
  preparingBtn: string;
  downloadBtn: string;
  closeBtn: string;
  secureDownload: string;
  seeMore: string;
  moreRemaining: (count: number) => string;
  types: Record<string, string>;
};

const RESOURCES_COPY: Record<"bn" | "en" | "ar", ResourceCopy> = {
  bn: {
    title: "ডিজিটাল রিসোর্স লাইব্রেরি",
    subtitle:
      "আস-সুন্নাহ ফাউন্ডেশন কর্তৃক প্রকাশিত অনুমোদিত খুতবা, বই, গবেষণাপত্র ও প্রেজেন্টেশন সংগ্রহশালা।",
    filterAria: "রিসোর্স ক্যাটাগরি ফিল্টার",
    all: "সব রিসোর্স",
    emptyTitle: "কোনো রিসোর্স পাওয়া যায়নি",
    emptyDesc: "বর্তমানে কোনো ডিজিটাল রিসোর্স বা খুতবা আপলোড করা নেই।",
    topicPrefix: "বিষয়:",
    previewCta: "প্রিভিউ দেখতে ক্লিক করুন →",
    readLabel: "পঠিত:",
    readBtn: "পড়ুন",
    preparingBtn: "প্রস্তুত হচ্ছে...",
    downloadBtn: "ডাউনলোড",
    closeBtn: "বন্ধ করুন",
    secureDownload: "নিরাপদ ডাউনলোড করুন",
    seeMore: "আরও দেখুন",
    moreRemaining: (count) => `(${toBengaliDigits(count)}টি বাকি)`,
    types: {
      KHUTBA_PDF: "জুমুআ খুতবা (PDF)",
      BOOK_PDF: "বই ও নির্দেশিকা (PDF)",
      SLIDE_DECK: "প্রেজেন্টেশন স্লাইড",
      ARTICLE: "গবেষণা প্রবন্ধ",
      VIDEO: "ভিডিও লেকচার",
    },
  },
  en: {
    title: "Digital Resource Library",
    subtitle:
      "Verified khutbahs, books, research papers, and presentation slides published by As-Sunnah Foundation.",
    filterAria: "Resource category filter",
    all: "All Resources",
    emptyTitle: "No resources found",
    emptyDesc:
      "No digital resources or khutbahs are currently available in this category.",
    topicPrefix: "Topic:",
    previewCta: "Click to view preview →",
    readLabel: "Read:",
    readBtn: "Read",
    preparingBtn: "Preparing...",
    downloadBtn: "Download",
    closeBtn: "Close",
    secureDownload: "Download Safely",
    seeMore: "See More",
    moreRemaining: (count) => `(${count} remaining)`,
    types: {
      KHUTBA_PDF: "Jumuah Khutbah (PDF)",
      BOOK_PDF: "Books & Guides (PDF)",
      SLIDE_DECK: "Presentation Slides",
      ARTICLE: "Research Articles",
      VIDEO: "Video Lectures",
    },
  },
  ar: {
    title: "مكتبة الموارد الرقمية",
    subtitle:
      "مجموعة معتمدة من خطب الجمعة والكتب والأوراق البحثية والعروض التقديمية الصادرة عن مؤسسة السنة.",
    filterAria: "تصفية فئات الموارد",
    all: "جميع الموارد",
    emptyTitle: "لم يتم العثور على موارد",
    emptyDesc: "لا توجد موارد رقمية أو خطب متاحة حالياً في هذه الفئة.",
    topicPrefix: "الموضوع:",
    previewCta: "انقر للمعاينة ←",
    readLabel: "تمت القراءة:",
    readBtn: "قراءة",
    preparingBtn: "جارٍ التحضير...",
    downloadBtn: "تحميل",
    closeBtn: "إغلاق",
    secureDownload: "تحميل آمن",
    seeMore: "عرض المزيد",
    moreRemaining: (count) => `(${count} متبقي)`,
    types: {
      KHUTBA_PDF: "خطب الجمعة (PDF)",
      BOOK_PDF: "الكتب والأدلة (PDF)",
      SLIDE_DECK: "شرائح العرض",
      ARTICLE: "المقالات البحثية",
      VIDEO: "محاضرات مرئية",
    },
  },
};

interface LibraryResource {
  id: string;
  title: string;
  type: string;
  topic: string;
  publishDate: string;
  fileUrl: string;
  previewUrl?: string;
  userAccess?: {
    openedAt?: string | null;
    downloadedAt?: string | null;
  };
}

const initialLibrary: LibraryResource[] = [];

export default function TraineeResourceLibraryPage() {
  const locale = useLocale();
  const safeLocale: "bn" | "en" | "ar" =
    locale === "en" || locale === "ar" ? locale : "bn";
  const copy = RESOURCES_COPY[safeLocale];
  const [resources, setResources] = useState<LibraryResource[]>(initialLibrary);
  const [previewResource, setPreviewResource] =
    useState<LibraryResource | null>(null);
  const [activeTab, setActiveTab] = useState<string>("ALL");
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_BATCH_SIZE);
  const [isProcessing, setIsProcessing] = useState<string | null>(null);

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab);
    setVisibleCount(PAGE_BATCH_SIZE);
  };

  useEffect(() => {
    fetch("/api/resources")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.items)) {
          setResources(data.items);
        }
      })
      .catch(() => {});
  }, []);

  const handleAccess = async (
    resourceId: string,
    action: "view" | "download",
  ) => {
    setIsProcessing(`${resourceId}-${action}`);
    try {
      const res = await traineeFetch(
        `/api/resources/${resourceId}/signed-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        },
      );

      if (res.ok) {
        const { signedUrl } = await res.json();
        if (action === "download") {
          window.location.assign(signedUrl);
        } else {
          window.open(signedUrl, "_blank");
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        alert(
          errData.message ||
            "অ্যাক্সেস অনুমোদিত নয় বা আপনার প্রোফাইল নির্ধারিত অডিয়েন্সে অন্তর্ভুক্ত নয়।",
        );
      }
    } catch {
      alert("সংযোগ স্থাপন করা যায়নি");
    } finally {
      setIsProcessing(null);
    }
  };

  const filtered = resources.filter(
    (item) => activeTab === "ALL" || item.type === activeTab,
  );
  const visibleItems = filtered.slice(0, visibleCount);
  const remainingCount = Math.max(0, filtered.length - visibleItems.length);
  const dateLocale =
    safeLocale === "bn" ? "bn-BD" : safeLocale === "ar" ? "ar-SA" : "en-US";

  return (
    <div className="min-h-screen bg-off-white">
      <PageHeaderBanner
        title={copy.title}
        subtitle={copy.subtitle}
        imageSrc="/images/events/islamic-economics-multimedia-class.jpg"
        imageAlt={copy.title}
      />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        {/* Filter Pills */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
          <FilterSelector
            options={[
              { id: "ALL", label: copy.all },
              { id: "KHUTBA_PDF", label: copy.types.KHUTBA_PDF },
              { id: "BOOK_PDF", label: copy.types.BOOK_PDF },
              { id: "SLIDE_DECK", label: copy.types.SLIDE_DECK },
              { id: "ARTICLE", label: copy.types.ARTICLE },
              { id: "VIDEO", label: copy.types.VIDEO },
            ]}
            value={activeTab}
            onChange={handleTabChange}
            ariaLabel={copy.filterAria}
          />
        </div>

      {/* Resource Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] rounded-3xl p-12 text-center text-gray-500">
          <p className="text-base font-semibold text-gray-700 mb-1">
            {copy.emptyTitle}
          </p>
          <p className="text-xs text-gray-500">
            {copy.emptyDesc}
          </p>
        </div>
      ) : (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleItems.map((item) => {
            const typeLabel = copy.types[item.type] || item.type;
            return (
              <div
                key={item.id}
                className="group relative bg-white border border-slate-200/45 rounded-3xl overflow-hidden shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_0_38px_rgba(0,122,61,0.16)] hover:border-[#008E48]/35 transition-[border-color,box-shadow] duration-300 flex flex-col justify-between"
              >
                {/* Branded As-Sunnah Emerald Cover Preview */}
                <button
                  type="button"
                  data-testid="resource-card-preview"
                  onClick={() => setPreviewResource(item)}
                  className="relative overflow-hidden bg-gradient-to-br from-[#062E22] via-[#094834] to-[#005C2E] p-5 cursor-pointer flex flex-col items-center justify-center min-h-[156px] w-full text-center"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 pattern-islamic-dark opacity-70 transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(244,163,64,0.16),transparent_68%)] opacity-80 group-hover:opacity-100 transition-opacity duration-300"
                  />
                  <div className="relative z-10 flex flex-col items-center space-y-2">
                    <span className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 text-[#FDE8CB] flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform duration-300">
                      <svg
                        aria-hidden="true"
                        className="w-5 h-5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                        />
                      </svg>
                    </span>
                    <span className="text-[11px] font-bold tracking-wide text-[#FDE8CB] bg-[#F0922B]/20 px-3 py-0.5 rounded-full border border-[#F4A340]/45">
                      {typeLabel}
                    </span>
                    <p className="text-xs font-semibold text-white/95 truncate max-w-[260px]">
                      {item.topic}
                    </p>
                    <span className="text-[11px] font-medium text-emerald-200/90 group-hover:text-white transition-colors">
                      {copy.previewCta}
                    </span>
                  </div>
                </button>

                {/* Details */}
                <div className="p-5 sm:p-6 space-y-3 flex-1 flex flex-col justify-between bg-white relative">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 pattern-islamic opacity-40 [mask-image:radial-gradient(circle_at_90%_90%,black_0%,transparent_65%)]"
                  />
                  <div className="relative z-10">
                    <h3 className="font-bold text-[#0F2920] text-base leading-snug group-hover:text-[#006648] transition-colors line-clamp-2">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
                      {copy.topicPrefix} {item.topic}
                    </p>
                  </div>

                  {item.userAccess?.openedAt && (
                    <div className="relative z-10 text-[11px] text-[#006648] bg-[#E8F6EE] px-2.5 py-1 rounded-xl border border-[#008E48]/20 font-semibold">
                      {copy.readLabel}{" "}
                      {new Date(item.userAccess.openedAt).toLocaleDateString(
                        dateLocale,
                      )}
                    </div>
                  )}

                  {/* Action Buttons (Preserved layout, smooth hover animation added) */}
                  <div className="relative z-10 grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleAccess(item.id, "view")}
                      disabled={Boolean(isProcessing)}
                      className="btn-sweep-emerald !w-full text-xs sm:text-sm font-bold cursor-pointer active:scale-95 disabled:opacity-60"
                    >
                      <span>
                        {isProcessing === `${item.id}-view`
                          ? copy.preparingBtn
                          : copy.readBtn}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAccess(item.id, "download")}
                      disabled={Boolean(isProcessing)}
                      className="px-3 py-2 rounded-xl border border-slate-200/80 bg-[#F7FAF8] hover:bg-[#E2F5EB] hover:text-[#006648] hover:border-[#008E48]/35 text-[#0F2920] text-xs sm:text-sm font-semibold transition-colors duration-200 active:scale-[0.985] text-center cursor-pointer min-h-[42px] disabled:opacity-60"
                    >
                      {isProcessing === `${item.id}-download`
                        ? "..."
                        : copy.downloadBtn}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {remainingCount > 0 && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + PAGE_BATCH_SIZE)}
              className="btn-sweep-emerald !px-7 !py-3 rounded-2xl text-sm font-bold cursor-pointer inline-flex items-center gap-2"
            >
              <span>{copy.seeMore}</span>
              <span className="text-xs opacity-85">
                {copy.moreRemaining(remainingCount)}
              </span>
            </button>
          </div>
        )}
        </>
      )}

      {/* PDF Preview Modal */}
      {previewResource && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_34px_rgba(0,122,61,0.18)] max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold text-[#006648] uppercase bg-[#E8F6EE] px-2.5 py-0.5 rounded-full border border-[#008E48]/20">
                  {copy.types[previewResource.type] || previewResource.type}
                </span>
                <h3 className="text-base font-bold text-[#0F2920] mt-1.5">
                  {previewResource.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {copy.topicPrefix} {previewResource.topic}
                </p>
              </div>
              <button
                type="button"
                aria-label={copy.closeBtn}
                onClick={() => setPreviewResource(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Embedded SVG Preview from API */}
            <div className="border border-gray-200 rounded-lg p-2 bg-slate-900 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/resources/${previewResource.id}/preview`}
                alt="Document Preview"
                className="w-full max-h-56 object-contain"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPreviewResource(null)}
                className="btn-sweep-emerald !px-4 !py-2 text-xs font-semibold cursor-pointer"
              >
                {copy.closeBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = previewResource.id;
                  setPreviewResource(null);
                  handleAccess(id, "download");
                }}
                className="btn-glint-primary !px-5 !py-2 text-xs font-bold cursor-pointer"
              >
                {copy.secureDownload}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
