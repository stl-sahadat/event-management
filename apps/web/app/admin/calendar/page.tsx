"use client";

// Module: Admin Moon Sighting & Hijri Calendar Dashboard
// Purpose: One-click Moon Sighting Adjustment (-1, 0, +1), pending job shift preview,
//          re-planning of Hijri-based jobs, prayer times provider, and audit logs.
// Key Features: Asia/Dhaka timezone, Maghrib sunset boundaries, 64-district prayer times, Tailwind styling.

import React, { useEffect, useState, useCallback } from "react";
import { getCsrfToken } from "../../../lib/csrf";
import { CheckIcon, KhatamMark } from "@/components/admin/AdminIcons";

interface TodayHijriData {
  year: number;
  month: number;
  day: number;
  monthNameEn: string;
  monthNameBn: string;
  dayOfWeekBn: string;
  isAfterMaghrib: boolean;
  offsetApplied: number;
  globalOffset: number;
  maghribTime?: string;
  formattedDhakaDate?: string;
}

interface ShiftingJobItem {
  id: string;
  name: string;
  description: string | null;
  ruleType: string;
  ruleSummary: string;
  currentNextRunAt: string | null;
  projectedNextRunAt: string | null;
  shiftDeltaHours: number;
  willShift: boolean;
}

interface ShiftPreviewResponse {
  currentOffset: number;
  candidateOffset: number;
  todayCurrent: TodayHijriData;
  todayProjected: TodayHijriData;
  totalHijriJobs: number;
  shiftingJobsCount: number;
  jobs: ShiftingJobItem[];
}

interface PrayerTimesResponse {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
  formatted: {
    fajr: string;
    sunrise: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  };
  metadata: {
    district: string;
    division?: string;
    madhab: string;
    maghribIhtiyatMinutes: number;
    adminOverrideApplied?: boolean;
    overrideDetails?: {
      reason?: string;
      asrOffsetMinutes?: number;
      maghribOffsetMinutes?: number;
    };
  };
}

interface AdjustmentHistoryItem {
  id: string;
  hijriYear: number;
  hijriMonth: number;
  offsetDays: number;
  adjustedBy: string | null;
  reason: string | null;
  updatedAt: string;
}

const COMMON_DISTRICTS = [
  { id: "dhaka", name: "ঢাকা (কেন্দ্রীয়)", query: "Dhaka" },
  { id: "chittagong", name: "চট্টগ্রাম (পূর্বাঞ্চল)", query: "Chittagong" },
  { id: "sylhet", name: "সিলেট (উত্তর-পূর্ব)", query: "Sylhet" },
  { id: "rajshahi", name: "রাজশাহী (পশ্চিমাঞ্চল)", query: "Rajshahi" },
  { id: "khulna", name: "খুলনা (দক্ষিণ-পশ্চিম)", query: "Khulna" },
  { id: "barisal", name: "বরিশাল (দক্ষিণাঞ্চল)", query: "Barisal" },
  { id: "rangpur", name: "রংপুর (উত্তরাঞ্চল)", query: "Rangpur" },
  { id: "mymensingh", name: "ময়মনসিংহ", query: "Mymensingh" },
];

