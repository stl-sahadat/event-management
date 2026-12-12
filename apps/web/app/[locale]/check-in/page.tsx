"use client";

// Module: QR Check-in & Gate Verification Console
// Purpose: High-speed gate intake with huge scan result feedback cards, offline sync indicator, and event conclusion.
// Key Features: Huge high-visibility result cards (green/red), gate sync indicator, stats overview, walk-in support, strict testid preservation.

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { getCsrfToken } from "@/lib/csrf";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";

interface CheckInStats {
  eventId: string;
  eventTitle: string;
  totalSeats: number;
  totalInvited: number;
  checkedIn: number;
  remaining: number;
  occupancyPercentage: number;
  state: string;
}

function CheckInContent() {
  const searchParams = useSearchParams();
  const initialEventId = searchParams.get("eventId") || "";

  const [eventId, setEventId] = useState<string>(initialEventId);
  const [gateId, setGateId] = useState<string>("Gate 1");
  const [qrToken, setQrToken] = useState<string>("");
  const [mobile, setMobile] = useState<string>("");
  const [isWalkIn, setIsWalkIn] = useState<boolean>(false);
  const [stats, setStats] = useState<CheckInStats | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [completing, setCompleting] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return navigator.onLine;
    }
    return true;
  });
  const [feedback, setFeedback] = useState<{
    type: "success" | "duplicate" | "error";
    message: string;
    detail?: {
      profileId?: string;
      profile?: { id?: string };
      gateId?: string;
      status?: string;
    };
  } | null>(null);
  const [reportNote, setReportNote] = useState<string>("");
  const [completedStatus, setCompletedStatus] = useState<string | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      }
    };
  }, []);

  const getAuthHeaders = (includeCsrf = false): Record<string, string> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (includeCsrf) {
      const csrf = getCsrfToken();
      if (csrf) {
        headers["x-csrf-token"] = csrf;
      }
    }
    if (typeof window !== "undefined") {
      const token =
        localStorage.getItem("token") ||
        localStorage.getItem("admin_token") ||
        localStorage.getItem("volunteer_token");
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    }
    return headers;
  };

  const fetchStats = async (id: string) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/check-in/stats/${id}`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error("Failed to fetch stats:", err);
    }
  };

  useEffect(() => {
    if (!initialEventId) return;
    let ignore = false;
    const loadStats = async () => {
      try {
        const res = await fetch(`/api/check-in/stats/${initialEventId}`, {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        if (res.ok && !ignore) {
          const data = await res.json();
          setStats(data);
        }
      } catch (err) {
        console.error("Failed to fetch stats:", err);
      }
    };
    loadStats();
    return () => {
      ignore = true;
    };
  }, [initialEventId]);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId) {
      setFeedback({ type: "error", message: "Please provide an Event ID" });
      return;
    }
    if (!qrToken && !mobile) {
      setFeedback({
        type: "error",
        message: "Please enter a QR Token or Mobile number",
      });
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const payload: Record<string, unknown> = {
        eventId,
        gateId,
        status: isWalkIn ? "WALK_IN" : "CHECKED_IN",
      };
      if (isWalkIn) {
        if (mobile.trim()) payload.mobile = mobile.trim();
      } else {
        if (qrToken.trim()) payload.qrToken = qrToken.trim();
        else if (mobile.trim()) payload.mobile = mobile.trim();
      }

      const res = await fetch("/api/check-in", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok) {
        if (data.duplicate) {
          setFeedback({
            type: "duplicate",
            message: data.message || "Attendee has already been checked in",
            detail: data.checkIn,
          });
        } else {
          setFeedback({
            type: "success",
            message: data.message || "Check-in confirmed successfully",
            detail: data.checkIn,
          });
          setQrToken("");
          setMobile("");
        }
        await fetchStats(eventId);
      } else {
        setFeedback({
          type: "error",
          message:
            data.message || "Check-in failed. Please verify credentials.",
        });
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Network error during check-in",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteEvent = async () => {
    if (!eventId) return;
    setCompleting(true);
    try {
      const res = await fetch(`/api/check-in/${eventId}/complete`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ reportText: reportNote }),
      });
      if (res.ok) {
        const ev = await res.json();
        setCompletedStatus(
          `Event successfully completed! Status: ${ev.state}. Attendees: ${ev.attendeeCount}`,
        );
        await fetchStats(eventId);
      } else {
        const err = await res.json();
        setCompletedStatus(`Failed to complete: ${err.message}`);
      }
    } catch (e: unknown) {
      setCompletedStatus(
        `Error completing event: ${e instanceof Error ? e.message : "Unknown error"}`,
      );
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-off-white font-sans">
      <PageHeaderBanner
        title="QR Check-in & Gate Verification"
        subtitle="আস্-সুন্নাহ ফাউন্ডেশন লাইভ গেট ভেরিফিকেশন ও ডিজিটাল ট্রেইনি হাজিরা ব্যবস্থাপনা"
        imageSrc="/assets/images/hero-auditorium.jpg"
        imageAlt="QR Check-in & Gate Verification"
        actions={
          isOnline ? (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-200 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
              Gate Online (Synced)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Offline Mode (Queued scans: 0)
            </span>
          )
        }
      />

      <div className="py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn">

        {/* Event Selector & Real-Time Stats */}
        <div className="relative overflow-hidden bg-white p-5 md:p-6 rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 pattern-islamic opacity-45 [mask-image:radial-gradient(circle_at_92%_12%,black_0%,transparent_58%)]"
          />
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="event-id-input"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
              >
                ইভেন্ট কোড
              </label>
              <div className="flex gap-2">
                <input
                  id="event-id-input"
                  type="text"
                  placeholder="Enter Event ID"
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="flex-1 border border-slate-300 rounded-lg px-3.5 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => fetchStats(eventId)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold transition shadow-2xs cursor-pointer"
                >
                  Load Stats
                </button>
              </div>
            </div>
            <div>
              <label
                htmlFor="gate-id-select"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
              >
                প্রবেশদ্বার
              </label>
              <select
                id="gate-id-select"
                value={gateId}
                onChange={(e) => setGateId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition"
              >
                <option value="Gate 1">Gate 1 (Main Entrance)</option>
                <option value="Gate 2">Gate 2 (East Wing)</option>
                <option value="VIP Gate">VIP & Guests Gate</option>
              </select>
            </div>
          </div>

          {stats && (
            <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">
                  Seats
                </div>
                <div
                  className="text-xl font-extrabold text-slate-900 mt-0.5"
                  data-testid="stat-seats"
                >
                  {stats.totalSeats}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">
                  Invited
                </div>
                <div
                  className="text-xl font-extrabold text-sky-600 mt-0.5"
                  data-testid="stat-invited"
                >
                  {stats.totalInvited}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">
                  Checked In
                </div>
                <div
                  className="text-xl font-extrabold text-emerald-600 mt-0.5"
                  data-testid="stat-checked-in"
                >
                  {stats.checkedIn}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">
                  Remaining
                </div>
                <div
                  className="text-xl font-extrabold text-amber-600 mt-0.5"
                  data-testid="stat-remaining"
                >
                  {stats.remaining}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 col-span-2 sm:col-span-1">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">
                  Occupancy
                </div>
                <div
                  className="text-xl font-extrabold text-purple-600 mt-0.5"
                  data-testid="stat-occupancy"
                >
                  {stats.occupancyPercentage}%
                </div>
              </div>
            </div>
          )}
        </div>

        {/* HUGE High-Visibility Scan Result Alert */}
        {feedback && (
          <div
            role="alert"
            data-testid="checkin-feedback"
            className={`p-6 sm:p-8 rounded-2xl border-2 text-center shadow-lg transition-all animate-fadeIn ${
              feedback.type === "success"
                ? "bg-gradient-to-br from-emerald-600 to-teal-700 text-white border-emerald-500 ring-4 ring-emerald-500/20"
                : feedback.type === "duplicate"
                  ? "bg-gradient-to-br from-amber-500 to-amber-600 text-white border-amber-400 ring-4 ring-amber-500/20"
                  : "bg-gradient-to-br from-rose-600 to-rose-700 text-white border-rose-500 ring-4 ring-rose-500/20"
            }`}
          >
            <div className="flex flex-col items-center justify-center space-y-3">
              {/* Massive Icon */}
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center text-3xl sm:text-4xl shadow-inner">
                {feedback.type === "success"
                  ? "✓"
                  : feedback.type === "duplicate"
                    ? "!"
                    : "✕"}
              </div>

              {/* Status Headline */}
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                {feedback.type === "success"
                  ? "প্রবেশ নিশ্চিত হয়েছে • Valid Check-in"
                  : feedback.type === "duplicate"
                    ? "পুনরায় স্ক্যান সতর্কতা • Duplicate Pass"
                    : "প্রবেশ অনুমোদিত নয় • Scan Rejected"}
              </h2>

              {/* Exact feedback message preserved for Playwright assertion */}
              <p className="text-base sm:text-lg font-semibold text-white/95 max-w-xl">
                {feedback.message}
              </p>

              {/* Pass details pill */}
              {feedback.detail && (
                <div className="mt-2 text-xs sm:text-sm font-mono bg-black/25 text-white/95 px-4 py-2 rounded-xl backdrop-blur-xs border border-white/20 flex flex-wrap items-center justify-center gap-3">
                  <span>
                    Profile ID:{" "}
                    {feedback.detail.profileId || feedback.detail.profile?.id}
                  </span>
                  <span>•</span>
                  <span>Gate: {feedback.detail.gateId}</span>
                  <span>•</span>
                  <span>Status: {feedback.detail.status}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Scanner Form */}
        <div className="relative overflow-hidden bg-white p-5 md:p-6 rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 pattern-islamic opacity-45 [mask-image:radial-gradient(circle_at_92%_10%,black_0%,transparent_55%)]"
          />
          <div className="relative z-10 flex items-center gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">
              Manual or QR Pass Intake
            </h2>
          </div>

          <form onSubmit={handleCheckIn} className="space-y-4">
            <div>
              <label
                htmlFor="qr-token-input"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
              >
                QR Token / Digital Pass String
              </label>
              <input
                id="qr-token-input"
                name="qrToken"
                type="text"
                placeholder="Scan or paste QR pass token"
                value={qrToken}
                onChange={(e) => setQrToken(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition shadow-2xs"
              />
            </div>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-slate-200"></div>
              <span className="flex-shrink mx-4 text-xs font-bold text-slate-600 uppercase">
                OR By Mobile
              </span>
              <div className="flex-grow border-t border-slate-200"></div>
            </div>

            <div>
              <label
                htmlFor="mobile-input"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
              >
                Applicant Mobile (+880...)
              </label>
              <input
                id="mobile-input"
                name="mobile"
                type="text"
                placeholder="e.g. 01700000000"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="walkInCheckbox"
                checked={isWalkIn}
                onChange={(e) => setIsWalkIn(e.target.checked)}
                className="h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
              />
              <label
                htmlFor="walkInCheckbox"
                className="text-xs text-slate-600 font-medium cursor-pointer"
              >
                Mark as Walk-in Attendee
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              data-testid="submit-checkin-btn"
              className="w-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl transition text-xs shadow-xs cursor-pointer"
            >
              {loading ? "Verifying Pass..." : "Verify & Confirm Check-in"}
            </button>
          </form>
        </div>

        {/* Event Completion Panel */}
        <div className="relative overflow-hidden bg-white p-5 md:p-6 rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 pattern-islamic opacity-45 [mask-image:radial-gradient(circle_at_92%_12%,black_0%,transparent_55%)]"
          />
          <div className="relative z-10 flex items-center gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">
              Event Completion
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Conclude the event, compute total verified attendance, and archive
            final session status.
          </p>

          {completedStatus && (
            <div className="p-3 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-medium animate-fadeIn">
              {completedStatus}
            </div>
          )}

          <div className="space-y-3">
            <textarea
              placeholder="Post-event summary / operational report notes..."
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-3 text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition"
              rows={2}
            />
            <button
              type="button"
              onClick={handleCompleteEvent}
              disabled={completing || !eventId}
              data-testid="complete-event-btn"
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition shadow-xs cursor-pointer"
            >
              {completing
                ? "Completing Event..."
                : "Conclude & Mark Event COMPLETED"}
            </button>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

export default function CheckInPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <CheckInContent />
    </Suspense>
  );
}
