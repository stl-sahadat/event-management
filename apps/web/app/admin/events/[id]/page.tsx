"use client";

// Module: Event Management Admin Screen
// Purpose: Main event control center allowing managers to monitor analytics, export printable/CSV lists, and manage inquiries/notes.
// Key Features: Dense calm header, tabs, live metrics refresh, role-friendly UI, strict data-testid preservation.

import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import EventAnalyticsDashboard, {
  AnalyticsData,
} from "@/components/admin/EventAnalyticsDashboard";
import EventExports from "@/components/admin/EventExports";
import EventInquiriesAndNotes, {
  Inquiry,
} from "@/components/admin/EventInquiriesAndNotes";
import FormBuilderPanel from "@/components/admin/FormBuilderPanel";
import ScreeningPanel from "@/components/admin/ScreeningPanel";

export default function EventManagementPage() {
  const params = useParams();
  const eventId = (params?.id as string) || "default-event";

  const [activeTab, setActiveTab] = useState<
    "analytics" | "exports" | "inquiries" | "forms" | "screening"
  >("analytics");
  const [loading, setLoading] = useState<boolean>(true);

  const [analytics, setAnalytics] = useState<AnalyticsData>({
    eventId,
    eventTitle: "",
    totalSeats: 0,
    seatsFilled: 0,
    occupancyPercentage: 0,
    totalApplications: 0,
    applicationsTimeline: [],
    districtDistribution: [],
    categoryDistribution: [],
    screeningResults: {
      eligible: 0,
      waitlist: 0,
      notEligible: 0,
      pending: 0,
    },
    messagesDelivery: {
      total: 0,
      sent: 0,
      delivered: 0,
      failed: 0,
    },
  });

  const [inquiries, setInquiries] = useState<Inquiry[]>([]);

  const fetchMetrics = useCallback(() => {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("token") || localStorage.getItem("admin_token")
        : null;
    const headers: Record<string, string> = token
      ? { Authorization: `Bearer ${token}` }
      : {};

    fetch(`/api/events/${eventId}/analytics`, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) setAnalytics(json);
      })
      .catch(() => {});

    fetch(`/api/events/${eventId}/inquiries`, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((inqJson) => {
        if (Array.isArray(inqJson)) setInquiries(inqJson);
      })
      .catch(() => {})
      .finally(() => {
        setLoading(false);
      });
  }, [eventId]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto animate-fadeIn">
      {/* Dense Calm Header & Action Bar */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 md:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-600 mb-1">
              <Link
                href="/admin/events"
                className="hover:text-emerald-700 transition font-medium"
              >
                ইভেন্টসমূহ
              </Link>
              <span>/</span>
              <span className="font-mono text-slate-600 font-medium text-[11px]">
                {eventId}
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              {analytics.eventTitle || "ইভেন্ট কন্ট্রোল সেন্টার"}
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              ইভেন্ট আইডি:{" "}
              <span className="font-mono text-slate-800 font-bold">
                {eventId}
              </span>{" "}
              • সার্বিক পরিচালন ও ড্যাশবোর্ড
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/bn/events/${eventId}`}
              target="_blank"
              className="px-3 py-1.5 bg-slate-50 hover:bg-emerald-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:text-emerald-800 transition"
            >
              পাবলিক পেজ
            </Link>
            <Link
              href={`/bn/check-in?eventId=${eventId}`}
              target="_blank"
              className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-2xs transition"
            >
              গেট চেক-ইন
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 pt-2 gap-6 text-xs">
          <button
            data-testid="tab-analytics"
            onClick={() => setActiveTab("analytics")}
            className={`pb-3 font-semibold uppercase tracking-wider transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === "analytics"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Live Dashboard
          </button>
          <button
            data-testid="tab-exports"
            onClick={() => setActiveTab("exports")}
            className={`pb-3 font-semibold uppercase tracking-wider transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === "exports"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Downloads & Print (বাংলা)
          </button>
          <button
            data-testid="tab-inquiries"
            onClick={() => setActiveTab("inquiries")}
            className={`pb-3 font-semibold uppercase tracking-wider transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === "inquiries"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Inquiries & Notes
          </button>
          <button
            data-testid="tab-form-builder"
            onClick={() => setActiveTab("forms")}
            className={`pb-3 font-semibold uppercase tracking-wider transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === "forms"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            ফর্ম বিল্ডার ও আবেদনকারী
          </button>
          <button
            data-testid="tab-screening"
            onClick={() => setActiveTab("screening")}
            className={`pb-3 font-semibold uppercase tracking-wider transition border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === "screening"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            স্ক্রিনিং ও বাছাই (screeningCriteria)
          </button>
        </div>
      </div>

      {/* Main Tab View */}
      <div>
        {activeTab === "analytics" && (
          <EventAnalyticsDashboard
            data={analytics}
            isLoading={loading}
            onRefresh={fetchMetrics}
          />
        )}

        {activeTab === "exports" && <EventExports eventId={eventId} />}

        {activeTab === "inquiries" && (
          <EventInquiriesAndNotes eventId={eventId} inquiries={inquiries} />
        )}

        {activeTab === "forms" && (
          <FormBuilderPanel
            eventId={eventId}
            eventTitle={analytics.eventTitle}
          />
        )}

        {activeTab === "screening" && <ScreeningPanel eventId={eventId} />}
      </div>
    </div>
  );
}
