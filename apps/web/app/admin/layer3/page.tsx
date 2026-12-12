"use client";

// Layer 3 Foundation Command Center & Executive Console
// Real-time Live Work Feed (SSE), Big-Screen Presentation Mode, Multi-Horizon Leaderboards,
// Strategic KPI Widgets, and District Activity Visualization.

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { getCsrfToken } from "../../../lib/csrf";
import { AdminNavIcon, KhatamMark } from "@/components/admin/AdminIcons";

interface FeedItemEvent {
  id: string;
  profileId: string;
  traineeName: string;
  photoUrl: string | null;
  district: string;
  division: string;
  category: string;
  activityCode: string;
  activityNameBn: string;
  activityNameEn: string;
  pointsAwarded: number;
  currentPoints: number;
  headlineBn: string;
  createdAt: string;
  status: string;
  feedHidden: boolean;
}

interface LeaderboardItem {
  rank: number;
  profileId: string;
  fullName: string;
  district: string;
  division: string;
  category: string;
  photoUrl?: string | null;
  periodPoints: number;
  submissionCount: number;
  stars?: number; // Strictly omitted if caller lacks rating.view permission
}

interface Layer3Widgets {
  activePercentage: {
    current: number | null;
    hasData?: boolean;
    kpi: number;
    status: "ABOVE" | "BELOW" | "ON_TRACK" | "NO_DATA";
    descriptionBn: string;
  };
  khutbaDelivery: {
    current: number | null;
    hasData?: boolean;
    kpi: number;
    status: "ABOVE" | "BELOW" | "ON_TRACK" | "NO_DATA";
    descriptionBn: string;
  };
  khutbaReadRate: {
    delivered: number;
    read: number;
    rate: number | null;
    hasData?: boolean;
  };
  classAttendance: {
    totalSessions: number;
    averageAttendanceRate: number | null;
    hasData?: boolean;
  };
  redFlagCount: number;
  upcomingJobs: Array<{
    jobCode: string;
    nameBn: string;
    nextRun: string;
    targetCohort: string;
    status: string;
  }>;
  messageDeliveryHealth: {
    totalSent: number;
    delivered: number;
    deliveryRate: number | null;
    failed: number;
    retryQueueDepth: number;
    hasData?: boolean;
  };
}

interface DistrictActivity {
  district: string;
  division: string;
  totalSubmissions: number;
  totalPoints: number;
  activeImams: number;
  intensity: "LOW" | "MEDIUM" | "HIGH";
}

