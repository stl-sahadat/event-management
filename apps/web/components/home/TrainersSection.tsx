"use client";

import React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { SectionHeader } from "../ui/SectionHeader";
import { Badge } from "../ui/Badge";
import { ArrowRightIcon } from "./IslamicMotifs";
import { localizeTrainer } from "../../lib/localize-content";

export interface TrainerItem {
  id?: string;
  name: string;
  designation?: string;
  bio?: string | null;
  specialization?: string;
  avatarUrl?: string;
  photoUrl?: string | null;
}

interface TrainersSectionProps {
  trainers?: TrainerItem[] | { data?: TrainerItem[]; items?: TrainerItem[] };
}

export default function TrainersSection({ trainers }: TrainersSectionProps) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = locale === "bn" ? "" : `/${locale}`;
  const rawItems: TrainerItem[] = Array.isArray(trainers)
    ? trainers
    : trainers?.data || trainers?.items || [];
  const items: TrainerItem[] = rawItems
    .map(
      (tr) =>
        localizeTrainer(
          tr as unknown as Record<string, unknown>,
          locale,
        ) as unknown as TrainerItem,
    )
    .sort((a, b) => {
      const aIsShaykh = /আহমাদুল্লাহ|ahmadullah|أحمد الله/i.test(a.name || "");
      const bIsShaykh = /আহমাদুল্লাহ|ahmadullah|أحمد الله/i.test(b.name || "");
      if (aIsShaykh && !bIsShaykh) return -1;
      if (!aIsShaykh && bIsShaykh) return 1;
      return 0;
    });

  return (
    <section
      className="section-padding relative overflow-hidden bg-off-white border-b border-sand"
    >
      <img
        src="/assets/islamic-rosette.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute -top-16 -right-16 w-72 h-72 opacity-[0.035]"
      />
      <div className="container-site relative z-10">
        <SectionHeader
          title={t("trainersTitle")}
          subtitle={t("trainersSubtitle")}
          badge={isEn ? "Faculty" : isAr ? "هيئة التدريس" : "অনুষদ পরিচিতি"}
          className="mb-12"
        />

        {items.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-sand text-center text-sm text-muted">
            {isEn
              ? "No trainer profiles have been added yet."
              : "এখনো কোনো প্রশিক্ষক প্রোফাইল যুক্ত করা হয়নি।"}
          </div>
        ) : (
          <div
            className={`grid gap-5 lg:gap-6 ${
              items.length <= 1
                ? "grid-cols-1 max-w-md mx-auto"
                : items.length === 2
                  ? "grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto"
                  : items.length === 3
                    ? "grid-cols-1 md:grid-cols-3"
                    : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
            }`}
          >
            {items.map((trainer, idx) => {
              const fallbackPhoto =
                idx % 2 === 0
                  ? "/images/official/trainer-scholar-1.jpg"
                  : "/images/official/trainer-scholar-2.jpg";
              const displayPhoto = trainer.photoUrl || trainer.avatarUrl || fallbackPhoto;
              return (
              <div
                key={trainer.id || idx}
                className="group relative overflow-hidden p-6 rounded-3xl text-center bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition-shadow duration-300 flex flex-col items-center justify-between"
              >
                <div className="flex flex-col items-center">
                  {/* Dignified Scholarly Photo */}
                  <div className="relative w-18 h-18 rounded-2xl overflow-hidden bg-brand-900 border border-[#008E48]/25 flex items-center justify-center mb-4 shadow-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={displayPhoto}
                      alt={trainer.name}
                      className="w-full h-full object-cover photo-zoom"
                    />
                  </div>

                  <h3 className="text-base font-semibold font-sans text-ink leading-snug">
                    {trainer.name}
                  </h3>

                  <p className="mt-1.5 text-xs text-muted font-sans font-medium leading-relaxed">
                    {trainer.designation ||
                      trainer.bio ||
                      (isEn ? "Trainer & Scholar" : isAr ? "مدرب وعالم" : "প্রশিক্ষক ও স্কলার")}
                  </p>

                  {trainer.specialization && (
                    <Badge variant="gold" size="sm" className="mt-3">
                      {trainer.specialization}
                    </Badge>
                  )}
                </div>

                <div className="mt-6 w-full">
                  <Link
                    href={`${prefix}/about#trainers`}
                    className="group/btn btn-sweep-emerald"
                  >
                    <span>{isEn ? "View Profile" : isAr ? "عرض الملف" : "প্রোফাইল দেখুন"}</span>
                    <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover/btn:translate-x-1" />
                  </Link>
                </div>
              </div>
              );
            })}
          </div>
        )}

        <div className="mt-10 text-center">
          <Link
            href={`${prefix}/about#trainers`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-brand-800 hover:text-brand-600 hover:underline transition-colors min-h-[44px] px-4 py-2"
          >
            <span>{t("allTrainers")}</span>
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
