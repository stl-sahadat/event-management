"use client";

// Module: Inactive Imams Follow-Up & Retention Console
// Purpose: Manage disengaged imams (60+ days without response), record call officer outreach,
//          enforce result codes, scheduled callbacks, and automatic clearance upon response.

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { getCsrfToken } from "../../../lib/csrf";
import { CloseIcon, RefreshIcon } from "@/components/admin/AdminIcons";

interface RedFlaggedImamItem {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  category: string;
  status: string;
  districtId: string | null;
  districtName: string | null;
  red_flag: boolean;
  total_points: number;
  last_activity_at: string;
  daysInactive: number;
  lastCallDate: string | null;
  lastCallOutcome: string | null;
  lastCallNotes: string | null;
}

interface CallLogItem {
  id: string;
  outcome: string;
  resultCode: string;
  notes: string;
  nextAction?: string | null;
  callbackDate?: string | null;
  clearedRedFlag: boolean;
  createdAt: string;
  callerAdmin?: { id: string; email: string };
}

interface RetentionSettings {
  inactivityDays: number;
  responseCriteria: "ANY" | "LINK_CLICK" | "PORTAL_VISIT" | "SUBMISSION";
}

const RESULT_CODES = [
  {
    code: "reached-will resume",
    label: "কথা হয়েছে - পুনরায় সক্রিয় হবেন",
    color: "bg-[#EBF5EF] text-[#005C2E] border-[#007A3D]/25",
  },
  {
    code: "wrong number",
    label: "ভুল নম্বর / নম্বর বন্ধ",
    color: "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]",
  },
  {
    code: "relocated",
    label: "স্থানান্তরিত / অন্য মসজিদে দায়িত্ব গ্রহণ",
    color: "bg-[#FEF3C7] text-[#92400E] border-[#B45309]/25",
  },
  {
    code: "unwell",
    label: "অসুস্থ / শারীরিক সমস্যা",
    color: "bg-[#FAF7F1] text-[#0F2920] border-[#0F2920]/20",
  },
  {
    code: "not interested",
    label: "আগ্রহী নন / সময় স্বল্পতা",
    color: "bg-[#FAF7F1] text-[#3F564C] border-[#0F2920]/15",
  },
  {
    code: "escalate",
    label: "ঊর্ধ্বতন কর্মকর্তার হস্তক্ষেপ প্রয়োজন (Escalate)",
    color: "bg-[#FEF3C7] text-[#92400E] border-[#B45309]/35",
  },
];

