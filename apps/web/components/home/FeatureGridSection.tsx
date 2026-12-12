"use client";

import React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { SectionHeader } from "../ui/SectionHeader";
import { ArrowRightIcon } from "./IslamicMotifs";

export default function FeatureGridSection() {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = locale === "bn" ? "" : `/${locale}`;

  const features = [
    {
      num: t("feature1Number"),
      title: t("feature1Title"),
      desc: t("feature1Desc"),
      tag: isEn ? "Knowledge & Ethics" : isAr ? "العلم والأخلاق" : "জ্ঞান ও নীতিশিক্ষা",
      href: `${prefix}/about#aims`,
    },
    {
      num: t("feature2Number"),
      title: t("feature2Title"),
      desc: t("feature2Desc"),
      tag: isEn ? "Expert Faculty" : isAr ? "هيئة التدريس" : "বিশেষজ্ঞ অনুষদ",
      href: `${prefix}/about#trainers`,
    },
    {
      num: t("feature3Number"),
      title: t("feature3Title"),
      desc: t("feature3Desc"),
      tag: isEn ? "Modern Auditorium" : isAr ? "قاعة حديثة" : "আধুনিক মিলনায়তন",
      href: `${prefix}/about`,
    },
    {
      num: t("feature4Number"),
      title: t("feature4Title"),
      desc: t("feature4Desc"),
      tag: isEn ? "Digital Certificate" : isAr ? "شهادة رقمية" : "ডিজিটাল সনদ",
      href: `${prefix}/trainee`,
    },
  ];

  return (
    <section
      className="section-padding relative overflow-hidden bg-off-white border-b border-sand"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 pattern-islamic [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_90%)]"
      />
      <div className="container-site relative z-10">
        <SectionHeader
          title={t("featuresTitle")}
          subtitle={t("featuresSubtitle")}
          badge={isEn ? "Key Highlights" : isAr ? "أبرز المزايا" : "অনন্য বৈশিষ্ট্যসমূহ"}
          className="mb-12"
        />

        <div className="flex overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-5 p-3 -m-3 md:p-0 md:m-0 md:grid md:grid-cols-2 md:gap-6">
          {features.map((feature) => (
            <article
              key={feature.num}
              className="min-w-[82vw] sm:min-w-[58vw] md:min-w-0 snap-start group relative overflow-hidden flex flex-col justify-between p-6 sm:p-8 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-[#008E48]/30 hover:shadow-[0_14px_34px_rgba(0,122,61,0.13)]"
            >
              {/* Delicate Inner Islamic Geometric Pattern matching section backdrop */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 pattern-islamic opacity-50 transition-opacity duration-500 group-hover:opacity-85 [mask-image:radial-gradient(circle_at_85%_15%,black_0%,transparent_72%)]"
              />
              <div className="relative z-10">
                {/* Top Index Row: emerald numeral badge */}
                <div className="flex items-center justify-between gap-4 mb-5">
                  <span className="inline-flex items-center justify-center min-w-[3rem] h-10 px-3 rounded-xl bg-brand-800 text-ivory text-lg sm:text-xl font-bold font-sans shadow-xs transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:bg-brand-700 group-hover:ring-2 group-hover:ring-amber-400/45">
                    {feature.num}
                  </span>
                </div>

                <h3 className="text-lg sm:text-xl font-semibold text-ink group-hover:text-brand-800 transition-colors duration-200 font-sans leading-snug">
                  {feature.title}
                </h3>

                <p className="mt-2.5 text-[15px] text-muted leading-relaxed font-sans">
                  {feature.desc}
                </p>
              </div>

              <div className="mt-6 relative z-10">
                <Link
                  href={feature.href}
                  className="group/link btn-sweep-emerald focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                >
                  <span>{t("seeMore")}</span>
                  <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1 group-hover/link:translate-x-1 rtl:group-hover:-translate-x-1 rtl:group-hover/link:-translate-x-1" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
