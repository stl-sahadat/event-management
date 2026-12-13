"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EventWithDeadline } from "@/components/events/EventsListClient";
import { formatEventType } from "@/app/[locale]/events/page";
import { toBengaliDigits } from "@/lib/date-utils";
import {
  buildGoogleCalendarUrl,
  downloadEventIcs,
  getHijriDayLabel,
  getHijriFullDateLabel,
  getHijriMonthYearLabel,
} from "@/lib/calendar-utils";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { FilterSelector } from "@/components/ui/FilterSelector";
import { Stagger } from "@/components/motion/Stagger";

interface EventsCalendarClientProps {
  events: EventWithDeadline[];
  locale: string;
}

type ViewMode = "grid" | "timeline";

export default function EventsCalendarClient({
  events,
  locale,
}: EventsCalendarClientProps) {
  const t = useTranslations("Events");
  const isEn = locale === "en";
  const fmtNum = (n: number | string) => (isEn ? String(n) : toBengaliDigits(n));

  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [selectedType, setSelectedType] = useState<string>("ALL");

  // Filter events by category/mode first so both calendar grid and timeline stay in sync
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (selectedType === "ALL") return true;
      if (selectedType === "ONLINE") return Boolean(ev.isOnline);
      const evType = (ev.type || "").toLowerCase();
      const selType = selectedType.toLowerCase();
      return evType.includes(selType) || selType.includes(evType);
    });
  }, [events, selectedType]);

  // Map filtered events by ISO date string (YYYY-MM-DD)
  const eventsByDate = useMemo(() => {
    const map: Record<string, EventWithDeadline[]> = {};
    filteredEvents.forEach((ev) => {
      if (ev.scheduleStart) {
        const dateStr = ev.scheduleStart.slice(0, 10);
        if (!map[dateStr]) map[dateStr] = [];
        map[dateStr].push(ev);
      }
    });
    return map;
  }, [filteredEvents]);

  // Default selected date & viewed month synced together
  const initialDate = useMemo(() => {
    const sortedDates = Object.keys(eventsByDate).sort();
    if (sortedDates.length > 0) return sortedDates[0];
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }, [eventsByDate]);

  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [currentYear, setCurrentYear] = useState<number>(() =>
    parseInt(initialDate.split("-")[0], 10),
  );
  const [currentMonth, setCurrentMonth] = useState<number>(
    () => parseInt(initialDate.split("-")[1], 10) - 1,
  );

  const monthNamesBn = [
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
  const monthNamesEn = [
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
  const monthNames = isEn ? monthNamesEn : monthNamesBn;

  // Days in current month grid calculation
  const calendarDays = useMemo(() => {
    const firstDayIndex = new Date(
      Date.UTC(currentYear, currentMonth, 1),
    ).getUTCDay();
    const daysInMonth = new Date(
      Date.UTC(currentYear, currentMonth + 1, 0),
    ).getUTCDate();
    const days: Array<{
      dayNumber: number | null;
      dateStr: string;
      dayOfWeek: number;
      hijriDay: string;
      dayEvents: EventWithDeadline[];
    }> = [];

    for (let i = 0; i < firstDayIndex; i++) {
      days.push({
        dayNumber: null,
        dateStr: "",
        dayOfWeek: i % 7,
        hijriDay: "",
        dayEvents: [],
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dayStr = String(day).padStart(2, "0");
      const monthStr = String(currentMonth + 1).padStart(2, "0");
      const dateStr = `${currentYear}-${monthStr}-${dayStr}`;
      const dayOfWeek = new Date(
        Date.UTC(currentYear, currentMonth, day),
      ).getUTCDay();
      const dayEvents = eventsByDate[dateStr] || [];
      days.push({
        dayNumber: day,
        dateStr,
        dayOfWeek,
        hijriDay: getHijriDayLabel(currentYear, currentMonth, day, locale),
        dayEvents,
      });
    }

    return days;
  }, [currentYear, currentMonth, eventsByDate, locale]);

  const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}`;
  const monthTimelineEvents = useMemo(() => {
    return filteredEvents
      .filter((ev) => (ev.scheduleStart || "").startsWith(monthPrefix))
      .sort((a, b) =>
        (a.scheduleStart || "").localeCompare(b.scheduleStart || ""),
      );
  }, [filteredEvents, monthPrefix]);

  const selectedDayEvents = eventsByDate[selectedDate] || [];
  const hijriMonthHeader = useMemo(
    () => getHijriMonthYearLabel(currentYear, currentMonth, locale),
    [currentYear, currentMonth, locale],
  );
  const selectedHijriFull = useMemo(
    () => (selectedDate ? getHijriFullDateLabel(selectedDate, locale) : ""),
    [selectedDate, locale],
  );

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = String(now.getDate()).padStart(2, "0");
    setCurrentYear(y);
    setCurrentMonth(m);
    setSelectedDate(`${y}-${String(m + 1).padStart(2, "0")}-${d}`);
  };

  const getEventStatus = (ev: EventWithDeadline) => {
    if (
      ev.isDeadlinePassed ||
      ev.state === "APPLICATIONS_CLOSED" ||
      ev.state === "CLOSED"
    ) {
      return { label: t("statusClosed"), variant: "neutral" as const };
    }
    if (ev.isClosingSoon) {
      return { label: t("statusClosingSoon"), variant: "warning" as const };
    }
    if (ev.seats && ev.seats <= 0) {
      return { label: t("statusFull"), variant: "warning" as const };
    }
    return { label: t("statusOpen"), variant: "success" as const };
  };

  const filterOptions = [
    { id: "ALL", label: t("filterAll") },
    { id: "Workshop", label: isEn ? "Workshop" : "কর্মশালা" },
    { id: "Course", label: isEn ? "Course" : "কোর্স" },
    { id: "Seminar", label: isEn ? "Seminar" : "সেমিনার" },
    { id: "ONLINE", label: isEn ? "Online" : "অনলাইন" },
  ];

  return (
    <div className="space-y-8">
      {/* Top Toolbar: View Switcher + Quick Category/Mode Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 p-4 sm:p-5 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        {/* View Switcher (Soft 4-Corner Segmented Tab Rail) */}
        <div
          role="tablist"
          aria-label={isEn ? "Select calendar view" : "ক্যালেন্ডার ভিউ নির্বাচন"}
          className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-[#F4F8F6] border border-slate-200/55 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "grid"}
            onClick={() => setViewMode("grid")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all min-h-[40px] cursor-pointer ${
              viewMode === "grid"
                ? "bg-gradient-to-r from-[#008E48] to-[#006648] text-white shadow-[0_4px_12px_rgba(0,122,61,0.26)]"
                : "text-[#0F2920]/85 hover:bg-white hover:text-[#006648]"
            }`}
          >
            {isEn ? "Monthly Grid" : "মাসিক গ্রিড"}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "timeline"}
            onClick={() => setViewMode("timeline")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all min-h-[40px] cursor-pointer ${
              viewMode === "timeline"
                ? "bg-gradient-to-r from-[#008E48] to-[#006648] text-white shadow-[0_4px_12px_rgba(0,122,61,0.26)]"
                : "text-[#0F2920]/85 hover:bg-white hover:text-[#006648]"
            }`}
          >
            {isEn ? "Timeline View" : "টাইমলাইন ভিউ"}
          </button>
        </div>

        {/* Category / Mode Filter (Inline on Desktop, Compact Popup Dropdown on Mobile) */}
        <FilterSelector
          options={filterOptions}
          value={selectedType}
          onChange={setSelectedType}
          ariaLabel={isEn ? "Filter events by category" : "ইভেন্টের ধরন অনুযায়ী ফিল্টার"}
        />
      </div>

      {/* Month Navigation Bar (Shared across Grid & Timeline views) */}
      {viewMode === "timeline" ? (
        <Card
          variant="elevated"
          className="p-5 sm:p-7 bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] rounded-3xl space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg sm:text-xl font-bold font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif] text-[#0F2920]">
                {monthNames[currentMonth]} {fmtNum(currentYear)} —{" "}
                {isEn ? "Event Timeline" : "ইভেন্ট টাইমলাইন"}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label={t("prevMonth")}
                className="size-9 rounded-full bg-[#F4F8F6] hover:bg-[#E2F5EB] border border-slate-200/70 text-[#006648] font-bold text-base flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="text-xs px-3.5 py-2 rounded-full bg-[#F4F8F6] hover:bg-[#E2F5EB] border border-slate-200/70 text-[#006648] transition-colors font-semibold min-h-[36px] flex items-center cursor-pointer"
              >
                {isEn ? "Today" : "আজ"}
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label={t("nextMonth")}
                className="size-9 rounded-full bg-[#F4F8F6] hover:bg-[#E2F5EB] border border-slate-200/70 text-[#006648] font-bold text-base flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                ›
              </button>
            </div>
          </div>

          {monthTimelineEvents.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-[#0F2920]">
                {isEn
                  ? `No events match the selected filter in ${monthNames[currentMonth]} ${currentYear}.`
                  : `${monthNames[currentMonth]} ${toBengaliDigits(currentYear)} মাসে নির্বাচিত ফিল্টারে কোনো ইভেন্ট নেই।`}
              </p>
              <p className="text-xs text-slate-500">
                {isEn
                  ? "Browse another month or adjust the filter above."
                  : "অন্য মাস দেখুন অথবা উপরের ফিল্টার পরিবর্তন করুন।"}
              </p>
            </div>
          ) : (
            <div className="relative pl-5 sm:pl-7 border-l-2 border-[#008E48]/25 space-y-5">
              {monthTimelineEvents.map((ev) => {
                const status = getEventStatus(ev);
                const isoDate = ev.scheduleStart
                  ? ev.scheduleStart.slice(0, 10)
                  : "";
                const dayNum = isoDate ? isoDate.split("-")[2] : "";
                const hijriFull = isoDate
                  ? getHijriFullDateLabel(isoDate, locale)
                  : "";
                return (
                  <div
                    key={ev.id}
                    className="relative rounded-2xl bg-[#F4F8F6]/65 border border-slate-200/45 hover:border-[#008E48]/30 transition-colors p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -left-[27px] sm:-left-[35px] top-6 w-3.5 h-3.5 rounded-full bg-[#008E48] ring-4 ring-white"
                    />
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#008E48] to-[#006648] text-white text-xs font-bold">
                          {dayNum
                            ? `${fmtNum(dayNum)} ${monthNames[currentMonth]}`
                            : isEn
                              ? "Scheduled"
                              : "নির্ধারিত"}
                        </span>
                        {hijriFull && (
                          <span className="text-xs text-[#007A3D] font-medium">
                            ({hijriFull})
                          </span>
                        )}
                        <span className="text-xs font-semibold text-[#006648]">
                          {formatEventType(ev.type, locale)}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          • {status.label}
                        </span>
                      </div>
                      <h3 className="text-base sm:text-lg font-bold font-serif text-[#0F2920]">
                        {ev.title}
                      </h3>
                      {ev.objective && (
                        <p className="text-xs sm:text-sm text-slate-600 line-clamp-2">
                          {ev.objective}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                        {ev.venue && (
                          <span>
                            {isEn ? "Venue:" : "স্থান:"} {ev.venue}
                          </span>
                        )}
                        <span>
                          {isEn ? "Duration:" : "মেয়াদ:"}{" "}
                          {ev.duration || (isEn ? "1 Day" : "১ দিন")}
                        </span>
                        <span>
                          {isEn ? "Seats:" : "আসন:"} {fmtNum(ev.seats || 0)}
                          {isEn ? "" : " টি"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap md:flex-col items-stretch sm:items-center md:items-end gap-2 shrink-0">
                      <Link
                        href={`${locale === "bn" ? "" : `/${locale}`}/events/${ev.id}`}
                        className="btn-glint-primary bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white text-xs font-bold py-2.5 px-4 rounded-xl text-center transition-all shadow-[0_6px_16px_rgba(0,122,61,0.22)] min-h-[42px] flex items-center justify-center gap-1.5"
                      >
                        <span>
                          {status.variant === "neutral"
                            ? t("viewDetails")
                            : t("applyNow")}
                        </span>
                        <span>→</span>
                      </Link>
                      <div className="flex items-center gap-2">
                        <a
                          href={buildGoogleCalendarUrl(ev, locale)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-semibold px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/80 text-[#006648] hover:bg-[#E6F7EE] hover:border-[#008E48]/30 transition-colors"
                        >
                          Google Calendar
                        </a>
                        <button
                          type="button"
                          onClick={() => downloadEventIcs(ev, locale)}
                          className="text-[11px] font-semibold px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/80 text-[#006648] hover:bg-[#E6F7EE] hover:border-[#008E48]/30 transition-colors cursor-pointer"
                        >
                          {isEn ? ".ics Save" : ".ics সেভ"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : (
        /* 1. Monthly Grid with Circular Dates + Selected Day Details */
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* Left: Interactive Hijri & Gregorian Calendar Grid (6 Cols) */}
          <div className="lg:col-span-6">
            <Card
              variant="elevated"
              className="relative overflow-hidden p-5 sm:p-7 bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] rounded-3xl"
            >
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_at_top,rgba(0,142,72,0.09),transparent_70%)]"
                aria-hidden="true"
              />
              <div className="relative z-10">
                {/* Calendar Controls: Clean Month Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-5 mb-5 border-b border-slate-100">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif] text-[#0F2920] leading-tight">
                      {monthNames[currentMonth]} {fmtNum(currentYear)}
                    </h2>
                    <p className="text-xs text-[#007A3D] font-medium mt-0.5 font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif]">
                      {hijriMonthHeader}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      aria-label={t("prevMonth")}
                      className="size-9 rounded-full bg-[#F4F8F6] hover:bg-[#E2F5EB] border border-slate-200/70 text-[#006648] font-bold text-base flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={handleToday}
                      className="text-xs px-3.5 py-2 rounded-full bg-[#F4F8F6] hover:bg-[#E2F5EB] border border-slate-200/70 text-[#006648] transition-colors font-semibold min-h-[36px] flex items-center cursor-pointer"
                    >
                      {isEn ? "Today" : "আজ"}
                    </button>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      aria-label={t("nextMonth")}
                      className="size-9 rounded-full bg-[#F4F8F6] hover:bg-[#E2F5EB] border border-slate-200/70 text-[#006648] font-bold text-base flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      ›
                    </button>
                  </div>
                </div>

                {/* Days of Week Header */}
                <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] sm:text-xs font-bold text-slate-400 pb-3 mb-2">
                  <span className="text-rose-500">{isEn ? "SUN" : "রবি"}</span>
                  <span>{isEn ? "MON" : "সোম"}</span>
                  <span>{isEn ? "TUE" : "মঙ্গল"}</span>
                  <span>{isEn ? "WED" : "বুধ"}</span>
                  <span>{isEn ? "THU" : "বৃহঃ"}</span>
                  <span className="text-[#008E48]">{isEn ? "FRI" : "শুক্র"}</span>
                  <span>{isEn ? "SAT" : "শনি"}</span>
                </div>

                {/* Day Cells Grid (Matches Home Circular Calendar Design) */}
                <div className="grid grid-cols-7 gap-y-2 gap-x-1 sm:gap-x-1.5">
                  {calendarDays.map((cell, idx) => {
                    if (!cell.dayNumber) {
                      return <div key={`empty-${idx}`} aria-hidden="true" />;
                    }

                    const isSelected = selectedDate === cell.dateStr;
                    const hasEvents = cell.dayEvents.length > 0;
                    const isFriday = cell.dayOfWeek === 5;

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => setSelectedDate(cell.dateStr)}
                        aria-label={`${fmtNum(cell.dayNumber)} ${monthNames[currentMonth]}${
                          hasEvents
                            ? isEn
                              ? " - Event scheduled"
                              : " - ইভেন্ট নির্ধারিত রয়েছে"
                            : ""
                        }`}
                        aria-pressed={isSelected}
                        className={`relative w-11 h-11 sm:w-12 sm:h-12 mx-auto flex flex-col items-center justify-center rounded-full font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif] text-sm font-semibold transition-all duration-200 cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#008E48] ${
                          isSelected
                            ? "bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white font-bold shadow-[0_6px_18px_rgba(0,122,61,0.38)]"
                            : hasEvents
                              ? "bg-[#E6F7EE] text-[#007A3D] ring-1 ring-[#008E48]/25 hover:bg-[#D1F0E0] font-bold"
                              : isFriday
                                ? "text-[#008E48] hover:bg-[#F3F8F5]"
                                : "text-[#0F2920] hover:bg-slate-100/80"
                        }`}
                      >
                        {cell.hijriDay && (
                          <span
                            className={`text-[9px] leading-none font-medium font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif] tabular-nums ${
                              isSelected ? "text-emerald-200" : "text-slate-400"
                            }`}
                          >
                            {cell.hijriDay}
                          </span>
                        )}
                        <span className="font-[var(--font-hind-siliguri),var(--font-noto-bengali),sans-serif] text-sm sm:text-[15px] leading-none mt-0.5 tabular-nums">
                          {fmtNum(cell.dayNumber)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Calendar Legend */}
                <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center sm:justify-start gap-5 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-gradient-to-br from-[#008E48] to-[#005C2E] shadow-xs" />
                    <span>{isEn ? "Selected Day" : "নির্বাচিত দিন"}</span>
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[#E6F7EE] ring-1 ring-[#008E48]/30" />
                    <span>{isEn ? "Event Scheduled" : "ইভেন্ট নির্ধারিত"}</span>
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-slate-100 border border-slate-200" />
                    <span>{isEn ? "Regular Day" : "সাধারণ দিন"}</span>
                  </span>
                </div>
              </div>
            </Card>
          </div>

          {/* Right: Selected Day Panel (6 Cols) */}
          <div className="lg:col-span-6">
            <Card
              variant="elevated"
              className="p-5 sm:p-6 bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] rounded-3xl min-h-[340px] lg:min-h-[380px] flex flex-col justify-between"
            >
              <div>
                {/* Panel Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500">
                        {isEn ? "Selected Date:" : "নির্ধারিত তারিখ:"}
                      </span>
                      <span className="text-xs font-bold text-[#006648] bg-[#E6F7EE] px-2.5 py-1 rounded-full ring-1 ring-[#008E48]/20">
                        {selectedDate
                          ? `${fmtNum(selectedDate.split("-")[2])} ${
                              monthNames[
                                parseInt(selectedDate.split("-")[1], 10) - 1
                              ]
                            } ${fmtNum(selectedDate.split("-")[0])}`
                          : t("selectDate")}
                      </span>
                    </div>
                    {selectedHijriFull && (
                      <p className="text-[11px] text-[#007A3D] mt-1">
                        {isEn ? "Hijri:" : "হিজরি:"} {selectedHijriFull}
                      </p>
                    )}
                  </div>
                  {selectedDayEvents.length > 0 && (
                    <Badge variant="success" size="sm">
                      {fmtNum(selectedDayEvents.length)}{" "}
                      {isEn ? "Event(s)" : "টি ইভেন্ট"}
                    </Badge>
                  )}
                </div>

                {/* Day Events Details */}
                {selectedDayEvents.length === 0 ? (
                  <div className="py-16 text-center text-slate-500 space-y-3">
                    <h4 className="font-bold text-[#0F2920] text-sm font-serif">
                      {t("noEventsOnDate")}
                    </h4>
                    <p className="text-xs max-w-xs mx-auto leading-relaxed">
                      {isEn
                        ? "Select another highlighted date circle on the calendar to inspect its event schedule."
                        : "ক্যালেন্ডার থেকে সবুজ চিহ্নিত অন্য কোনো তারিখ নির্বাচন করে ইভেন্টের বিবরণ দেখুন।"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {selectedDayEvents.map((ev) => {
                      const status = getEventStatus(ev);
                      return (
                        <div
                          key={ev.id}
                          className="bg-[#F4F8F6]/70 p-4 rounded-2xl border border-slate-200/45 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white text-[#006648] border border-slate-200/80">
                              {formatEventType(ev.type, locale)}
                            </span>
                            <Badge variant={status.variant} size="sm">
                              {status.label}
                            </Badge>
                          </div>

                          <h3 className="text-base font-bold font-serif text-[#0F2920] leading-snug">
                            {ev.title}
                          </h3>

                          {ev.objective && (
                            <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                              {ev.objective}
                            </p>
                          )}

                          <div className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-200/70">
                            {ev.venue && (
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-[#0F2920]">
                                  {isEn ? "Venue:" : "স্থান:"}
                                </span>
                                <span>{ev.venue}</span>
                              </div>
                            )}
                            <div className="flex items-center justify-between">
                              <span>
                                {isEn ? "Duration:" : "মেয়াদ:"}{" "}
                                {ev.duration || (isEn ? "1 Day" : "১ দিন")}
                              </span>
                              <span>
                                {isEn ? "Seats:" : "আসন:"} {fmtNum(ev.seats || 0)}
                                {isEn ? "" : " টি"}
                              </span>
                            </div>
                          </div>

                          {/* Calendar Export Actions */}
                          <div className="flex items-center gap-2 pt-1">
                            <a
                              href={buildGoogleCalendarUrl(ev, locale)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 text-[11px] font-semibold py-2 px-2.5 rounded-xl bg-white border border-slate-200/80 text-[#006648] hover:bg-[#E6F7EE] hover:border-[#008E48]/30 text-center transition-colors"
                            >
                              + Google Calendar
                            </a>
                            <button
                              type="button"
                              onClick={() => downloadEventIcs(ev, locale)}
                              className="text-[11px] font-semibold py-2 px-3 rounded-xl bg-white border border-slate-200/80 text-[#006648] hover:bg-[#E6F7EE] hover:border-[#008E48]/30 transition-colors cursor-pointer"
                            >
                              {isEn ? ".ics Download" : ".ics ডাউনলোড"}
                            </button>
                          </div>

                          <div className="pt-1 flex gap-2">
                            <Link
                              href={`${locale === "bn" ? "" : `/${locale}`}/events/${ev.id}`}
                              className="btn-glint-primary flex-1 bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white text-xs font-bold py-2.5 px-3 rounded-xl text-center transition-all min-h-[44px] flex items-center justify-center gap-1.5 shadow-[0_6px_16px_rgba(0,122,61,0.22)]"
                            >
                              <span>
                                {status.variant === "neutral"
                                  ? t("viewDetails")
                                  : t("applyNow")}
                              </span>
                              <span>→</span>
                            </Link>
                            {status.variant !== "neutral" && (
                              <Link
                                href={`${locale === "bn" ? "" : `/${locale}`}/events/${ev.id}`}
                                className="border border-slate-200/80 bg-white text-[#0F2920] hover:bg-[#F4F8F6] text-xs font-semibold py-2.5 px-3.5 rounded-xl text-center transition-colors min-h-[44px] flex items-center justify-center"
                              >
                                {t("viewDetails")}
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom Actions */}
              <div className="pt-4 mt-6 border-t border-slate-100">
                <Link
                  href={`${locale === "bn" ? "" : `/${locale}`}/events`}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold text-[#006648] hover:text-[#008E48] hover:underline min-h-[44px]"
                >
                  <span>
                    {isEn
                      ? "View All Events in List View"
                      : `${t("all")} এবং তালিকা ভিউতে দেখুন`}
                  </span>
                  <span>→</span>
                </Link>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* 2. Filterable Upcoming Events Cards Section */}
      <div className="pt-8 border-t border-slate-200/70 space-y-6">
        <div>
          <h2 className="text-2xl font-bold font-serif text-[#0F2920]">
            {isEn
              ? "Upcoming Workshops & Training Schedule"
              : "আসন্ন প্রশিক্ষণ কর্মশালা ও কোর্স তালিকা"}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {isEn
              ? "Selected events matching the active filters above"
              : "উপরের ফিল্টার অনুযায়ী নির্বাচিত ইভেন্টসমূহ"}
          </p>
        </div>

        {/* Cards Grid */}
        <Stagger
          delayStep={70}
          className="grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          {filteredEvents.slice(0, 6).map((ev) => {
            const status = getEventStatus(ev);
            return (
              <Card
                key={ev.id}
                variant="elevated"
                className="p-5 sm:p-6 bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition-shadow duration-300 flex flex-col justify-between rounded-3xl"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5 text-xs">
                    <span className="font-semibold text-[#006648]">
                      {formatEventType(ev.type, locale)}
                    </span>
                    <span
                      className={`font-semibold ${
                        status.variant === "success"
                          ? "text-emerald-700"
                          : "text-slate-500"
                      }`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <h3 className="text-base font-bold font-serif text-[#0F2920] mb-2 leading-snug">
                    {ev.title}
                  </h3>
                  <p className="text-xs text-slate-600 mb-4 line-clamp-2 leading-relaxed">
                    {ev.objective}
                  </p>

                  <div className="space-y-1.5 text-xs text-slate-600 bg-[#F4F8F6] p-3 rounded-2xl border border-slate-200/70 mb-4">
                    <div>
                      {isEn ? "Date:" : "তারিখ:"}{" "}
                      {ev.scheduleStart ? ev.scheduleStart.slice(0, 10) : ""}
                    </div>
                    <div>
                      {isEn ? "Venue:" : "স্থান:"} {ev.venue}
                    </div>
                  </div>
                </div>

                <Link
                  href={`${locale === "bn" ? "" : `/${locale}`}/events/${ev.id}`}
                  className="btn-glint-primary w-full bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white text-xs font-bold py-2.5 px-3 rounded-xl text-center transition-all min-h-[44px] flex items-center justify-center shadow-[0_6px_16px_rgba(0,122,61,0.22)]"
                >
                  {status.variant === "neutral"
                    ? t("viewDetails")
                    : t("applyNow")}
                </Link>
              </Card>
            );
          })}
        </Stagger>
      </div>
    </div>
  );
}
