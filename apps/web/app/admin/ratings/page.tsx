"use client";

// Module: Secret Star Rating & Shortlist Admin Console
// Purpose: Administrative candidate shortlisting and secret multi-factor rating management (1-5 stars)
// Key Features: 12-month rolling points, breadth of activities, monthly consistency, RBAC rating.view enforcement

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { getCsrfToken } from "../../../lib/csrf";
import {
  CloseIcon,
  RefreshIcon,
  StarRatingBar,
} from "@/components/admin/AdminIcons";

interface ShortlistCandidate {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  category: string;
  status: string;
  districtId: string | null;
  districtName: string | null;
  stars: number;
  total_points: number;
  rolling12MPoints: number;
  activityBreadth: number;
  monthlyConsistency: number;
  percentile: number;
  lastCalculatedAt: string | null;
}

interface RatingSnapshot {
  id: string;
  stars: number;
  pointsRolling12M: number;
  activityBreadth: number;
  monthlyConsistency: number;
  percentile: number;
  period: string;
  computedAt: string;
}

interface StarThresholdCriteria {
  minPercentile?: number;
  minBreadth?: number;
  minMonths?: number;
  minPoints?: number;
}

interface StarRatingBandingRules {
  weights: {
    pointsPercentile: number;
    activityBreadth: number;
    monthlyConsistency: number;
  };
  starThresholds: {
    star5: StarThresholdCriteria;
    star4: StarThresholdCriteria;
    star3: StarThresholdCriteria;
    star2: StarThresholdCriteria;
    star1: StarThresholdCriteria;
  };
}

const DISTRICT_OPTIONS = [
  "ঢাকা",
  "কুমিল্লা",
  "চট্টগ্রাম",
  "সিলেট",
  "রাজশাহী",
  "খুলনা",
  "বরিশাল",
  "রংপুর",
  "ময়মনসিংহ",
  "বগুড়া",
  "কক্সবাজার",
  "নোয়াখালী",
  "ব্রাহ্মণবাড়িয়া",
  "ফেনী",
  "চাঁদপুর",
];

