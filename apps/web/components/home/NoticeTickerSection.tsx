"use client";

import React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Ticker } from "../motion/Ticker";
import { toBengaliDigits } from "../../lib/date-utils";
import { localizeNotice } from "../../lib/localize-content";
import { ArrowRightIcon, KhatamSeal } from "./IslamicMotifs";

export interface NoticeItem {
  id: string;
  title: string;
  publishedAt?: string | Date;
  isPinned?: boolean;
}

interface NoticeTickerSectionProps {
  notices?: NoticeItem[];
}

export default function NoticeTickerSection({
  notices,
}: NoticeTickerSectionProps) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const prefix = locale === "bn" ? "" : `/${locale}`;

  const items = (Array.isArray(notices) ? notices : []).map(
    (n) =>
      localizeNotice(
        n as unknown as Record<string, unknown>,
        locale,
      ) as unknown as NoticeItem,
  );

  const formatDate = (dateStr?: string | Date) => {
    if (!dateStr) return "";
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
      const months = [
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
      const month = months[d.getMonth()];
      const year = toBengaliDigits(d.getFullYear());
      return `${day} ${month}, ${year}`;
    } catch {
      return "";
    }
  };

  return (
    <section className="bg-sand/80 border-y border-brand-800/12 py-3 px-4 select-none">
      <div className="w-full max-w-7xl mx-auto px-2 sm:px-4 lg:px-6 flex flex-col md:flex-row items-stretch md:items-center gap-3 sm:gap-5">
        {/* Clean Unboxed Label */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="size-2 rounded-full bg-brand-600 shrink-0" />
          <span className="font-sans text-sm sm:text-base font-bold text-brand-900">
            {t("importantUpdates")}
          </span>
        </div>

        {/* Seamless Ticker Ribbon (No Boxes, No Emojis) */}
        <div className="flex-1 overflow-hidden min-h-[40px] flex items-center">
          {items.length === 0 ? (
            <div className="w-full py-1.5 text-sm text-brand-800/80 font-sans">
              {isEn
                ? "No new notices have been published yet."
                : "বর্তমানে কোনো নতুন বিজ্ঞপ্তি প্রকাশিত হয়নি।"}
            </div>
          ) : (
            <Ticker
              speedSeconds={24}
              className="py-1 [mask-image:linear-gradient(to_right,transparent,black_24px,black_calc(100%-24px),transparent)]"
              items={items.map((item) => (
                <Link
                  key={item.id}
                  href={`${prefix}/notice/${item.id}`}
                  prefetch={false}
                  className="inline-flex items-center gap-2.5 text-sm sm:text-[15px] text-brand-950 hover:text-brand-600 transition-colors py-1 px-2 group font-sans font-medium"
                >
                  {formatDate(item.publishedAt) ? (
                    <span className="text-muted text-xs sm:text-sm font-medium">
                      ({formatDate(item.publishedAt)})
                    </span>
                  ) : null}
                  <span className="font-semibold group-hover:underline">
                    {item.title}
                  </span>
                  <span className="text-brand-600/50 mx-3">•</span>
                </Link>
              ))}
            />
          )}
        </div>

        {/* Clean Unboxed All Notices Link */}
        <div className="shrink-0 text-right md:text-left">
          <Link
            href={`${prefix}/notice`}
            prefetch={false}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-800 hover:text-brand-600 hover:underline transition-colors shrink-0"
          >
            <span>{t("seeAllNotices")}</span>
            <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
