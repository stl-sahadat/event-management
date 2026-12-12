// Module: Admin Online Sessions Page
// Purpose: Manage virtual classes, workshops, and Sheikh consultations with direct join links and automated attendance
// Key Features: Platform selector (Zoom/Meet), real meeting URLs, audience targeting, link dispatch, and reconciliation

"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { CheckIcon, CloseIcon } from "@/components/admin/AdminIcons";
import { getCsrfToken } from "@/lib/csrf";

interface ClassSessionItem {
  id: string;
  title: string;
  sessionCategory: string;
  platform: string;
  meetingUrl: string;
  startTime: string;
  endTime: string;
  duration: string;
  status: string;
  venue?: string;
  minimumDurationMinutes?: number;
  t1DaySent?: boolean;
  t1HourSent?: boolean;
  reconciledAt?: string;
  presentCount: number;
  absentCount: number;
}

export default function AdminSessionsPage() {
  const [sessions, setSessions] = useState<ClassSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);

  // Form Fields
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<"ZOOM" | "GOOGLE_MEET">("ZOOM");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [sessionCategory, setSessionCategory] = useState("SKILL_SESSION");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [audienceCategory, setAudienceCategory] = useState("ALL");
  const [minimumDurationMinutes, setMinimumDurationMinutes] = useState(30);

  const fetchSessions = async () => {
    try {
      const res = await fetch("/api/admin/sessions");
      if (!res.ok) {
        throw new Error("অনলাইন সেশনের তালিকা লোড করা যায়নি");
      }
      const data = (await res.json()) as ClassSessionItem[];
      setSessions(data);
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
        const res = await fetch("/api/admin/sessions");
        if (res.ok && !ignore) {
          const data = (await res.json()) as ClassSessionItem[];
          setSessions(data);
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
  }, []);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !meetingUrl || !startTime || !endTime) {
      setError("অনুগ্রহ করে সকল আবশ্যক তথ্য পূরণ করুন");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const audienceFilter: { category?: string[] } = {};
      if (audienceCategory !== "ALL") {
        audienceFilter.category = [audienceCategory];
      }

      const csrf = getCsrfToken();
      const res = await fetch("/api/admin/sessions", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify({
          title,
          platform,
          meetingUrl,
          sessionCategory,
          startTime: new Date(startTime).toISOString(),
          endTime: new Date(endTime).toISOString(),
          audienceFilter,
          minimumDurationMinutes: Number(minimumDurationMinutes) || 0,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || "নতুন সেশন তৈরিতে ব্যর্থ হয়েছে");
      }

      setSuccessMsg("নতুন অনলাইন সেশন সফলভাবে তৈরি করা হয়েছে!");
      setIsModalOpen(false);
      // Reset form
      setTitle("");
      setMeetingUrl("");
      setStartTime("");
      setEndTime("");
      fetchSessions();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDispatchLinks = async (sessionId: string) => {
    try {
      setDispatchingId(sessionId);
      setError(null);
      const csrf = getCsrfToken();
      const res = await fetch(
        `/api/admin/sessions/${sessionId}/dispatch-links`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(csrf ? { "x-csrf-token": csrf } : {}),
          },
        },
      );

      if (!res.ok) {
        throw new Error("যোগদানের লিংক পাঠাতে সমস্যা হয়েছে");
      }

      const data = await res.json();
      setSuccessMsg(data.message || "যোগদানের লিংক সফলভাবে পাঠানো হয়েছে!");
      fetchSessions();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
      setError(msg);
    } finally {
      setDispatchingId(null);
    }
  };

  const handleReconcile = async (sessionId: string) => {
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
        throw new Error("উপস্থিতি রিকনসাইল করতে সমস্যা হয়েছে");
      }
      setSuccessMsg("উপস্থিতি সফলভাবে রিকনসাইল করা হয়েছে!");
      fetchSessions();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
      setError(msg);
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#0F2920]/12 pb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2920] tracking-tight flex items-center gap-3">
            অনলাইন সেশন ও ভার্চুয়াল ক্লাস
          </h1>
          <p className="text-sm text-[#3F564C] mt-1">
            জুম ও গুগল মিট ক্লাস শিডিউলিং, স্বয়ংক্রিয় ট্র্যাকিং লিংক এবং উপস্থিতি
            রিকনসিলিয়েশন
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 bg-[#007A3D] hover:bg-[#005C2E] text-white px-5 py-2.5 rounded-xl font-semibold shadow-sm transition-all cursor-pointer"
        >
          <span className="text-lg leading-none">+</span> নতুন সেশন তৈরি করুন
        </button>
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

      {/* Sessions Grid */}
      {loading ? (
        <div className="text-center py-16">
          <div className="w-10 h-10 border-4 border-[#007A3D] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-[#3F564C] text-sm">সেশনের তথ্য লোড হচ্ছে...</p>
        </div>
      ) : sessions.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-[#0F2920]/12 shadow-sm p-8">
          <h3 className="text-lg font-bold text-[#0F2920] mb-1">
            কোনো অনলাইন সেশন নেই
          </h3>
          <p className="text-[#3F564C] text-sm mb-6">
            উপরে &quot;নতুন সেশন তৈরি করুন&quot; বোতামে ক্লিক করে প্রথম অনলাইন ক্লাস
            বা পরামর্শ সভা শিডিউল করুন।
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-[#007A3D] hover:bg-[#005C2E] text-white px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer"
          >
            নতুন সেশন তৈরি করুন
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sessions.map((s) => {
            const isSheikh = s.sessionCategory === "SHEIKH_CONSULTATION";
            const isZoom = s.platform === "ZOOM";

            return (
              <div
                key={s.id}
                className="bg-white rounded-2xl border border-[#0F2920]/12 p-6 shadow-sm hover:border-[#007A3D]/35 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <span
                      className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                        isSheikh
                          ? "bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/25"
                          : "bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25"
                      }`}
                    >
                      {isSheikh ? "শায়খ পরামর্শ (J-9)" : "দক্ষতা সেশন (J-6)"}
                    </span>
                    <span
                      className={`text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 ${
                        isZoom
                          ? "bg-[#FAF7F1] text-[#0F2920] border border-[#0F2920]/20"
                          : "bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25"
                      }`}
                    >
                      <span>{isZoom ? "Zoom" : "Meet"}</span>
                    </span>
                  </div>

                  <h3 className="font-bold text-[#0F2920] text-base mb-2 line-clamp-2">
                    {s.title}
                  </h3>

                  <div className="space-y-1.5 text-xs text-[#3F564C] mb-4 bg-[#FAF7F1] p-3 rounded-xl border border-[#0F2920]/10">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[#0F2920]">সময়:</span>
                      <span>
                        {new Date(s.startTime).toLocaleDateString("bn-BD", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}{" "}
                        ({s.duration})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[#0F2920]">
                        স্ট্যাটাস:
                      </span>
                      <span
                        className={`font-bold ${
                          s.status === "COMPLETED"
                            ? "text-[#3F564C]"
                            : s.status === "LIVE"
                              ? "text-[#991B1B]"
                              : "text-[#005C2E]"
                        }`}
                      >
                        {s.status === "COMPLETED"
                          ? "সমাপ্ত"
                          : s.status === "LIVE"
                            ? "সরাসরি চলমান"
                            : "নির্ধারিত"}
                      </span>
                    </div>
                    {s.minimumDurationMinutes &&
                    s.minimumDurationMinutes > 0 ? (
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#0F2920]">
                          ন্যূনতম সময়:
                        </span>
                        <span className="">
                          {s.minimumDurationMinutes} মিনিট
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {/* Attendance Stats */}
                  <div className="grid grid-cols-2 gap-2 mb-4 text-center">
                    <div className="bg-[#EBF5EF] border border-[#007A3D]/20 p-2 rounded-lg">
                      <span className="text-xs text-[#005C2E] block font-medium">
                        উপস্থিত
                      </span>
                      <span className="text-lg font-extrabold text-[#005C2E]">
                        {s.presentCount}
                      </span>
                    </div>
                    <div className="bg-[#FEF2F2] border border-[#FECACA] p-2 rounded-lg">
                      <span className="text-xs text-[#991B1B] block font-medium">
                        অনুপস্থিত
                      </span>
                      <span className="text-lg font-extrabold text-[#991B1B]">
                        {s.absentCount}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-2 pt-2 border-t border-[#0F2920]/10">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleDispatchLinks(s.id)}
                      disabled={dispatchingId === s.id}
                      className="bg-[#007A3D] hover:bg-[#005C2E] text-white text-xs font-bold py-2 px-3 rounded-lg transition-colors flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                    >
                      {dispatchingId === s.id ? "পাঠানো হচ্ছে..." : "লিংক পাঠান"}
                    </button>
                    <Link
                      href={`/admin/sessions/${s.id}/attendance`}
                      className="bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15 text-xs font-bold py-2 px-3 rounded-lg text-center transition-colors block"
                    >
                      উপস্থিতি খাতা
                    </Link>
                  </div>
                  {s.status !== "COMPLETED" && (
                    <button
                      onClick={() => handleReconcile(s.id)}
                      className="w-full bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/30 text-xs font-semibold py-1.5 px-3 rounded-lg transition-colors cursor-pointer"
                    >
                      উপস্থিতি রিকনসাইল সম্পন্ন করুন
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Creation Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-[#0F2920]/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-[#0F2920]/15 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[#0F2920]/12 mb-6">
              <h2 className="text-xl font-bold text-[#0F2920] flex items-center gap-2">
                নতুন অনলাইন সেশন শিডিউল করুন
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSession} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-[#0F2920] mb-1">
                  সেশনের শিরোনাম *
                </label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: সমকালীন ফিকহি মাসায়িল ও সোশ্যাল মিডিয়া আসক্তি হ্রাস"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F2920] mb-1">
                    ক্যাটাগরি
                  </label>
                  <select
                    value={sessionCategory}
                    onChange={(e) => setSessionCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                  >
                    <option value="SKILL_SESSION">দক্ষতা কর্মশালা (J-6)</option>
                    <option value="SHEIKH_CONSULTATION">
                      শায়খ আহমাদুল্লাহ পরামর্শ সভা (J-9)
                    </option>
                    <option value="GENERAL_CLASS">সাধারণ অনলাইন ক্লাস</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F2920] mb-1">
                    প্ল্যাটফর্ম *
                  </label>
                  <select
                    value={platform}
                    onChange={(e) =>
                      setPlatform(e.target.value as "ZOOM" | "GOOGLE_MEET")
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                  >
                    <option value="ZOOM">Zoom Meetings</option>
                    <option value="GOOGLE_MEET">Google Meet</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F2920] mb-1">
                  প্রকৃত মিটিং লিংক (Real Meeting URL) *
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://zoom.us/j/123456789 অথবা https://meet.google.com/xyz-abc"
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none font-mono"
                />
                <span className="text-[11px] text-[#3F564C] mt-1 block">
                  প্রশিক্ষণার্থীরা তাদের ট্র্যাকড লিংকে ক্লিক করলে স্বয়ংক্রিয়ভাবে
                  উপস্থিতি রেকর্ড হয়ে এই মিটিংয়ে প্রবেশ করবেন।
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F2920] mb-1">
                    শুরুর সময় (Asia/Dhaka) *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F2920] mb-1">
                    সমাপ্তির সময় *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F2920] mb-1">
                    লক্ষ্য অডিয়েন্স
                  </label>
                  <select
                    value={audienceCategory}
                    onChange={(e) => setAudienceCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                  >
                    <option value="ALL">সকল সক্রিয় প্রশিক্ষণার্থী</option>
                    <option value="IMAM">কেবলমাত্র ইমামগণ</option>
                    <option value="MADRASA_TEACHER">মাদরাসা শিক্ষকগণ</option>
                    <option value="VOLUNTEER">স্বেচ্ছাসেবকগণ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F2920] mb-1">
                    ন্যূনতম উপস্থিতি সময়কাল (মিনিট)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={minimumDurationMinutes}
                    onChange={(e) =>
                      setMinimumDurationMinutes(Number(e.target.value))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm text-[#0F2920] focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#0F2920]/12">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl text-[#3F564C] font-semibold text-sm hover:bg-[#FAF7F1] cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#007A3D] hover:bg-[#005C2E] text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "সংরক্ষণ হচ্ছে..." : "সেশন তৈরি সম্পন্ন করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
