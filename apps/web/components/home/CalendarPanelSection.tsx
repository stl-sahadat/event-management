"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { SectionHeader } from "../ui/SectionHeader";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { toBengaliDigits } from "../../lib/date-utils";
import { getHijriDayLabel, getHijriMonthYearLabel } from "../../lib/calendar-utils";
import { localizeEvent } from "../../lib/localize-content";
import {
  CalendarIcon,
  ClockIcon,
  KhatamSeal,
  MapPinIcon,
} from "./IslamicMotifs";

export interface CalendarEvent {
  id: string;
  title: string;
  content?: string;
  objective?: string;
  type?: string;
  scheduleStart?: string;
  scheduleEnd?: string;
  venue?: string;
  state?: string;
  capacity?: number;
  seats?: number;
  attendeeCount?: number;
}

interface CalendarPanelSectionProps {
  events?: CalendarEvent[];
}

const BN_MONTHS = [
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

function toDhakaDateKey(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("en-CA", {
      timeZone: "Asia/Dhaka",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

const EN_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const AR_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

function formatSelectedDate(dateKey: string, locale: string): string {
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const parts = dateKey.split("-");
  if (parts.length !== 3) {
    return isEn ? "Select a date" : isAr ? "اختر تاريخاً" : "তারিখ নির্বাচন করুন";
  }
  const year = parseInt(parts[0], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  if (isEn) {
    const monthName = EN_MONTHS[monthIdx] || "";
    return `${String(day).padStart(2, "0")} ${monthName} ${year}`;
  }
  if (isAr) {
    const monthName = AR_MONTHS[monthIdx] || "";
    return `${String(day).padStart(2, "0")} ${monthName} ${year}`;
  }
  const monthName = BN_MONTHS[monthIdx] || "";
  return `${toBengaliDigits(String(day).padStart(2, "0"))} ${monthName} ${toBengaliDigits(year)}`;
}

function processEvents(
  rawEvents: CalendarEvent[],
): Record<string, CalendarEvent> {
  const grouped: Record<string, CalendarEvent> = {};
  rawEvents.forEach((ev) => {
    const dateKey = toDhakaDateKey(ev.scheduleStart);
    if (dateKey) {
      grouped[dateKey] = ev;
    }
  });
  return grouped;
}

export default function CalendarPanelSection({
  events: initialEvents,
}: CalendarPanelSectionProps) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = locale === "bn" ? "" : `/${locale}`;
  const fmtNum = (n: number | string) => (isEn || isAr ? String(n) : toBengaliDigits(n));
  const rawEvents = useMemo(
    () =>
      (Array.isArray(initialEvents) ? initialEvents : []).map(
        (ev) =>
          localizeEvent(
            ev as unknown as Record<string, unknown>,
            locale,
          ) as unknown as CalendarEvent,
      ),
    [initialEvents, locale],
  );
  const eventsMap = useMemo(() => processEvents(rawEvents), [rawEvents]);

  const initialDateKey = useMemo(() => {
    const todayKey = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Dhaka",
    });
    const keys = Object.keys(eventsMap).sort();
    const upcomingKey = keys.find((k) => k >= todayKey);
    return upcomingKey || keys[0] || todayKey;
  }, [eventsMap]);

  const [selectedDate, setSelectedDate] = useState<string>(initialDateKey);
  const [viewYear, setViewYear] = useState<number>(() =>
    parseInt(initialDateKey.split("-")[0], 10),
  );
  const [viewMonth, setViewMonth] = useState<number>(
    () => parseInt(initialDateKey.split("-")[1], 10) - 1,
  );

  const daysInMonthCount = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const monthYearLabel = isEn
    ? `${EN_MONTHS[viewMonth]} ${viewYear}`
    : isAr
      ? `${AR_MONTHS[viewMonth]} ${viewYear}`
      : `${BN_MONTHS[viewMonth]} ${toBengaliDigits(viewYear)}`;

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const daysInGrid = Array.from({ length: daysInMonthCount }, (_, i) => {
    const dayNum = i + 1;
    const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    return {
      day: dayNum,
      dateStr,
      hasEvent: Boolean(eventsMap[dateStr]),
    };
  });

  const activeEvent = eventsMap[selectedDate];
  const activeState = (activeEvent?.state || "").toUpperCase();
  const isActiveOpen =
    activeState === "OPEN" ||
    activeState === "APPLICATIONS_OPEN" ||
    activeState === "PUBLISHED";

  return (
    <section
      id="calendar"
      className="section-padding bg-white border-b border-sand scroll-mt-28"
    >
      <div className="container-site">
        <SectionHeader
          title={t("calendarTitle")}
          subtitle={t("calendarSubtitle")}
          badge={isEn ? "Schedule" : isAr ? "الجدول الزمني" : "আয়োজন সূচি"}
          className="mb-12"
        />

        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* Left (Proposal 3.1.4): Selected Day Event Preview & Registration Card */}
          <div className="lg:col-span-5 order-2 lg:order-1 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/45 flex flex-col justify-between min-h-[340px] lg:min-h-[380px] shadow-[0_0_26px_rgba(0,122,61,0.085)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand pb-3.5 mb-4">
                <div className="flex items-center gap-2">
                  <KhatamSeal className="w-3.5 h-3.5 text-brand-600" />
                  <span className="text-xs font-semibold text-muted">
                    {isEn ? "Selected Date:" : isAr ? "التاريخ المختار:" : "নির্ধারিত তারিখ:"}
                  </span>
                  <span className="text-xs font-bold text-brand-900 bg-lime-100 px-2.5 py-0.5 rounded-md">
                    {formatSelectedDate(selectedDate, locale)}
                  </span>
                </div>
                {activeEvent && (
                  <Badge
                    variant={isActiveOpen ? "success" : "neutral"}
                    size="sm"
                  >
                    {isActiveOpen
                      ? isEn
                        ? "Open"
                        : isAr
                          ? "التسجيل مفتوح"
                          : "নিবন্ধন চলছে"
                      : isEn
                        ? "Scheduled"
                        : isAr
                          ? "مجدول"
                          : "নির্ধারিত"}
                  </Badge>
                )}
              </div>

              {activeEvent ? (
                <div className="flex flex-col gap-3">
                  <h3 className="text-xl font-bold font-sans text-ink leading-snug">
                    {activeEvent.title}
                  </h3>

                  {(activeEvent.content || activeEvent.objective) && (
                    <p className="text-sm text-muted leading-relaxed font-sans">
                      {activeEvent.content || activeEvent.objective}
                    </p>
                  )}

                  <div className="mt-2 flex flex-col gap-2 text-xs text-muted bg-white p-3.5 rounded-xl border border-sand">
                    {activeEvent.venue && (
                      <div className="flex items-center gap-2">
                        <MapPinIcon className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                        <span className="font-semibold text-ink">
                          {isEn ? "Venue:" : isAr ? "المكان:" : "স্থান:"}
                        </span>
                        <span>{activeEvent.venue}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <ClockIcon className="w-3.5 h-3.5 text-accent-700 shrink-0" />
                      <span className="font-semibold text-ink">
                        {isEn ? "Time:" : isAr ? "الوقت:" : "সময়:"}
                      </span>
                      <span>
                        {isEn
                          ? "09:00 AM – 05:00 PM"
                          : isAr
                            ? "٩:٠٠ صباحاً – ٥:٠٠ مساءً"
                            : "সকাল ০৯:০০ টা – বিকাল ০৫:০০ টা"}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center py-12 text-muted">
                  <KhatamSeal className="w-8 h-8 text-accent-500/60 mb-3" />
                  <h4 className="font-semibold text-ink text-sm font-sans">
                    {t("noEventOnDate")}
                  </h4>
                  <p className="text-xs mt-1 max-w-xs leading-relaxed text-muted">
                    {t("selectDatePrompt")}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-sand flex gap-3">
              {activeEvent ? (
                <>
                  <Link
                    href={`${prefix}/events/${activeEvent.id}`}
                    className="flex-1"
                  >
                    <Button
                      variant="primary"
                      size="md"
                      className="w-full font-semibold bg-brand-600 hover:bg-brand-800 text-white"
                    >
                      {t("registerNow")}
                    </Button>
                  </Link>
                  <Link href={`${prefix}/events`} className="flex-1">
                    <Button variant="outline" size="md" className="w-full">
                      {t("viewDetails")}
                    </Button>
                  </Link>
                </>
              ) : (
                <Link href={`${prefix}/events`} className="w-full">
                  <Button variant="outline" size="md" className="w-full">
                    {t("allEvents")}
                  </Button>
                </Link>
              )}
            </div>
          </div>

          {/* Right (Proposal 3.1.4): Compact Interactive Hijri & Gregorian Calendar Grid */}
          <div className="lg:col-span-7 order-1 lg:order-2 relative overflow-hidden bg-white rounded-3xl p-5 sm:p-7 border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
            {/* Subtle top emerald light bar & ambient glow inspired by minimal calendar UI */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_at_top,rgba(0,142,72,0.09),transparent_70%)]" aria-hidden="true" />
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2 pb-5 mb-5 border-b border-slate-100">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label={isEn ? "Previous month" : isAr ? "الشهر السابق" : "পূর্ববর্তী মাস"}
                  className="size-9 rounded-full bg-[#F4F8F6] hover:bg-[#E2F5EB] border border-slate-200/70 text-[#006648] font-bold text-base flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  ‹
                </button>

                <div className="text-center">
                  <span className="block font-bold text-lg sm:text-xl text-[#0F2920] leading-tight font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif]">
                    {monthYearLabel}
                  </span>
                  <span className="block text-xs text-[#007A3D] font-medium mt-0.5 font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif]">
                    {getHijriMonthYearLabel(viewYear, viewMonth, locale)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label={isEn ? "Next month" : isAr ? "الشهر التالي" : "পরবর্তী মাস"}
                  className="size-9 rounded-full bg-[#F4F8F6] hover:bg-[#E2F5EB] border border-slate-200/70 text-[#006648] font-bold text-base flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  ›
                </button>
              </div>

              {/* Day Headers */}
              <div className="grid grid-cols-7 gap-1.5 text-center font-bold text-[11px] sm:text-xs text-slate-400 pb-3 mb-2">
                <span className="text-rose-500">{isEn ? "SUN" : isAr ? "أحد" : "রবি"}</span>
                <span>{isEn ? "MON" : isAr ? "إثنين" : "সোম"}</span>
                <span>{isEn ? "TUE" : isAr ? "ثلاثاء" : "মঙ্গল"}</span>
                <span>{isEn ? "WED" : isAr ? "أربعاء" : "বুধ"}</span>
                <span>{isEn ? "THU" : isAr ? "خميس" : "বৃহঃ"}</span>
                <span className="text-[#008E48]">{isEn ? "FRI" : isAr ? "جمعة" : "শুক্র"}</span>
                <span>{isEn ? "SAT" : isAr ? "سبت" : "শনি"}</span>
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 gap-y-2 gap-x-1 sm:gap-x-1.5">
                {Array.from({ length: firstWeekday }).map((_, emptyIdx) => (
                  <div key={`empty-${emptyIdx}`} aria-hidden="true" />
                ))}
                {daysInGrid.map(({ day, dateStr, hasEvent }) => {
                  const isSelected = selectedDate === dateStr;
                  const weekday = (firstWeekday + day - 1) % 7;
                  const isFriday = weekday === 5;
                  const hijriDay = getHijriDayLabel(
                    viewYear,
                    viewMonth,
                    day,
                    isAr ? "en" : locale,
                  );
                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => setSelectedDate(dateStr)}
                      aria-label={`${fmtNum(day)} ${monthYearLabel}${hasEvent ? (isEn ? " - Event scheduled" : isAr ? " - فعالية مجدولة" : " - ইভেন্ট আছে") : ""}`}
                      aria-pressed={isSelected}
                      className={`relative w-11 h-11 sm:w-12 sm:h-12 mx-auto flex flex-col items-center justify-center rounded-full font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif] text-sm font-semibold transition-all duration-200 cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#008E48] ${
                        isSelected
                          ? "bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white font-bold shadow-[0_6px_18px_rgba(0,122,61,0.38)]"
                          : hasEvent
                            ? "bg-[#E6F7EE] text-[#007A3D] ring-1 ring-[#008E48]/25 hover:bg-[#D1F0E0] font-bold"
                            : isFriday
                              ? "text-[#008E48] hover:bg-[#F3F8F5]"
                              : "text-[#0F2920] hover:bg-slate-100/80"
                      }`}
                    >
                      {hijriDay && (
                        <span
                          className={`text-[9px] leading-none font-medium font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif] ${
                            isSelected ? "text-emerald-200" : "text-slate-400"
                          }`}
                        >
                          {hijriDay}
                        </span>
                      )}
                      <span className="font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif] text-sm sm:text-[15px] leading-none mt-0.5 tabular-nums">
                        {fmtNum(day)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Calendar Legend */}
              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center sm:justify-start gap-5 text-xs text-slate-500">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-gradient-to-br from-[#008E48] to-[#005C2E] shadow-xs" />
                  <span>{isEn ? "Selected Day" : isAr ? "اليوم المختار" : "নির্বাচিত দিন"}</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-[#E6F7EE] ring-1 ring-[#008E48]/30" />
                  <span>{isEn ? "Event Scheduled" : isAr ? "فعالية مجدولة" : "ইভেন্ট নির্ধারিত"}</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-slate-100 border border-slate-200" />
                  <span>{isEn ? "Regular Day" : isAr ? "يوم عادي" : "সাধারণ দিন"}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
