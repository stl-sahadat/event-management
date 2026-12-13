"use client";

import React, { useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Event } from "@as-sunnah/shared";
import DeadlineCountdown from "@/components/DeadlineCountdown";
import { formatEventType } from "@/app/[locale]/events/page";
import {
  toBengaliDigits,
  formatDhakaDateDeterministic,
} from "@/lib/date-utils";
import { Card } from "@/components/ui/Card";
import { FilterSelector } from "@/components/ui/FilterSelector";
import { Stagger } from "@/components/motion/Stagger";

export interface EventWithDeadline extends Event {
  isDeadlinePassed: boolean;
  isClosingSoon?: boolean;
}

interface EventsListClientProps {
  initialEvents: EventWithDeadline[];
  locale: string;
}

export default function EventsListClient({
  initialEvents,
  locale,
}: EventsListClientProps) {
  const t = useTranslations("Events");
  const isEn = locale === "en";

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");

  // Filter types list
  const filterTypes = [
    { id: "ALL", label: t("filterAll") },
    { id: "Workshop", label: isEn ? "Workshop" : "কর্মশালা" },
    { id: "Course", label: isEn ? "Course" : "কোর্স" },
    { id: "Seminar", label: isEn ? "Seminar" : "সেমিনার" },
    { id: "Training", label: isEn ? "Training" : "প্রশিক্ষণ" },
  ];

  const filterStatuses = [
    { id: "ALL", label: t("filterAll") },
    { id: "OPEN", label: t("statusOpen") },
    { id: "CLOSING_SOON", label: t("statusClosingSoon") },
    { id: "CLOSED", label: t("statusClosed") },
  ];

  // Helper to get status badge config
  const getStatusBadge = useCallback(
    (event: EventWithDeadline) => {
      if (
        event.isDeadlinePassed ||
        event.state === "APPLICATIONS_CLOSED" ||
        event.state === "CLOSED"
      ) {
        return {
          key: "CLOSED",
          label: t("applicationClosed"),
          variant: "neutral" as const,
          badgeClass: "bg-surface-subtle text-foreground-muted border-border",
        };
      }

      if (event.isClosingSoon) {
        return {
          key: "CLOSING_SOON",
          label: t("statusClosingSoon"),
          variant: "warning" as const,
          badgeClass:
            "bg-amber-100 text-amber-900 border-amber-200 animate-pulse",
        };
      }

      if (event.seats && event.seats <= 0) {
        return {
          key: "FULL",
          label: t("statusFull"),
          variant: "warning" as const,
          badgeClass: "bg-purple-100 text-purple-900 border-purple-200",
        };
      }

      return {
        key: "OPEN",
        label: t("openForApplications"),
        variant: "success" as const,
        badgeClass: "bg-emerald-100 text-primary-dark border-emerald-200",
      };
    },
    [t],
  );

  // Filtered events
  const filteredEvents = useMemo(() => {
    return initialEvents.filter((event) => {
      // 1. Search Query filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const titleMatch = event.title?.toLowerCase().includes(query);
        const objMatch = event.objective?.toLowerCase().includes(query);
        const venueMatch = event.venue?.toLowerCase().includes(query);
        if (!titleMatch && !objMatch && !venueMatch) return false;
      }

      // 2. Type filter
      if (selectedType !== "ALL") {
        const evType = (event.type || "").toLowerCase();
        const selType = selectedType.toLowerCase();
        if (!evType.includes(selType) && !selType.includes(evType)) {
          return false;
        }
      }

      // 3. Status filter
      if (selectedStatus !== "ALL") {
        const status = getStatusBadge(event);
        if (selectedStatus === "OPEN" && status.key !== "OPEN") return false;
        if (selectedStatus === "CLOSING_SOON" && status.key !== "CLOSING_SOON")
          return false;
        if (selectedStatus === "CLOSED" && status.key !== "CLOSED")
          return false;
      }

      return true;
    });
  }, [
    initialEvents,
    searchQuery,
    selectedType,
    selectedStatus,
    getStatusBadge,
  ]);

  return (
    <div className="space-y-8">
      {/* Search and Filter Controls */}
      <div className="bg-white rounded-3xl border border-slate-200/45 p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-4">
        {/* Search Input */}
        <div className="relative">
          <input
            type="text"
            placeholder={t("searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-surface-subtle border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-4 py-3 text-sm outline-hidden transition-all min-h-[44px] pr-10"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground text-sm p-1"
              aria-label={isEn ? "Clear search" : "অনুসন্ধান মুছুন"}
            >
              ✕
            </button>
          ) : (
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-foreground-muted text-xs font-semibold pointer-events-none">
              {isEn ? "Search" : "খুঁজুন"}
            </span>
          )}
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          {/* Category Filter */}
          <div className="flex items-center gap-2">
            <span className="hidden md:inline text-xs font-bold text-slate-500 shrink-0">
              {t("filterType")}:
            </span>
            <FilterSelector
              options={filterTypes}
              value={selectedType}
              onChange={setSelectedType}
              prefixLabel={t("filterType")}
              ariaLabel={t("filterType")}
            />
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-2">
            <span className="hidden md:inline text-xs font-bold text-slate-500 shrink-0">
              {t("filterStatus")}:
            </span>
            <FilterSelector
              options={filterStatuses}
              value={selectedStatus}
              onChange={setSelectedStatus}
              prefixLabel={t("filterStatus")}
              ariaLabel={t("filterStatus")}
            />
          </div>
        </div>
      </div>

      {/* Events Results Count */}
      <div className="flex items-center justify-between text-xs text-foreground-muted px-1">
        <span>
          {isEn ? "Total found: " : "মোট পাওয়া গেছে: "}
          <strong className="text-foreground font-mono">
            {isEn
              ? filteredEvents.length
              : toBengaliDigits(filteredEvents.length)}
          </strong>{" "}
          {isEn ? "events" : "টি ইভেন্ট"}
        </span>
        {(searchQuery ||
          selectedType !== "ALL" ||
          selectedStatus !== "ALL") && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedType("ALL");
              setSelectedStatus("ALL");
            }}
            className="text-primary hover:underline font-bold min-h-[44px] inline-flex items-center"
          >
            {isEn ? "Reset filters" : "ফিল্টার রিসেট করুন"}
          </button>
        )}
      </div>

      {/* Events Grid */}
      {filteredEvents.length === 0 ? (
        <Card
          variant="outline"
          className="p-12 text-center max-w-lg mx-auto bg-surface-elevated"
        >
          <h2 className="text-lg font-bold font-serif text-foreground mb-1">
            {t("noEvents")}
          </h2>
          <p className="text-xs text-foreground-muted mb-6 leading-relaxed">
            {isEn
              ? "No active events found matching your selected filters."
              : "আপনার নির্বাচিত ফিল্টারের সাথে মিলে এমন কোনো সক্রিয় ইভেন্ট পাওয়া যায়নি।"}
          </p>
          <Link
            href={`${locale === "bn" ? "" : `/${locale}`}/events/archive`}
            className="inline-flex items-center justify-center bg-primary hover:bg-primary-dark text-white px-5 py-2.5 rounded-xl font-bold text-sm min-h-[44px] transition-colors shadow-xs"
          >
            {t("pastEvents")}
          </Link>
        </Card>
      ) : (
        <Stagger
          delayStep={80}
          className="grid grid-cols-1 md:grid-cols-2 gap-6"
        >
          {filteredEvents.map((event) => {
            const status = getStatusBadge(event);
            return (
              <Card
                key={event.id}
                variant="elevated"
                className="group relative p-6 bg-white border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)] transition-shadow duration-300 rounded-3xl flex flex-col justify-between"
                data-testid={`event-card-${event.id}`}
              >
                <div>
                  {/* Clean Unboxed Card Header Meta */}
                  <div className="flex items-center justify-between gap-2 mb-2.5 text-xs">
                    <span className="font-semibold text-[#006648]">
                      {formatEventType(event.type, locale)}
                    </span>
                    <span
                      className={`font-semibold ${
                        status.variant === "success"
                          ? "text-emerald-700"
                          : status.variant === "warning"
                            ? "text-amber-700"
                            : "text-slate-500"
                      }`}
                    >
                      {status.label}
                    </span>
                  </div>

                  {/* Title & Objective */}
                  <h2 className="text-xl font-bold font-serif text-foreground mb-2 leading-snug">
                    {event.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-foreground-muted mb-4 line-clamp-2 leading-relaxed font-sans">
                    {event.objective}
                  </p>

                  {/* Clean Unified Detail Grid */}
                  <div className="bg-surface-subtle rounded-2xl p-4 border border-slate-200/60 space-y-2.5 text-xs sm:text-sm text-foreground mb-4">
                    <div className="flex items-center gap-2">
                      <span>
                        <strong className="font-medium text-foreground-muted">
                          {t("dateTime")}:
                        </strong>{" "}
                        {event.scheduleStart
                          ? formatDhakaDateDeterministic(
                              event.scheduleStart,
                              locale,
                            )
                          : ""}{" "}
                        -{" "}
                        {event.scheduleEnd
                          ? formatDhakaDateDeterministic(
                              event.scheduleEnd,
                              locale,
                            )
                          : ""}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span>
                        <strong className="font-medium text-foreground-muted">
                          {t("venue")}:
                        </strong>{" "}
                        {event.venue}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-200/70 text-xs text-foreground-muted">
                      <span>
                        <strong className="font-medium">
                          {t("duration")}:
                        </strong>{" "}
                        {event.duration}
                      </span>
                      <span>
                        <strong className="font-medium">{t("seats")}:</strong>{" "}
                        {isEn
                          ? `${event.seats || 0} seats`
                          : `${toBengaliDigits(event.seats || 0)} টি`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs">
                      <span className="font-medium text-foreground-muted">
                        {t("deadline")}:
                      </span>
                      <DeadlineCountdown deadline={event.applicationWindowEnd} />
                    </div>
                  </div>
                </div>

                {/* Card Action Buttons (Min 48px touch targets) */}
                <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-border/60">
                  <Link
                    href={`${locale === "bn" ? "" : `/${locale}`}/events/${event.id}`}
                    className="flex-1 bg-primary hover:bg-primary-dark text-white py-3 px-4 rounded-xl text-center font-bold text-sm min-h-[48px] flex items-center justify-center transition-colors shadow-xs"
                  >
                    {event.isDeadlinePassed ? t("viewDetails") : t("applyNow")}
                  </Link>

                  <Link
                    href={`${locale === "bn" ? "" : `/${locale}`}/events/${event.id}`}
                    className="btn-sweep-emerald sm:!w-auto sm:px-6"
                  >
                    <span>{t("viewDetails")}</span>
                  </Link>
                </div>
              </Card>
            );
          })}
        </Stagger>
      )}
    </div>
  );
}