export default function AdminCalendarPage() {
  const [todayData, setTodayData] = useState<TodayHijriData | null>(null);
  const [selectedDistrict, setSelectedDistrict] = useState("Dhaka");
  const [prayerTimes, setPrayerTimes] = useState<PrayerTimesResponse | null>(
    null,
  );
  const [selectedOffset, setSelectedOffset] = useState<number>(-1);
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<ShiftPreviewResponse | null>(null);
  const [history, setHistory] = useState<AdjustmentHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const getAuthHeaders = useCallback(() => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const localToken =
      typeof window !== "undefined"
        ? localStorage.getItem("token") || localStorage.getItem("admin_token")
        : null;
    if (localToken) {
      headers["Authorization"] = `Bearer ${localToken}`;
    }
    const csrf = getCsrfToken();
    if (csrf) {
      headers["x-csrf-token"] = csrf;
    }
    return headers;
  }, []);

  // Load job shift preview for a candidate offset
  const loadPreview = useCallback(
    async (candidateOffset: number) => {
      try {
        setPreviewLoading(true);
        const res = await fetch(
          `/api/admin/automation/calendar/preview-shift?offsetDays=${candidateOffset}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );
        if (res.ok) {
          const data = await res.json();
          setPreview(data);
        }
      } catch {
        // ignore preview failure
      } finally {
        setPreviewLoading(false);
      }
    },
    [getAuthHeaders],
  );

  useEffect(() => {
    let ignore = false;

    const fetchAllData = async () => {
      try {
        const [todayRes, prayerRes, historyRes] = await Promise.all([
          fetch(
            `/api/admin/automation/calendar/today?district=${selectedDistrict}`,
            {
              headers: getAuthHeaders(),
              credentials: "include",
            },
          ),
          fetch(`/api/admin/prayer-times?district=${selectedDistrict}`, {
            headers: getAuthHeaders(),
            credentials: "include",
          }),
          fetch(`/api/admin/automation/calendar/history`, {
            headers: getAuthHeaders(),
            credentials: "include",
          }),
        ]);

        if (ignore) return;

        if (todayRes.ok) {
          const todayJson = await todayRes.json();
          setTodayData(todayJson);
          const currentActive =
            typeof todayJson.globalOffset === "number"
              ? todayJson.globalOffset
              : typeof todayJson.offsetApplied === "number"
                ? todayJson.offsetApplied
                : -1;
          setSelectedOffset(currentActive);
          loadPreview(currentActive);
        }

        if (prayerRes.ok) {
          const prayerJson = await prayerRes.json();
          setPrayerTimes(prayerJson);
        }

        if (historyRes.ok) {
          const historyJson = await historyRes.json();
          setHistory(historyJson.settings || []);
        }
      } catch (err: unknown) {
        if (!ignore) {
          const message = err instanceof Error ? err.message : String(err);
          setStatusMessage({
            type: "error",
            text: `ডাটা লোড করতে সমস্যা হয়েছে: ${message}`,
          });
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchAllData();

    return () => {
      ignore = true;
    };
  }, [selectedDistrict, getAuthHeaders, loadPreview]);

  const handleOffsetSelect = (offset: number) => {
    setSelectedOffset(offset);
    loadPreview(offset);
  };

  const handleSaveAdjustment = async () => {
    try {
      setSaving(true);
      setStatusMessage(null);

      const res = await fetch(`/api/admin/automation/calendar/adjust-offset`, {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify({
          offsetDays: selectedOffset,
          reason:
            reason.trim() ||
            "জাতীয় চাঁদ দেখা কমিটির সিদ্ধান্ত অনুযায়ী এক-ক্লিক সমন্বয়",
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || "চাঁদ দেখা সমন্বয় ব্যর্থ হয়েছে");
      }

      const result = await res.json();
      setStatusMessage({
        type: "success",
        text: `চাঁদ দেখা সমন্বয় সফলভাবে সংরক্ষিত হয়েছে! অফসেট: ${result.offsetDays > 0 ? "+" : ""}${result.offsetDays} দিন। ${result.rePlannedJobsCount || 0}টি সক্রিয় হিজরি শিডিউল পুনঃনির্ধারিত হয়েছে।`,
      });

      // Reload fresh state
      const [todayRes, historyRes] = await Promise.all([
        fetch(
          `/api/admin/automation/calendar/today?district=${selectedDistrict}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        ),
        fetch(`/api/admin/automation/calendar/history`, {
          headers: getAuthHeaders(),
          credentials: "include",
        }),
      ]);
      if (todayRes.ok) {
        const todayJson = await todayRes.json();
        setTodayData(todayJson);
      }
      if (historyRes.ok) {
        const historyJson = await historyRes.json();
        setHistory(historyJson.settings || []);
      }
      setReason("");
      loadPreview(selectedOffset);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setStatusMessage({
        type: "error",
        text: message || "সংরক্ষণ করতে সমস্যা হয়েছে",
      });
    } finally {
      setSaving(false);
    }
  };

  const formatRuleSummaryBn = (summary: string): string => {
    if (!summary) return "নির্ধারিত হিজরি নিয়ম";
    return summary
      .replace("DHUL_HIJJAH_FIRST_10_DAYS", "জিলহজের প্রথম ১০ দিন")
      .replace("RAMADAN_PREP", "রমজান প্রস্তুতি")
      .replace("AYYAM_AL_BID", "আইয়ামে বীজ")
      .replace("ASHURA_TASUA", "আশুরা ও তাসুআ")
      .replace("ইসলামিক মাইলফলক:", "মাইলফলক:");
  };

  const formatIsoDateToDhaka = (isoDate: string | null) => {
    if (!isoDate) return "নির্ধারিত নয়";
    try {
      return new Intl.DateTimeFormat("bn-BD", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(isoDate));
    } catch {
      return isoDate;
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3">
        <div className="w-8 h-8 border-4 border-[#007A3D] border-t-transparent rounded-full animate-spin"></div>
        <p className="text-xs text-[#3F564C] font-medium">
          হিজরি ক্যালেন্ডার ও নামাজের সময়সূচি লোড হচ্ছে...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border border-slate-200/45 rounded-3xl p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div>
          <div className="flex items-center gap-2.5">
            <KhatamMark className="w-5 h-5 text-[#92400E] shrink-0" />
            <h1 className="text-xl sm:text-2xl font-bold font-serif text-[#0F2920] tracking-tight">
              হিজরি ক্যালেন্ডার ও চাঁদ দেখা সমন্বয়
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#3F564C] mt-1">
            জাতীয় চাঁদ দেখা কমিটির সিদ্ধান্ত অনুযায়ী এক-ক্লিকে হিজরি তারিখ পরিবর্তন,
            নির্ধারিত জব শিফটিং প্রিভিউ এবং স্বয়ংক্রিয় পুনঃনির্ধারণ
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-[#0E5A38] text-[#FEF08A] border border-[#F2B84B]/40 text-xs px-4 py-2 rounded-xl flex items-center gap-2 font-semibold">
            <span className="w-2 h-2 rounded-full bg-[#4ADE80]"></span>
            <span>
              সক্রিয় অফসেট:{" "}
              {todayData
                ? `${todayData.globalOffset > 0 ? "+" : ""}${todayData.globalOffset} দিন`
                : "লোড হচ্ছে..."}
            </span>
          </div>
        </div>
      </div>

      {/* Status Alert Banner */}
      {statusMessage && (
        <div
          className={`p-4 rounded-xl text-xs font-medium flex items-center justify-between border ${
            statusMessage.type === "success"
              ? "bg-[#EBF5EF] text-[#005C2E] border-[#007A3D]/25"
              : "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]"
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === "success" ? <CheckIcon /> : <span>!</span>}
            <span>{statusMessage.text}</span>
          </div>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-[#3F564C] hover:text-[#0F2920] text-sm font-bold cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Top Section: Today's Hijri Date & Prayer Times */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's Hijri Date Card */}
        <div className="lg:col-span-2 admin-girih-panel border-t-2 border-t-[#F2B84B] text-white rounded-2xl p-6 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#FEF08A]">
                বাংলাদেশ ইসলামিক দিনপঞ্জি (এশিয়া/ঢাকা)
              </span>
              <span className="bg-[#0B462C] text-[#FEF08A] border border-[#F2B84B]/40 text-[10px] font-mono px-2.5 py-0.5 rounded-full">
                Umm al-Qura + IFB সমন্বয়
              </span>
            </div>

            <div className="mt-4">
              <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                {todayData
                  ? `${todayData.day} ${todayData.monthNameBn} ${todayData.year} হিজরি`
                  : "লোড হচ্ছে..."}
              </h2>
              <p className="text-sm text-[#D5E6DC] mt-1 font-medium">
                {todayData
                  ? `${todayData.day} ${todayData.monthNameEn} ${todayData.year} AH`
                  : ""}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-6 pt-5 border-t border-white/15 text-xs">
              <div>
                <span className="text-[#D5E6DC] block text-[10px]">বার</span>
                <span className="font-semibold text-[#FEF08A]">
                  {todayData?.dayOfWeekBn || "—"}
                </span>
              </div>
              <div>
                <span className="text-[#D5E6DC] block text-[10px]">
                  মাগরিবের সূর্যাস্ত
                </span>
                <span className="font-semibold text-white">
                  {todayData?.maghribTime
                    ? `${todayData.maghribTime} (+৬:০০)`
                    : "—"}
                </span>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <span className="text-[#D5E6DC] block text-[10px] mb-1">
                  হিজরি দিবস স্থিতি
                </span>
                <span
                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                    todayData?.isAfterMaghrib
                      ? "bg-[#F2B84B]/20 text-[#FEF08A] border border-[#F2B84B]/40"
                      : "bg-[#007A3D]/40 text-[#D5E6DC] border border-[#86EFAC]/30"
                  }`}
                >
                  {todayData?.isAfterMaghrib
                    ? "মাগরিবের পর (পরবর্তী দিবস কার্যকর)"
                    : "মাগরিবের পূর্বে (দিবাভাগ)"}
                </span>
              </div>
            </div>
          </div>

          <p className="relative z-10 mt-4 text-[11px] text-[#D5E6DC] italic">
            * ইসলামিক নীতি অনুযায়ী মাগরিবের (সূর্যাস্ত) পর থেকেই পরবর্তী হিজরি তারিখ
            শুরু হয়।
          </p>
        </div>

        {/* Prayer Times Provider Card */}
        <div className="bg-white rounded-2xl p-6 border border-[#0F2920]/12 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-[#0F2920] flex items-center gap-1.5">
                নামাজের সময়সূচি (বাংলাদেশ)
              </h3>
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                aria-label="জেলা নির্বাচন করুন"
                className="text-xs bg-[#FAF7F1] border border-[#0F2920]/15 rounded-lg px-2.5 py-1 text-[#0F2920] focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
              >
                {COMMON_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.query}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#FAF7F1] border border-[#0F2920]/8">
                <span className="text-[#3F564C] font-medium">
                  আসর (হানাফী/মিছলাইন):
                </span>
                <span className="font-bold text-[#0F2920] font-mono">
                  {prayerTimes?.formatted?.asr || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#EBF5EF] border border-[#007A3D]/25">
                <div className="flex flex-col">
                  <span className="text-[#0F2920] font-bold">
                    মাগরিব (ইফতার/দিবস শেষ):
                  </span>
                  <span className="text-[10px] text-[#005C2E]">
                    +২ মিনিট ইহতিয়াত যুক্ত
                  </span>
                </div>
                <span className="font-bold text-[#005C2E] font-mono text-sm">
                  {prayerTimes?.formatted?.maghrib || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#FAF7F1] border border-[#0F2920]/8">
                <span className="text-[#3F564C] font-medium">
                  ফজর (সেহরি শেষ):
                </span>
                <span className="font-bold text-[#0F2920] font-mono">
                  {prayerTimes?.formatted?.fajr || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#FAF7F1] border border-[#0F2920]/8">
                <span className="text-[#3F564C] font-medium">জোহর:</span>
                <span className="font-bold text-[#0F2920] font-mono">
                  {prayerTimes?.formatted?.dhuhr || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#FAF7F1] border border-[#0F2920]/8">
                <span className="text-[#3F564C] font-medium">এশা:</span>
                <span className="font-bold text-[#0F2920] font-mono">
                  {prayerTimes?.formatted?.isha || "—"}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#0F2920]/10 text-[11px] text-[#3F564C] flex items-center justify-between">
            <span>পদ্ধতি: করাচি ইসলামিক ইউনিভার্সিটি</span>
            <span>মাজহাব: হানাফী</span>
          </div>
        </div>
      </div>

      {/* Prominent One-Click Moon Sighting Adjustment */}
      <div className="bg-white rounded-2xl border border-[#0F2920]/12 border-t-2 border-t-[#007A3D] p-6 md:p-8 shadow-sm space-y-6">
        <div>
          <span className="bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25 text-[11px] font-bold px-2.5 py-1 rounded-md">
            এক-ক্লিক সমন্বয়
          </span>
          <h2 className="text-xl font-bold text-[#0F2920] mt-2">
            জাতীয় চাঁদ দেখা কমিটির সিদ্ধান্ত অনুযায়ী অফসেট পরিবর্তন
          </h2>
          <p className="text-xs text-[#3F564C] mt-1 max-w-3xl">
            বাংলাদেশের ভৌগোলিক অবস্থান ও জাতীয় চাঁদ দেখা কমিটির ঘোষণা অনুযায়ী হিজরি
            তারিখের অফসেট তাৎক্ষণিক সমন্বয় করুন। পরিবর্তন নিশ্চিত করলে কার্যকর সকল
            হিজরিভিত্তিক অটোমেশন ও ক্যাম্পেইন জব স্বয়ংক্রিয়ভাবে পুনঃনির্ধারিত হবে।
          </p>
        </div>

        {/* 3 Prominent One-Click Buttons */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* -1 Day Button */}
          <button
            type="button"
            onClick={() => handleOffsetSelect(-1)}
            className={`p-5 rounded-xl border-2 text-left transition flex flex-col justify-between cursor-pointer ${
              selectedOffset === -1
                ? "border-[#007A3D] bg-[#EBF5EF] shadow-sm"
                : "border-[#0F2920]/12 hover:border-[#007A3D]/40 bg-white"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-bold text-[#0F2920]">-১ দিন</span>
              <span className="text-[10px] font-semibold bg-[#007A3D] text-white px-2.5 py-0.5 rounded-full">
                বাংলাদেশ সাধারণ (IFB ডিফল্ট)
              </span>
            </div>
            <p className="text-xs text-[#3F564C] mt-2">
              সৌদি আরবের ১ দিন পর চাঁদ দেখা গেছে। বাংলাদেশের অধিকাংশ মাসের ক্ষেত্রে
              প্রযোজ্য।
            </p>
            <div className="mt-4 pt-3 border-t border-[#0F2920]/10 text-[11px] font-mono font-medium text-[#005C2E]">
              {selectedOffset === -1 && preview?.todayProjected
                ? `প্রস্তাবিত: ${preview.todayProjected.day} ${preview.todayProjected.monthNameBn}`
                : todayData?.globalOffset === -1
                  ? `বর্তমান সক্রিয়: ${todayData.day} ${todayData.monthNameBn}`
                  : "সমন্বয় ও প্রিভিউ দেখতে ক্লিক করুন"}
            </div>
          </button>

          {/* 0 Day Button */}
          <button
            type="button"
            onClick={() => handleOffsetSelect(0)}
            className={`p-5 rounded-xl border-2 text-left transition flex flex-col justify-between cursor-pointer ${
              selectedOffset === 0
                ? "border-[#B45309] bg-[#FEF3C7]/60 shadow-sm"
                : "border-[#0F2920]/12 hover:border-[#B45309]/40 bg-white"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-bold text-[#0F2920]">
                ০ দিন (সমকালীন)
              </span>
              <span className="text-[10px] font-semibold bg-[#92400E] text-white px-2.5 py-0.5 rounded-full">
                সৌদি সমকালীন
              </span>
            </div>
            <p className="text-xs text-[#3F564C] mt-2">
              সৌদি আরবের একই দিন বাংলাদেশে চাঁদ দেখা গেছে। উম্মুল কুরা দিনপঞ্জির সাথে
              হুবহু মিল।
            </p>
            <div className="mt-4 pt-3 border-t border-[#0F2920]/10 text-[11px] font-mono font-medium text-[#92400E]">
              {selectedOffset === 0 && preview?.todayProjected
                ? `প্রস্তাবিত: ${preview.todayProjected.day} ${preview.todayProjected.monthNameBn}`
                : todayData?.globalOffset === 0
                  ? `বর্তমান সক্রিয়: ${todayData.day} ${todayData.monthNameBn}`
                  : "সমন্বয় ও প্রিভিউ দেখতে ক্লিক করুন"}
            </div>
          </button>

          {/* +1 Day Button */}
          <button
            type="button"
            onClick={() => handleOffsetSelect(1)}
            className={`p-5 rounded-xl border-2 text-left transition flex flex-col justify-between cursor-pointer ${
              selectedOffset === 1
                ? "border-[#0F2920] bg-[#FAF7F1] shadow-sm"
                : "border-[#0F2920]/12 hover:border-[#0F2920]/40 bg-white"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-bold text-[#0F2920]">+১ দিন</span>
              <span className="text-[10px] font-semibold bg-[#0F2920] text-[#FEF08A] px-2.5 py-0.5 rounded-full">
                ১ দিন পূর্বে
              </span>
            </div>
            <p className="text-xs text-[#3F564C] mt-2">
              সৌদি আরবের ১ দিন পূর্বে চাঁদ দেখা ঘোষিত হয়েছে (ব্যতিক্রমী পরিস্থিতি)।
            </p>
            <div className="mt-4 pt-3 border-t border-[#0F2920]/10 text-[11px] font-mono font-medium text-[#264A3D]">
              {selectedOffset === 1 && preview?.todayProjected
                ? `প্রস্তাবিত: ${preview.todayProjected.day} ${preview.todayProjected.monthNameBn}`
                : todayData?.globalOffset === 1
                  ? `বর্তমান সক্রিয়: ${todayData.day} ${todayData.monthNameBn}`
                  : "সমন্বয় ও প্রিভিউ দেখতে ক্লিক করুন"}
            </div>
          </button>
        </div>

        {/* Reason field & Confirmation Action */}
        <div className="bg-[#FAF7F1] p-4 rounded-xl border border-[#0F2920]/12 flex flex-col md:flex-row items-end gap-4">
          <div className="flex-1 w-full">
            <label className="block text-xs font-semibold text-[#0F2920] mb-1">
              চাঁদ দেখা কমিটি বা সরকারি ঘোষণার বিবরণ / সূত্র (ঐচ্ছিক):
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="যেমন: জাতীয় চাঁদ দেখা কমিটির ঘোষণা অনুযায়ী ১৪৪৮ হিজরির সফর মাসের চাঁদ দেখা গেছে..."
              className="w-full text-xs px-3 py-2.5 rounded-lg border border-[#0F2920]/20 bg-white text-[#0F2920] focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
            />
          </div>

          <button
            type="button"
            onClick={handleSaveAdjustment}
            disabled={saving}
            className="w-full md:w-auto px-6 py-2.5 rounded-lg bg-[#007A3D] hover:bg-[#005C2E] text-white font-semibold text-xs transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                <span>সংরক্ষণ ও পুনঃনির্ধারণ হচ্ছে...</span>
              </>
            ) : (
              <>
                <span>সমন্বয় নিশ্চিত করুন এবং সকল জব পুনঃনির্ধারণ করুন</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Shifting Jobs Preview Section */}
      <div className="bg-white rounded-2xl border border-[#0F2920]/12 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0F2920]/10 pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold font-serif text-[#0F2920]">
              শিফটিং প্রিভিউ: যেসব জব পুনর্নির্ধারিত হবে
            </h3>
            <p className="text-xs text-[#3F564C] mt-0.5">
              অফসেট {selectedOffset > 0 ? "+" : ""}
              {selectedOffset} দিন প্রয়োগ করলে হিজরি সময়সূচির উপর ভিত্তি করে নির্মিত
              শিডিউলসমূহ যেভাবে স্থানান্তরিত হবে:
            </p>
          </div>

          <div className="flex items-center gap-2">
            {previewLoading && (
              <span className="text-[11px] text-[#3F564C] flex items-center gap-1.5">
                <span className="w-3 h-3 border-2 border-[#007A3D] border-t-transparent rounded-full animate-spin"></span>
                প্রিভিউ গণনা হচ্ছে...
              </span>
            )}
            <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#FAF7F1] border border-[#F2B84B]/35 text-[#92400E]">
              প্রভাবিত জব: {preview?.shiftingJobsCount || 0} /{" "}
              {preview?.totalHijriJobs || 0}
            </span>
          </div>
        </div>

        {/* Shifting Jobs Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#0F2920]/12 bg-[#FAF7F1] text-[#3F564C]">
                <th className="py-3 px-4 font-semibold">জবের নাম</th>
                <th className="py-3 px-4 font-semibold">
                  ইসলামিক নিয়ম ও মাইলফলক
                </th>
                <th className="py-3 px-4 font-semibold">বর্তমান সময়</th>
                <th className="py-3 px-4 font-semibold">নতুন সমন্বিত সময়</th>
                <th className="py-3 px-4 font-semibold">পার্থক্য (ঘণ্টা)</th>
                <th className="py-3 px-4 font-semibold text-center">স্থিতি</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8">
              {preview?.jobs && preview.jobs.length > 0 ? (
                preview.jobs.map((job) => (
                  <tr
                    key={job.id}
                    className={`hover:bg-[#FAF7F1]/70 transition-colors ${
                      job.willShift ? "bg-[#FEF3C7]/25" : ""
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-[#0F2920] block">
                        {job.name}
                      </span>
                      {job.description && (
                        <span className="text-[11px] text-[#3F564C] truncate block max-w-xs mt-0.5">
                          {job.description}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-xs font-medium text-[#005C2E]">
                        {formatRuleSummaryBn(job.ruleSummary)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-[#3F564C]">
                      {formatIsoDateToDhaka(job.currentNextRunAt)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] font-semibold text-[#0F2920]">
                      {formatIsoDateToDhaka(job.projectedNextRunAt)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px]">
                      {job.shiftDeltaHours === 0 ? (
                        <span className="text-[#3F564C]">০ ঘণ্টা</span>
                      ) : (
                        <span
                          className={`font-semibold ${
                            job.shiftDeltaHours > 0
                              ? "text-[#005C2E]"
                              : "text-[#991B1B]"
                          }`}
                        >
                          {job.shiftDeltaHours > 0
                            ? `+${job.shiftDeltaHours}`
                            : job.shiftDeltaHours}{" "}
                          ঘণ্টা
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {job.willShift ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/25 px-2.5 py-0.5 rounded-full">
                          পরিবর্তিত হবে
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#3F564C] font-medium">
                          অপরিবর্তিত
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-[#3F564C] text-xs"
                  >
                    বর্তমানে কোনো সক্রিয় হিজরি অটোমেশন জব নির্ধারিত নেই।
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Islamic Lunar Rules Reference Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            num: "০১",
            title: "১২ই চান্দ্রমাস (মাগরিবের পর)",
            desc: "আইয়ামে বীজের (১৩, ১৪, ১৫ তারিখ) সুন্নত রোজার আগের দিন মাগরিবের পর স্বয়ংক্রিয়ভাবে রোজাদারদের সেহরি ও রোজার প্রস্তুতিমূলক নোটিফিকেশন প্রেরণ।",
          },
          {
            num: "০২",
            title: "জিলহজের প্রথম ১০ দিন",
            desc: "১লা জিলহজ থেকে ১০ই জিলহজ পর্যন্ত প্রতিটি ফজিলতপূর্ণ দিবস, ৮ই জিলহজ তারবিয়াহ, ৯ই জিলহজ আরাফার রোজা এবং ১০ই জিলহজ ঈদুল আজহা।",
          },
          {
            num: "০৩",
            title: "আশুরা ও তাসুআ (৯ ও ১০ই মুহররম)",
            desc: "১০ই মুহররমের সাথে ৯ই মুহররমের রোজা সংযুক্ত করে সুনির্দিষ্ট সেহরি ও ইফতারের স্থানীয় নামাজের সময়সূচি সহ ট্রেইনিদের রিমাইন্ডার।",
          },
          {
            num: "০৪",
            title: "রমজান প্রস্তুতি উইন্ডো",
            desc: "রমজানের ১৫ দিন পূর্বে (১৫ই শাবান) খাদ্য ও ইফতার সহায়তা পরিকল্পনা, ১০ দিন বাকি, ৩ দিন বাকি এবং চাঁদ দেখা সন্ধ্যার ১ম তারাবীহ বিজ্ঞপ্তি।",
          },
        ].map((rule) => (
          <div
            key={rule.num}
            className="group relative overflow-hidden p-5 rounded-2xl border border-[#0F2920]/12 bg-[#FAF7F1] hover:bg-white hover:border-[#005C2E]/35 transition-colors space-y-2"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#92400E] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-bold font-serif text-[#92400E]">
                {rule.num}
              </span>
              <KhatamMark className="w-3.5 h-3.5 text-[#005C2E]/60" />
            </div>
            <h4 className="text-sm font-bold font-serif text-[#0F2920]">
              {rule.title}
            </h4>
            <p className="text-xs text-[#3F564C] leading-relaxed">
              {rule.desc}
            </p>
          </div>
        ))}
      </div>

      {/* Moon Sighting Adjustment History Table */}
      <div className="bg-white rounded-2xl border border-[#0F2920]/12 p-6 shadow-xs space-y-4">
        <h3 className="text-base sm:text-lg font-bold font-serif text-[#0F2920]">
          সাম্প্রতিক চাঁদ দেখা সমন্বয় ও অডিট লগ
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#0F2920]/12 bg-[#FAF7F1] text-[#3F564C]">
                <th className="py-2.5 px-3 font-semibold">হিজরি সন ও মাস</th>
                <th className="py-2.5 px-3 font-semibold">প্রযুক্ত অফসেট</th>
                <th className="py-2.5 px-3 font-semibold">সমন্বয়কারী</th>
                <th className="py-2.5 px-3 font-semibold">
                  কারণ / সরকারি আদেশ
                </th>
                <th className="py-2.5 px-3 font-semibold">তারিখ ও সময়</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8">
              {history.length > 0 ? (
                history.map((h) => (
                  <tr key={h.id} className="hover:bg-[#FAF7F1]">
                    <td className="py-2.5 px-3 font-mono font-medium text-[#0F2920]">
                      {h.hijriYear}/{h.hijriMonth}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block font-mono text-[10px] font-bold px-2 py-0.5 rounded ${
                          h.offsetDays === -1
                            ? "bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25"
                            : h.offsetDays === 0
                              ? "bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/25"
                              : "bg-[#FAF7F1] text-[#0F2920] border border-[#0F2920]/20"
                        }`}
                      >
                        {h.offsetDays > 0 ? `+${h.offsetDays}` : h.offsetDays}{" "}
                        দিন
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[#264A3D]">
                      {h.adjustedBy || "system"}
                    </td>
                    <td className="py-2.5 px-3 text-[#3F564C] max-w-sm truncate">
                      {h.reason || "—"}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#3F564C] text-[11px]">
                      {formatIsoDateToDhaka(h.updatedAt)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={5}
                    className="py-6 text-center text-[#3F564C] text-xs"
                  >
                    কোনো পূর্ববর্তী সমন্বয় রেকর্ড নেই।
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