export default function AdminRetentionPage() {
  const [flaggedImams, setFlaggedImams] = useState<RedFlaggedImamItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [district, setDistrict] = useState("");
  const [search, setSearch] = useState("");

  // Modals
  const [selectedImam, setSelectedImam] = useState<RedFlaggedImamItem | null>(
    null,
  );
  const [showCallModal, setShowCallModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [callHistory, setCallHistory] = useState<CallLogItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Call form state
  const [callResultCode, setCallResultCode] = useState("reached-will resume");
  const [callNotes, setCallNotes] = useState("");
  const [callNextAction, setCallNextAction] = useState("");
  const [callbackDate, setCallbackDate] = useState("");
  const [clearFlagNow, setClearFlagNow] = useState(false);
  const [submittingCall, setSubmittingCall] = useState(false);

  // Settings
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settings, setSettings] = useState<RetentionSettings>({
    inactivityDays: 60,
    responseCriteria: "ANY",
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Sweep
  const [runningSweep, setRunningSweep] = useState(false);
  const [sweepMessage, setSweepMessage] = useState<string | null>(null);

  const fetchFlaggedImams = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (district) params.append("district", district);
      if (search) params.append("search", search);
      params.append("limit", "100");

      const res = await fetch(
        `/api/admin/retention/red-flags?${params.toString()}`,
      );
      if (!res.ok) {
        throw new Error(`Failed to load flagged imams (status ${res.status})`);
      }

      const json = await res.json();
      setFlaggedImams(json.data || []);
      setTotalCount(json.total || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "ডাটা লোড করতে ব্যর্থ হয়েছে");
    } finally {
      setLoading(false);
    }
  }, [district, search]);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/retention/settings");
      if (res.ok) {
        const data = await res.json();
        setSettings(data);
      }
    } catch (err: unknown) {
      console.error("Failed to fetch settings:", err);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    const init = async () => {
      if (!ignore) {
        await Promise.all([fetchFlaggedImams(), fetchSettings()]);
      }
    };
    init();
    return () => {
      ignore = true;
    };
  }, [fetchFlaggedImams, fetchSettings]);

  const handleRunSweep = async () => {
    try {
      setRunningSweep(true);
      setSweepMessage(null);
      setError(null);

      const csrfToken = await getCsrfToken();
      const res = await fetch("/api/admin/retention/sweep", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken || "",
        },
        body: JSON.stringify({}),
      });

      if (!res.ok) throw new Error("দৈনিক সুইপ ব্যর্থ হয়েছে");
      const data = await res.json();
      setSweepMessage(
        `সুইপ সম্পন্ন: ${data.flaggedCount} জন নতুন ফ্ল্যাগড, ${data.unflaggedCount} জন স্বয়ংক্রিয়ভাবে আনফ্ল্যাগড (মোট মূল্যায়ন: ${data.totalEvaluated})`,
      );
      await fetchFlaggedImams();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "সুইপ চালাতে ত্রুটি হয়েছে");
    } finally {
      setRunningSweep(false);
    }
  };

  const openCallModal = (imam: RedFlaggedImamItem) => {
    setSelectedImam(imam);
    setCallResultCode("reached-will resume");
    setCallNotes("");
    setCallNextAction("");
    setCallbackDate("");
    setClearFlagNow(false);
    setShowCallModal(true);
  };

  const handleSaveCall = async () => {
    if (!selectedImam) return;
    if (!callNotes.trim()) {
      alert("অনুগ্রহ করে কলের বিস্তারিত নোট লিখুন");
      return;
    }

    try {
      setSubmittingCall(true);
      const csrfToken = await getCsrfToken();
      const res = await fetch(
        `/api/admin/retention/${selectedImam.id}/call-logs`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-csrf-token": csrfToken || "",
          },
          body: JSON.stringify({
            resultCode: callResultCode,
            notes: callNotes,
            nextAction: callNextAction || undefined,
            callbackDate: callbackDate || undefined,
            clearedRedFlag: clearFlagNow,
          }),
        },
      );

      if (!res.ok) throw new Error("কল রেকর্ড সংরক্ষণ ব্যর্থ হয়েছে");

      setShowCallModal(false);
      await fetchFlaggedImams();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "সংরক্ষণ করতে সমস্যা হয়েছে");
    } finally {
      setSubmittingCall(false);
    }
  };

  const openHistoryModal = async (imam: RedFlaggedImamItem) => {
    setSelectedImam(imam);
    setShowHistoryModal(true);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/admin/retention/${imam.id}/call-logs`);
      if (res.ok) {
        const data = await res.json();
        setCallHistory(data || []);
      }
    } catch (err: unknown) {
      console.error("Failed to load call history:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    try {
      setSavingSettings(true);
      const csrfToken = await getCsrfToken();
      const res = await fetch("/api/admin/retention/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken || "",
        },
        body: JSON.stringify(settings),
      });

      if (!res.ok) throw new Error("সেটিংস সংরক্ষণ ব্যর্থ হয়েছে");
      setShowSettingsModal(false);
      await handleRunSweep();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "সেটিংস আপডেট ব্যর্থ");
    } finally {
      setSavingSettings(false);
    }
  };

  // Stats
  const stats = useMemo(() => {
    const totalInactive = totalCount;
    const reachedCount = flaggedImams.filter(
      (i) => i.lastCallOutcome === "reached-will resume",
    ).length;
    const unwellCount = flaggedImams.filter(
      (i) => i.lastCallOutcome === "unwell",
    ).length;
    return { totalInactive, reachedCount, unwellCount };
  }, [totalCount, flaggedImams]);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#0F2920]/12 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[#0F2920]">
              নিষ্ক্রিয় ইমাম ফলো-আপ ও রেড ফ্ল্যাগ প্যানেল
            </h1>
            <span className="text-xs font-semibold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] px-2.5 py-1 rounded-full flex items-center gap-1">
              জে-৮ দৈনিক ফলো-আপ
            </span>
          </div>
          <p className="text-sm text-[#3F564C] mt-1">
            টানা {settings.inactivityDays} দিন সাড়াহীন ইমামদের জন্য নিবেদিত
            প্রশাসনিক সেল। ফোন কলের ফলাফল রেকর্ড এবং স্থায়ী কল ইতিহাস সংরক্ষণ।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setShowSettingsModal(true)}
            className="px-3.5 py-2 text-sm font-medium text-[#0F2920] bg-white border border-[#0F2920]/15 rounded-lg hover:bg-[#FAF7F1] transition shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            সাড়ার শর্তাবলী ({settings.responseCriteria})
          </button>
          <button
            onClick={handleRunSweep}
            disabled={runningSweep}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition shadow-sm disabled:opacity-50 flex items-center gap-2 cursor-pointer"
          >
            <RefreshIcon className="w-4 h-4" />
            {runningSweep ? "সুইপ চলছে..." : "দৈনিক সুইপ এখনই চালান"}
          </button>
        </div>
      </div>

      {/* Messages */}
      {sweepMessage && (
        <div className="bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] px-4 py-3 rounded-lg text-sm flex items-center justify-between">
          <span>{sweepMessage}</span>
          <button
            onClick={() => setSweepMessage(null)}
            className="text-[#005C2E] p-1 cursor-pointer"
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
            className="text-[#991B1B] p-1 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <CloseIcon />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#FECACA] shadow-sm">
          <span className="text-xs font-medium text-[#3F564C]">
            বর্তমানে রেড-ফ্ল্যাগড ইমাম
          </span>
          <div className="text-2xl font-bold text-[#991B1B] mt-1">
            {stats.totalInactive} জন
          </div>
          <span className="text-xs text-[#991B1B]">
            টানা {settings.inactivityDays}+ দিন সাড়াহীন (আনুমানিক ৫-১০%)
          </span>
        </div>
        <div className="bg-[#EBF5EF] p-4 rounded-xl border border-[#007A3D]/25 shadow-sm">
          <span className="text-xs font-semibold text-[#005C2E] flex items-center gap-1">
            কথা হয়েছে (ফিরবেন)
          </span>
          <div className="text-2xl font-bold text-[#005C2E] mt-1">
            {stats.reachedCount} জন
          </div>
          <span className="text-xs text-[#005C2E]">
            পুনরায় সক্রিয় হওয়ার প্রতিশ্রুতি
          </span>
        </div>
        <div className="bg-[#FEF3C7] p-4 rounded-xl border border-[#B45309]/25 shadow-sm">
          <span className="text-xs font-semibold text-[#92400E] flex items-center gap-1">
            অসুস্থ / সাময়িক বিরতি
          </span>
          <div className="text-2xl font-bold text-[#92400E] mt-1">
            {stats.unwellCount} জন
          </div>
          <span className="text-xs text-[#92400E]">সহানুভূতিশীল ফলো-আপ</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <span className="text-xs font-medium text-[#3F564C]">
            স্বয়ংক্রিয় প্রত্যাহার নিয়ম
          </span>
          <div className="text-sm font-bold text-[#0F2920] mt-1">
            নতুন রেসপন্সে অটো-ক্লিয়ার
          </div>
          <span className="text-xs text-[#3F564C]">
            ইতিহাস স্থায়ীভাবে সংরক্ষিত
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <input
            type="text"
            placeholder="জেলা দিয়ে ফিল্টার করুন..."
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="px-3 py-2 text-sm border border-[#0F2920]/20 text-[#0F2920] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A3D] w-48"
          />
          <input
            type="text"
            placeholder="নাম বা মোবাইল নম্বর..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-3 py-2 text-sm border border-[#0F2920]/20 text-[#0F2920] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A3D] w-56"
          />
        </div>

        {(district || search) && (
          <button
            onClick={() => {
              setDistrict("");
              setSearch("");
            }}
            className="text-xs text-[#991B1B] hover:underline font-semibold cursor-pointer"
          >
            ফিল্টার রিসেট
          </button>
        )}
      </div>

      {/* Flagged Queue Table */}
      <div className="bg-white rounded-xl border border-[#0F2920]/12 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="inline-flex animate-spin mb-2 text-[#007A3D]">
              <RefreshIcon className="w-6 h-6" />
            </div>
            <p className="text-sm text-[#3F564C] font-medium">
              রেড-ফ্ল্যাগড তালিকা লোড হচ্ছে...
            </p>
          </div>
        ) : flaggedImams.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-semibold text-[#0F2920]">
              কোনো ইমাম বর্তমানে রেড-ফ্ল্যাগড নন!
            </p>
            <p className="text-xs text-[#3F564C] mt-1">
              সব ইমাম সক্রিয় আছেন কিংবা নির্ধারিত ফিল্টারের সাথে কোনো রেকর্ড মেলেনি।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAF7F1] border-b border-[#0F2920]/12 text-xs font-semibold text-[#3F564C]">
                  <th className="p-4">ইমাম ও ফোন নম্বর</th>
                  <th className="p-4">জেলা</th>
                  <th className="p-4 text-center">নিষ্ক্রিয়তার মেয়াদ</th>
                  <th className="p-4 text-center">সর্বশেষ সক্রিয় তারিখ</th>
                  <th className="p-4">সর্বশেষ কলের ফলাফল</th>
                  <th className="p-4 text-center">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F2920]/8">
                {flaggedImams.map((imam) => (
                  <tr key={imam.id} className="hover:bg-[#FAF7F1] transition">
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C]"></span>
                        <div className="font-semibold text-[#0F2920]">
                          {imam.name || "নামহীন ইমাম"}
                        </div>
                      </div>
                      <a
                        href={`tel:${imam.mobile}`}
                        className="text-xs font-mono text-[#005C2E] hover:underline mt-0.5 inline-block"
                      >
                        {imam.mobile}
                      </a>
                    </td>
                    <td className="p-4">
                      <span className="inline-block px-2 py-0.5 text-xs font-medium bg-[#FAF7F1] border border-[#0F2920]/12 text-[#0F2920] rounded">
                        {imam.districtName || "অনির্ধারিত"}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]">
                        {imam.daysInactive} দিন সাড়াহীন
                      </span>
                    </td>
                    <td className="p-4 text-center text-xs text-[#3F564C]">
                      {new Date(imam.last_activity_at).toLocaleDateString(
                        "bn-BD",
                      )}
                    </td>
                    <td className="p-4">
                      {imam.lastCallOutcome ? (
                        <div>
                          <span className="inline-block px-2 py-0.5 text-xs font-medium bg-[#FAF7F1] border border-[#0F2920]/12 text-[#0F2920] rounded">
                            {RESULT_CODES.find(
                              (r) => r.code === imam.lastCallOutcome,
                            )?.label || imam.lastCallOutcome}
                          </span>
                          {imam.lastCallNotes && (
                            <p className="text-xs text-[#3F564C] mt-1 line-clamp-1 italic">
                              &ldquo;{imam.lastCallNotes}&rdquo;
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-[#3F564C]">
                          এখনও কোনো কল করা হয়নি
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => openCallModal(imam)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition shadow-xs flex items-center gap-1 cursor-pointer"
                        >
                          কল লগ
                        </button>
                        <button
                          onClick={() => openHistoryModal(imam)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#0F2920] bg-white border border-[#0F2920]/15 rounded-lg hover:bg-[#FAF7F1] transition shadow-xs cursor-pointer"
                        >
                          ইতিহাস
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Call Logging Modal */}
      {showCallModal && selectedImam && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#0F2920]/15 space-y-4">
            <div className="flex items-center justify-between border-b border-[#0F2920]/10 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#0F2920]">
                  আউটরিচ কল লগ করুন
                </h3>
                <p className="text-xs text-[#3F564C] font-semibold">
                  {selectedImam.name} ({selectedImam.mobile})
                </p>
              </div>
              <button
                onClick={() => setShowCallModal(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="space-y-3.5 text-sm">
              {/* Result code */}
              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  ফলাফল কোড (Result Code) *
                </label>
                <select
                  value={callResultCode}
                  onChange={(e) => setCallResultCode(e.target.value)}
                  className="w-full px-3 py-2 border border-[#0F2920]/20 text-[#0F2920] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A3D] text-sm"
                >
                  {RESULT_CODES.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  কলের বিস্তারিত নোট *
                </label>
                <textarea
                  rows={3}
                  placeholder="ইমাম সাহেবের সাথে কী কথা হলো, নিষ্ক্রিয়তার কারণ ইত্যাদি লিখুন..."
                  value={callNotes}
                  onChange={(e) => setCallNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
                />
              </div>

              {/* Next Action */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  পরবর্তী পদক্ষেপ (Next Action)
                </label>
                <input
                  type="text"
                  placeholder="যেমন: আগামী বৃহস্পতিবার দ্বিতীয়বার ফোন করা"
                  value={callNextAction}
                  onChange={(e) => setCallNextAction(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
                />
              </div>

              {/* Callback Date */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  কলব্যাক / ফলো-আপের তারিখ
                </label>
                <input
                  type="date"
                  value={callbackDate}
                  onChange={(e) => setCallbackDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
                />
              </div>

              {/* Manual Clear Option */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clearFlagNow}
                    onChange={(e) => setClearFlagNow(e.target.checked)}
                    className="rounded text-rose-600 focus:ring-rose-500"
                  />
                  <span>
                    কথোপকথনের ভিত্তিতে রেড ফ্ল্যাগ এখনই প্রত্যাহার করুন (Clear Red
                    Flag)
                  </span>
                </label>
                <p className="text-[11px] text-slate-500 ml-5 mt-0.5">
                  (উল্লেখ্য: ইমাম নিজে যেকোনো রেসপন্স দিলেও ফ্ল্যাগ স্বয়ংক্রিয়ভাবে
                  প্রত্যাহার হবে)
                </p>
              </div>
            </div>

            <div className="pt-3 border-t flex justify-end gap-2">
              <button
                onClick={() => setShowCallModal(false)}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                বাতিল
              </button>
              <button
                onClick={handleSaveCall}
                disabled={submittingCall}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition disabled:opacity-50"
              >
                {submittingCall ? "সংরক্ষণ হচ্ছে..." : "কল লগ সংরক্ষণ করুন"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Call History Modal */}
      {showHistoryModal && selectedImam && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-[#0F2920]/15 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#0F2920]/10 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#0F2920]">
                  আউটরিচ কল ইতিহাস
                </h3>
                <p className="text-xs text-[#3F564C] font-semibold">
                  {selectedImam.name} ({selectedImam.mobile})
                </p>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon />
              </button>
            </div>

            {historyLoading ? (
              <div className="p-8 text-center text-[#3F564C] text-sm">
                ইতিহাস লোড হচ্ছে...
              </div>
            ) : callHistory.length === 0 ? (
              <div className="p-8 text-center text-[#3F564C] text-sm">
                কোনো পূর্ববর্তী কলের রেকর্ড নেই।
              </div>
            ) : (
              <div className="space-y-3">
                {callHistory.map((call) => (
                  <div
                    key={call.id}
                    className="p-3.5 bg-[#FAF7F1] border border-[#0F2920]/12 rounded-xl space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0F2920]">
                        {RESULT_CODES.find((r) => r.code === call.resultCode)
                          ?.label || call.resultCode}
                      </span>
                      <span className="text-[#3F564C] font-mono">
                        {new Date(call.createdAt).toLocaleString("bn-BD")}
                      </span>
                    </div>
                    <p className="text-[#264A3D]">{call.notes}</p>
                    {call.nextAction && (
                      <div className="text-[#3F564C] font-medium">
                        পরবর্তী পদক্ষেপ:{" "}
                        <span className="text-[#0F2920]">
                          {call.nextAction}
                        </span>
                      </div>
                    )}
                    {call.callbackDate && (
                      <div className="text-[#3F564C]">
                        ফলো-আপ তারিখ:{" "}
                        <span className="text-[#0F2920]">
                          {new Date(call.callbackDate).toLocaleDateString(
                            "bn-BD",
                          )}
                        </span>
                      </div>
                    )}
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

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#0F2920]/15 space-y-4">
            <div className="flex items-center justify-between border-b border-[#0F2920]/10 pb-3">
              <h3 className="text-lg font-bold text-[#0F2920]">
                নিষ্ক্রিয়তা ও সাড়ার শর্ত নির্ধারণ
              </h3>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  টানা কত দিন সাড়াহীন থাকলে রেড ফ্ল্যাগ হবে? (দিন)
                </label>
                <input
                  type="number"
                  min={10}
                  max={180}
                  value={settings.inactivityDays}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      inactivityDays: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  সাড়ার সংজ্ঞা / মাপকাঠি (Definition of Response)
                </label>
                <select
                  value={settings.responseCriteria}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      responseCriteria: e.target
                        .value as RetentionSettings["responseCriteria"],
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
                >
                  <option value="ANY">
                    যেকোনো সক্রিয়তা (ANY: লিংক ক্লিক, পোর্টাল ভিজিট, সাবমিশন)
                  </option>
                  <option value="LINK_CLICK">
                    ম্যাজিক লিংক ক্লিক (LINK_CLICK)
                  </option>
                  <option value="PORTAL_VISIT">
                    পোর্টাল লগইন / ভিজিট (PORTAL_VISIT)
                  </option>
                  <option value="SUBMISSION">
                    ফিল্ড রিপোর্ট সাবমিশন (SUBMISSION)
                  </option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  নির্বাচিত শর্তের বাইরে অন্য কোনো কর্মকাণ্ড হলে তা রেসপন্স হিসেবে গণ্য
                  হবে না।
                </p>
              </div>
            </div>

            <div className="pt-3 border-t flex justify-end gap-2">
              <button
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                বাতিল
              </button>
              <button
                onClick={handleSaveSettings}
                disabled={savingSettings}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition disabled:opacity-50"
              >
                {savingSettings ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