export default function AdminRatingsPage() {
  const [candidates, setCandidates] = useState<ShortlistCandidate[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [district, setDistrict] = useState<string>("");
  const [minStars, setMinStars] = useState<number>(4); // Default to >= 4 stars for leadership shortlisting
  const [category, setCategory] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");

  // Modals & History
  const [selectedProfile, setSelectedProfile] =
    useState<ShortlistCandidate | null>(null);
  const [snapshots, setSnapshots] = useState<RatingSnapshot[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  // Recompute State
  const [recomputing, setRecomputing] = useState(false);
  const [recomputeSuccess, setRecomputeSuccess] = useState<string | null>(null);

  // Banding Rules Modal
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [bandingRules, setBandingRules] =
    useState<StarRatingBandingRules | null>(null);
  const [rulesLoading, setRulesLoading] = useState(false);

  // Permission status
  const [hasPermission, setHasPermission] = useState<boolean>(true);

  const fetchShortlist = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (district) params.append("district", district);
      if (minStars > 0) params.append("minStars", minStars.toString());
      if (category) params.append("category", category);
      if (searchTerm) params.append("search", searchTerm);
      params.append("limit", "100");

      const res = await fetch(
        `/api/admin/ratings/shortlist?${params.toString()}`,
      );
      if (res.status === 403) {
        setHasPermission(false);
        setError(
          "আপনার এই গোপন স্টার রেটিং দেখার অনুমতি নেই (rating.view permission required)",
        );
        setLoading(false);
        return;
      }

      if (!res.ok) {
        throw new Error(`Failed to load shortlist (status ${res.status})`);
      }

      const json = await res.json();
      setCandidates(json.data || []);
      setTotalCount(json.total || 0);
      setHasPermission(true);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "শর্টলিস্ট লোড করতে সমস্যা হয়েছে",
      );
    } finally {
      setLoading(false);
    }
  }, [district, minStars, category, searchTerm]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      if (!ignore) {
        await fetchShortlist();
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [fetchShortlist]);

  const handleRecompute = async () => {
    if (
      !confirm(
        "আপনি কি নিশ্চিত যে সকল সক্রিয় সদস্যের জন্য ১২ মাসের স্টার রেটিং পুনরায় হিসাব করতে চান?",
      )
    ) {
      return;
    }

    try {
      setRecomputing(true);
      setRecomputeSuccess(null);
      setError(null);

      const csrfToken = await getCsrfToken();
      const res = await fetch("/api/admin/ratings/recompute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken || "",
        },
        body: JSON.stringify({ force: true }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || "পুনরায় হিসাব করতে ব্যর্থ হয়েছে");
      }

      const data = await res.json();
      setRecomputeSuccess(
        `সফলভাবে ${data.processedCount || 0} জন সদস্যের জন্য স্টার রেটিং এবং হিস্ট্রি স্ন্যাপশট সংরক্ষিত হয়েছে! (ব্যাচ: ${data.period})`,
      );
      await fetchShortlist();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "পুনরায় হিসাব করতে ত্রুটি হয়েছে",
      );
    } finally {
      setRecomputing(false);
    }
  };

  const openHistoryModal = async (c: ShortlistCandidate) => {
    setSelectedProfile(c);
    setShowHistoryModal(true);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/admin/ratings/snapshots/${c.id}`);
      if (res.ok) {
        const data = await res.json();
        setSnapshots(data || []);
      }
    } catch (err: unknown) {
      console.error("Failed to load snapshot history:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const openRulesModal = async () => {
    setShowRulesModal(true);
    setRulesLoading(true);
    try {
      const res = await fetch("/api/admin/ratings/rules");
      if (res.ok) {
        const data = await res.json();
        setBandingRules(data);
      }
    } catch (err: unknown) {
      console.error("Failed to fetch rules:", err);
    } finally {
      setRulesLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (candidates.length === 0) return;
    const headers = [
      "ID",
      "নাম",
      "মোবাইল",
      "জেলা",
      "ক্যাটাগরি",
      "গোপন স্টার",
      "১২ মাসের পয়েন্ট",
      "মোট পয়েন্ট",
      "কার্যক্রমের প্রকারভেদ",
      "সক্রিয় মাস",
      "পার্সেন্টাইল",
    ];

    const rows = candidates.map((c) => [
      c.id,
      `"${c.name || ""}"`,
      `"${c.mobile}"`,
      `"${c.districtName || ""}"`,
      c.category,
      c.stars,
      c.rolling12MPoints,
      c.total_points,
      c.activityBreadth,
      c.monthlyConsistency,
      `${c.percentile}%`,
    ]);

    const csvContent =
      "\uFEFF" +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `shortlist_stars_${minStars}_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // KPI Calculations
  const stats = useMemo(() => {
    const star5Count = candidates.filter((c) => c.stars === 5).length;
    const star4Count = candidates.filter((c) => c.stars === 4).length;
    const avgPoints =
      candidates.length > 0
        ? Math.round(
            candidates.reduce((acc, c) => acc + c.rolling12MPoints, 0) /
              candidates.length,
          )
        : 0;

    return { star5Count, star4Count, avgPoints };
  }, [candidates]);

  if (!hasPermission) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center text-red-800">
          <h2 className="text-xl font-bold mb-2">
            গোপন মূল্যায়ন দেখার অনুমতি সংরক্ষিত
          </h2>
          <p className="text-sm text-red-600">
            এই পৃষ্ঠাটি আস-সুন্নাহ ফাউন্ডেশনের উচ্চতর প্রশাসনিক প্যানেলের জন্য সংরক্ষিত।
            আপনার অ্যাকাউন্টে{" "}
            <code className="font-mono bg-red-100 px-1 py-0.5 rounded">
              rating.view
            </code>{" "}
            অনুমতি প্রয়োজন।
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#0F2920]/12 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[#0F2920]">
              গোপন স্টার মূল্যায়ন ও বাছাই কনসোল
            </h1>
            <span className="text-xs font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/25 px-2.5 py-1 rounded-full flex items-center gap-1">
              গোপন (Strictly Staff-Only)
            </span>
          </div>
          <p className="text-sm text-[#3F564C] mt-1">
            রোলিং ১২ মাসের পয়েন্ট, কার্যক্রমের ব্যাপ্তি ও নিয়মিত উপস্থিতির ভিত্তিতে ১-৫
            স্টার অটো-রেটিং ও ভবিষ্যৎ প্রকল্পের জন্য শর্টলিস্টিং।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={openRulesModal}
            className="px-3.5 py-2 text-sm font-medium text-[#0F2920] bg-white border border-[#0F2920]/15 rounded-lg hover:bg-[#FAF7F1] transition shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            ব্যান্ডিং নিয়মাবলী
          </button>
          <button
            onClick={handleRecompute}
            disabled={recomputing}
            className="px-4 py-2 text-sm font-bold text-white bg-[#007A3D] hover:bg-[#005C2E] rounded-lg transition shadow-sm disabled:opacity-50 flex items-center gap-2 cursor-pointer"
          >
            <RefreshIcon className="w-4 h-4" />
            {recomputing ? "হিসাব হচ্ছে..." : "এখনই রেটিং আপডেট করুন"}
          </button>
          <button
            onClick={handleExportCsv}
            disabled={candidates.length === 0}
            className="px-3.5 py-2 text-sm font-medium text-[#0F2920] bg-white border border-[#0F2920]/15 rounded-lg hover:bg-[#FAF7F1] transition shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            এক্সপোর্ট (CSV)
          </button>
        </div>
      </div>

      {/* Notifications / Alerts */}
      {recomputeSuccess && (
        <div className="bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{recomputeSuccess}</span>
          <button
            onClick={() => setRecomputeSuccess(null)}
            className="text-[#005C2E] hover:text-[#0F2920] p-1 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <CloseIcon />
          </button>
        </div>
      )}

      {error && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="text-[#991B1B] hover:text-[#7F1D1D] p-1 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <CloseIcon />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <span className="text-xs font-semibold text-[#3F564C]">
            মোট শর্টলিস্টেড সদস্য
          </span>
          <div className="text-2xl font-bold text-[#0F2920] mt-1">
            {totalCount} জন
          </div>
          <span className="text-xs text-[#3F564C] font-medium">
            শর্ত অনুযায়ী নির্বাচিত
          </span>
        </div>
        <div className="bg-[#FEF3C7] p-4 rounded-xl border border-[#B45309]/25 shadow-sm">
          <span className="text-xs font-semibold text-[#92400E] flex items-center gap-1">
            শীর্ষ ৫-স্টার সদস্য
          </span>
          <div className="text-2xl font-bold text-[#92400E] mt-1">
            {stats.star5Count} জন
          </div>
          <span className="text-xs text-[#92400E]">
            সর্বাধিক সক্রিয় ও প্রভাবশালী
          </span>
        </div>
        <div className="bg-[#EBF5EF] p-4 rounded-xl border border-[#007A3D]/25 shadow-sm">
          <span className="text-xs font-semibold text-[#005C2E] flex items-center gap-1">
            ৪-স্টার সদস্য
          </span>
          <div className="text-2xl font-bold text-[#005C2E] mt-1">
            {stats.star4Count} জন
          </div>
          <span className="text-xs text-[#005C2E]">উচ্চ মূল্যায়ন প্রাপ্ত পুল</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <span className="text-xs font-semibold text-[#3F564C]">
            গড় ১২ মাসের পয়েন্ট
          </span>
          <div className="text-2xl font-bold text-[#007A3D] mt-1">
            {stats.avgPoints}
          </div>
          <span className="text-xs text-[#3F564C] font-medium">
            রোলিং বাৎসরিক সক্রিয়তা
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {/* District */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              জেলা (District)
            </label>
            <input
              type="text"
              list="districts-list"
              placeholder="যেমন: কুমিল্লা বা ঢাকা"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <datalist id="districts-list">
              {DISTRICT_OPTIONS.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </div>

          {/* Min Stars */}
          <div>
            <label
              htmlFor="min-stars-select"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              ন্যূনতম গোপন স্টার
            </label>
            <select
              id="min-stars-select"
              aria-label="ন্যূনতম গোপন স্টার"
              value={minStars}
              onChange={(e) => setMinStars(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="5">৫ স্টার (শীর্ষ সক্রিয়)</option>
              <option value="4">৪+ স্টার (উচ্চ নেতৃত্ব)</option>
              <option value="3">৩+ স্টার (মাঝারি)</option>
              <option value="2">২+ স্টার (প্রাথমিক)</option>
              <option value="1">১+ স্টার (সকল মূল্যায়ন)</option>
              <option value="0">সকল সদস্য (রেটিং ছাড়া সহ)</option>
            </select>
          </div>

          {/* Category */}
          <div>
            <label
              htmlFor="category-select"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              ক্যাটাগরি
            </label>
            <select
              id="category-select"
              aria-label="ক্যাটাগরি"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">সকল ক্যাটাগরি</option>
              <option value="USER">ইমাম / ট্রেইনি (USER)</option>
              <option value="PARTNER">পার্টনার সংস্থা (PARTNER)</option>
              <option value="STAFF">স্টাফ / সমন্বয়ক (STAFF)</option>
            </select>
          </div>

          {/* Search */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              সার্চ (নাম / মোবাইল)
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="নাম বা মোবাইল নম্বর..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <span className="absolute left-2.5 top-2.5 text-[#3F564C] text-xs"></span>
            </div>
          </div>
        </div>

        {/* Clear Filters */}
        {(district || minStars !== 4 || category || searchTerm) && (
          <div className="flex items-center justify-end">
            <button
              onClick={() => {
                setDistrict("");
                setMinStars(4);
                setCategory("");
                setSearchTerm("");
              }}
              className="text-xs text-rose-600 hover:text-rose-800 font-semibold"
            >
              ফিল্টার রিসেট করুন
            </button>
          </div>
        )}
      </div>

      {/* Candidate Table */}
      <div className="bg-white rounded-xl border border-[#0F2920]/12 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="inline-flex animate-spin mb-2 text-[#007A3D]">
              <RefreshIcon className="w-6 h-6" />
            </div>
            <p className="text-sm text-[#3F564C] font-medium">
              শর্টলিস্টের তথ্য লোড হচ্ছে...
            </p>
          </div>
        ) : candidates.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-semibold text-[#0F2920]">
              কোনো প্রার্থী পাওয়া যায়নি
            </p>
            <p className="text-xs text-[#3F564C] mt-1">
              নির্বাচিত ফিল্টারের সাথে মিলে এমন কোনো সদস্য পাওয়া যায়নি। ফিল্টার
              পরিবর্তন করে পুনরায় চেষ্টা করুন।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAF7F1] border-b border-[#0F2920]/12 text-xs font-semibold text-[#3F564C]">
                  <th className="p-4">প্রার্থী ও যোগাযোগ</th>
                  <th className="p-4">জেলা ও পদবি</th>
                  <th className="p-4 text-center">গোপন স্টার রেটিং</th>
                  <th className="p-4 text-right">১২ মাসের পয়েন্ট</th>
                  <th className="p-4 text-center">কার্যক্রমের ব্যাপ্তি</th>
                  <th className="p-4 text-center">সক্রিয় মাস</th>
                  <th className="p-4 text-center">র‍্যাঙ্ক (পার্সেন্টাইল)</th>
                  <th className="p-4 text-center">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F2920]/8">
                {candidates.map((c) => {
                  return (
                    <tr key={c.id} className="hover:bg-[#FAF7F1] transition">
                      <td className="p-4">
                        <div className="font-semibold text-[#0F2920]">
                          {c.name || "নামহীন সদস্য"}
                        </div>
                        <div className="text-xs text-[#3F564C] font-mono mt-0.5">
                          {c.mobile}
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="inline-block px-2 py-0.5 text-xs font-medium bg-[#FAF7F1] border border-[#0F2920]/12 text-[#0F2920] rounded mb-1">
                          {c.districtName || "জেলা অনির্ধারিত"}
                        </span>
                        <div className="text-xs text-[#3F564C] capitalize">
                          {c.category}
                        </div>
                      </td>
                      <td className="p-4 text-center">
                        <div className="inline-flex items-center gap-1 bg-[#FEF3C7] border border-[#B45309]/25 px-2.5 py-1 rounded-full shadow-xs">
                          <StarRatingBar count={c.stars} />
                          <span className="text-xs font-bold text-[#92400E] ml-1">
                            {c.stars > 0 ? `${c.stars} স্টার` : "অমূল্যায়িত"}
                          </span>
                        </div>
                      </td>
                      <td className="p-4 text-right">
                        <span className="font-bold text-[#005C2E] text-base">
                          {c.rolling12MPoints}
                        </span>
                        <div className="text-xs text-[#3F564C]">
                          মোট: {c.total_points}
                        </div>
                      </td>
                      <td className="p-4 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25">
                          {c.activityBreadth} টি ধরন
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <span className="text-xs font-medium text-[#0F2920] bg-[#FAF7F1] border border-[#0F2920]/12 px-2 py-0.5 rounded">
                          {c.monthlyConsistency} / ১২ মাস
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <span className="text-xs font-bold text-[#005C2E] bg-[#EBF5EF] border border-[#007A3D]/25 px-2 py-0.5 rounded-full">
                          টপ{" "}
                          {100 - c.percentile <= 1
                            ? "১%"
                            : `${100 - c.percentile}%`}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <button
                          onClick={() => openHistoryModal(c)}
                          className="px-2.5 py-1 text-xs font-medium text-[#0F2920] bg-white border border-[#0F2920]/15 rounded hover:bg-[#FAF7F1] transition shadow-xs cursor-pointer"
                        >
                          ইতিহাস
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Snapshot History Modal */}
      {showHistoryModal && selectedProfile && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-[#0F2920]/15 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#0F2920]/10 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#0F2920]">
                  {selectedProfile.name} - রেটিং হিস্ট্রি
                </h3>
                <p className="text-xs text-[#3F564C] font-mono">
                  {selectedProfile.mobile}
                </p>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {historyLoading ? (
              <div className="p-8 text-center text-[#3F564C] text-sm">
                হিস্ট্রি লোড হচ্ছে...
              </div>
            ) : snapshots.length === 0 ? (
              <div className="p-8 text-center text-[#3F564C] text-sm">
                কোনো পূর্ববর্তী স্ন্যাপশট রেকর্ড নেই।
              </div>
            ) : (
              <div className="space-y-3">
                {snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="p-3.5 bg-[#FAF7F1] border border-[#0F2920]/12 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#0F2920] text-sm">
                        পিরিয়ড: {snap.period}
                      </div>
                      <div className="text-[#3F564C] mt-0.5">
                        গণনার সময়:{" "}
                        {new Date(snap.computedAt).toLocaleDateString("bn-BD")}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-right">
                      <div>
                        <div className="text-[#92400E] font-bold text-sm">
                          <StarRatingBar count={snap.stars} max={snap.stars} />
                        </div>
                        <div className="text-[#3F564C]">
                          {snap.pointsRolling12M} পয়েন্ট
                        </div>
                      </div>
                      <div className="text-[#264A3D]">
                        <div>ব্যাপ্তি: {snap.activityBreadth} প্রকার</div>
                        <div>নিয়মিত: {snap.monthlyConsistency} মাস</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-[#0F2920]/10 flex justify-end">
              <button
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-2 text-sm font-medium text-[#0F2920] bg-[#FAF7F1] border border-[#0F2920]/15 hover:bg-[#EBF5EF] rounded-lg transition cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Banding Rules Modal */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-[#0F2920]/15 space-y-4">
            <div className="flex items-center justify-between border-b border-[#0F2920]/10 pb-3">
              <h3 className="text-lg font-bold text-[#0F2920]">
                গোপন স্টার রেটিং ব্যান্ডিং নীতিমালা
              </h3>
              <button
                onClick={() => setShowRulesModal(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon />
              </button>
            </div>

            {rulesLoading || !bandingRules ? (
              <div className="p-8 text-center text-[#3F564C] text-sm">
                নীতিমালা লোড হচ্ছে...
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="bg-[#FAF7F1] p-3.5 rounded-xl border border-[#0F2920]/12">
                  <h4 className="font-bold text-[#0F2920] mb-2">
                    কম্পোজিট ওয়েটিং ফ্যাক্টর (Weights)
                  </h4>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-white p-2 rounded border border-[#0F2920]/10">
                      <span className="text-[#3F564C]">পয়েন্ট পার্সেন্টাইল</span>
                      <div className="font-bold text-[#007A3D] text-sm">
                        ৫০%
                      </div>
                    </div>
                    <div className="bg-white p-2 rounded border border-[#0F2920]/10">
                      <span className="text-[#3F564C]">কার্যক্রমের ব্যাপ্তি</span>
                      <div className="font-bold text-[#007A3D] text-sm">
                        ২৫%
                      </div>
                    </div>
                    <div className="bg-white p-2 rounded border border-[#0F2920]/10">
                      <span className="text-[#3F564C]">মাসিক ধারাবাহিকতা</span>
                      <div className="font-bold text-[#007A3D] text-sm">
                        ২৫%
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-[#0F2920]/12">
                  <h4 className="font-bold text-[#0F2920] mb-2">
                    স্টার ব্যান্ড থ্রেশহোল্ড (Thresholds)
                  </h4>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-2 bg-[#FEF3C7] rounded border border-[#B45309]/25">
                      <span className="font-bold text-[#92400E] inline-flex items-center gap-2">
                        <StarRatingBar count={5} max={5} />৫ স্টার (শীর্ষ সক্রিয়)
                      </span>
                      <span className="text-[#264A3D]">
                        টপ ১৫% অথবা ১৫০+ পয়েন্ট, ৩+ ধরনের কার্যক্রম, ৬+ সক্রিয় মাস
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2 bg-[#EBF5EF] rounded border border-[#007A3D]/25">
                      <span className="font-bold text-[#005C2E] inline-flex items-center gap-2">
                        <StarRatingBar
                          count={4}
                          max={4}
                          className="inline-flex items-center gap-0.5 text-[#007A3D]"
                        />
                        ৪ স্টার (উচ্চ সক্রিয়)
                      </span>
                      <span className="text-[#264A3D]">
                        টপ ৩৫% অথবা ১০০+ পয়েন্ট, ২+ ধরনের কার্যক্রম, ৪+ সক্রিয় মাস
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2 bg-[#FAF7F1] rounded border border-[#0F2920]/12">
                      <span className="font-bold text-[#0F2920] inline-flex items-center gap-2">
                        <StarRatingBar
                          count={3}
                          max={3}
                          className="inline-flex items-center gap-0.5 text-[#264A3D]"
                        />
                        ৩ স্টার (মাঝারি)
                      </span>
                      <span className="text-[#3F564C]">
                        টপ ৬০% অথবা ৫০+ পয়েন্ট, ১+ কার্যক্রম, ২+ সক্রিয় মাস
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2 bg-[#FAF7F1] rounded border border-[#0F2920]/12">
                      <span className="font-bold text-[#0F2920] inline-flex items-center gap-2">
                        <StarRatingBar
                          count={2}
                          max={2}
                          className="inline-flex items-center gap-0.5 text-[#3F564C]"
                        />
                        ২ স্টার (প্রাথমিক)
                      </span>
                      <span className="text-[#3F564C]">
                        ২০+ পয়েন্ট অথবা টপ ৮৫% পার্সেন্টাইল
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2 bg-[#FAF7F1] rounded border border-[#0F2920]/12">
                      <span className="font-bold text-[#0F2920] inline-flex items-center gap-2">
                        <StarRatingBar
                          count={1}
                          max={1}
                          className="inline-flex items-center gap-0.5 text-[#3F564C]"
                        />
                        ১ স্টার (অনবোর্ডেড)
                      </span>
                      <span className="text-[#3F564C]">১+ পয়েন্ট অর্জিত</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#0F2920]/10 flex justify-end">
              <button
                onClick={() => setShowRulesModal(false)}
                className="px-4 py-2 text-sm font-medium text-[#0F2920] bg-[#FAF7F1] border border-[#0F2920]/15 hover:bg-[#EBF5EF] rounded-lg transition cursor-pointer"
              >
                ঠিক আছে
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
