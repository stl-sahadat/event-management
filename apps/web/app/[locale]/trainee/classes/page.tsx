"use client";

// Module: Trainee Online Classes Page
// Purpose: Live interactive class sessions, recorded video archive, and attendance history log
// Key Features: Live join links, attendance metrics, video player shortcuts, 48px touch targets

import React, { useState, useEffect } from "react";
import { traineeFetch } from "../../../../lib/trainee-auth";
import { toBengaliDigits } from "@/lib/date-utils";

interface UpcomingClass {
  id: string;
  title: string;
  trainingTitle: string;
  batchName: string;
  scheduleStart: string;
  scheduleEnd: string;
  type: string;
  venue: string;
  joinUrl: string | null;
  trainerName: string;
  status: string;
  duration: string;
}

interface RecordedClass {
  id: string;
  title: string;
  trainingTitle: string;
  recordedAt: string;
  duration: string;
  videoUrl: string;
  trainerName: string;
  description: string;
}

interface AttendanceLog {
  id: string;
  classTitle: string;
  date: string;
  type: string;
  status: "PRESENT" | "ABSENT";
}

interface ClassesData {
  upcomingClasses: UpcomingClass[];
  recordedClasses: RecordedClass[];
  attendance: {
    totalClasses: number;
    attendedCount: number;
    attendanceRate: number;
    logs: AttendanceLog[];
  };
}

const initialClassesData: ClassesData = {
  upcomingClasses: [],
  recordedClasses: [],
  attendance: {
    totalClasses: 0,
    attendedCount: 0,
    attendanceRate: 0,
    logs: [],
  },
};

