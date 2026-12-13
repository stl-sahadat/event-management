"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";

export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const locale = useLocale() || "bn";
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const homeHref = locale === "bn" ? "/" : `/${locale}`;

  useEffect(() => {
    if (error) {
      console.error("[LocaleErrorBoundary]", error);
    }
  }, [error]);

  return (
    <div className="min-h-[75vh] bg-[#F7FAF8] flex items-center justify-center px-4 py-16">
      <div className="relative max-w-md w-full bg-white rounded-3xl border border-slate-200/60 shadow-[0_0_32px_rgba(0,122,61,0.09)] p-8 sm:p-10 text-center overflow-hidden">
        {/* Subtle top accent line */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#008E48] via-[#8DC63F] to-[#F0922B]"
        />

        {/* Animated Emblem */}
        <div className="relative mx-auto mb-6 w-20 h-20 flex items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-[#008E48]/12 animate-ping [animation-duration:2.8s]"
          />
          <span
            aria-hidden="true"
            className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-[#EEF8F2] to-[#DCF2E5] border border-[#008E48]/25 flex items-center justify-center text-[#007A3D] shadow-sm animate-bounce [animation-duration:3.2s]"
          >
            <svg
              aria-hidden="true"
              className="w-8 h-8"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M12 8v4" />
              <path d="M12 16h.01" />
            </svg>
          </span>
        </div>

        <h1 className="text-xl sm:text-2xl font-bold font-serif text-[#0F2920] mb-2.5">
          {isEn
            ? "Temporary Technical Issue"
            : isAr
              ? "حدث عطل تقني مؤقت"
              : "সাময়িক কারিগরি ত্রুটি দেখা দিয়েছে"}
        </h1>

        <p className="text-sm text-slate-600 leading-relaxed mb-7">
          {isEn
            ? "We could not load this section cleanly right now. Please try refreshing or return to the homepage."
            : isAr
              ? "تعذر تحميل هذه الصفحة حالياً. يرجى المحاولة مرة أخرى أو العودة إلى الرئيسية."
              : "পেজটি লোড করার সময় সাময়িক অসুবিধা হয়েছে। অনুগ্রহ করে নিচের বাটনে ক্লিক করে পুনরায় চেষ্টা করুন অথবা হোম পেজে ফিরে যান।"}
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white text-sm font-bold shadow-[0_6px_18px_rgba(0,122,61,0.24)] transition-all cursor-pointer min-h-[46px]"
          >
            <svg
              aria-hidden="true"
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
            <span>
              {isEn ? "Try Again" : isAr ? "إعادة المحاولة" : "পুনরায় চেষ্টা করুন"}
            </span>
          </button>

          <Link
            href={homeHref}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-200 bg-white hover:bg-[#F5FAF7] text-[#0F2920] hover:text-[#006648] text-sm font-semibold transition-colors min-h-[46px]"
          >
            <span>
              {isEn ? "Go Home" : isAr ? "الصفحة الرئيسية" : "হোম পেজে যান"}
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
