// Module: Admin Session Attendance Roster Page
// Purpose: Detailed view of Present and Absent participants, join counts (repeated click tracking), duration, and Zoom report cross-check
// Key Features: Instant search/filter, Zoom CSV/JSON import, status badges, and duration validation

"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { CheckIcon, CloseIcon } from "@/components/admin/AdminIcons";
import { getCsrfToken } from "@/lib/csrf";

interface SessionRosterItem {
  profileId: string;
  name: string;
  mobile: string;
  category?: string;
  district?: string;
  status: "PRESENT" | "ABSENT";
  attendedAt?: string;
  joinCount: number;
  firstJoinedAt?: string;
  lastJoinedAt?: string;
  durationMinutes: number;
  source: string;
  meetsMinimumDuration: boolean;
  notes?: string;
}

interface SessionAttendanceSummary {
  sessionId: string;
  title: string;
  sessionCategory: string;
  platform: string;
  meetingUrl: string;
  startTime: string;
  endTime: string;
  duration: string;
  status: string;
  minimumDurationMinutes: number;
  reconciledAt?: string;
  totalInvited: number;
  presentCount: number;
  absentCount: number;
  attendanceRate: number;
  roster: SessionRosterItem[];
}

export default function SessionAttendancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const sessionId = resolvedParams.id;

  const [summary, setSummary] = useState<SessionAttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "PRESENT" | "ABSENT"
  >("ALL");

  // Zoom Import Modal State
  const [isZoomModalOpen, setIsZoomModalOpen] = useState(false);
  const [zoomJsonText, setZoomJsonText] = useState("");
  const [importing, setImporting] = useState(false);

  const fetchAttendance = async () => {
    try {
      setError(null);
      const res = await fetch(`/api/admin/sessions/${sessionId}/attendance`);
      if (!res.ok) {
        throw new Error("উপস্থিতির তালিকা লোড করা সম্ভব হয়নি");
      }
      const data = (await res.json()) as SessionAttendanceSummary;
      setSummary(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/admin/sessions/${sessionId}/attendance`);
        if (res.ok && !ignore) {
          const data = (await res.json()) as SessionAttendanceSummary;
          setSummary(data);
        }
      } catch (err: unknown) {
        if (!ignore) {
          const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
          setError(msg);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [sessionId]);

  const handleReconcile = async () => {
    try {
      setLoading(true);
      const csrf = getCsrfToken();
      const res = await fetch(`/api/admin/sessions/${sessionId}/reconcile`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
      });
      if (!res.ok) {
        throw new Error("উপস্থিতি রিকনসাইল ব্যর্থ হয়েছে");
      }
      setSuccessMsg("উপস্থিতি সফলভাবে রিকনসাইল করা হয়েছে!");
      fetchAttendance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
      setError(msg);
      setLoading(false);
    }
  };

  const handleImportZoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setImporting(true);
      setError(null);

      let records: unknown[] = [];
      try {
        const parsed = JSON.parse(zoomJsonText);
        if (!Array.isArray(parsed)) {
          throw new Error("JSON ফরম্যাটে একটি অ্যারে (Array) প্রদান করুন");
        }
        records = parsed;
      } catch {
        throw new Error("অবৈধ JSON ফরম্যাট। অনুগ্রহ করে সঠিক JSON তালিকা দিন।");
      }

      const csrf = getCsrfToken();
      const res = await fetch(`/api/admin/sessions/${sessionId}/import-zoom`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify({ records }),
      });

      if (!res.ok) {
        throw new Error("জুম রিপোর্ট ইম্পোর্ট ব্যর্থ হয়েছে");
      }

      const data = await res.json();
      setSuccessMsg(
        `জুম রিপোর্ট ইম্পোর্ট সম্পন্ন: ${data.matchedCount} জন মিলেছে, ${data.unmatchedCount} জন অমিল`,
      );
      setIsZoomModalOpen(false);
      setZoomJsonText("");
      fetchAttendance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
      setError(msg);
    } finally {
      setImporting(false);
    }
  };

  const filteredRoster = summary?.roster.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.mobile.includes(searchQuery);

    const matchesStatus =
      statusFilter === "ALL" ? true : item.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Navigation & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#0F2920]/12 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#3F564C] mb-1">
            <Link href="/admin/sessions" className="hover:text-[#007A3D]">
              অনলাইন সেশন তালিকা
            </Link>
            <span>/</span>
            <span>উপস্থিতি বিবরণী</span>
          </div>
          <h1 className="text-2xl font-bold text-[#0F2920] tracking-tight flex items-center gap-3">
            {summary?.title || "অনলাইন সেশন উপস্থিতি"}
          </h1>
          <div className="flex items-center gap-3 mt-2 text-xs text-[#3F564C]">
            <span className="bg-[#FAF7F1] border border-[#0F2920]/15 px-2.5 py-1 rounded-md font-semibold text-[#0F2920]">
              {summary?.platform === "ZOOM" ? "Zoom" : "Google Meet"}
            </span>
            <span>সময়কাল: {summary?.duration}</span>
            {summary?.minimumDurationMinutes &&
            summary.minimumDurationMinutes > 0 ? (
              <span className="text-[#005C2E] font-semibold">
                ন্যূনতম উপস্থিতি: {summary.minimumDurationMinutes} মিনিট
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsZoomModalOpen(true)}
            className="bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            জুম রিপোর্ট ক্রস-চেক
          </button>
          <button
            onClick={handleReconcile}
            className="bg-[#007A3D] hover:bg-[#005C2E] text-white px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            উপস্থিতি রিকনসাইল
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] px-4 py-3 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium">
            <CheckIcon /> {successMsg}
          </div>
          <button
            onClick={() => setSuccessMsg(null)}
            className="text-[#005C2E] hover:text-[#0F2920] p-1 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <CloseIcon />
          </button>
        </div>
      )}

      {error && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-4 py-3 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium">
            {error}
          </div>
          <button
            onClick={() => setError(null)}
            className="text-[#991B1B] hover:text-[#7F1D1D] p-1 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <CloseIcon />
          </button>
        </div>
      )}

      {/* Metric Cards */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-[#0F2920]/12 shadow-sm">
            <span className="text-xs text-[#3F564C] font-medium block mb-1">
              মোট আমন্ত্রিত
            </span>
            <span className="text-3xl font-extrabold text-[#0F2920]">
              {summary.totalInvited}
            </span>
          </div>
          <div className="bg-[#EBF5EF] p-5 rounded-2xl border border-[#007A3D]/25 shadow-sm">
            <span className="text-xs text-[#005C2E] font-semibold block mb-1">
              উপস্থিত (Present)
            </span>
            <span className="text-3xl font-extrabold text-[#005C2E]">
              {summary.presentCount}
            </span>
          </div>
          <div className="bg-[#FEF2F2] p-5 rounded-2xl border border-[#FECACA] shadow-sm">
            <span className="text-xs text-[#991B1B] font-semibold block mb-1">
              অনুপস্থিত (Absent)
            </span>
            <span className="text-3xl font-extrabold text-[#991B1B]">
              {summary.absentCount}
            </span>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-[#0F2920]/12 shadow-sm">
            <span className="text-xs text-[#3F564C] font-medium block mb-1">
              উপস্থিতির হার
            </span>
            <span className="text-3xl font-extrabold text-[#007A3D]">
              {summary.attendanceRate}%
            </span>
          </div>
        </div>
      )}

      {/* Search and Filters */}
      <div className="bg-white p-4 rounded-2xl border border-[#0F2920]/12 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="w-full md:w-96 relative">
          <input
            type="text"
            placeholder="নাম বা মোবাইল নম্বর দিয়ে খুঁজুন..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-4 py-2 text-sm rounded-xl border border-[#0F2920]/20 text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          {(["ALL", "PRESENT", "ABSENT"] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === st
                  ? "bg-[#007A3D] text-white shadow-sm"
                  : "bg-[#FAF7F1] text-[#3F564C] border border-[#0F2920]/12 hover:bg-[#EBF5EF]"
              }`}
            >
              {st === "ALL" ? "সকল" : st === "PRESENT" ? "উপস্থিত" : "অনুপস্থিত"}
            </button>
          ))}
        </div>
      </div>

      {/* Roster Table */}
      {loading ? (
        <div className="text-center py-16">
          <div className="w-10 h-10 border-4 border-[#007A3D] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-[#3F564C] text-sm">উপস্থিতির খাতা তৈরি হচ্ছে...</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#0F2920]/12 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-[#FAF7F1] text-[#3F564C] font-semibold border-b border-[#0F2920]/12 text-xs">
                  <th className="py-3 px-4">প্রশিক্ষণার্থীর নাম</th>
                  <th className="py-3 px-4">মোবাইল নম্বর</th>
                  <th className="py-3 px-4">ক্যাটাগরি</th>
                  <th className="py-3 px-4">স্ট্যাটাস</th>
                  <th className="py-3 px-4 text-center">যোগদান সংখ্যা</th>
                  <th className="py-3 px-4">সময়কাল</th>
                  <th className="py-3 px-4">উৎস</th>
                  <th className="py-3 px-4">মন্তব্য</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F2920]/8">
                {!filteredRoster || filteredRoster.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-8 text-center text-[#3F564C] text-sm"
                    >
                      কোনো রেকর্ড পাওয়া যায়নি
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((item) => (
                    <tr
                      key={item.profileId}
                      className="hover:bg-[#FAF7F1] transition-colors"
                    >
                      <td className="py-3.5 px-4 font-bold text-[#0F2920]">
                        {item.name}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#3F564C] text-xs">
                        {item.mobile}
                      </td>
                      <td className="py-3.5 px-4 text-[#3F564C] text-xs">
                        {item.category || "প্রশিক্ষণার্থী"}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-bold ${
                            item.status === "PRESENT"
                              ? "bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25"
                              : "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]"
                          }`}
                        >
                          {item.status === "PRESENT" ? "উপস্থিত" : "অনুপস্থিত"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center font-bold text-[#0F2920]">
                        {item.joinCount > 0 ? (
                          <span
                            className={
                              item.joinCount > 1
                                ? "text-[#005C2E] bg-[#EBF5EF] px-2 py-0.5 rounded-md"
                                : ""
                            }
                          >
                            {item.joinCount} বার
                          </span>
                        ) : (
                          <span className="text-[#3F564C]">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-[#0F2920]">
                        {item.durationMinutes > 0
                          ? `${item.durationMinutes} মিনিট`
                          : item.status === "PRESENT"
                            ? "ট্র্যাকড লিংক"
                            : "-"}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#3F564C] font-mono">
                        {item.source}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {item.notes ? (
                          <span className="text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded border border-[#B45309]/25 block">
                            {item.notes}
                          </span>
                        ) : item.meetsMinimumDuration ? (
                          <span className="text-[#005C2E]">সন্তোষজনক</span>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Zoom Import Modal */}
      {isZoomModalOpen && (
        <div className="fixed inset-0 bg-[#0F2920]/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-[#0F2920]/15">
            <div className="flex items-center justify-between pb-4 border-b border-[#0F2920]/12 mb-4">
              <h2 className="text-lg font-bold text-[#0F2920] flex items-center gap-2">
                জুম উপস্থিতি রিপোর্ট ইম্পোর্ট (Cross-Check)
              </h2>
              <button
                onClick={() => setIsZoomModalOpen(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#3F564C] mb-4">
              জুম ওয়েব ড্যাশবোর্ড থেকে এক্সপোর্ট করা উপস্থিতি JSON তালিকা এখানে পেস্ট
              করুন। সিস্টেম স্বয়ংক্রিয়ভাবে মোবাইল, ইমেইল বা নামের মাধ্যমে
              প্রশিক্ষণার্থীদের মিলিয়ে উপস্থিতি ও সময়কাল যাচাই করবে।
            </p>

            <form onSubmit={handleImportZoom} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0F2920] mb-1">
                  Zoom JSON ডেটা
                </label>
                <textarea
                  rows={8}
                  required
                  placeholder={`[\n  { "user_name": "আব্দুল্লাহ", "mobile": "01711000000", "duration_minutes": 45 },\n  { "user_email": "imam@example.com", "duration_minutes": 60 }\n]`}
                  value={zoomJsonText}
                  onChange={(e) => setZoomJsonText(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-[#0F2920]/20 text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#0F2920]/12">
                <button
                  type="button"
                  onClick={() => setIsZoomModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-[#3F564C] font-semibold text-xs hover:bg-[#FAF7F1] cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  className="bg-[#007A3D] hover:bg-[#005C2E] text-white px-5 py-2 rounded-xl font-bold text-xs shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {importing ? "ইম্পোর্ট হচ্ছে..." : "ইম্পোর্ট ও ভ্যালিডেট করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
