"use client";

// Reports & Analytics Console
// One-click Monthly & Annual Bangla PDF generation, permissioned CSV exports, J-10 4-monthly review packs, and email dispatch

import React, { useEffect, useState, useCallback } from "react";
import { getCsrfToken } from "../../../lib/csrf";

interface ReportData {
  metadata: {
    type: "MONTHLY" | "ANNUAL";
    period: string;
    periodLabelBn: string;
    generatedAt: string;
    organizationName: string;
  };
  kpiSummary: {
    activePercentage: number;
    activeProfiles: number;
    totalProfiles: number;
    khutbaDeliveryRate: number;
    khutbaSubmissions: number;
    onlineClassAttendanceRate: number;
    messageDeliveryRate: number;
  };
  activityCounts: Array<{
    activityCode: string;
    titleBn: string;
    titleEn: string;
    submissionCount: number;
    totalPointsAwarded: number;
  }>;
  topPerformers: Array<{
    rank: number;
    profileId: string;
    name: string;
    district: string;
    division: string;
    category: string;
    points: number;
    submissionCount: number;
  }>;
  districtBreakdown: Array<{
    district: string;
    division: string;
    submissionCount: number;
    totalPoints: number;
    activeImams: number;
  }>;
  redFlagOutcomes: {
    totalFlagged: number;
    outcomes: Record<string, number>;
    totalCallsLogged: number;
  };
}

interface ReviewPackCandidate {
  rank: number;
  profileId: string;
  name: string;
  district: string;
  awardTier: string;
  termesterPoints: number;
}

interface ReviewPackInactive {
  profileId: string;
  name: string;
  mobile: string;
  district: string;
  priority: string;
}

interface ReviewPackItem {
  id: string;
  termesterKey: string;
  title: string;
  summaryStats: Record<string, unknown>;
  awardsCandidates: ReviewPackCandidate[];
  inactiveFollowUp: ReviewPackInactive[];
  generatedAt: string;
}

