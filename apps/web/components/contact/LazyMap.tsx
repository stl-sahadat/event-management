"use client";

import React from "react";
import { useLocale, useTranslations } from "next-intl";

const MAP_EMBED_URL =
  "https://maps.google.com/maps?q=As-Sunnah+Foundation+Mosque+Complex,+Shan+Valley,+Satarkul,+Uttar+Badda,+Dhaka&t=&z=16&ie=UTF8&iwloc=&output=embed";

const MAP_OPEN_URL =
  "https://www.google.com/maps/search/?api=1&query=As-Sunnah+Foundation+Mosque+Complex,+Shan+Valley,+Satarkul,+Uttar+Badda,+Dhaka";

export default function LazyMap() {
  const t = useTranslations("Contact");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";

  return (
    <div className="bg-white rounded-3xl border border-slate-200/45 p-6 sm:p-8 shadow-[0_0_26px_rgba(0,122,61,0.085)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-lg sm:text-xl font-bold font-serif text-[#0F2920]">
            {t("interactiveMap")}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {isEn
              ? "As-Sunnah Mosque Complex — Shan Valley, Satarkul, Uttar Badda, Dhaka"
              : isAr
                ? "مجمع مسجد السنة — شان فالي، ستاركول، أوتار بادا، دكا"
                : "আস-সুন্নাহ মসজিদ কমপ্লেক্স — শান ভ্যালি, সাতারকুল, উত্তর বাড্ডা, ঢাকা"}
          </p>
        </div>

        <a
          href={MAP_OPEN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EEF8F2] text-[#006648] hover:bg-[#E2F2E9] border border-[#008E48]/25 text-xs font-bold transition-colors min-h-[44px] cursor-pointer"
        >
          <span>
            {isEn
              ? "Open in Google Maps"
              : isAr
                ? "فتح في خرائط جوجل"
                : "গুগল ম্যাপে দেখুন"}
          </span>
          <span>↗</span>
        </a>
      </div>

      <div className="w-full aspect-video sm:aspect-21/9 rounded-2xl overflow-hidden border border-slate-200/70 shadow-inner relative bg-[#F7F9F8]">
        <iframe
          title={
            isEn
              ? "As-Sunnah Mosque Complex, Shan Valley, Uttar Badda Map"
              : "আস-সুন্নাহ মসজিদ কমপ্লেক্স, শান ভ্যালি, উত্তর বাড্ডা ম্যাপ"
          }
          src={MAP_EMBED_URL}
          width="100%"
          height="100%"
          style={{ border: 0 }}
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full h-full"
        />
      </div>
    </div>
  );
}
