"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CountUp } from "../motion/CountUp";
import { toBengaliDigits } from "../../lib/date-utils";
import { ArrowRightIcon } from "./IslamicMotifs";

interface IntroStatsSectionProps {
  stats?: {
    eventsCount?: number;
    participantsCount?: number;
    imamParticipants?: number;
    madrasaParticipants?: number;
    otherParticipants?: number;
    trainersCount?: number;
    districtsCount?: number;
  };
}

export default function IntroStatsSection({ stats }: IntroStatsSectionProps) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = locale === "bn" ? "" : `/${locale}`;
  const fmtNum = (n: number) => (isEn || isAr ? String(n) : toBengaliDigits(n));

  const events = stats?.eventsCount ?? 0;
  const imamCount = stats?.imamParticipants ?? 0;
  const madrasaCount = stats?.madrasaParticipants ?? 0;
  const otherCount = stats?.otherParticipants ?? 0;
  const participants = stats?.participantsCount ?? 0;
  const trainers = stats?.trainersCount ?? 0;
  const districts = stats?.districtsCount ?? 64;

  const statItems = [
    {
      label:
        imamCount > 0
          ? isEn
            ? "Imam Trainees"
            : isAr
              ? "الأئمة المتدربون"
              : "ইমাম প্রশিক্ষণার্থী"
          : t("stats.events"),
      value: (
        <CountUp
          end={imamCount > 0 ? imamCount : events}
          suffix="+"
          duration={900}
          locale={locale}
        />
      ),
      description:
        imamCount > 0
          ? isEn
            ? "Participants across Imam & Khatib training batches"
            : isAr
              ? "المشاركون في دورات تدريب الأئمة والخطباء"
              : "ইমাম ও খতীব প্রশিক্ষণ কর্মশালায় অংশগ্রহণকারী"
          : isEn
            ? "Successfully conducted trainings and workshops"
            : isAr
              ? "دورات وورش عمل تم تنفيذها بنجاح"
              : "সফলভাবে আয়োজিত প্রশিক্ষণ ও কর্মশালা",
    },
    {
      label:
        madrasaCount > 0
          ? isEn
            ? "Madrasa Leadership Trainees"
            : isAr
              ? "متدربو إدارة المدارس"
              : "মাদরাসা পরিচালনা প্রশিক্ষণার্থী"
          : t("stats.participants"),
      value: (
        <CountUp
          end={madrasaCount > 0 ? madrasaCount : participants}
          suffix="+"
          duration={1000}
          locale={locale}
        />
      ),
      description:
        madrasaCount > 0
          ? isEn
            ? "Participants in Madrasa governance & education workshops"
            : isAr
              ? "المشاركون في ورش إدارة المدارس والتعليم"
              : "মাদরাসা ব্যবস্থাপনা ও শিক্ষা কর্মশালায় অংশগ্রহণকারী"
          : isEn
            ? "Active and certified trainees across Bangladesh"
            : isAr
              ? "متدربون نشطون ومعتمدون في أنحاء البلاد"
              : "দেশজুড়ে সক্রিয় ও সনদপ্রাপ্ত অংশগ্রহণকারী",
    },
    {
      label:
        otherCount > 0
          ? isEn
            ? "Other Seminar Participants"
            : isAr
              ? "مشاركون آخرون"
              : "অন্যান্য অংশগ্রহণকারী"
          : t("stats.trainers"),
      value: (
        <CountUp
          end={otherCount > 0 ? otherCount : trainers}
          suffix="+"
          duration={950}
          locale={locale}
        />
      ),
      description:
        otherCount > 0
          ? isEn
            ? `Da'wah & specialized seminars (${fmtNum(events)} events, ${fmtNum(trainers)} trainers)`
            : isAr
              ? `ندوات الدعوة والتخصص (${fmtNum(events)} فعالية، ${fmtNum(trainers)} مدرباً)`
              : `দাওয়াহ ও অন্যান্য সেমিনার (${fmtNum(events)}টি ইভেন্ট, ${fmtNum(trainers)} জন প্রশিক্ষক)`
          : isEn
            ? "Nationally and internationally acclaimed scholars"
            : isAr
              ? "علماء بارزون على المستويين الوطني والدولي"
              : "জাতীয় ও আন্তর্জাতিক খ্যাতিসম্পন্ন স্কলার",
    },
    {
      label: t("stats.districts"),
      value: <CountUp end={districts} duration={800} locale={locale} />,
      description: isEn
        ? `Nationwide outreach across all districts (${fmtNum(participants)}+ total capacity)`
        : isAr
          ? `أنشطة ممتدة في جميع المناطق (إجمالي السعة ${fmtNum(participants)}+)`
          : `সারাদেশের প্রতিটি জেলায় বিস্তৃত কার্যক্রম (মোট আসন ${fmtNum(participants)}+)`,
    },
  ];

  return (
    <section className="bg-white border-b border-gray-200/80">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        {/* Institutional Narrative Intro + Large Mosque Complex with Lush Green Backdrop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 text-center lg:text-left">
            <h2 className="text-2xl sm:text-4xl lg:text-[42px] font-semibold font-serif text-brand-950 leading-[1.35] tracking-tight py-1">
              {t("introTitle")}
            </h2>

            <p className="mt-4 text-base sm:text-lg text-ink/80 leading-relaxed font-sans font-normal">
              {t("introSubtitle")}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <Link
                href={`${prefix}/about`}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-800 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors"
              >
                <span>{isEn ? "Learn More About Us" : isAr ? "اعرف المزيد عنا" : "আমাদের সম্পর্কে বিস্তারিত"}</span>
                <ArrowRightIcon className="w-4 h-4" />
              </Link>
              <Link
                href={`${prefix}/events`}
                className="inline-flex items-center gap-2 rounded-xl border border-brand-600/30 bg-off-white hover:bg-lime-100/60 px-5 py-3 text-sm font-bold text-brand-800 transition-colors"
              >
                <span>{isEn ? "Active Events" : isAr ? "الفعاليات الجارية" : "চলমান ইভেন্টসমূহ"}</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="group relative aspect-[4/3] w-full rounded-3xl overflow-hidden border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
              <Image
                src="/assets/images/mosque-complex-v2.jpg"
                alt={isEn ? "As-Sunnah Mosque Complex" : isAr ? "مجمع مسجد السنة" : "আস-সুন্নাহ মসজিদ কমপ্লেক্স"}
                fill
                quality={95}
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-center photo-zoom"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#02241A]/95 via-[#02241A]/75 to-transparent px-5 py-4 pt-10 backdrop-blur-[1px]">
                <p className="text-xs sm:text-sm font-bold text-amber-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                  {isEn
                    ? "As-Sunnah Mosque Complex — Residential Training & Research Center"
                    : isAr
                      ? "مجمع مسجد السنة — مركز التدريب الداخلي والبحوث"
                      : "আস-সুন্নাহ মসজিদ কমপ্লেক্স — আবাসিক প্রশিক্ষণ ও গবেষণা কেন্দ্র"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* DIDAR Dark Emerald Impact Numbers Band */}
      <div className="relative overflow-hidden border-y border-lime-500/20 bg-gradient-to-b from-brand-950 via-brand-900 to-brand-950 py-14 md:py-20 text-ivory shadow-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 pattern-islamic-dark [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_100%)]"
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(141,198,63,0.08),transparent_70%)]" />
        <div className="relative mx-auto grid w-full max-w-7xl gap-6 px-4 sm:px-6 lg:px-8 sm:grid-cols-2 lg:grid-cols-4">
          {statItems.map((item) => (
            <div
              key={item.label}
              data-testid="stat-tile"
              className="group relative overflow-hidden border border-white/15 bg-gradient-to-br from-brand-900/85 via-brand-950/90 to-brand-900/85 p-6 sm:p-8 rounded-2xl shadow-xl transition-colors duration-300"
            >
              <div className="text-4xl sm:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-lime-300 via-lime-500 to-emerald-300 tracking-tight">
                {item.value}
              </div>
              <div className="mt-3 text-lg font-bold text-ivory">
                {item.label}
              </div>
              <div className="mt-1.5 text-sm text-ivory/80 leading-relaxed">
                {item.description}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