export default function TraineeClassesPage() {
  const [data, setData] = useState<ClassesData>(initialClassesData);
  const [activeTab, setActiveTab] = useState<
    "UPCOMING" | "RECORDED" | "ATTENDANCE"
  >("UPCOMING");

  useEffect(() => {
    traineeFetch("/api/trainee/classes", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((live) => {
        if (!live) return;
        setData({
          upcomingClasses: Array.isArray(live.upcomingClasses)
            ? live.upcomingClasses
            : Array.isArray(live.upcoming)
              ? live.upcoming
              : [],
          recordedClasses: Array.isArray(live.recordedClasses)
            ? live.recordedClasses
            : Array.isArray(live.recorded)
              ? live.recorded
              : [],
          attendance: {
            totalClasses: live.attendance?.totalClasses ?? 0,
            attendedCount: live.attendance?.attendedCount ?? 0,
            attendanceRate:
              live.attendance?.attendanceRate ?? live.attendanceRate ?? 0,
            logs: Array.isArray(live.attendance?.logs)
              ? live.attendance.logs
              : [],
          },
        });
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          অনলাইন ও সরাসরি ক্লাসসমূহ
        </h1>
        <p className="text-sm text-gray-600">
          লাইভ সেশনে যোগদান, অতীতের রেকর্ডিং ও উপস্থিতির খতিয়ান
        </p>
      </div>

      {/* Navigation Tabs (Non-wrapping Horizontal Segmented Rail on Mobile & Desktop) */}
      <div
        role="tablist"
        aria-label="ক্লাস ও উপস্থিতি"
        className="flex items-center gap-1.5 bg-[#F4F8F6] p-1.5 rounded-2xl border border-slate-200/55 shadow-[0_0_20px_rgba(0,122,61,0.05)] overflow-x-auto flex-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden touch-pan-x"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "UPCOMING"}
          onClick={() => setActiveTab("UPCOMING")}
          className={`shrink-0 flex-1 whitespace-nowrap px-2.5 sm:px-4 py-2.5 text-[11.5px] sm:text-sm font-bold rounded-xl transition-colors min-h-[42px] flex items-center justify-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008E48] [-webkit-tap-highlight-color:transparent] ${
            activeTab === "UPCOMING"
              ? "bg-gradient-to-r from-[#008E48] to-[#006648] text-white shadow-[0_4px_14px_rgba(0,122,61,0.22)]"
              : "text-[#0F2920]/80 hover:bg-white hover:text-[#006648]"
          }`}
        >
          <span>
            আসন্ন ও লাইভ ({toBengaliDigits(data.upcomingClasses.length)})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "RECORDED"}
          onClick={() => setActiveTab("RECORDED")}
          className={`shrink-0 flex-1 whitespace-nowrap px-2.5 sm:px-4 py-2.5 text-[11.5px] sm:text-sm font-bold rounded-xl transition-colors min-h-[42px] flex items-center justify-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008E48] [-webkit-tap-highlight-color:transparent] ${
            activeTab === "RECORDED"
              ? "bg-gradient-to-r from-[#008E48] to-[#006648] text-white shadow-[0_4px_14px_rgba(0,122,61,0.22)]"
              : "text-[#0F2920]/80 hover:bg-white hover:text-[#006648]"
          }`}
        >
          <span>
            রেকর্ডকৃত ({toBengaliDigits(data.recordedClasses.length)})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "ATTENDANCE"}
          onClick={() => setActiveTab("ATTENDANCE")}
          className={`shrink-0 flex-1 whitespace-nowrap px-2.5 sm:px-4 py-2.5 text-[11.5px] sm:text-sm font-bold rounded-xl transition-colors min-h-[42px] flex items-center justify-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008E48] [-webkit-tap-highlight-color:transparent] ${
            activeTab === "ATTENDANCE"
              ? "bg-gradient-to-r from-[#008E48] to-[#006648] text-white shadow-[0_4px_14px_rgba(0,122,61,0.22)]"
              : "text-[#0F2920]/80 hover:bg-white hover:text-[#006648]"
          }`}
        >
          <span>উপস্থিতি ({toBengaliDigits(data.attendance.attendanceRate)}%)</span>
        </button>
      </div>

      {/* Tab 1: Upcoming & Live Classes */}
      {activeTab === "UPCOMING" && (
        <div className="space-y-4">
          {data.upcomingClasses.length === 0 ? (
            <div className="bg-white border border-slate-200/45 rounded-3xl p-8 shadow-[0_0_26px_rgba(0,122,61,0.085)] text-center text-gray-500">
              <p className="text-base font-semibold text-gray-700 mb-1">
                কোনো আসন্ন ক্লাস নেই
              </p>
              <p className="text-xs text-gray-500">
                আপনার ব্যাচের নতুন ক্লাসের শিডিউল নির্ধারিত হলে এখানে দেখা যাবে।
              </p>
            </div>
          ) : (
            data.upcomingClasses.map((cls) => (
              <div
                key={cls.id}
                className="bg-white border border-slate-200/45 rounded-3xl p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:border-emerald-300 transition-colors"
              >
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                        cls.type === "ONLINE"
                          ? "bg-emerald-100 text-primary"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {cls.type === "ONLINE"
                        ? "অনলাইন লাইভ"
                        : "সরাসরি অডিটোরিয়াম"}
                    </span>
                    <span className="text-xs text-gray-500 font-medium">
                      {cls.batchName}
                    </span>
                  </div>
                  <span className="text-xs text-gray-600">
                    স্থায়িত্ব: {cls.duration}
                  </span>
                </div>

                <h2 className="font-bold text-gray-900 text-lg mb-1">
                  {cls.title}
                </h2>
                <p className="text-xs text-gray-600 mb-4">
                  {cls.trainingTitle}
                </p>

                <div className="bg-surface-subtle p-4 rounded-xl border border-border text-xs sm:text-sm text-gray-700 space-y-1.5 mb-4">
                  <p>
                    <strong>প্রশিক্ষক:</strong> {cls.trainerName}
                  </p>
                  <p>
                    <strong>স্থান/মাধ্যম:</strong> {cls.venue}
                  </p>
                  <p suppressHydrationWarning>
                    <strong>শুরুর সময়:</strong>{" "}
                    {new Date(cls.scheduleStart).toLocaleString("bn-BD", {
                      dateStyle: "full",
                      timeStyle: "short",
                    })}
                  </p>
                </div>

                {cls.joinUrl ? (
                  <a
                    href={cls.joinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full bg-primary hover:bg-primary-dark text-white py-3.5 px-4 rounded-xl font-bold text-sm min-h-[48px] flex items-center justify-center gap-2 transition-colors shadow-xs focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    <span>সরাসরি ক্লাসে যোগ দিন</span>
                  </a>
                ) : (
                  <div className="p-3 bg-gray-50 text-gray-600 text-xs text-center rounded-xl font-medium">
                    এই ক্লাসটি অডিটোরিয়ামে সরাসরি অনুষ্ঠিত হবে। নির্ধারিত সময়ে
                    উপস্থিত থাকুন।
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Recorded Classes */}
      {activeTab === "RECORDED" && (
        <div className="space-y-4">
          {data.recordedClasses.length === 0 ? (
            <div className="bg-white border border-slate-200/45 rounded-3xl p-8 shadow-[0_0_26px_rgba(0,122,61,0.085)] text-center text-gray-500">
              <p className="text-base font-semibold text-gray-700 mb-1">
                কোনো রেকর্ডকৃত ক্লাস নেই
              </p>
              <p className="text-xs text-gray-500">
                ক্লাস শেষ হওয়ার পর ভিডিও রেকর্ডিং আপলোড করা হলে এখানে পাওয়া যাবে।
              </p>
            </div>
          ) : (
            data.recordedClasses.map((rec) => (
              <div
                key={rec.id}
                className="bg-white border border-slate-200/45 rounded-3xl p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:border-emerald-300 transition-colors"
              >
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs font-bold text-primary bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                    রেকর্ডিং
                  </span>
                  <span className="text-xs text-gray-500">
                    সময়: {rec.duration}
                  </span>
                </div>

                <h2 className="font-bold text-gray-900 text-base sm:text-lg mb-1">
                  {rec.title}
                </h2>
                <p className="text-xs text-gray-600 mb-2">
                  {rec.trainingTitle} • প্রশিক্ষক: {rec.trainerName}
                </p>
                <p className="text-xs text-gray-700 bg-gray-50 p-3 rounded-xl mb-4 leading-relaxed">
                  {rec.description}
                </p>

                <a
                  href={rec.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full border border-primary text-primary hover:bg-emerald-50 py-3 px-4 rounded-xl font-bold text-sm min-h-[48px] flex items-center justify-center gap-2 transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <span>ভিডিও লেকচার দেখুন</span>
                </a>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Attendance Record */}
      {activeTab === "ATTENDANCE" && (
        <div className="space-y-5">
          {/* Summary Box */}
          <div className="bg-white border border-slate-200/45 rounded-3xl p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)] grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-emerald-50 rounded-xl">
              <span className="text-xs text-emerald-800 block">
                উপস্থিতির হার
              </span>
              <span className="text-2xl font-black text-primary">
                {data.attendance.attendanceRate}%
              </span>
            </div>
            <div className="p-3 bg-gray-50 rounded-xl">
              <span className="text-xs text-gray-600 block">উপস্থিত ক্লাস</span>
              <span className="text-2xl font-black text-gray-800">
                {data.attendance.attendedCount}
              </span>
            </div>
            <div className="p-3 bg-gray-50 rounded-xl">
              <span className="text-xs text-gray-600 block">মোট ক্লাস</span>
              <span className="text-2xl font-black text-gray-800">
                {data.attendance.totalClasses}
              </span>
            </div>
          </div>

          {/* Attendance Log List */}
          <div className="bg-white border border-slate-200/45 rounded-3xl p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
            <h3 className="font-bold text-gray-900 text-base mb-3">
              পূর্ববর্তী ক্লাসের উপস্থিতি লগ
            </h3>
            {data.attendance.logs.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-4">
                এখনো কোনো উপস্থিতির তথ্য নথিভুক্ত হয়নি।
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.attendance.logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-gray-100 bg-gray-50 text-xs sm:text-sm"
                  >
                    <div className="space-y-0.5">
                      <span className="font-bold text-gray-900 block">
                        {log.classTitle}
                      </span>
                      <span className="text-gray-500 text-[11px]">
                        {log.date} •{" "}
                        {log.type === "ONLINE"
                          ? "অনলাইন"
                          : log.type === "OFFLINE"
                            ? "সরাসরি"
                            : log.type}
                      </span>
                    </div>

                    {log.status === "PRESENT" ? (
                      <span className="bg-emerald-100 text-primary font-bold px-2.5 py-1 rounded-full text-xs">
                        ✓ উপস্থিত
                      </span>
                    ) : (
                      <span className="bg-red-100 text-red-700 font-bold px-2.5 py-1 rounded-full text-xs">
                        ✕ অনুপস্থিত
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
