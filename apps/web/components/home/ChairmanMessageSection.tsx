"use client";

import React from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { KhatamSeal } from "./IslamicMotifs";

export default function ChairmanMessageSection() {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";

  return (
    <section
      className="section-padding bg-white border-b border-sand"
    >
      <div className="container-site">
        <div className="w-full rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left Pedestal: Natural Studio Portrait of Shaikh Ahmadullah with Bottom Gradient Overlay */}
          <div className="md:col-span-4 relative min-h-[320px] sm:min-h-[360px] md:min-h-[390px] overflow-hidden bg-brand-950 text-white border-b md:border-b-0 md:border-r border-accent-500/40 group">
            <Image
              src="/assets/images/shaykh-ahmadullah.jpg"
              alt={t("chairmanName")}
              fill
              quality={95}
              sizes="(max-width: 768px) 100vw, 33vw"
              className="object-cover object-top photo-zoom"
            />
            <div
              className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-brand-950/95 via-brand-950/45 to-transparent pointer-events-none"
              aria-hidden="true"
            />
            <div className="absolute inset-x-0 bottom-0 z-10 p-6 sm:p-7 flex flex-col items-start text-left">
              <h3 className="text-xl sm:text-2xl font-bold font-sans !text-white leading-tight">
                {t("chairmanName")}
              </h3>
              <span className="text-xs sm:text-sm text-ivory/85 font-sans font-normal mt-0.5">
                {t("chairmanRole")}
              </span>
            </div>
          </div>

          {/* Right Manuscript Address */}
          <div className="md:col-span-8 relative overflow-hidden p-7 sm:p-10 md:p-12 flex flex-col justify-between bg-gradient-to-br from-white via-white to-off-white">
            <img
              src="/assets/islamic-rosette.svg"
              alt=""
              aria-hidden="true"
              className="pointer-events-none select-none absolute -bottom-16 -right-16 w-60 h-60 opacity-[0.04]"
            />
            <div className="relative z-10">
              <div
                className="inline-flex items-center gap-2 text-brand-600 mb-4"
                aria-hidden="true"
              >
                <KhatamSeal className="w-4 h-4 text-lime-500" />
                <span className="h-[1px] w-12 bg-lime-500/60" />
              </div>

              <blockquote className="text-base sm:text-xl text-ink font-sans leading-relaxed border-l-2 border-brand-600 pl-5 py-1 font-normal">
                {t("chairmanQuote")}
              </blockquote>
            </div>

            <div className="relative z-10 mt-8 pt-4 border-t border-sand flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span className="font-sans font-medium">
                {isEn
                  ? "As-Sunnah Foundation Auditorium & Educational Programs"
                  : isAr
                    ? "قاعة مؤسسة السنة والبرامج التعليمية"
                    : "আস্-সুন্নাহ ফাউন্ডেশন মিলনায়তন ও শিক্ষা কার্যক্রম"}
              </span>
              <span className="inline-flex items-center gap-1.5 text-brand-800 font-semibold">
                <KhatamSeal className="w-3.5 h-3.5 text-lime-500" />
                <span>{isEn ? "Faith & Service" : isAr ? "الإيمان والخدمة" : "বিশ্বাস ও সেবা"}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