export default function Layer3ConsolePage() {
  const [activeTab, setActiveTab] = useState<
    "feed" | "leaderboard" | "districts"
  >("feed");
  const [isBigScreen, setIsBigScreen] = useState(false);

  // Live Feed State
  const [feedItems, setFeedItems] = useState<FeedItemEvent[]>([]);
  const [feedConnected, setFeedConnected] = useState(false);
  const [feedLoading, setFeedLoading] = useState(true);
  const [isFeedPaused, setIsFeedPaused] = useState(false);
  const feedPausedRef = useRef(false);
  useEffect(() => {
    feedPausedRef.current = isFeedPaused;
  }, [isFeedPaused]);
  const pausedBufferRef = useRef<FeedItemEvent[]>([]);
  const [bufferCount, setBufferCount] = useState(0);
  const [cancelModalItem, setCancelModalItem] = useState<FeedItemEvent | null>(
    null,
  );
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  // Leaderboard State
  const [horizon, setHorizon] = useState<"month" | "4_months" | "year">(
    "month",
  );
  const [divisionFilter, setDivisionFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [minStarsFilter, setMinStarsFilter] = useState<number | "">("");
  const [leaderboard, setLeaderboard] = useState<LeaderboardItem[]>([]);
  const [leaderboardTotal, setLeaderboardTotal] = useState(0);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  // Widgets & District Activity
  const [widgets, setWidgets] = useState<Layer3Widgets | null>(null);
  const [districts, setDistricts] = useState<DistrictActivity[]>([]);
  const [selectedDistrict, setSelectedDistrict] =
    useState<DistrictActivity | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);

  // 1. Initial Dashboard Load & SSE Connection
  useEffect(() => {
    let isMounted = true;

    async function initDashboard() {
      try {
        setFeedLoading(true);
        const [hRes, wRes, dRes] = await Promise.all([
          fetch("/api/admin/layer3/feed/history?limit=30"),
          fetch("/api/admin/layer3/widgets"),
          fetch("/api/admin/layer3/district-activity"),
        ]);

        if (isMounted) {
          if (hRes.ok) setFeedItems(await hRes.json());
          if (wRes.ok) setWidgets(await wRes.json());
          if (dRes.ok) setDistricts(await dRes.json());
        }
      } catch (err) {
        console.error("Dashboard init error:", err);
      } finally {
        if (isMounted) setFeedLoading(false);
      }
    }

    initDashboard();

    // Setup Server-Sent Events (SSE) Stream
    try {
      const sse = new EventSource("/api/admin/layer3/feed/stream");
      eventSourceRef.current = sse;

      sse.onopen = () => {
        if (isMounted) setFeedConnected(true);
      };

      sse.onerror = () => {
        if (isMounted) setFeedConnected(false);
      };

      // Listen for new activity submissions
      sse.addEventListener("activity_submission", (event: MessageEvent) => {
        try {
          const newItem: FeedItemEvent = JSON.parse(event.data);
          if (feedPausedRef.current) {
            pausedBufferRef.current.unshift(newItem);
            setBufferCount(pausedBufferRef.current.length);
          } else {
            setFeedItems((prev) => [
              newItem,
              ...prev.filter((p) => p.id !== newItem.id),
            ]);
          }
          fetch("/api/admin/layer3/widgets")
            .then((r) => r.ok && r.json())
            .then((data) => {
              if (isMounted && data) setWidgets(data);
            })
            .catch(() => {});
        } catch (e) {
          console.error("Failed to parse SSE submission payload:", e);
        }
      });

      // Listen for hidden item event
      sse.addEventListener("item_hidden", (event: MessageEvent) => {
        try {
          const payload = JSON.parse(event.data);
          setFeedItems((prev) => prev.filter((p) => p.id !== payload.id));
        } catch {}
      });

      // Listen for cancelled item event
      sse.addEventListener("item_cancelled", (event: MessageEvent) => {
        try {
          const payload = JSON.parse(event.data);
          setFeedItems((prev) =>
            prev.map((item) =>
              item.id === payload.id ? { ...item, status: "CANCELLED" } : item,
            ),
          );
          fetch("/api/admin/layer3/widgets")
            .then((r) => r.ok && r.json())
            .then((data) => {
              if (isMounted && data) setWidgets(data);
            })
            .catch(() => {});
        } catch {}
      });
    } catch (err) {
      console.warn("SSE connection init failed:", err);
    }

    return () => {
      isMounted = false;
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  // 2. Fetch Leaderboard when tab or filters change
  const fetchLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    const params = new URLSearchParams();
    params.append("horizon", horizon);
    if (divisionFilter) params.append("division", divisionFilter);
    if (districtFilter) params.append("district", districtFilter);
    if (categoryFilter) params.append("category", categoryFilter);
    if (minStarsFilter !== "")
      params.append("minStars", String(minStarsFilter));
    params.append("limit", "50");

    try {
      const res = await fetch(
        `/api/admin/layer3/leaderboard?${params.toString()}`,
      );
      if (res.ok) {
        const data = await res.json();
        setLeaderboard(data.items || []);
        setLeaderboardTotal(data.totalCount || 0);
      }
    } catch (err) {
      console.error("Leaderboard error:", err);
    } finally {
      setLeaderboardLoading(false);
    }
  }, [horizon, divisionFilter, districtFilter, categoryFilter, minStarsFilter]);

  useEffect(() => {
    let ignore = false;
    const init = async () => {
      if (!ignore && activeTab === "leaderboard") {
        await fetchLeaderboard();
      }
    };
    void init();
    return () => {
      ignore = true;
    };
  }, [activeTab, fetchLeaderboard]);

  // Hide item action
  const handleHideItem = async (item: FeedItemEvent) => {
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/admin/layer3/feed/${item.id}/hide`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(csrf && { "x-csrf-token": csrf }),
        },
        body: JSON.stringify({ hidden: true }),
      });
      if (res.ok) {
        setFeedItems((prev) => prev.filter((p) => p.id !== item.id));
      }
    } catch (err) {
      console.error("Failed to hide feed item:", err);
    }
  };

  // Cancel item action
  const handleCancelItem = async () => {
    if (!cancelModalItem || !cancelReason.trim()) return;
    try {
      setCancelling(true);
      const csrf = getCsrfToken();
      const res = await fetch(
        `/api/admin/layer3/feed/${cancelModalItem.id}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(csrf && { "x-csrf-token": csrf }),
          },
          body: JSON.stringify({ reason: cancelReason }),
        },
      );
      if (res.ok) {
        setFeedItems((prev) =>
          prev.map((item) =>
            item.id === cancelModalItem.id
              ? { ...item, status: "CANCELLED" }
              : item,
          ),
        );
        setCancelModalItem(null);
        setCancelReason("");
        fetch("/api/admin/layer3/widgets")
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data) setWidgets(data);
          })
          .catch(() => {});
      }
    } catch (err) {
      console.error("Failed to cancel feed item:", err);
    } finally {
      setCancelling(false);
    }
  };

  // Helper formatting relative time in Bengali (pure)
  const formatTimeBn = (isoDate: string) => {
    try {
      const d = new Date(isoDate);
      return d.toLocaleTimeString("bn-BD", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "সম্প্রতি";
    }
  };

  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});

  return (
    <div
      className={`transition-colors duration-200 ${
        isBigScreen
          ? "fixed inset-0 z-50 bg-[#FAF7F1] text-[#0F2920] overflow-y-auto p-6 sm:p-8"
          : "space-y-6 max-w-7xl mx-auto"
      }`}
    >
      <div
        className={
          isBigScreen ? "max-w-[1440px] mx-auto space-y-6" : "space-y-6"
        }
      >
        {/* 1. Header & Big-Screen Controls — Signature As-Sunnah Emerald & Brass Moment */}
        <div className="relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl p-6 md:p-7 border border-[#0B462C] border-b-2 border-b-[#D97706] bg-gradient-to-br from-[#0E5A38] to-[#083823] text-white shadow-[0_14px_32px_-16px_rgba(10,48,34,0.35)]">
          <div className="relative z-10">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="!text-white text-xl md:text-2xl font-bold font-serif tracking-tight">
                লেয়ার ৩ ফাউন্ডেশন কমান্ড সেন্টার
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border ${
                  feedConnected
                    ? "bg-[#083823]/80 text-[#FEF08A] border-[#F2B84B]/35"
                    : "bg-amber-950/60 text-amber-200 border-amber-400/30"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    feedConnected ? "bg-[#4ADE80]" : "bg-[#FBBF24]"
                  }`}
                />
                {feedConnected
                  ? "রিয়েল-টাইম কানেক্টেড (SSE)"
                  : "পুনরায় সংযোগের চেষ্টা..."}
              </span>
            </div>
            <p className="text-sm mt-1.5 text-[#D5E6DC]">
              সারাদেশের তৃণমূল কার্যক্রমের লাইভ ফিড, স্ট্র্যাটেজিক কেপিআই উইজেট ও
              পারফরম্যান্স লিডারবোর্ড
            </p>
          </div>

          <div className="relative z-10 flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsBigScreen(!isBigScreen)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer bg-[#FAF7F1] hover:bg-white text-[#0B462C] border border-white/20 active:scale-[0.98]"
            >
              <KhatamMark className="w-4 h-4 text-[#B45309]" />
              <span>
                {isBigScreen ? "স্বাভাবিক ভিউতে ফিরুন" : "বিগ-স্ক্রিন মোড"}
              </span>
            </button>
          </div>
        </div>

        {/* 2. Strategic KPI & Operational Widgets (2-Tier Breathable Grid) */}
        {widgets && (
          <div className="space-y-4">
            {/* Row 1: 4 Primary Strategic KPIs with Visual Progress Bars */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Widget 1: Active % vs 60% KPI */}
              <div className="rounded-2xl p-5 bg-white border border-[#0F2920]/10 border-t-[3px] border-t-[#007A3D] flex flex-col justify-between shadow-[0_2px_10px_-4px_rgba(15,41,32,0.06)]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#3F564C]">
                      সক্রিয়তার হার (KPI ৬০%)
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                        widgets.activePercentage.current === null
                          ? "bg-[#F3F4F6] text-[#4B5563] border border-[#E5E7EB]"
                          : widgets.activePercentage.status === "ABOVE"
                            ? "bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/20"
                            : "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]"
                      }`}
                    >
                      {widgets.activePercentage.current === null
                        ? "তথ্য নেই"
                        : widgets.activePercentage.status === "ABOVE"
                          ? "লক্ষ্যমাত্রা অর্জিত"
                          : "লক্ষ্যমাত্রার নিচে"}
                    </span>
                  </div>
                  <div className="font-bold font-serif mt-2.5 text-3xl text-[#0F2920]">
                    {widgets.activePercentage.current !== null ? (
                      `${widgets.activePercentage.current}%`
                    ) : (
                      <span className="text-base font-sans font-medium text-[#6B7280]">
                        No data yet
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-4">
                  <div className="h-1.5 w-full rounded-full bg-[#EFE9DF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#007A3D] transition-all duration-500"
                      style={{
                        width: `${Math.min(100, widgets.activePercentage.current ?? 0)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Widget 2: Khutba Delivery vs 50% KPI */}
              <div className="rounded-2xl p-5 bg-white border border-[#0F2920]/10 border-t-[3px] border-t-[#B45309] flex flex-col justify-between shadow-[0_2px_10px_-4px_rgba(15,41,32,0.06)]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#3F564C]">
                      খুতবা প্রদান (KPI ৫০%)
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                        widgets.khutbaDelivery.current === null
                          ? "bg-[#F3F4F6] text-[#4B5563] border border-[#E5E7EB]"
                          : widgets.khutbaDelivery.status === "ABOVE"
                            ? "bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/20"
                            : "bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/20"
                      }`}
                    >
                      {widgets.khutbaDelivery.current === null
                        ? "তথ্য নেই"
                        : widgets.khutbaDelivery.status === "ABOVE"
                          ? "সন্তুষ্টজনক"
                          : "উন্নয়ন প্রয়োজন"}
                    </span>
                  </div>
                  <div className="font-bold font-serif mt-2.5 text-3xl text-[#0F2920]">
                    {widgets.khutbaDelivery.current !== null ? (
                      `${widgets.khutbaDelivery.current}%`
                    ) : (
                      <span className="text-base font-sans font-medium text-[#6B7280]">
                        No data yet
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-4">
                  <div className="h-1.5 w-full rounded-full bg-[#EFE9DF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D97706] transition-all duration-500"
                      style={{
                        width: `${Math.min(100, widgets.khutbaDelivery.current ?? 0)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Widget 3: Khutba Read/Download Rate */}
              <div className="rounded-2xl p-5 bg-white border border-[#0F2920]/10 border-t-[3px] border-t-[#0E5A38] flex flex-col justify-between shadow-[0_2px_10px_-4px_rgba(15,41,32,0.06)]">
                <div>
                  <span className="text-xs font-semibold block text-[#3F564C]">
                    খুতবা পাঠ ও ডাউনলোড
                  </span>
                  <div className="font-bold font-serif mt-2.5 text-3xl text-[#0F2920]">
                    {widgets.khutbaReadRate.rate !== null ? (
                      `${widgets.khutbaReadRate.rate}%`
                    ) : (
                      <span className="text-base font-sans font-medium text-[#6B7280]">
                        No data yet
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-3 space-y-2">
                  <div className="text-xs text-[#4B6358] font-medium">
                    {widgets.khutbaReadRate.read.toLocaleString("bn-BD")} /{" "}
                    {widgets.khutbaReadRate.delivered.toLocaleString("bn-BD")}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EFE9DF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0E5A38] transition-all duration-500"
                      style={{
                        width: `${Math.min(100, widgets.khutbaReadRate.rate ?? 0)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Widget 4: Class Attendance */}
              <div className="rounded-2xl p-5 bg-white border border-[#0F2920]/10 border-t-[3px] border-t-[#0F766E] flex flex-col justify-between shadow-[0_2px_10px_-4px_rgba(15,41,32,0.06)]">
                <div>
                  <span className="text-xs font-semibold block text-[#3F564C]">
                    অনলাইন ক্লাস উপস্থিতি
                  </span>
                  <div className="font-bold font-serif mt-2.5 text-3xl text-[#0F2920]">
                    {widgets.classAttendance.averageAttendanceRate !== null ? (
                      `${widgets.classAttendance.averageAttendanceRate}%`
                    ) : (
                      <span className="text-base font-sans font-medium text-[#6B7280]">
                        No data yet
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-3 space-y-2">
                  <div className="text-xs text-[#4B6358] font-medium">
                    {widgets.classAttendance.totalSessions.toLocaleString(
                      "bn-BD",
                    )}
                    টি সেশনের গড়
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EFE9DF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0F766E] transition-all duration-500"
                      style={{
                        width: `${Math.min(100, widgets.classAttendance.averageAttendanceRate ?? 0)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Row 2: 3 Operational Health & Action Strip Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Widget 5: Red Flag Count */}
              <Link
                href="/admin/retention"
                className="group rounded-2xl px-5 py-4 border bg-white border-[#0F2920]/10 hover:border-[#B91C1C]/40 flex items-center justify-between gap-3 transition-colors shadow-[0_2px_10px_-4px_rgba(15,41,32,0.05)]"
              >
                <div>
                  <span className="text-xs font-semibold block text-[#3F564C]">
                    রেড ফ্ল্যাগ (নিষ্ক্রিয় ইমাম)
                  </span>
                  <span className="text-xs font-medium mt-1 inline-block text-[#991B1B] group-hover:underline">
                    ফলো-আপ প্যানেল দেখুন →
                  </span>
                </div>
                <div className="text-2xl font-bold font-serif text-[#991B1B]">
                  {widgets.redFlagCount} জন
                </div>
              </Link>

              {/* Widget 6: Upcoming Jobs */}
              <div className="rounded-2xl px-5 py-4 border bg-white border-[#0F2920]/10 flex items-center justify-between gap-3 shadow-[0_2px_10px_-4px_rgba(15,41,32,0.05)]">
                <div className="min-w-0">
                  <span className="text-xs font-semibold block text-[#3F564C]">
                    পরবর্তী স্বয়ংক্রিয় জব
                  </span>
                  <div className="font-semibold text-sm mt-1 truncate text-[#0F2920]">
                    {widgets.upcomingJobs[0]?.jobCode}:{" "}
                    {widgets.upcomingJobs[0]?.nameBn}
                  </div>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md shrink-0 bg-[#FEF7EC] text-[#92400E] border border-[#D97706]/25">
                  নির্ধারিত সূচি
                </span>
              </div>

              {/* Widget 7: Message Delivery Health */}
              <div className="rounded-2xl px-5 py-4 border bg-white border-[#0F2920]/10 flex items-center justify-between gap-3 shadow-[0_2px_10px_-4px_rgba(15,41,32,0.05)]">
                <div>
                  <span className="text-xs font-semibold block text-[#3F564C]">
                    মেসেজিং স্বাস্থ্য
                  </span>
                  <div className="text-xs mt-1 text-[#4B6358]">
                    ব্যর্থতা মাত্র {widgets.messageDeliveryHealth.failed} টি
                  </div>
                </div>
                <div className="text-2xl font-bold font-serif text-[#007A3D]">
                  {widgets.messageDeliveryHealth.deliveryRate !== null ? (
                    `${widgets.messageDeliveryHealth.deliveryRate}%`
                  ) : (
                    <span className="text-sm font-sans font-medium text-[#6B7280]">
                      No data yet
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. Segmented Pill Navigation Tabs */}
        <div className="inline-flex flex-wrap p-1.5 rounded-2xl border gap-1 bg-white border-[#0F2920]/10 shadow-[0_2px_8px_-4px_rgba(15,41,32,0.06)]">
          <button
            type="button"
            onClick={() => setActiveTab("feed")}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "feed"
                ? "bg-[#0B462C] text-white"
                : "text-[#3F564C] hover:text-[#0F2920] hover:bg-[#FAF7F1]"
            }`}
          >
            লাইভ ওয়ার্ক ফিড ({feedItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("leaderboard")}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "leaderboard"
                ? "bg-[#0B462C] text-white"
                : "text-[#3F564C] hover:text-[#0F2920] hover:bg-[#FAF7F1]"
            }`}
          >
            অটো-রেঙ্কিং লিডারবোর্ড ({leaderboardTotal} জন)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("districts")}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "districts"
                ? "bg-[#0B462C] text-white"
                : "text-[#3F564C] hover:text-[#0F2920] hover:bg-[#FAF7F1]"
            }`}
          >
            জেলাভিত্তিক পরিসংখ্যান ও হিটম্যাপ ({districts.length})
          </button>
        </div>

        {/* 4. Tab Content: LIVE WORK FEED */}
        {activeTab === "feed" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#0F2920]">
                  সর্বশেষ জমা হওয়া কার্যক্রমের লাইভ স্ট্রিম
                </h2>
                <p className="text-xs mt-0.5 text-[#3F564C]">
                  নতুন সাবমিশন স্বয়ংক্রিয়ভাবে স্ক্রিনে দৃশ্যমান হবে (৩ সেকেন্ডের মধ্যে)
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isFeedPaused) {
                      if (pausedBufferRef.current.length > 0) {
                        setFeedItems((prev) => [
                          ...pausedBufferRef.current,
                          ...prev.filter(
                            (p) =>
                              !pausedBufferRef.current.some(
                                (b) => b.id === p.id,
                              ),
                          ),
                        ]);
                        pausedBufferRef.current = [];
                        setBufferCount(0);
                      }
                      setIsFeedPaused(false);
                    } else {
                      setIsFeedPaused(true);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    isFeedPaused
                      ? "bg-[#007A3D] hover:bg-[#005C2E] text-white"
                      : "bg-white hover:bg-[#FAF7F1] text-[#0F2920] border border-[#0F2920]/15"
                  }`}
                >
                  <span>{isFeedPaused ? "ফিড চালু করুন" : "ফিড পজ করুন"}</span>
                  {isFeedPaused && bufferCount > 0 && (
                    <span className="px-1.5 py-0.5 bg-white text-[#005C2E] rounded-full text-[11px] font-semibold">
                      +{bufferCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Paused Notification Banner */}
            {isFeedPaused && (
              <div className="p-3.5 bg-[#FEF3C7] border border-[#B45309]/25 rounded-xl flex items-center justify-between text-xs text-[#78350F]">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#B45309] inline-block" />
                  <span>
                    ফিড সাময়িকভাবে পজ করা রয়েছে
                    {bufferCount > 0
                      ? ` • ${bufferCount}টি নতুন কার্যক্রম অপেক্ষমাণ`
                      : ""}
                  </span>
                </div>
                {bufferCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFeedItems((prev) => [
                        ...pausedBufferRef.current,
                        ...prev.filter(
                          (p) =>
                            !pausedBufferRef.current.some((b) => b.id === p.id),
                        ),
                      ]);
                      pausedBufferRef.current = [];
                      setBufferCount(0);
                      setIsFeedPaused(false);
                    }}
                    className="font-semibold underline hover:text-[#0F2920]"
                  >
                    এখনই প্রদর্শন করুন
                  </button>
                )}
              </div>
            )}

            {feedLoading && feedItems.length === 0 ? (
              <div className="rounded-2xl p-12 text-center text-sm border bg-white border-[#0F2920]/10 text-[#3F564C]">
                লাইভ ফিড লোড হচ্ছে...
              </div>
            ) : feedItems.length === 0 ? (
              <div className="rounded-2xl p-12 text-center text-sm border bg-white border-[#0F2920]/10 text-[#3F564C]">
                বর্তমানে কোনো নতুন কার্যক্রম নেই
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {feedItems.map((item) => {
                  const isNonImage =
                    !item.photoUrl ||
                    item.photoUrl.toLowerCase().endsWith(".pdf") ||
                    failedImgs[item.id];

                  return (
                    <div
                      key={item.id}
                      className={`border rounded-2xl p-5 transition-colors relative flex gap-4 shadow-[0_2px_10px_-4px_rgba(15,41,32,0.05)] ${
                        item.status === "CANCELLED"
                          ? "bg-[#FEF2F2] border-[#FECACA] opacity-75"
                          : "bg-white border-[#0F2920]/10 hover:border-[#007A3D]/40"
                      }`}
                    >
                      {/* Photo or clean institutional document placeholder */}
                      <div className="w-20 h-20 md:w-24 md:h-24 rounded-xl overflow-hidden shrink-0 border relative flex items-center justify-center bg-[#F4EFE6] border-[#0F2920]/10">
                        {!isNonImage && item.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.photoUrl}
                            alt={item.activityNameBn}
                            onError={() =>
                              setFailedImgs((prev) => ({
                                ...prev,
                                [item.id]: true,
                              }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1 text-center px-1">
                            <AdminNavIcon
                              route="/admin/reports"
                              className="w-6 h-6 text-[#0B462C]"
                            />
                            <span className="text-[10px] font-medium text-[#4B6358]">
                              প্রমাণ নথি
                            </span>
                          </div>
                        )}
                        <span className="absolute bottom-1 right-1 bg-[#007A3D] text-white text-[10px] font-semibold px-1.5 py-0.5 rounded">
                          +{item.pointsAwarded}
                        </span>
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold font-serif text-base text-[#0F2920]">
                                {item.traineeName}
                              </span>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FEF7EC] text-[#92400E] border border-[#D97706]/20">
                                {item.district}
                              </span>
                            </div>
                            <p className="text-xs mt-0.5 text-[#4B6358]">
                              {item.category} • {formatTimeBn(item.createdAt)}
                            </p>
                          </div>

                          {item.status === "CANCELLED" && (
                            <span className="px-2 py-0.5 rounded text-xs font-semibold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]">
                              বাতিলকৃত
                            </span>
                          )}
                        </div>

                        <p className="text-sm font-normal mt-2 line-clamp-2 text-[#264A3D]">
                          {item.headlineBn}
                        </p>

                        {item.status !== "CANCELLED" && (
                          <div className="mt-3 flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleHideItem(item)}
                              className="text-xs font-semibold underline cursor-pointer text-[#3F564C] hover:text-[#0F2920]"
                            >
                              ফিড থেকে হাইড করুন
                            </button>
                            <span className="text-[#0F2920]/25">•</span>
                            <button
                              type="button"
                              onClick={() => setCancelModalItem(item)}
                              className="text-xs font-semibold underline cursor-pointer text-[#991B1B] hover:text-[#7F1D1D]"
                            >
                              বাতিল ও পয়েন্ট রিভার্স
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 5. Tab Content: AUTO-RANKING LEADERBOARD */}
        {activeTab === "leaderboard" && (
          <div className="space-y-4">
            <div className="border rounded-2xl p-5 space-y-4 bg-white border-[#0F2920]/10 shadow-[0_2px_10px_-4px_rgba(15,41,32,0.05)]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1.5 p-1.5 rounded-xl border bg-[#FAF7F1] border-[#0F2920]/10">
                  <button
                    type="button"
                    onClick={() => setHorizon("month")}
                    className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      horizon === "month"
                        ? "bg-[#007A3D] text-white"
                        : "text-[#3F564C] hover:text-[#0F2920]"
                    }`}
                  >
                    চলতি মাস
                  </button>
                  <button
                    type="button"
                    onClick={() => setHorizon("4_months")}
                    className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      horizon === "4_months"
                        ? "bg-[#007A3D] text-white"
                        : "text-[#3F564C] hover:text-[#0F2920]"
                    }`}
                  >
                    ৪ মাস (টার্ম)
                  </button>
                  <button
                    type="button"
                    onClick={() => setHorizon("year")}
                    className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      horizon === "year"
                        ? "bg-[#007A3D] text-white"
                        : "text-[#3F564C] hover:text-[#0F2920]"
                    }`}
                  >
                    বার্ষিক
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    placeholder="বিভাগ (যেমন: চট্টগ্রাম)"
                    value={divisionFilter}
                    onChange={(e) => setDivisionFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border text-xs bg-[#FAF7F1] border-[#0F2920]/15 text-[#0F2920] placeholder-[#3F564C]/70"
                  />
                  <input
                    type="text"
                    placeholder="জেলা (যেমন: কুমিল্লা)"
                    value={districtFilter}
                    onChange={(e) => setDistrictFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border text-xs bg-[#FAF7F1] border-[#0F2920]/15 text-[#0F2920] placeholder-[#3F564C]/70"
                  />
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border text-xs bg-[#FAF7F1] border-[#0F2920]/15 text-[#0F2920]"
                  >
                    <option value="">সকল ক্যাটাগরি</option>
                    <option value="IMAM">ইমাম</option>
                    <option value="KHATIB">খতিব</option>
                    <option value="TEACHER">শিক্ষক</option>
                    <option value="USER">সাধারণ সদস্য</option>
                  </select>
                  <select
                    value={minStarsFilter}
                    onChange={(e) =>
                      setMinStarsFilter(
                        e.target.value ? Number(e.target.value) : "",
                      )
                    }
                    className="px-3 py-1.5 rounded-xl border text-xs bg-[#FAF7F1] border-[#0F2920]/15 text-[#0F2920]"
                  >
                    <option value="">স্টার ফিল্টার (অনুমতিপ্রাপ্ত)</option>
                    <option value="5">৫ স্টার</option>
                    <option value="4">৪+ স্টার</option>
                    <option value="3">৩+ স্টার</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="border rounded-2xl overflow-hidden bg-white border-[#0F2920]/10 shadow-[0_2px_10px_-4px_rgba(15,41,32,0.05)]">
              {leaderboardLoading ? (
                <div className="p-12 text-center text-[#3F564C]">
                  লিডারবোর্ড লোড হচ্ছে...
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="p-12 text-center text-[#3F564C]">
                  কোনো ডাটা পাওয়া যায়নি
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="text-xs font-semibold border-b bg-[#FAF7F1] text-[#264A3D] border-[#0F2920]/12">
                    <tr>
                      <th className="py-3 px-4">র্যাঙ্ক</th>
                      <th className="py-3 px-4">সদস্যের নাম</th>
                      <th className="py-3 px-4">জেলা ও বিভাগ</th>
                      <th className="py-3 px-4">ক্যাটাগরি</th>
                      <th className="py-3 px-4 text-right">কার্যক্রম</th>
                      <th className="py-3 px-4 text-right">অর্জিত পয়েন্ট</th>
                      {leaderboard[0]?.stars !== undefined && (
                        <th className="py-3 px-4 text-center">গোপন স্টার</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0F2920]/8">
                    {leaderboard.map((item) => (
                      <tr
                        key={item.profileId}
                        className="hover:bg-[#FAF7F1]/80"
                      >
                        <td className="py-3.5 px-4 font-semibold">
                          {item.rank === 1 && "১ম"}
                          {item.rank === 2 && "২য়"}
                          {item.rank === 3 && "৩য়"}
                          {item.rank > 3 && `#${item.rank}`}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#0F2920]">
                          {item.fullName}
                        </td>
                        <td className="py-3.5 px-4 text-[#264A3D]">
                          {item.district}, {item.division}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span className="px-2 py-0.5 rounded-md font-medium bg-[#FAF7F1] border border-[#0F2920]/10 text-[#264A3D]">
                            {item.category}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-medium">
                          {item.submissionCount} টি
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold text-[#005C2E]">
                          {item.periodPoints.toLocaleString("bn-BD")}
                        </td>
                        {item.stars !== undefined && (
                          <td className="py-3.5 px-4 text-center font-semibold text-[#92400E]">
                            {item.stars} স্টার
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* 6. Tab Content: DISTRICT ACTIVITY MAP & STATS */}
        {activeTab === "districts" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Left 2 Cols: District Grid Cards */}
              <div className="md:col-span-2 space-y-4">
                <h2 className="text-base font-semibold text-[#0F2920]">
                  জেলাওয়ারী কার্যক্রমের তীব্রতা ও হিটম্যাপ
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {districts.map((d) => (
                    <div
                      key={d.district}
                      onClick={() => setSelectedDistrict(d)}
                      className={`cursor-pointer border rounded-xl p-4 transition-colors ${
                        selectedDistrict?.district === d.district
                          ? "ring-2 ring-[#007A3D]"
                          : ""
                      } ${
                        d.intensity === "HIGH"
                          ? "bg-[#EBF5EF] border-[#007A3D]/35"
                          : d.intensity === "MEDIUM"
                            ? "bg-[#FEF7EC] border-[#B45309]/30"
                            : "bg-white border-[#0F2920]/12"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[#0F2920]">
                          {d.district}
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            d.intensity === "HIGH"
                              ? "bg-[#007A3D]"
                              : d.intensity === "MEDIUM"
                                ? "bg-[#B45309]"
                                : "bg-[#3F564C]/50"
                          }`}
                        />
                      </div>
                      <div className="mt-2 text-xs text-[#264A3D]">
                        পয়েন্ট: {d.totalPoints.toLocaleString("bn-BD")}
                      </div>
                      <div className="text-xs text-[#3F564C]">
                        কার্যক্রম: {d.totalSubmissions} টি
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right 1 Col: Selected District Focus Card */}
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-[#0F2920]">
                  নির্বাচিত জেলার বিস্তারিত
                </h2>
                {selectedDistrict ? (
                  <div className="border rounded-2xl p-6 space-y-4 bg-white border-[#0F2920]/12">
                    <div className="border-b pb-3 border-[#0F2920]/10">
                      <h3 className="text-xl font-semibold text-[#0F2920]">
                        {selectedDistrict.district}
                      </h3>
                      <p className="text-xs text-[#3F564C]">
                        বিভাগ: {selectedDistrict.division}
                      </p>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-[#3F564C]">মোট অর্জিত পয়েন্ট:</span>
                        <span className="font-semibold text-[#005C2E]">
                          {selectedDistrict.totalPoints.toLocaleString("bn-BD")}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#3F564C]">
                          জমা হওয়া কার্যক্রম:
                        </span>
                        <span className="font-semibold">
                          {selectedDistrict.totalSubmissions} টি
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#3F564C]">
                          সক্রিয় ইমাম সংখ্যা:
                        </span>
                        <span className="font-semibold text-[#92400E]">
                          {selectedDistrict.activeImams} জন
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#3F564C]">কার্যক্রমের ঘনত্ব:</span>
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-semibold ${
                            selectedDistrict.intensity === "HIGH"
                              ? "bg-[#EBF5EF] text-[#005C2E]"
                              : selectedDistrict.intensity === "MEDIUM"
                                ? "bg-[#FEF3C7] text-[#92400E]"
                                : "bg-[#FAF7F1] text-[#264A3D]"
                          }`}
                        >
                          {selectedDistrict.intensity === "HIGH"
                            ? "উচ্চ"
                            : selectedDistrict.intensity === "MEDIUM"
                              ? "মাঝারি"
                              : "স্বাভাবিক"}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="border rounded-2xl p-8 text-center text-sm bg-white border-[#0F2920]/12 text-[#3F564C]">
                    যেকোনো জেলার উপর ক্লিক করে বিস্তারিত পর্যালোচনা করুন
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 7. Item Cancellation Modal */}
        {cancelModalItem && (
          <div className="fixed inset-0 z-50 bg-[#0B462C]/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-[#0F2920]/15 text-[#0F2920]">
              <h3 className="text-lg font-semibold">
                কার্যক্রম বাতিল ও পয়েন্ট রিভার্সাল
              </h3>
              <p className="text-xs text-[#3F564C]">
                {cancelModalItem.traineeName}-এর &ldquo;
                {cancelModalItem.activityNameBn}&rdquo; কার্যক্রমটি বাতিল করা হবে
                এবং অর্জিত পয়েন্ট লেজার থেকে স্বয়ংক্রিয়ভাবে রিভার্স হবে।
              </p>

              <div>
                <label className="block text-xs font-semibold mb-1 text-[#1E3A2F]">
                  বাতিলের সুনির্দিষ্ট কারণ (Reason):
                </label>
                <textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="যেমন: অপ্রাসঙ্গিক ছবি, পুরাতন ছবি পুনরায় আপলোড..."
                  className="w-full p-2.5 rounded-xl border border-[#0F2920]/18 bg-[#FAF7F1] focus:bg-white text-sm min-h-[90px]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelModalItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#1E3A2F] hover:bg-[#FAF7F1]"
                >
                  বাতিল করুন
                </button>
                <button
                  type="button"
                  onClick={handleCancelItem}
                  disabled={cancelling || !cancelReason.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#B91C1C] hover:bg-[#991B1B] text-white disabled:opacity-50"
                >
                  {cancelling
                    ? "প্রক্রিয়াকরণ হচ্ছে..."
                    : "পয়েন্ট রিভার্স নিশ্চিত করুন"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
