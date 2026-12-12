"use client";

// Module: Admin Trainee Backfill Tool
// Purpose: Administrative interface for bulk importing historical/external trainees (CSV or JSON)
// Key Features: Upserts profiles, marks participation as completed, issues digital certificates, and triggers single-dispatch onboarding Magic Links

import React, { useState, useEffect, useMemo } from "react";
import { getCsrfToken } from "@/lib/csrf";
import { RefreshIcon } from "@/components/admin/AdminIcons";

interface EventItem {
  id: string;
  title: string;
  state: string;
}

interface ParsedTrainee {
  mobile: string;
  name?: string;
  eventId?: string;
  email?: string;
  grade?: string;
  isValid: boolean;
  validationError?: string;
}

interface BackfillResult {
  total: number;
  imported: number;
  certificatesIssued: number;
  onboardingDispatched: number;
  skippedDuplicates: number;
  errors: Array<{ row: number; mobile: string; error: string }>;
}

export default function AdminBackfillPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [inputType, setInputType] = useState<"csv" | "json">("csv");
  const [rawText, setRawText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<BackfillResult | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Fetch events for dropdown
  useEffect(() => {
    fetch("/api/events")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setEvents(data);
          if (data.length > 0 && !selectedEventId) {
            setSelectedEventId(data[0].id);
          }
        }
      })
      .catch(() => {});
  }, [selectedEventId]);

  // Parse CSV or JSON on rawText changes
  const parsedRows = useMemo<ParsedTrainee[]>(() => {
    if (!rawText.trim()) {
      return [];
    }

    if (inputType === "json") {
      try {
        const parsed = JSON.parse(rawText);
        const list = Array.isArray(parsed)
          ? (parsed as Record<string, unknown>[])
          : ((parsed as Record<string, unknown>).trainees as Record<
              string,
              unknown
            >[]) || [];
        return list.map((item: Record<string, unknown>) => {
          const mobile = String(item.mobile || "").trim();
          const isValid = Boolean(mobile && mobile.length >= 10);
          return {
            mobile,
            name: typeof item.name === "string" ? item.name : undefined,
            eventId:
              typeof item.eventId === "string" ? item.eventId : selectedEventId,
            email: typeof item.email === "string" ? item.email : undefined,
            grade: typeof item.grade === "string" ? item.grade : undefined,
            isValid,
            validationError: isValid ? undefined : "অবৈধ মোবাইল নম্বর",
          };
        });
      } catch {
        return [];
      }
    } else {
      // CSV parsing
      const lines = rawText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) {
        return [];
      }

      // Check for header line
      const firstLine = lines[0].toLowerCase();
      const hasHeader =
        firstLine.includes("mobile") ||
        firstLine.includes("phone") ||
        firstLine.includes("নাম");
      const dataLines = hasHeader ? lines.slice(1) : lines;

      return dataLines.map((line) => {
        const cols = line
          .split(",")
          .map((c) => c.trim().replace(/^["']|["']$/g, ""));
        const mobile = cols[0] || "";
        const name = cols[1] || "";
        const eventId = cols[2] || selectedEventId;
        const email = cols[3] || "";
        const grade = cols[4] || "উত্তীর্ণ (A+)";

        const isValid = Boolean(
          mobile && mobile.replace(/\D/g, "").length >= 10,
        );
        return {
          mobile,
          name,
          eventId,
          email,
          grade,
          isValid,
          validationError: isValid ? undefined : "অবৈধ মোবাইল নম্বর",
        };
      });
    }
  }, [rawText, inputType, selectedEventId]);

  const loadSampleData = () => {
    if (inputType === "csv") {
      setRawText(
        `mobile,name,eventId,email,grade\n+8801711000101,মাওলানা আব্দুল্লাহ আল ক্বাফী,${selectedEventId},qafi@example.com,উত্তীর্ণ (A+)\n+8801811000102,মুফতি মাহমুদুল হাসান,${selectedEventId},hasan@example.com,উত্তীর্ণ (A)\n+8801911000103,মাওলানা মোস্তাফিজুর রহমান,${selectedEventId},mostafiz@example.com,উত্তীর্ণ (A+)`,
      );
    } else {
      setRawText(
        JSON.stringify(
          [
            {
              mobile: "+8801711000101",
              name: "মাওলানা আব্দুল্লাহ আল ক্বাফী",
              eventId: selectedEventId,
              email: "qafi@example.com",
              grade: "উত্তীর্ণ (A+)",
            },
            {
              mobile: "+8801811000102",
              name: "মুফতি মাহমুদুল হাসান",
              eventId: selectedEventId,
              email: "hasan@example.com",
              grade: "উত্তীর্ণ (A)",
            },
            {
              mobile: "+8801911000103",
              name: "মাওলানা মোস্তাফিজুর রহমান",
              eventId: selectedEventId,
              email: "mostafiz@example.com",
              grade: "উত্তীর্ণ (A+)",
            },
          ],
          null,
          2,
        ),
      );
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setRawText(content || "");
    };
    reader.readAsText(file);
  };

  const handleStartBackfill = async () => {
    if (parsedRows.length === 0) return;
    setIsSubmitting(true);
    setApiError(null);
    setResult(null);

    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      setApiError("কোনো বৈধ ট্রেইনি তথ্য পাওয়া যায়নি। মোবাইল নম্বর যাচাই করুন।");
      setIsSubmitting(false);
      return;
    }

    try {
      const csrfToken = getCsrfToken();
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("token") || localStorage.getItem("admin_token")
          : null;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      if (csrfToken) {
        headers["x-csrf-token"] = csrfToken;
      }

      const res = await fetch("/api/check-in/backfill", {
        method: "POST",
        headers,
        body: JSON.stringify({
          eventId: selectedEventId,
          trainees: validRows.map((r) => ({
            mobile: r.mobile,
            name: r.name,
            eventId: r.eventId || selectedEventId,
            email: r.email,
            grade: r.grade,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "ব্যাকফিল সম্পাদন করতে ত্রুটি দেখা দিয়েছে");
      }

      setResult(data);
    } catch (err: unknown) {
      setApiError(
        err instanceof Error ? err.message : "ব্যাকফিল সম্পন্ন করতে ব্যর্থ",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <span>প্রশিক্ষণার্থী ব্যাকফিল ও অনবোর্ডিং টুল (Trainee Backfill)</span>
            </h1>
            <p className="text-gray-600 text-sm mt-1">
              পূর্বে প্রশিক্ষণপ্রাপ্ত আলেম ও ট্রেইনিদের তালিকা (CSV/JSON) এক ক্লিকে
              পোর্টালে সংযুক্ত করুন, সনদ ইস্যু করুন এবং এককালীন অনবোর্ডিং ম্যাজিক লিংক
              পাঠান।
            </p>
          </div>
          <button
            type="button"
            onClick={loadSampleData}
            className="px-4 py-2 border border-emerald-600 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl font-semibold text-xs transition"
          >
            নমুনা ডেটা লোড করুন
          </button>
        </div>
      </div>

      {/* Target Event & Input Configuration */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-4">
          <h2 className="font-bold text-gray-900 text-base">
            ১. প্রশিক্ষণ ইভেন্ট নির্বাচন
          </h2>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              ডিফল্ট কোর্স / ইভেন্ট
            </label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full border border-gray-300 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.state})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-gray-500 mt-1">
              প্রতি সারিতে ইভেন্ট আইডি উল্লেখ না থাকলে এই ডিফল্ট ইভেন্টটি ব্যবহৃত হবে।
            </p>
          </div>

          <div className="pt-3 border-t">
            <h2 className="font-bold text-gray-900 text-base mb-2">
              ২. ডেটা ফরম্যাট
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setInputType("csv")}
                className={`flex-1 py-2 text-xs font-bold rounded-xl border transition cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                  inputType === "csv"
                    ? "bg-primary text-white border-primary"
                    : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                }`}
              >
                CSV ফরম্যাট
              </button>
              <button
                type="button"
                onClick={() => setInputType("json")}
                className={`flex-1 py-2 text-xs font-bold rounded-xl border transition cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                  inputType === "json"
                    ? "bg-primary text-white border-primary"
                    : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                }`}
              >
                JSON ফরম্যাট
              </button>
            </div>
          </div>

          <div className="pt-3 border-t">
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              ফাইল আপলোড (.csv / .json)
            </label>
            <input
              type="file"
              accept=".csv,.txt,.json"
              onChange={handleFileUpload}
              className="w-full text-xs text-gray-500 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
            />
          </div>
        </div>

        {/* Text Input Area */}
        <div className="md:col-span-2 bg-white border border-gray-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-2">
              <h2 className="font-bold text-gray-900 text-base">
                ৩. ট্রেইনি তালিকা পেস্ট করুন
              </h2>
              <span className="text-xs text-gray-500">
                {inputType === "csv"
                  ? "কলাম: mobile, name, eventId, email, grade"
                  : "JSON অ্যারে"}
              </span>
            </div>
            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                inputType === "csv"
                  ? `mobile,name,eventId,email,grade\n+88017XXXXXXXX,মাওলানা মুহাম্মদ,${selectedEventId},user@example.com,উত্তীর্ণ (A+)`
                  : `[\n  {\n    "mobile": "+88017XXXXXXXX",\n    "name": "মাওলানা মুহাম্মদ",\n    "grade": "উত্তীর্ণ (A+)"\n  }\n]`
              }
              className="w-full border border-gray-300 rounded-xl p-3 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          <div className="flex justify-between items-center mt-4 pt-3 border-t">
            <div className="text-xs text-gray-600">
              সনাক্তকৃত ট্রেইনি: <strong>{parsedRows.length}</strong> জন{" "}
              {parsedRows.length > 0 && (
                <span className="text-emerald-700 font-semibold">
                  ({parsedRows.filter((r) => r.isValid).length} বৈধ)
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={
                isSubmitting || parsedRows.filter((r) => r.isValid).length === 0
              }
              onClick={handleStartBackfill}
              className="px-6 py-2.5 bg-primary hover:bg-primary-dark disabled:bg-gray-300 text-white font-bold text-sm rounded-xl transition shadow-xs flex items-center gap-2 cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              {isSubmitting ? (
                <>
                  <RefreshIcon className="w-4 h-4 animate-spin inline-block" />
                  <span>আমদানি চলছে...</span>
                </>
              ) : (
                <>
                  <span>আমদানি ও অনবোর্ডিং শুরু করুন</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Errors or API alerts */}
      {apiError && (
        <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl text-sm font-semibold">
          ত্রুটি: {apiError}
        </div>
      )}

      {/* Execution Results Summary */}
      {result && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-4">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <span>ব্যাকফিল ও অনবোর্ডিং ফলাফল সম্পন্ন</span>
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <div className="bg-[#FAF7F1] border border-[#0F2920]/12 p-3 rounded-xl">
              <span className="text-xs text-[#3F564C] block">মোট তালিকা</span>
              <span className="text-xl font-bold text-[#0F2920]">
                {result.total}
              </span>
            </div>
            <div className="bg-[#EBF5EF] border border-[#007A3D]/25 p-3 rounded-xl">
              <span className="text-xs text-[#005C2E] block">সফল অন্তর্ভুক্তি</span>
              <span className="text-xl font-bold text-[#005C2E]">
                {result.imported}
              </span>
            </div>
            <div className="bg-[#FAF7F1] border border-[#0F2920]/15 p-3 rounded-xl">
              <span className="text-xs text-[#264A3D] block">সনদ ইস্যু</span>
              <span className="text-xl font-bold text-[#0F2920]">
                {result.certificatesIssued}
              </span>
            </div>
            <div className="bg-[#EBF5EF] border border-[#007A3D]/25 p-3 rounded-xl">
              <span className="text-xs text-[#005C2E] block">
                অনবোর্ডিং লিংক প্রেরিত
              </span>
              <span className="text-xl font-bold text-[#005C2E]">
                {result.onboardingDispatched}
              </span>
            </div>
            <div className="bg-[#FEF3C7] border border-[#B45309]/25 p-3 rounded-xl">
              <span className="text-xs text-[#92400E] block">
                ডুপ্লিকেট স্কিপ (আইডেমপোটেন্ট)
              </span>
              <span className="text-xl font-bold text-[#92400E]">
                {result.skippedDuplicates}
              </span>
            </div>
          </div>

          {result.errors && result.errors.length > 0 && (
            <div className="mt-4 pt-3 border-t">
              <h3 className="text-xs font-bold text-red-700 mb-2">
                ত্রুটিযুক্ত রেকর্ডসমূহ ({result.errors.length} টি):
              </h3>
              <ul className="text-xs text-red-600 space-y-1 max-h-36 overflow-y-auto font-mono bg-red-50 p-3 rounded-xl">
                {result.errors.map((err, idx) => (
                  <li key={idx}>
                    সারি {err.row}: {err.mobile} - {err.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Live Preview Table */}
      {parsedRows.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs">
          <h2 className="font-bold text-gray-900 text-base mb-3">
            ডেটা প্রিভিউ ({parsedRows.length} টি রেকর্ড)
          </h2>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="min-w-full text-xs text-left">
              <thead className="bg-gray-50 border-b text-gray-600 font-semibold sticky top-0">
                <tr>
                  <th className="p-2.5">সারি</th>
                  <th className="p-2.5">মোবাইল নম্বর</th>
                  <th className="p-2.5">নাম</th>
                  <th className="p-2.5">ইভেন্ট আইডি</th>
                  <th className="p-2.5">গ্রেড</th>
                  <th className="p-2.5">স্ট্যাটাস</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {parsedRows.map((r, i) => (
                  <tr
                    key={i}
                    className={
                      r.isValid ? "hover:bg-gray-50/50" : "bg-red-50/50"
                    }
                  >
                    <td className="p-2.5 font-mono text-gray-500">{i + 1}</td>
                    <td className="p-2.5 font-mono font-semibold text-gray-900">
                      {r.mobile}
                    </td>
                    <td className="p-2.5 text-gray-800">
                      {r.name || "সম্মানিত ট্রেইনি"}
                    </td>
                    <td className="p-2.5 font-mono text-gray-600">
                      {r.eventId || selectedEventId}
                    </td>
                    <td className="p-2.5 text-gray-600">
                      {r.grade || "উত্তীর্ণ (A+)"}
                    </td>
                    <td className="p-2.5">
                      {r.isValid ? (
                        <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-bold">
                          প্রস্তুত
                        </span>
                      ) : (
                        <span className="text-red-700 bg-red-100 px-2 py-0.5 rounded font-bold">
                          {r.validationError}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
