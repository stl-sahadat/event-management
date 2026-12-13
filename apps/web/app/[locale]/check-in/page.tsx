"use client";

// Module: QR Check-in & Gate Verification Console
// Purpose: High-speed gate intake with huge scan result feedback cards, offline sync indicator, and event conclusion.
// Key Features: Huge high-visibility result cards (green/red), gate sync indicator, stats overview, walk-in support, strict testid preservation.

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { getCsrfToken } from "@/lib/csrf";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import { toBengaliDigits } from "@/lib/date-utils";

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
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const fmtNum = (val: string | number) =>
    isEn || isAr ? String(val) : toBengaliDigits(val);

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
      setFeedback({
        type: "error",
        message: isEn
          ? "Please provide an Event ID"
          : isAr
            ? "يرجى إدخال رمز الفعالية"
            : "অনুগ্রহ করে ইভেন্ট কোড লিখুন",
      });
      return;
    }
    if (!qrToken && !mobile) {
      setFeedback({
        type: "error",
        message: isEn
          ? "Please enter a QR Token or Mobile number"
          : isAr
            ? "يرجى إدخال رمز QR أو رقم الجوال"
            : "অনুগ্রহ করে কিউআর টোকেন অথবা মোবাইল নম্বর লিখুন",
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
            message:
              data.message ||
              (isEn
                ? "Attendee has already been checked in"
                : isAr
                  ? "تم تسجيل حضور المشارك مسبقاً"
                  : "অংশগ্রহণকারীর উপস্থিতি ইতোমধ্যে নিশ্চিত করা হয়েছে"),
            detail: data.checkIn,
          });
        } else {
          setFeedback({
            type: "success",
            message:
              data.message ||
              (isEn
                ? "Check-in confirmed successfully"
                : isAr
                  ? "تم تأكيد الحضور بنجاح"
                  : "উপস্থিতি সফলভাবে নিশ্চিত করা হয়েছে"),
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
            data.message ||
            (isEn
              ? "Check-in failed. Please verify credentials."
              : isAr
                ? "فشل تسجيل الحضور. يرجى التحقق من البيانات."
                : "চেক-ইন সম্পন্ন হয়নি। অনুগ্রহ করে তথ্য যাচাই করুন।"),
        });
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : isEn
              ? "Network error during check-in"
              : isAr
                ? "خطأ في الشبكة أثناء التسجيل"
                : "চেক-ইন করার সময় নেটওয়ার্ক সমস্যা হয়েছে",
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
          isEn
            ? `Event successfully completed! Status: ${ev.state}. Attendees: ${ev.attendeeCount}`
            : isAr
              ? `اكتملت الفعالية بنجاح! الحالة: ${ev.state}. الحضور: ${ev.attendeeCount}`
              : `ইভেন্ট সফলভাবে সম্পন্ন হয়েছে! অবস্থা: ${ev.state}। মোট উপস্থিতি: ${toBengaliDigits(ev.attendeeCount)} জন`,
        );
        await fetchStats(eventId);
      } else {
        const err = await res.json();
        setCompletedStatus(
          isEn
            ? `Failed to complete: ${err.message}`
            : isAr
              ? `تعذر الإتمام: ${err.message}`
              : `সম্পন্ন করা যায়নি: ${err.message}`,
        );
      }
    } catch (e: unknown) {
      setCompletedStatus(
        isEn
          ? `Error completing event: ${e instanceof Error ? e.message : "Unknown error"}`
          : isAr
            ? `خطأ أثناء إتمام الفعالية: ${e instanceof Error ? e.message : "خطأ غير معروف"}`
            : `ইভেন্ট সম্পন্ন করতে ত্রুটি হয়েছে: ${e instanceof Error ? e.message : "অজানা ত্রুটি"}`,
      );
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-off-white font-sans">
      <PageHeaderBanner
        title={
          isEn
            ? "QR Check-in & Gate Verification"
            : isAr
              ? "تسجيل الحضور والتحقق من البوابة"
              : "কিউআর চেক-ইন ও গেট ভেরিফিকেশন"
        }
        subtitle={
          isEn
            ? "As-Sunnah Foundation live gate verification and digital trainee attendance management"
            : isAr
              ? "التحقق المباشر عند البوابة وإدارة الحضور الرقمي لمؤسسة السنة"
              : "আস্-সুন্নাহ ফাউন্ডেশন লাইভ গেট ভেরিফিকেশন ও ডিজিটাল ট্রেইনি হাজিরা ব্যবস্থাপনা"
        }
        imageSrc="/assets/images/hero-auditorium.jpg"
        imageAlt={
          isEn
            ? "QR Check-in & Gate Verification"
            : isAr
              ? "تسجيل الحضور والتحقق من البوابة"
              : "কিউআর চেক-ইন ও গেট ভেরিফিকেশন"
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
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn ? "Event ID" : isAr ? "رمز الفعالية" : "ইভেন্ট কোড"}
              </label>
              <div className="flex gap-2">
                <input
                  id="event-id-input"
                  type="text"
                  placeholder={
                    isEn
                      ? "Enter Event ID"
                      : isAr
                        ? "أدخل رمز الفعالية"
                        : "ইভেন্ট আইডি লিখুন"
                  }
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="flex-1 border border-slate-300 rounded-lg px-3.5 py-2 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => fetchStats(eventId)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold transition shadow-2xs cursor-pointer"
                >
                  {isEn ? "Load Stats" : isAr ? "عرض الإحصائيات" : "তথ্য দেখুন"}
                </button>
              </div>
            </div>
            <div>
              <label
                htmlFor="gate-id-select"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn ? "Entrance Gate" : isAr ? "البوابة" : "প্রবেশদ্বার"}
              </label>
              <select
                id="gate-id-select"
                value={gateId}
                onChange={(e) => setGateId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition"
              >
                <option value="Gate 1">
                  {isEn
                    ? "Gate 1 (Main Entrance)"
                    : isAr
                      ? "البوابة 1 (المدخل الرئيسي)"
                      : "গেট ১ (প্রধান ফটক)"}
                </option>
                <option value="Gate 2">
                  {isEn
                    ? "Gate 2 (East Wing)"
                    : isAr
                      ? "البوابة 2 (الجناح الشرقي)"
                      : "গেট ২ (পূর্ব পাশ)"}
                </option>
                <option value="VIP Gate">
                  {isEn
                    ? "VIP & Guests Gate"
                    : isAr
                      ? "بوابة كبار الشخصيات والضيوف"
                      : "ভিআইপি ও অতিথি গেট"}
                </option>
              </select>
            </div>
          </div>

          {stats && (
            <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] text-slate-500 font-semibold">
                  {isEn ? "Seats" : isAr ? "المقاعد" : "মোট আসন"}
                </div>
                <div
                  className="text-xl font-extrabold text-slate-900 mt-0.5"
                  data-testid="stat-seats"
                >
                  {fmtNum(stats.totalSeats)}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] text-slate-500 font-semibold">
                  {isEn ? "Invited" : isAr ? "المدعوون" : "আমন্ত্রিত"}
                </div>
                <div
                  className="text-xl font-extrabold text-sky-600 mt-0.5"
                  data-testid="stat-invited"
                >
                  {fmtNum(stats.totalInvited)}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] text-slate-500 font-semibold">
                  {isEn ? "Checked In" : isAr ? "تم التسجيل" : "উপস্থিত"}
                </div>
                <div
                  className="text-xl font-extrabold text-emerald-600 mt-0.5"
                  data-testid="stat-checked-in"
                >
                  {fmtNum(stats.checkedIn)}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] text-slate-500 font-semibold">
                  {isEn ? "Remaining" : isAr ? "المتبقي" : "বাকি আসন"}
                </div>
                <div
                  className="text-xl font-extrabold text-amber-600 mt-0.5"
                  data-testid="stat-remaining"
                >
                  {fmtNum(stats.remaining)}
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 col-span-2 sm:col-span-1">
                <div className="text-[10px] text-slate-500 font-semibold">
                  {isEn ? "Occupancy" : isAr ? "نسبة الإشغال" : "উপস্থিতির হার"}
                </div>
                <div
                  className="text-xl font-extrabold text-purple-600 mt-0.5"
                  data-testid="stat-occupancy"
                >
                  {fmtNum(stats.occupancyPercentage)}%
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
                  ? isEn
                    ? "Valid Check-in"
                    : isAr
                      ? "تم تأكيد الحضور"
                      : "প্রবেশ নিশ্চিত হয়েছে"
                  : feedback.type === "duplicate"
                    ? isEn
                      ? "Duplicate Pass Warning"
                      : isAr
                        ? "تنبيه مسح مكرر"
                        : "পুনরায় স্ক্যান সতর্কতা"
                    : isEn
                      ? "Scan Rejected"
                      : isAr
                        ? "تم رفض الدخول"
                        : "প্রবেশ অনুমোদিত নয়"}
              </h2>

              {/* Exact feedback message preserved for Playwright assertion */}
              <p className="text-base sm:text-lg font-semibold text-white/95 max-w-xl">
                {feedback.message}
              </p>

              {/* Pass details pill */}
              {feedback.detail && (
                <div className="mt-2 text-xs sm:text-sm font-mono bg-black/25 text-white/95 px-4 py-2 rounded-xl backdrop-blur-xs border border-white/20 flex flex-wrap items-center justify-center gap-3">
                  <span>
                    {isEn ? "Profile ID:" : isAr ? "رقم الملف:" : "প্রোফাইল আইডি:"}{" "}
                    {feedback.detail.profileId || feedback.detail.profile?.id}
                  </span>
                  <span>|</span>
                  <span>
                    {isEn ? "Gate:" : isAr ? "البوابة:" : "গেট:"}{" "}
                    {feedback.detail.gateId}
                  </span>
                  <span>|</span>
                  <span>
                    {isEn ? "Status:" : isAr ? "الحالة:" : "অবস্থা:"}{" "}
                    {feedback.detail.status}
                  </span>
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
              {isEn
                ? "Manual or QR Pass Intake"
                : isAr
                  ? "تسجيل الحضور عبر QR أو يدوياً"
                  : "কিউআর পাস অথবা ম্যানুয়াল এন্ট্রি"}
            </h2>
          </div>

          <form onSubmit={handleCheckIn} className="space-y-4">
            <div>
              <label
                htmlFor="qr-token-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn
                  ? "QR Token / Digital Pass String"
                  : isAr
                    ? "رمز QR أو رقم التصريح الرقمي"
                    : "কিউআর টোকেন / ডিজিটাল পাস কোড"}
              </label>
              <input
                id="qr-token-input"
                name="qrToken"
                type="text"
                placeholder={
                  isEn
                    ? "Scan or paste QR pass token"
                    : isAr
                      ? "امسح أو الصق رمز مرور QR"
                      : "কিউআর পাস টোকেন স্ক্যান করুন বা লিখুন"
                }
                value={qrToken}
                onChange={(e) => setQrToken(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition shadow-2xs"
              />
            </div>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-slate-200"></div>
              <span className="flex-shrink mx-4 text-xs font-bold text-slate-600">
                {isEn
                  ? "OR By Mobile"
                  : isAr
                    ? "أو برقم الجوال"
                    : "অথবা মোবাইল নম্বর দিয়ে"}
              </span>
              <div className="flex-grow border-t border-slate-200"></div>
            </div>

            <div>
              <label
                htmlFor="mobile-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn
                  ? "Applicant Mobile (+880...)"
                  : isAr
                    ? "رقم جوال المتقدم (+880...)"
                    : "আবেদনকারীর মোবাইল নম্বর (+৮৮০...)"}
              </label>
              <input
                id="mobile-input"
                name="mobile"
                type="text"
                placeholder={isEn ? "e.g. 01700000000" : "যেমন: 01700000000"}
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
                {isEn
                  ? "Mark as Walk-in Attendee"
                  : isAr
                    ? "تسجيل كحاضر بدون دعوة مسبقة"
                    : "সরাসরি উপস্থিত (ওয়াক-ইন) হিসেবে চিহ্নিত করুন"}
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              data-testid="submit-checkin-btn"
              className="w-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl transition text-xs shadow-xs cursor-pointer"
            >
              {loading
                ? isEn
                  ? "Verifying Pass..."
                  : isAr
                    ? "جارٍ التحقق..."
                    : "যাচাই করা হচ্ছে..."
                : isEn
                  ? "Verify & Confirm Check-in"
                  : isAr
                    ? "تحقق وأكّد الحضور"
                    : "যাচাই করে চেক-ইন নিশ্চিত করুন"}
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
              {isEn
                ? "Event Completion"
                : isAr
                  ? "إنهاء الفعالية"
                  : "ইভেন্ট সমাপ্তি"}
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            {isEn
              ? "Conclude the event, compute total verified attendance, and archive final session status."
              : isAr
                ? "إنهاء الفعالية واحتساب إجمالي الحضور المؤكد وأرشفة الحالة النهائية."
                : "অনুষ্ঠানটি সমাপ্ত ঘোষণা করুন, মোট যাচাইকৃত উপস্থিতি হিসাব করুন এবং চূড়ান্ত অবস্থা সংরক্ষণ করুন।"}
          </p>

          {completedStatus && (
            <div className="p-3 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-medium animate-fadeIn">
              {completedStatus}
            </div>
          )}

          <div className="space-y-3">
            <textarea
              placeholder={
                isEn
                  ? "Post-event summary / operational report notes..."
                  : isAr
                    ? "ملخص الفعالية أو ملاحظات التقرير..."
                    : "অনুষ্ঠান-পরবর্তী সারসংক্ষেপ বা পরিচালনার নোট লিখুন..."
              }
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
                ? isEn
                  ? "Completing Event..."
                  : isAr
                    ? "جارٍ الإتمام..."
                    : "সম্পন্ন করা হচ্ছে..."
                : isEn
                  ? "Conclude & Mark Event COMPLETED"
                  : isAr
                    ? "إنهاء وتأكيد اكتمال الفعالية"
                    : "ইভেন্ট সমাপ্ত হিসেবে সংরক্ষণ করুন"}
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
