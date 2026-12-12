"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";

export interface CircularTickerItem {
  id: string;
  slug: string;
  title: string;
  state: "COMING_SOON" | "OPEN" | "CLOSING_SOON" | string;
  daysLeft: number;
  applicationWindowStart: string;
  applicationWindowEnd: string;
}

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
const BN_MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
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

function toBnDigits(val: number | string): string {
  return String(val).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

function formatBnDate(iso: string): string {
  try {
    const d = new Date(iso);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }).formatToParts(d);
    const day = parts.find((p) => p.type === "day")?.value || "1";
    const monthIdx =
      Number(parts.find((p) => p.type === "month")?.value || "1") - 1;
    const year = parts.find((p) => p.type === "year")?.value || "2026";
    return `${toBnDigits(day)} ${BN_MONTHS[monthIdx] || ""} ${toBnDigits(year)}`;
  } catch {
    return iso;
  }
}

export default function CircularBreakingTicker({
  items,
}: {
  items: CircularTickerItem[];
}) {
  const t = useTranslations("Circulars");
  const [paused, setPaused] = useState(false);
  const [staticMode, setStaticMode] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean };
    };
    const updateMode = () => {
      setStaticMode(Boolean(mq.matches || nav.connection?.saveData));
    };
    updateMode();
    mq.addEventListener?.("change", updateMode);
    return () => mq.removeEventListener?.("change", updateMode);
  }, []);

  if (!items || items.length === 0) return null;

  const renderItem = (item: CircularTickerItem) => {
    const isClosing = item.state === "CLOSING_SOON";
    const isComing = item.state === "COMING_SOON";
    const dateRange = `${formatBnDate(item.applicationWindowStart)} থেকে ${formatBnDate(item.applicationWindowEnd)}`;
    const statusText = isComing
      ? `আবেদন শুরু: ${formatBnDate(item.applicationWindowStart)}`
      : isClosing
        ? `শেষ হতে আর ${toBnDigits(item.daysLeft)} দিন বাকি`
        : `আবেদন চলছে (${toBnDigits(item.daysLeft)} দিন বাকি)`;

    return (
      <span
        key={item.id}
        className="inline-flex flex-wrap items-center gap-2 text-xs sm:text-sm"
      >
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
            isClosing
              ? "bg-amber-400 text-[#0F2920]"
              : isComing
                ? "bg-sky-200 text-[#0F2920]"
                : "bg-[#CEF5E3] text-[#005C2E]"
          }`}
        >
          {statusText}
        </span>
        <Link
          href={`/bn/circulars/${item.slug}`}
          className="font-semibold text-white underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-amber-300 rounded px-1"
        >
          {item.title} — আবেদন: {dateRange}
        </Link>
        {!isComing && (
          <Link
            href={`/bn/circulars/${item.slug}/apply`}
            className="rounded bg-[#F2B84B] px-2 py-0.5 text-[11px] font-bold text-[#0F2920] hover:bg-amber-300 focus:outline-none focus:ring-2 focus:ring-white"
          >
            {t("applyNow")}
          </Link>
        )}
      </span>
    );
  };

  return (
    <section
      aria-label={t("tickerLabel")}
      data-testid="circular-breaking-ticker"
      className="w-full bg-[#064E3B] text-white border-b border-emerald-700/60"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:px-6">
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center rounded bg-[#F2B84B] px-2 py-0.5 text-[11px] font-extrabold text-[#0F2920]">
            {t("tickerLabel")}
          </span>
        </div>

        {staticMode ? (
          <div className="flex flex-1 flex-col gap-1.5 py-0.5">
            {items.map((item) => renderItem(item))}
          </div>
        ) : (
          <div className="relative flex-1 overflow-hidden min-h-[28px] flex items-center">
            <div
              className={`flex items-center gap-8 whitespace-nowrap ${
                paused ? "" : "animate-[marquee_28s_linear_infinite]"
              }`}
            >
              {items.map((item) => renderItem(item))}
            </div>
          </div>
        )}

        {!staticMode && (
          <button
            type="button"
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
            className="shrink-0 rounded border border-white/30 bg-white/10 px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-amber-300 cursor-pointer"
          >
            {paused ? t("resumeTicker") : t("pauseTicker")}
          </button>
        )}
      </div>
    </section>
  );
}
