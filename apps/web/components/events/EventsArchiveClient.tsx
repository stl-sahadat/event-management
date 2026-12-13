"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Event } from "@as-sunnah/shared";
import { formatEventType } from "@/app/[locale]/events/page";
import { toBengaliDigits } from "@/lib/date-utils";
import { Card } from "@/components/ui/Card";
import { FilterSelector } from "@/components/ui/FilterSelector";
import { Stagger } from "@/components/motion/Stagger";

interface EventsArchiveClientProps {
  events: Event[];
  locale: string;
}

export default function EventsArchiveClient({
  events,
  locale,
}: EventsArchiveClientProps) {
  const t = useTranslations("Events");
  const isEn = locale === "en";

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("ALL");

  // Filter types
  const filterTypes = [
    { id: "ALL", label: t("filterAll") },
    { id: "Workshop", label: isEn ? "Workshop" : "কর্মশালা" },
    { id: "Course", label: isEn ? "Course" : "কোর্স" },
    { id: "Seminar", label: isEn ? "Seminar" : "সেমিনার" },
    { id: "Training", label: isEn ? "Training" : "প্রশিক্ষণ" },
  ];

  // Statistics
  const totalAttendees = useMemo(() => {
    return events.reduce(
      (acc, ev) => acc + (ev.attendeeCount || ev.seats || 0),
      0,
    );
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleMatch = ev.title?.toLowerCase().includes(q);
        const venueMatch = ev.venue?.toLowerCase().includes(q);
        if (!titleMatch && !venueMatch) return false;
      }
      if (selectedType !== "ALL") {
        const evType = (ev.type || "").toLowerCase();
        const sel = selectedType.toLowerCase();
        if (!evType.includes(sel) && !sel.includes(evType)) return false;
      }
      return true;
    });
  }, [events, searchQuery, selectedType]);

  return (
    <div className="space-y-8">
      {/* Overview Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <div className="p-5 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] flex items-center gap-4">
          <div>
            <span className="text-xs text-foreground-muted block">
              {t("totalEventsCompleted")}
            </span>
            <span className="text-2xl font-bold font-mono text-primary">
              {isEn
                ? `${events.length} Events`
                : `${toBengaliDigits(events.length)} টি`}
            </span>
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] flex items-center gap-4">
          <div>
            <span className="text-xs text-foreground-muted block">
              {t("totalParticipantsTrained")}
            </span>
            <span className="text-2xl font-bold font-mono text-foreground">
              {isEn
                ? `${totalAttendees.toLocaleString("en-US")} Trainees`
                : `${toBengaliDigits(totalAttendees)} জন`}
            </span>
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] flex items-center gap-4 sm:col-span-2 lg:col-span-1">
          <div>
            <span className="text-xs text-foreground-muted block">
              {isEn
                ? "Digital Certificates Issued"
                : "ডিজিটাল সনদপত্র প্রাপ্ত"}
            </span>
            <span className="text-2xl font-bold font-mono text-primary-dark">
              {isEn ? "100% Verifiable" : "১০০% যাচাইযোগ্য"}
            </span>
          </div>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="bg-white rounded-3xl border border-slate-200/45 p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 sm:gap-4">
        {/* Search Input */}
        <div className="relative w-full sm:flex-1 sm:max-w-xs">
          <input
            type="text"
            placeholder={t("searchArchive")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-surface-subtle border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-4 py-2.5 text-xs sm:text-sm outline-hidden min-h-[44px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground text-xs"
            >
              ✕
            </button>
          )}
        </div>

        {/* Category Filter */}
        <div className="w-full sm:w-auto flex justify-start sm:justify-end">
          <FilterSelector
            options={filterTypes}
            value={selectedType}
            onChange={setSelectedType}
            ariaLabel={isEn ? "Filter archive by type" : "ধরন অনুযায়ী ফিল্টার"}
          />
        </div>
      </div>

      {/* Events Archive Grid */}
      {filteredEvents.length === 0 ? (
        <Card
          variant="outline"
          className="p-12 text-center max-w-md mx-auto bg-white"
        >
          <h2 className="text-lg font-bold font-serif text-foreground mb-1">
            {t("noPastEvents")}
          </h2>
          <p className="text-xs text-foreground-muted mb-4 leading-relaxed">
            {isEn
              ? "No completed event archives found."
              : "কোনো সম্পন্নকৃত ইভেন্টের তথ্য পাওয়া যায়নি।"}
          </p>
        </Card>
      ) : (
        <Stagger
          delayStep={70}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {filteredEvents.map((event) => (
            <Card
              key={event.id}
              variant="elevated"
              className="group p-6 bg-white border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition-shadow duration-300 rounded-3xl flex flex-col justify-between"
            >
              <div>
                {/* Clean Unboxed Meta Header */}
                <div className="flex items-center justify-between gap-2 mb-2.5 text-xs">
                  <span className="font-semibold text-[#006648]">
                    {formatEventType(event.type, locale)}
                  </span>
                  <span className="font-semibold text-slate-500">
                    {isEn ? "Completed" : "সম্পন্ন"}
                  </span>
                </div>

                {/* Title */}
                <h2 className="text-lg font-bold font-serif text-foreground mb-3 leading-snug">
                  {event.title}
                </h2>

                {/* Key Facts Box (Strictly matches Playwright test string requirements) */}
                <div className="space-y-2 text-xs text-foreground-muted bg-surface-subtle p-3.5 rounded-xl border border-border/60 mb-4">
                  <p>
                    <strong className="text-foreground font-semibold">
                      {t("participants")}:
                    </strong>{" "}
                    <span className="font-mono text-primary font-bold">
                      {isEn
                        ? (event.attendeeCount || 0).toLocaleString("en-US")
                        : toBengaliDigits(event.attendeeCount || 0)}
                    </span>{" "}
                    {isEn ? "Participants" : "জন"}
                  </p>
                  <p>
                    <strong className="text-foreground font-semibold">
                      {t("topic")}:
                    </strong>{" "}
                    <span>{formatEventType(event.type, locale)}</span>
                  </p>
                  <p>
                    <strong className="text-foreground font-semibold">
                      {t("venue")}:
                    </strong>{" "}
                    <span className="truncate block" title={event.venue}>
                      {event.venue}
                    </span>
                  </p>
                </div>

                {/* Clean Unboxed Media Summary */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-5 text-xs text-slate-500">
                  <span>{t("photoAlbums")}</span>
                  <span aria-hidden="true">•</span>
                  <span>{t("videoClips")}</span>
                  <span aria-hidden="true">•</span>
                  <span>{t("eventReport")}</span>
                </div>
              </div>

              {/* View Details Link (Min 44px touch target) */}
              <Link
                href={`${locale === "bn" ? "" : `/${locale}`}/events/${event.id}`}
                className="btn-sweep-emerald"
              >
                <span>{t("viewDetails")} →</span>
              </Link>
            </Card>
          ))}
        </Stagger>
      )}
    </div>
  );
}