export default function AdminReportsPage() {
  const [activeTab, setActiveTab] = useState<"report" | "j10">("report");
  const [reportType, setReportType] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");

  // Periods (dynamic current Dhaka month & year)
  const [selectedMonth, setSelectedMonth] = useState(() =>
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }).slice(0, 7),
  );
  const [selectedYear, setSelectedYear] = useState(() =>
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }).slice(0, 4),
  );

  // Data & State
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Email Modal
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailRecipients, setEmailRecipients] = useState(
    "leadership@assunnahfoundation.org",
  );
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailSuccessMsg, setEmailSuccessMsg] = useState<string | null>(null);

  // J-10 Review Packs
  const [reviewPacks, setReviewPacks] = useState<ReviewPackItem[]>([]);
  const [j10Loading, setJ10Loading] = useState(false);
  const [triggeringJ10, setTriggeringJ10] = useState(false);
  const [selectedPack, setSelectedPack] = useState<ReviewPackItem | null>(null);

  const currentPeriod = reportType === "MONTHLY" ? selectedMonth : selectedYear;

  // 1. Fetch Report Preview Data
  const fetchReportData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(
        `/api/admin/reports/data?type=${reportType}&period=${currentPeriod}`,
      );
      if (!res.ok) {
        throw new Error("রিপোর্ট ডাটা লোড করতে ব্যর্থ হয়েছে");
      }
      const data = await res.json();
      setReportData(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "অপ্রত্যাশিত ত্রুটি");
    } finally {
      setLoading(false);
    }
  }, [reportType, currentPeriod]);

  // 2. Fetch J-10 Review Packs
  const fetchReviewPacks = useCallback(async () => {
    try {
      setJ10Loading(true);
      const res = await fetch("/api/admin/reports/j10/review-packs");
      if (res.ok) {
        const json = await res.json();
        setReviewPacks(json.items || []);
        if (json.items?.length > 0) {
          setSelectedPack(json.items[0]);
        }
      }
    } catch (err) {
      console.error("Failed to load review packs:", err);
    } finally {
      setJ10Loading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    const init = async () => {
      if (!ignore) {
        if (activeTab === "report") {
          await fetchReportData();
        } else {
          await fetchReviewPacks();
        }
      }
    };
    void init();
    return () => {
      ignore = true;
    };
  }, [activeTab, fetchReportData, fetchReviewPacks]);

  // Download PDF
  const handleDownloadPdf = async () => {
    try {
      setDownloadingPdf(true);
      setError(null);
      const res = await fetch(
        `/api/admin/reports/pdf?type=${reportType}&period=${currentPeriod}`,
      );
      if (!res.ok) throw new Error("পিডিএফ জেনারেট করতে ত্রুটি হয়েছে");

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `as-sunnah-${reportType.toLowerCase()}-report-${currentPeriod}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "পিডিএফ ডাউনলোড ব্যর্থ হয়েছে",
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Download CSV
  const handleDownloadCsv = async () => {
    try {
      setDownloadingCsv(true);
      setError(null);
      const res = await fetch(
        `/api/admin/reports/csv?type=${reportType}&period=${currentPeriod}`,
      );
      if (!res.ok) throw new Error("সিএসভি এক্সপোর্ট ব্যর্থ হয়েছে (অনুমতি প্রয়োজন)");

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `as-sunnah-${reportType.toLowerCase()}-report-${currentPeriod}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "সিএসভি ডাউনলোড ব্যর্থ হয়েছে",
      );
    } finally {
      setDownloadingCsv(false);
    }
  };

  // Send Email Dispatch
  const handleSendEmail = async () => {
    try {
      setSendingEmail(true);
      setEmailSuccessMsg(null);
      const csrf = getCsrfToken();
      const recipients = emailRecipients
        .split(",")
        .map((e) => e.trim())
        .filter(Boolean);

      const res = await fetch("/api/admin/reports/email", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf && { "x-csrf-token": csrf }),
        },
        body: JSON.stringify({
          type: reportType,
          period: currentPeriod,
          recipients,
        }),
      });

      if (!res.ok) throw new Error("ইমেইল প্রেরণ ব্যর্থ হয়েছে");
      setEmailSuccessMsg("প্রতিবেদনটি সফলভাবে ইমেইলে প্রেরণ করা হয়েছে!");
      setTimeout(() => {
        setShowEmailModal(false);
        setEmailSuccessMsg(null);
      }, 2000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "ইমেইল পাঠাতে সমস্যা হয়েছে");
    } finally {
      setSendingEmail(false);
    }
  };

  // Trigger J-10
  const handleTriggerJ10 = async () => {
    try {
      setTriggeringJ10(true);
      const csrf = getCsrfToken();
      const res = await fetch("/api/admin/reports/j10/trigger", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(csrf && { "x-csrf-token": csrf }),
        },
        body: JSON.stringify({}),
      });

      if (!res.ok) throw new Error("জে-১০ রিভিউ প্যাক তৈরি ব্যর্থ হয়েছে");
      await fetchReviewPacks();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "জে-১০ রান করতে ব্যর্থ হয়েছে",
      );
    } finally {
      setTriggeringJ10(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 1. Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border border-[#0F2920]/12 border-t-2 border-t-[#F2B84B] rounded-2xl p-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-[#0F2920]">
              রিপোর্ট ও কার্যবিবরণী কনসোল
            </h1>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/20">
              বাংলা ফন্ট ও চার্ট সমৃদ্ধ PDF
            </span>
          </div>
          <p className="text-sm text-[#3F564C] mt-1">
            এক ক্লিকে মাসিক ও বার্ষিক পিডিএফ, সিএসভি এক্সপোর্ট, জে-১০ পর্যালোচনা প্যাক
            ও ইমেইল শিডিউলিং
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf || loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#007A3D] hover:bg-[#005C2E] text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            <span>
              {downloadingPdf ? "জেনারেট হচ্ছে..." : "পিডিএফ ডাউনলোড (PDF)"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={downloadingCsv || loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <span>
              {downloadingCsv ? "রপ্তানি হচ্ছে..." : "সিএসভি এক্সপোর্ট (CSV)"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowEmailModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-[#0F2920]/15 bg-white hover:bg-[#FAF7F1] text-[#0F2920] transition-colors cursor-pointer"
          >
            <span>ইমেইলে পাঠান</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-4 py-3 rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* 2. Navigation Tabs */}
      <div className="flex border-b border-[#0F2920]/12 gap-6">
        <button
          type="button"
          onClick={() => setActiveTab("report")}
          className={`pb-3 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${
            activeTab === "report"
              ? "border-[#007A3D] text-[#005C2E]"
              : "border-transparent text-[#3F564C] hover:text-[#0F2920]"
          }`}
        >
          <span>মাসিক ও বার্ষিক প্রতিবেদন</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("j10")}
          className={`pb-3 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${
            activeTab === "j10"
              ? "border-[#007A3D] text-[#005C2E]"
              : "border-transparent text-[#3F564C] hover:text-[#0F2920]"
          }`}
        >
          <span>জে-১০ চতুর্মাসিক রিভিউ প্যাক ({reviewPacks.length})</span>
        </button>
      </div>

      {/* 3. Tab: REPORT PREVIEW & PERIOD SELECTOR */}
      {activeTab === "report" && (
        <div className="space-y-6">
          <div className="bg-white border border-[#0F2920]/12 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 bg-[#FAF7F1] border border-[#0F2920]/10 p-1.5 rounded-xl">
              <button
                type="button"
                onClick={() => setReportType("MONTHLY")}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  reportType === "MONTHLY"
                    ? "bg-[#007A3D] text-white"
                    : "text-[#3F564C] hover:text-[#0F2920]"
                }`}
              >
                মাসিক প্রতিবেদন
              </button>
              <button
                type="button"
                onClick={() => setReportType("ANNUAL")}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  reportType === "ANNUAL"
                    ? "bg-[#007A3D] text-white"
                    : "text-[#3F564C] hover:text-[#0F2920]"
                }`}
              >
                বার্ষিক প্রতিবেদন
              </button>
            </div>

            <div className="flex items-center gap-3">
              {reportType === "MONTHLY" ? (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="report-month-input"
                    className="text-xs font-semibold text-[#1E3A2F]"
                  >
                    মাস নির্বাচন:
                  </label>
                  <input
                    id="report-month-input"
                    aria-label="মাস নির্বাচন"
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-[#0F2920]/18 bg-[#FAF7F1] text-sm text-[#0F2920]"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="report-year-select"
                    className="text-xs font-semibold text-[#1E3A2F]"
                  >
                    সাল নির্বাচন:
                  </label>
                  <select
                    id="report-year-select"
                    aria-label="সাল নির্বাচন"
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-[#0F2920]/18 bg-[#FAF7F1] text-sm text-[#0F2920]"
                  >
                    <option value="2026">২০২৬ সাল</option>
                    <option value="2025">২০২৫ সাল</option>
                    <option value="2024">২০২৪ সাল</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {loading ? (
            <div className="bg-white border border-[#0F2920]/12 rounded-2xl p-12 text-center text-[#3F564C]">
              প্রতিবেদন লোড হচ্ছে...
            </div>
          ) : reportData ? (
            <div className="space-y-6">
              {/* Strategic KPI Row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white border border-[#0F2920]/12 rounded-xl p-4">
                  <span className="text-xs font-semibold text-[#3F564C]">
                    সক্রিয়তার হার (KPI ৬০%)
                  </span>
                  <div className="text-2xl font-semibold mt-1 text-[#0F2920]">
                    {reportData.kpiSummary.activePercentage}%
                  </div>
                  <span className="text-xs text-[#005C2E] font-medium">
                    {reportData.kpiSummary.activeProfiles} জন সক্রিয়
                  </span>
                </div>

                <div className="bg-white border border-[#0F2920]/12 rounded-xl p-4">
                  <span className="text-xs font-semibold text-[#3F564C]">
                    খুতবা প্রদান হার (KPI ৫০%)
                  </span>
                  <div className="text-2xl font-semibold mt-1 text-[#0F2920]">
                    {reportData.kpiSummary.khutbaDeliveryRate}%
                  </div>
                  <span className="text-xs text-[#92400E] font-medium">
                    {reportData.kpiSummary.khutbaSubmissions} টি খুতবা রিপোর্ট
                  </span>
                </div>

                <div className="bg-white border border-[#0F2920]/12 rounded-xl p-4">
                  <span className="text-xs font-semibold text-[#3F564C]">
                    অনলাইন ক্লাস উপস্থিতি
                  </span>
                  <div className="text-2xl font-semibold mt-1 text-[#0F2920]">
                    {reportData.kpiSummary.onlineClassAttendanceRate}%
                  </div>
                  <span className="text-xs text-[#3F564C]">গড় উপস্থিতি হার</span>
                </div>

                <div className="bg-white border border-[#0F2920]/12 rounded-xl p-4">
                  <span className="text-xs font-semibold text-[#3F564C]">
                    মেসেজিং স্বাস্থ্য
                  </span>
                  <div className="text-2xl font-semibold mt-1 text-[#005C2E]">
                    {reportData.kpiSummary.messageDeliveryRate}%
                  </div>
                  <span className="text-xs text-[#3F564C]">
                    সারাদেশে সফল বিতরণ
                  </span>
                </div>
              </div>

              {/* Activity Counts Table */}
              <div className="bg-white border border-[#0F2920]/12 rounded-2xl p-6">
                <h3 className="font-semibold text-base text-[#0F2920] mb-4">
                  কার্যক্রমের ধরন ও অর্জিত পয়েন্ট সারসংক্ষেপ
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#FAF7F1] text-[#264A3D] text-xs font-semibold border-b border-[#0F2920]/12">
                      <tr>
                        <th className="py-2.5 px-4">কার্যক্রমের নাম</th>
                        <th className="py-2.5 px-4 text-right">মোট সাবমিশন</th>
                        <th className="py-2.5 px-4 text-right">
                          মোট অর্জিত পয়েন্ট
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0F2920]/8">
                      {reportData.activityCounts.map((a) => (
                        <tr
                          key={a.activityCode}
                          className="hover:bg-[#FAF7F1]/80"
                        >
                          <td className="py-2.5 px-4 font-semibold text-[#0F2920]">
                            {a.titleBn}
                          </td>
                          <td className="py-2.5 px-4 text-right font-medium text-[#264A3D]">
                            {a.submissionCount} টি
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold text-[#005C2E]">
                            {a.totalPointsAwarded.toLocaleString("bn-BD")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Top Performers Table */}
              <div className="bg-white border border-[#0F2920]/12 rounded-2xl p-6">
                <h3 className="font-semibold text-base text-[#0F2920] mb-4">
                  শীর্ষ পারফর্মারদের তালিকা (Top Performers)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#FAF7F1] text-[#264A3D] text-xs font-semibold border-b border-[#0F2920]/12">
                      <tr>
                        <th className="py-2.5 px-4">র্যাঙ্ক</th>
                        <th className="py-2.5 px-4">নাম</th>
                        <th className="py-2.5 px-4">জেলা ও বিভাগ</th>
                        <th className="py-2.5 px-4">ক্যাটাগরি</th>
                        <th className="py-2.5 px-4 text-right">কার্যক্রম</th>
                        <th className="py-2.5 px-4 text-right">মোট পয়েন্ট</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0F2920]/8">
                      {reportData.topPerformers.map((p) => (
                        <tr key={p.profileId} className="hover:bg-[#FAF7F1]/80">
                          <td className="py-2.5 px-4 font-semibold text-[#0F2920]">
                            #{p.rank}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-[#0F2920]">
                            {p.name}
                          </td>
                          <td className="py-2.5 px-4 text-[#264A3D]">
                            {p.district}, {p.division}
                          </td>
                          <td className="py-2.5 px-4 text-xs">
                            <span className="px-2 py-0.5 rounded-md bg-[#FAF7F1] border border-[#0F2920]/10 text-[#264A3D] font-medium">
                              {p.category}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-medium text-[#264A3D]">
                            {p.submissionCount} টি
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold text-[#005C2E]">
                            {p.points.toLocaleString("bn-BD")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* 4. Tab: J-10 REVIEW PACKS */}
      {activeTab === "j10" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F2920]">
                জে-১০ চতুর্মাসিক নেতৃত্ব পর্যালোচনা ও সম্মাননা প্যাক
              </h2>
              <p className="text-xs text-[#3F564C]">
                প্রতি ৪ মাস পর পর স্বয়ংক্রিয়ভাবে প্রস্তুতকৃত সম্মাননা প্রার্থী ও নিষ্ক্রিয়
                ইমামদের ফলো-আপ তালিকা
              </p>
            </div>

            <button
              type="button"
              onClick={handleTriggerJ10}
              disabled={triggeringJ10}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#007A3D] hover:bg-[#005C2E] text-white disabled:opacity-50 cursor-pointer"
            >
              <span>
                {triggeringJ10
                  ? "প্রস্তুত হচ্ছে..."
                  : "নতুন রিভিউ প্যাক তৈরি করুন (J-10 Run)"}
              </span>
            </button>
          </div>

          {j10Loading ? (
            <div className="bg-white border border-[#0F2920]/12 rounded-2xl p-12 text-center text-[#3F564C]">
              রিভিউ প্যাক লোড হচ্ছে...
            </div>
          ) : reviewPacks.length === 0 ? (
            <div className="bg-white border border-[#0F2920]/12 rounded-2xl p-12 text-center text-[#3F564C]">
              বর্তমানে কোনো ৪-মাসিক রিভিউ প্যাক আর্কাইভ নেই। উপরের বাটনে ক্লিক করে
              নতুন প্যাক তৈরি করুন।
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Left Column: List of Archived Packs */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#1E3A2F]">
                  আর্কাইভ তালিকা
                </h3>
                {reviewPacks.map((pack) => (
                  <div
                    key={pack.id}
                    onClick={() => setSelectedPack(pack)}
                    className={`cursor-pointer border rounded-xl p-4 transition-colors ${
                      selectedPack?.id === pack.id
                        ? "border-[#007A3D] bg-[#EBF5EF]"
                        : "bg-white border-[#0F2920]/12 hover:border-[#007A3D]/40"
                    }`}
                  >
                    <div className="font-semibold text-sm text-[#0F2920]">
                      {pack.title}
                    </div>
                    <div className="text-xs text-[#3F564C] mt-1">
                      টার্মেস্টার: {pack.termesterKey}
                    </div>
                    <div className="text-xs text-[#3F564C] mt-1">
                      তৈরি:{" "}
                      {new Date(pack.generatedAt).toLocaleDateString("bn-BD")}
                    </div>
                  </div>
                ))}
              </div>

              {/* Right 2 Columns: Selected Pack Details */}
              <div className="md:col-span-2 space-y-6">
                {selectedPack ? (
                  <div className="bg-white border border-[#0F2920]/12 rounded-2xl p-6 space-y-6">
                    <div className="border-b border-[#0F2920]/10 pb-4">
                      <h3 className="text-lg font-semibold text-[#0F2920]">
                        {selectedPack.title}
                      </h3>
                      <p className="text-xs text-[#3F564C]">
                        কোড: {selectedPack.termesterKey}
                      </p>
                    </div>

                    {/* Awards Candidates */}
                    <div>
                      <h4 className="font-semibold text-sm text-[#92400E] mb-3">
                        সম্মাননা ও পদক প্রার্থীগণ (Awards Candidates)
                      </h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#FAF7F1] text-[#264A3D] border-b border-[#0F2920]/10">
                            <tr>
                              <th className="py-2 px-3">র্যাঙ্ক</th>
                              <th className="py-2 px-3">নাম</th>
                              <th className="py-2 px-3">জেলা</th>
                              <th className="py-2 px-3">
                                সম্মাননা স্তর (Award Tier)
                              </th>
                              <th className="py-2 px-3 text-right">পয়েন্ট</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#0F2920]/8">
                            {selectedPack.awardsCandidates.map(
                              (c: ReviewPackCandidate) => (
                                <tr key={c.profileId}>
                                  <td className="py-2 px-3 font-semibold">
                                    #{c.rank}
                                  </td>
                                  <td className="py-2 px-3 font-semibold text-[#0F2920]">
                                    {c.name}
                                  </td>
                                  <td className="py-2 px-3 text-[#264A3D]">
                                    {c.district}
                                  </td>
                                  <td className="py-2 px-3 text-[#005C2E] font-semibold">
                                    {c.awardTier}
                                  </td>
                                  <td className="py-2 px-3 text-right font-semibold">
                                    {c.termesterPoints}
                                  </td>
                                </tr>
                              ),
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Inactive Follow-up List */}
                    <div>
                      <h4 className="font-semibold text-sm text-[#991B1B] mb-3">
                        ফলো-আপ ও রিটেনশন তালিকা (Inactive Cohort)
                      </h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#FAF7F1] text-[#264A3D] border-b border-[#0F2920]/10">
                            <tr>
                              <th className="py-2 px-3">নাম</th>
                              <th className="py-2 px-3">মোবাইল</th>
                              <th className="py-2 px-3">জেলা</th>
                              <th className="py-2 px-3">অগ্রাধিকার</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#0F2920]/8">
                            {selectedPack.inactiveFollowUp
                              .slice(0, 10)
                              .map((c: ReviewPackInactive) => (
                                <tr key={c.profileId}>
                                  <td className="py-2 px-3 font-semibold text-[#0F2920]">
                                    {c.name}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-[#264A3D]">
                                    {c.mobile}
                                  </td>
                                  <td className="py-2 px-3 text-[#264A3D]">
                                    {c.district}
                                  </td>
                                  <td className="py-2 px-3">
                                    <span className="px-2 py-0.5 rounded bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] font-semibold">
                                      {c.priority}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Email Dispatch Modal */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 bg-[#0B462C]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-[#0F2920]/15 text-[#0F2920]">
            <h3 className="text-lg font-semibold">মাসিক পিডিএফ ইমেইলে প্রেরণ</h3>
            <p className="text-xs text-[#3F564C]">
              নির্বাচিত সময়সীমার (
              {reportType === "MONTHLY" ? selectedMonth : selectedYear}) সম্পূর্ণ
              পিডিএফটি সংযুক্ত করে প্রাপকদের কাছে পাঠানো হবে।
            </p>

            {emailSuccessMsg && (
              <div className="bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] px-3 py-2 rounded-xl text-xs">
                {emailSuccessMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1 text-[#1E3A2F]">
                প্রাপকদের ইমেইল অ্যাড্রেস (কমা দিয়ে একাধিক দিন):
              </label>
              <textarea
                value={emailRecipients}
                onChange={(e) => setEmailRecipients(e.target.value)}
                placeholder="leadership@assunnahfoundation.org, director@assunnahfoundation.org"
                className="w-full p-2.5 rounded-xl border border-[#0F2920]/18 bg-[#FAF7F1] focus:bg-white text-sm min-h-[90px]"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#1E3A2F] hover:bg-[#FAF7F1]"
              >
                বাতিল করুন
              </button>
              <button
                type="button"
                onClick={handleSendEmail}
                disabled={sendingEmail || !emailRecipients.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#007A3D] hover:bg-[#005C2E] text-white disabled:opacity-50"
              >
                {sendingEmail ? "পাঠানো হচ্ছে..." : "ইমেইল পাঠান"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
