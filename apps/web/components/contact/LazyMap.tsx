"use client";

import React, { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

export default function LazyMap() {
  const t = useTranslations("Contact");
  const isEn = useLocale() === "en";
  const [mapLoaded, setMapLoaded] = useState(false);

  return (
    <div className="bg-white rounded-3xl border border-border/80 p-6 sm:p-8 shadow-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-lg font-bold font-serif text-foreground">
            {t("interactiveMap")}
          </h3>
          <p className="text-xs text-foreground-muted">
            {isEn
              ? "Central Office & Auditorium of As-Sunnah Foundation"
              : "আস-সুন্নাহ ফাউন্ডেশনের কেন্দ্রীয় কার্যালয় ও অডিটোরিয়াম"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setMapLoaded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-surface text-primary hover:bg-emerald-100 border border-primary/20 text-xs font-bold transition-all min-h-[44px] cursor-pointer shadow-xs"
        >
          <span>{mapLoaded ? t("hideMap") : t("loadMap")}</span>
        </button>
      </div>

      {mapLoaded ? (
        <div className="w-full aspect-video sm:aspect-21/9 rounded-2xl overflow-hidden border border-border/60 shadow-inner relative bg-surface-subtle">
          <iframe
            title="As-Sunnah Foundation Location Map"
            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3651.847522568655!2d90.42878077598817!3d23.752814888680196!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3755b80a6b7e51c7%3A0xb36340f1a9b24ce5!2sAs-Sunnah%20Foundation!5e0!3m2!1sen!2sbd!4v1716388412345!5m2!1sen!2sbd"
            width="100%"
            height="100%"
            style={{ border: 0 }}
            allowFullScreen
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="w-full h-full"
          />
        </div>
      ) : (
        <div
          onClick={() => setMapLoaded(true)}
          className="w-full aspect-video sm:aspect-21/9 rounded-2xl border-2 border-dashed border-border hover:border-primary/40 bg-surface-subtle hover:bg-primary-surface/30 transition-all flex flex-col items-center justify-center p-6 text-center cursor-pointer group"
        >
          <div className="w-14 h-14 rounded-2xl bg-primary-surface text-primary flex items-center justify-center text-sm font-bold font-serif mb-3 group-hover:scale-110 transition-transform shadow-xs">
            {isEn ? "Map" : "ম্যাপ"}
          </div>
          <h4 className="font-bold text-foreground font-serif text-base mb-1">
            {isEn
              ? "Interactive Google Map View"
              : "ইন্টারেক্টিভ গুগল ম্যাপ প্রদর্শন"}
          </h4>
          <p className="text-xs text-foreground-muted max-w-sm mb-4 leading-relaxed">
            {isEn
              ? "The map is hidden initially to keep page loading fast and lightweight. Click below to load the map."
              : "পেজের গতি দ্রুত ও ডেটা সাশ্রয়ী রাখতে ম্যাপটি লুকানো রয়েছে। সরাসরি ম্যাপ দেখতে ক্লিক করুন।"}
          </p>
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold shadow-xs">
            <span>{isEn ? "Enable Map" : "ম্যাপ সক্রিয় করুন"}</span>
            <span>→</span>
          </span>
        </div>
      )}
    </div>
  );
}
