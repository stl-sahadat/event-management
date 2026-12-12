"use client";

import { useLocale } from "next-intl";

export default function Loading() {
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";

  return (
    <div className="min-h-[75vh] bg-off-white flex flex-col items-center justify-center gap-3 px-4 py-20 text-center">
      <div
        aria-hidden="true"
        className="w-8 h-8 rounded-full border-2 border-[#008E48]/25 border-t-[#008E48] animate-spin"
      />
      <p className="text-muted text-sm font-medium">
        {isEn ? "Loading..." : isAr ? "جاري التحميل..." : "লোড হচ্ছে..."}
      </p>
    </div>
  );
}
