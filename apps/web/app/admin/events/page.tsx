"use client";

// Module: Admin Events
// Purpose: Event directory with create/edit, publish/unpublish, cancel, and control center links
// Key Features: Dense calm table, status/type filters, Bangla CRUD modal with preview & confirmation

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { Button, Modal, Select } from "@/components/ui";
import { getCsrfToken } from "@/lib/csrf";
import EventFormModal, {
  EventFormRecord,
} from "@/components/admin/EventFormModal";

interface EventItem extends EventFormRecord {
  id: string;
  state: string;
}

function toBnDigits(num: number | string): string {
  const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(num).replace(/[0-9]/g, (d) => bnDigits[Number(d)]);
}

function getStatusBadge(state: string) {
  switch (state.toUpperCase()) {
    case "OPEN":
    case "PUBLISHED":
    case "APPLICATIONS_OPEN":
    case "UPCOMING":
      return "bg-[#EBF5EF] text-[#005C2E] border-[#007A3D]/25";
    case "COMPLETED":
      return "bg-[#FAF7F1] text-[#264A3D] border-[#0F2920]/15";
    case "CLOSED":
    case "APPLICATIONS_CLOSED":
    case "CANCELLED":
    case "ARCHIVED":
      return "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]";
    case "DRAFT":
    default:
      return "bg-[#FEF3C7] text-[#92400E] border-[#B45309]/25";
  }
}

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    type: "publish" | "unpublish" | "cancel";
    event: EventItem;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchEvents = useCallback(async () => {
    try {
      const res = await fetch("/api/events", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setEvents(data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/events", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (active && Array.isArray(data)) setEvents(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (stateFilter !== "ALL" && ev.state?.toUpperCase() !== stateFilter) {
        return false;
      }
      if (typeFilter !== "ALL" && ev.type?.toUpperCase() !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        ev.type.toLowerCase().includes(q) ||
        ev.state.toLowerCase().includes(q)
      );
    });
  }, [events, search, stateFilter, typeFilter]);

  const handleLifecycleAction = async () => {
    if (!confirmAction) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(
        `/api/events/${confirmAction.event.id}/${confirmAction.type}`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(csrf ? { "x-csrf-token": csrf } : {}),
          },
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || "অপারেশন ব্যর্থ হয়েছে");
      }
      setConfirmAction(null);
      await fetchEvents();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "অপারেশন ব্যর্থ হয়েছে");
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 md:p-6 rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold text-[#0F2920] tracking-tight">
            ইভেন্ট ডিরেক্টরি ও ম্যানেজমেন্ট (Event Manager)
          </h1>
          <p className="text-xs text-[#3F564C] mt-1">
            নতুন ইভেন্ট তৈরি, সম্পাদনা, প্রকাশনা এবং প্রতিটি ইভেন্টের রিয়েল-টাইম
            উপস্থিতি পরিচালনা করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingEvent(null);
              setFormOpen(true);
            }}
            data-testid="create-event-btn"
          >
            + নতুন ইভেন্ট তৈরি করুন
          </Button>
          <Link
            href="/bn/events"
            target="_blank"
            className="text-xs font-semibold text-[#0F2920] hover:text-[#005C2E] bg-[#FAF7F1] hover:bg-[#EBF5EF] px-3.5 py-2 rounded-lg border border-[#0F2920]/15 transition-colors"
          >
            পাবলিক ইভেন্ট পেজ
          </Link>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-[#0F2920]/12 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <input
            type="text"
            placeholder="ইভেন্টের নাম, স্থান বা স্ট্যাটাস দিয়ে অনুসন্ধান করুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-[#FAF7F1] border border-[#0F2920]/15 rounded-lg text-xs text-[#0F2920] placeholder-[#3F564C]/70 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#007A3D]/20 focus:border-[#007A3D] transition"
          />
          <svg
            className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[#3F564C] pointer-events-none"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="স্ট্যাটাস ফিল্টার"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            options={[
              { label: "সব স্ট্যাটাস", value: "ALL" },
              { label: "খসড়া (DRAFT)", value: "DRAFT" },
              { label: "আসন্ন (UPCOMING)", value: "UPCOMING" },
              {
                label: "আবেদন উন্মুক্ত (APPLICATIONS_OPEN)",
                value: "APPLICATIONS_OPEN",
              },
              {
                label: "আবেদন বন্ধ (APPLICATIONS_CLOSED)",
                value: "APPLICATIONS_CLOSED",
              },
              { label: "চলমান (ONGOING)", value: "ONGOING" },
              { label: "সম্পন্ন (COMPLETED)", value: "COMPLETED" },
              { label: "বাতিল/আর্কাইভ (ARCHIVED)", value: "ARCHIVED" },
            ]}
          />
          <Select
            aria-label="ধরন ফিল্টার"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            options={[
              { label: "সব ধরন", value: "ALL" },
              { label: "OFFLINE", value: "OFFLINE" },
              { label: "ONLINE", value: "ONLINE" },
              { label: "HYBRID", value: "HYBRID" },
            ]}
          />
          <span className="text-xs text-[#3F564C] font-medium pl-2">
            মোট ইভেন্ট:{" "}
            <strong className="text-[#0F2920]">
              {toBnDigits(filteredEvents.length)}
            </strong>
          </span>
        </div>
      </div>

      {/* Dense Table */}
      <div className="bg-white border border-[#0F2920]/12 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F1] sticky top-0 text-[#264A3D] font-semibold text-xs border-b border-[#0F2920]/12">
              <tr>
                <th className="py-3 px-4">ইভেন্টের নাম (Title)</th>
                <th className="py-3 px-4">ক্যাটাগরি/ধরন</th>
                <th className="py-3 px-4">স্থান (Venue)</th>
                <th className="py-3 px-4 text-center">আসন সংখ্যা (Seats)</th>
                <th className="py-3 px-4 text-center">স্ট্যাটাস (State)</th>
                <th className="py-3 px-4 text-right">পদক্ষেপ (Actions)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-[#3F564C]">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-6 h-6 border-2 border-[#007A3D] border-t-transparent rounded-full animate-spin" />
                      <span>ইভেন্ট তালিকা লোড হচ্ছে...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-[#3F564C]">
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <p className="font-semibold text-[#0F2920]">
                        কোন ইভেন্ট পাওয়া যায়নি
                      </p>
                      <p className="text-xs text-[#3F564C]">
                        ফিল্টার পরিবর্তন করে পুনরায় চেষ্টা করুন
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredEvents.map((event) => {
                  const st = event.state?.toUpperCase() || "DRAFT";
                  const isDraft = st === "DRAFT";
                  const isPublished =
                    st === "UPCOMING" ||
                    st === "APPLICATIONS_OPEN" ||
                    st === "APPLICATIONS_CLOSED";
                  const isTerminal = st === "COMPLETED" || st === "ARCHIVED";

                  return (
                    <tr
                      key={event.id}
                      className="hover:bg-[#FAF7F1]/80 transition duration-150"
                    >
                      <td className="py-3 px-4 font-semibold text-[#0F2920] max-w-xs truncate">
                        {event.title}
                      </td>
                      <td className="py-3 px-4 text-[#264A3D]">
                        <span className="px-2 py-0.5 rounded bg-[#FAF7F1] border border-[#0F2920]/10 text-[#264A3D] font-mono text-[11px]">
                          {event.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#264A3D] max-w-[200px] truncate">
                        {event.venue}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-[#0F2920]">
                        {toBnDigits(event.seats)}
                        <span className="sr-only">{event.seats}</span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadge(
                            event.state,
                          )}`}
                        >
                          {event.state}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingEvent(event);
                              setFormOpen(true);
                            }}
                          >
                            সম্পাদনা
                          </Button>
                          {isDraft && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() =>
                                setConfirmAction({ type: "publish", event })
                              }
                            >
                              প্রকাশ করুন
                            </Button>
                          )}
                          {isPublished && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setConfirmAction({ type: "unpublish", event })
                              }
                            >
                              খসড়ায় ফেরান
                            </Button>
                          )}
                          {!isTerminal && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setConfirmAction({ type: "cancel", event })
                              }
                            >
                              বাতিল
                            </Button>
                          )}
                          <Link
                            href={`/admin/events/${event.id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#007A3D] hover:bg-[#005C2E] text-white font-semibold rounded-lg text-xs transition-colors"
                          >
                            <span>কন্ট্রোল সেন্টার</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      <EventFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        initialEvent={editingEvent}
        onSaved={() => {
          fetchEvents();
        }}
      />

      {/* Lifecycle Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmAction)}
        onClose={() => {
          setActionError(null);
          setConfirmAction(null);
        }}
        size="sm"
        title={
          confirmAction?.type === "publish"
            ? "ইভেন্ট প্রকাশ নিশ্চিতকরণ"
            : confirmAction?.type === "unpublish"
              ? "ইভেন্ট খসড়ায় ফেরানো"
              : "ইভেন্ট বাতিল নিশ্চিতকরণ"
        }
      >
        <div className="space-y-4">
          {actionError && (
            <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              {actionError}
            </div>
          )}
          <p className="text-xs text-[#264A3D]">
            {confirmAction?.type === "publish"
              ? `"${confirmAction?.event.title}" প্রকাশ করলে এটি জনসাধারণের জন্য উন্মুক্ত হবে এবং স্বয়ংক্রিয়ভাবে একটি নোটিশ তৈরি হবে।`
              : confirmAction?.type === "unpublish"
                ? `"${confirmAction?.event.title}" কে পুনরায় খসড়া (DRAFT) অবস্থায় ফেরাতে চান?`
                : `"${confirmAction?.event.title}" বাতিল (ARCHIVED) করতে চান?`}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setConfirmAction(null)}
              disabled={actionBusy}
            >
              ফিরে যান
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleLifecycleAction}
              disabled={actionBusy}
            >
              {actionBusy ? "প্রক্রিয়াধীন..." : "নিশ্চিত করুন"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
