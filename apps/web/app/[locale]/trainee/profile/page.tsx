"use client";

// Module: Trainee Profile & Trainings Page
// Purpose: Manage personal identity, enrolled courses/batches, assigned trainers, and device sessions
// Key Features: Trainer bio & contacts, multi-device management, step-up verification, 48px touch targets

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  traineeFetch,
  clearSession,
  getCachedProfile,
} from "../../../../lib/trainee-auth";
import { getCachedDashboardData } from "../../../../lib/offline-storage";
import { toBengaliDigits } from "@/lib/date-utils";

interface Trainer {
  id: string;
  name: string;
  bio?: string;
  photoUrl?: string;
  contact?: string;
}

interface Training {
  id: string;
  title: string;
  batchName: string;
  enrollmentDate: string;
  status: string;
  progress: number;
  totalModules: number;
  completedModules: number;
  venue: string;
  schedule: string;
  trainers: Trainer[];
}

interface DeviceSession {
  id: string;
  deviceId: string;
  deviceName: string | null;
  ipAddress: string;
  lastActive: string;
  createdAt: string;
  isCurrent: boolean;
}

type GeoField = string | { nameBn?: string; name?: string } | null | undefined;

interface ProfileData {
  id: string;
  name: string;
  mobile: string;
  email?: string;
  category?: string;
  status?: string;
  imam_role?: string;
  is_verified_imam?: boolean;
  total_points?: number;
  totalPoints?: number;
  division?: GeoField;
  district?: GeoField;
  upazila?: GeoField;
  union?: GeoField;
  createdAt?: string;
}

function readGeoName(val: GeoField): string | null {
  if (!val) return null;
  if (typeof val === "string") return val.trim() || null;
  return val.nameBn || val.name || null;
}

export default function TraineeProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileData | null>(() => {
    const cached = getCachedProfile<ProfileData>();
    return cached || null;
  });
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState<boolean>(false);

  // Mobile Change Modal State
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [newMobile, setNewMobile] = useState("");
  const [mobileStep, setMobileStep] = useState<
    "STEP_UP" | "NEW_NUM" | "VERIFY"
  >("STEP_UP");
  const [stepUpCode, setStepUpCode] = useState("");
  const [stepUpToken, setStepUpToken] = useState("");
  const [oldCode, setOldCode] = useState("");
  const [newCode, setNewCode] = useState("");
  const [requestId, setRequestId] = useState("");
  const [mobileMsg, setMobileMsg] = useState<string | null>(null);
  const [mobileErr, setMobileErr] = useState<string | null>(null);

  const fetchData = useCallback(() => {
    let ignore = false;

    // Warm instantly from IndexedDB dashboard cache if available
    getCachedDashboardData<{
      profile?: ProfileData;
      trainings?: Training[];
    }>()
      .then((cached) => {
        if (ignore || !cached) return;
        if (cached.profile) {
          setProfile((prev) => prev || cached.profile!);
        }
        if (Array.isArray(cached.trainings) && cached.trainings.length > 0) {
          setTrainings((prev) => (prev.length > 0 ? prev : cached.trainings!));
        }
      })
      .catch(() => {});

    // 1. Fetch Profile (and fallback to /api/trainee/dashboard if profile endpoint misses fields)
    const p1 = traineeFetch("/api/trainee/profile", { cache: "no-store" })
      .then((profRes) => (profRes.ok ? profRes.json() : null))
      .then((data) => {
        if (!ignore && data?.profile) {
          setProfile(data.profile);
          if (Array.isArray(data.trainings) && data.trainings.length > 0) {
            setTrainings(data.trainings);
          }
          return true;
        }
        return false;
      })
      .catch(() => false);

    // 2. Fetch Trainings
    const p2 = traineeFetch("/api/trainee/trainings", { cache: "no-store" })
      .then((trainRes) => (trainRes.ok ? trainRes.json() : null))
      .then((tData) => {
        if (!ignore && Array.isArray(tData?.trainings)) {
          setTrainings(tData.trainings);
        }
      })
      .catch(() => {});

    // 3. Fetch Devices
    const p3 = traineeFetch("/api/trainee/devices", { cache: "no-store" })
      .then((devRes) => (devRes.ok ? devRes.json() : null))
      .then((dData) => {
        if (!ignore && Array.isArray(dData?.devices)) {
          setDevices(dData.devices);
        }
      })
      .catch(() => {});

    Promise.all([p1, p2, p3]).then(([profOk]) => {
      if (ignore) return;
      if (!profOk) {
        traineeFetch("/api/trainee/dashboard", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((dash) => {
            if (!ignore && dash?.profile) {
              setProfile(dash.profile);
              if (Array.isArray(dash.trainings) && dash.trainings.length > 0) {
                setTrainings(dash.trainings);
              }
            }
          })
          .catch(() => {})
          .finally(() => {
            if (!ignore) setLoading(false);
          });
      } else {
        setLoading(false);
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    const cleanup = fetchData();
    return cleanup;
  }, [fetchData]);

  const handleLogout = async () => {
    try {
      await traineeFetch("/api/trainee/logout", { method: "POST" });
    } catch {}
    clearSession();
    router.push("/trainee/login");
  };

  const handleRevokeDevice = async (id: string) => {
    setConfirmRevokeId(null);
    try {
      const res = await traineeFetch(`/api/trainee/devices/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDevices((prev) => prev.filter((d) => d.id !== id));
      }
    } catch {}
  };

  const handleRevokeAllOtherDevices = async () => {
    setConfirmRevokeAll(false);
    try {
      const res = await traineeFetch("/api/trainee/devices/revoke-all", {
        method: "POST",
      });
      if (res.ok) {
        setDevices((prev) => prev.filter((d) => d.isCurrent));
      }
    } catch {}
  };

  // Step-up verification for mobile change
  const handleSendStepUpOtp = async () => {
    setMobileErr(null);
    setMobileMsg(null);
    try {
      const res = await traineeFetch("/api/trainee/step-up/send", {
        method: "POST",
      });
      if (res.ok) {
        setMobileMsg("আপনার বর্তমান নম্বরে ধাপ-নিরাপত্তা ওটিপি পাঠানো হয়েছে।");
      } else {
        const data = await res.json();
        throw new Error(data.message || "ওটিপি পাঠাতে ব্যর্থ হয়েছে।");
      }
    } catch (e: unknown) {
      setMobileErr(e instanceof Error ? e.message : "ওটিপি পাঠাতে ব্যর্থ হয়েছে।");
    }
  };

  const handleVerifyStepUpOtp = async () => {
    setMobileErr(null);
    try {
      const res = await traineeFetch("/api/trainee/step-up/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: stepUpCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "ভুল ওটিপি কোড।");

      setStepUpToken(data.stepUpToken);
      setMobileStep("NEW_NUM");
      setMobileMsg("নিরাপত্তা যাচাই সফল! এবার নতুন মোবাইল নম্বর লিখুন।");
    } catch (e: unknown) {
      setMobileErr(e instanceof Error ? e.message : "যাচাইকরণ ব্যর্থ হয়েছে।");
    }
  };

  const handleRequestNewMobile = async () => {
    setMobileErr(null);
    try {
      const res = await traineeFetch("/api/trainee/change-mobile/request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-step-up-token": stepUpToken,
        },
        body: JSON.stringify({ newMobile }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "নম্বর পরিবর্তন অনুরোধ ব্যর্থ হয়েছে।");

      setRequestId(data.requestId);
      setMobileStep("VERIFY");
      setMobileMsg("পুরাতন ও নতুন উভয় নম্বরে যাচাইকরণ কোড পাঠানো হয়েছে।");
    } catch (e: unknown) {
      setMobileErr(e instanceof Error ? e.message : "অনুরোধ ব্যর্থ হয়েছে।");
    }
  };

  const handleFinalizeMobileChange = async () => {
    setMobileErr(null);
    try {
      const res = await traineeFetch("/api/trainee/change-mobile/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, oldCode, newCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "যাচাইকরণ ব্যর্থ হয়েছে।");

      setMobileMsg("মোবাইল নম্বর সফলভাবে পরিবর্তিত হয়েছে!");
      setTimeout(() => setIsMobileModalOpen(false), 900);
      fetchData();
    } catch (e: unknown) {
      setMobileErr(e instanceof Error ? e.message : "যাচাইকরণ ব্যর্থ হয়েছে।");
    }
  };

  const addressText =
    [
      readGeoName(profile?.union),
      readGeoName(profile?.upazila),
      readGeoName(profile?.district),
      readGeoName(profile?.division),
    ]
      .filter(Boolean)
      .join(", ") || "ঢাকা";

  const categoryLabel =
    profile?.category === "STAFF"
      ? "স্টাফ / সমন্বয়ক"
      : profile?.imam_role
        ? profile.imam_role
        : profile?.category === "IMAM"
          ? "ইমাম ও খতীব"
          : "প্রশিক্ষণার্থী";

  const totalPoints = profile?.total_points ?? profile?.totalPoints ?? 0;

  return (
    <div className="space-y-6 select-text [-webkit-tap-highlight-color:transparent]">
      {/* Page Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2920] mb-1">
            প্রোফাইল ও প্রশিক্ষণ বিবরণ
          </h1>
          <p className="text-sm text-slate-600">
            ব্যক্তিগত তথ্য, নিবন্ধিত ব্যাচ ও নিরাপদ অ্যাকাউন্ট পরিচালনা
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-950/15 bg-white hover:bg-[#F4F8F6] text-xs sm:text-sm font-semibold text-[#0F2920] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008E48]"
          >
            <svg className="w-4 h-4 text-[#007A3D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
            </svg>
            <span>মূল ওয়েবসাইট</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-xs sm:text-sm font-bold text-[#B91C1C] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            <span>লগআউট</span>
          </button>
        </div>
      </div>

      {/* 1. Executive Identity Card */}
      <section className="overflow-hidden bg-white border border-slate-200/60 rounded-3xl shadow-[0_6px_28px_rgba(0,122,61,0.08)]">
        {/* Emerald Identity Banner */}
        <div className="bg-gradient-to-br from-[#02382B] via-[#044736] to-[#022A20] px-5 sm:px-7 py-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#008E48] to-[#005C2E] border-2 border-[#F2B84B]/60 text-white flex items-center justify-center font-bold text-2xl shrink-0 shadow-md">
              {profile?.name ? profile.name.charAt(0) : "আ"}
            </div>
            <div className="min-w-0">
              {loading && !profile ? (
                <div className="space-y-2">
                  <div className="h-5 w-40 rounded-md bg-white/20 animate-pulse" />
                  <div className="h-3.5 w-28 rounded-md bg-white/15 animate-pulse" />
                </div>
              ) : (
                <>
                  <h2 className="font-bold !text-white text-lg sm:text-xl truncate">
                    {profile?.name || "সম্মানিত ট্রেইনি"}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E2F5EB]/15 text-[#A7F3D0] border border-[#A7F3D0]/30">
                      {profile?.status === "INACTIVE"
                        ? "নিষ্ক্রিয়"
                        : profile?.is_verified_imam
                          ? "যাচাইকৃত সক্রিয় ইমাম"
                          : "সক্রিয় ট্রেইনি"}
                    </span>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF7EC]/15 text-[#FDE68A] border border-[#FDE68A]/30">
                      মোট পয়েন্ট: {toBengaliDigits(totalPoints)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsMobileModalOpen(true);
              setMobileStep("STEP_UP");
              setMobileMsg(null);
              setMobileErr(null);
              handleSendStepUpOtp();
            }}
            className="self-start sm:self-auto bg-white/12 hover:bg-white/20 text-white border border-white/25 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold min-h-[42px] transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FEF08A]"
          >
            মোবাইল নম্বর পরিবর্তন
          </button>
        </div>

        {/* Clean Non-Jumping Information Grid */}
        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
          <div className="p-4 bg-[#F7FAF8] border border-slate-200/60 rounded-2xl">
            <span className="text-xs font-medium text-slate-500 block mb-1">
              মোবাইল নম্বর
            </span>
            <span className="font-bold text-[#0F2920] font-mono text-[15px] tracking-wide">
              {profile?.mobile || "তথ্য হালনাগাদ হচ্ছে..."}
            </span>
          </div>

          <div className="p-4 bg-[#F7FAF8] border border-slate-200/60 rounded-2xl">
            <span className="text-xs font-medium text-slate-500 block mb-1">
              ইমেইল ঠিকানা
            </span>
            <span className="font-bold text-[#0F2920] break-all">
              {profile?.email || "সংযুক্ত নেই"}
            </span>
          </div>

          <div className="p-4 bg-[#F7FAF8] border border-slate-200/60 rounded-2xl">
            <span className="text-xs font-medium text-slate-500 block mb-1">
              ঠিকানা / এলাকা
            </span>
            <span className="font-bold text-[#0F2920]">{addressText}</span>
          </div>

          <div className="p-4 bg-[#F7FAF8] border border-slate-200/60 rounded-2xl">
            <span className="text-xs font-medium text-slate-500 block mb-1">
              পদবি ও ক্যাটাগরি
            </span>
            <span className="font-bold text-[#0F2920]">{categoryLabel}</span>
          </div>
        </div>
      </section>

      {/* 2. Enrolled Trainings with Assigned Trainer Info */}
      <section className="bg-white border border-slate-200/60 rounded-3xl p-5 sm:p-6 shadow-[0_6px_28px_rgba(0,122,61,0.06)]">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-[#0F2920] text-lg">
              নিবন্ধিত প্রশিক্ষণ ও প্রশিক্ষকবৃন্দ
            </h2>
            <p className="text-xs text-slate-500">
              আপনার বর্তমান ব্যাচ ও দায়িত্বপ্রাপ্ত উস্তাদগণ
            </p>
          </div>
        </div>

        {trainings.length === 0 ? (
          <div className="rounded-2xl bg-[#F7FAF8] border border-slate-200/60 p-6 text-center text-sm text-slate-500">
            {loading
              ? "প্রশিক্ষণের তথ্য লোড হচ্ছে..."
              : "বর্তমানে কোনো নিবন্ধিত প্রশিক্ষণ তালিকাভুক্ত নেই।"}
          </div>
        ) : (
          <div className="space-y-4">
            {trainings.map((t) => (
              <div
                key={t.id}
                className="border border-slate-200/70 rounded-2xl p-4 sm:p-5 bg-[#F9FCFA]"
              >
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-xs font-bold bg-[#007A3D] text-white px-2.5 py-0.5 rounded-full">
                        {t.batchName}
                      </span>
                      <span className="text-xs font-semibold text-slate-600">
                        {t.status}
                      </span>
                    </div>
                    <h3 className="font-bold text-[#0F2920] text-base sm:text-lg leading-snug">
                      {t.title}
                    </h3>
                  </div>

                  <div className="sm:text-right">
                    <span className="text-xs text-slate-500 block">অগ্রগতি</span>
                    <span className="text-sm font-bold text-[#007A3D]">
                      {toBengaliDigits(t.progress)}% সম্পন্ন
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full bg-emerald-950/10 rounded-full h-2.5 mb-4 overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-[#008E48] to-[#10B981] h-2.5 rounded-full transition-all duration-500"
                    style={{ width: `${t.progress}%` }}
                  />
                </div>

                <div className="text-xs sm:text-sm text-slate-600 mb-4 space-y-1">
                  <p>ভেন্যু: {t.venue}</p>
                  <p>সূচি: {t.schedule}</p>
                </div>

                {/* Assigned Trainers Section */}
                {Array.isArray(t.trainers) && t.trainers.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-slate-200/70">
                    <h4 className="text-xs font-bold text-slate-500 mb-3">
                      দায়িত্বপ্রাপ্ত প্রশিক্ষকবৃন্দ
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {t.trainers.map((tr) => (
                        <div
                          key={tr.id}
                          className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-slate-200/60"
                        >
                          <div className="w-10 h-10 rounded-full bg-[#E2F5EB] text-[#006648] flex items-center justify-center font-bold text-base shrink-0">
                            {tr.name.charAt(0)}
                          </div>
                          <div>
                            <h5 className="font-bold text-[#0F2920] text-sm">
                              {tr.name}
                            </h5>
                            <p className="text-xs text-slate-600 leading-tight mt-0.5 mb-1">
                              {tr.bio}
                            </p>
                            {tr.contact && (
                              <span className="text-[11px] text-[#007A3D] font-medium block">
                                {tr.contact}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Active Device Sessions */}
      <section className="bg-white border border-slate-200/60 rounded-3xl p-5 sm:p-6 shadow-[0_6px_28px_rgba(0,122,61,0.06)]">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
          <div>
            <h2 className="font-bold text-[#0F2920] text-lg">
              নিরাপদ ডিভাইস সেশন
            </h2>
            <p className="text-xs text-slate-500">
              আপনার অ্যাকাউন্টে যুক্ত থাকা সক্রিয় ফোন ও কম্পিউটারসমূহ
            </p>
          </div>
          {devices.length > 1 && (
            confirmRevokeAll ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRevokeAllOtherDevices}
                  className="text-white bg-rose-600 hover:bg-rose-700 text-xs font-bold px-3 py-2 rounded-lg min-h-[38px] cursor-pointer"
                >
                  নিশ্চিত করুন
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRevokeAll(false)}
                  className="text-slate-700 bg-slate-100 hover:bg-slate-200 text-xs font-semibold px-3 py-2 rounded-lg min-h-[38px] cursor-pointer"
                >
                  বাতিল
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRevokeAll(true)}
                className="text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-bold px-3 py-2 rounded-lg min-h-[40px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                অন্যান্য সব ডিভাইস থেকে সাইন আউট করুন
              </button>
            )
          )}
        </div>

        <div className="space-y-3">
          {devices.length === 0 ? (
            <div className="p-4 rounded-2xl bg-[#F7FAF8] border border-slate-200/60 text-xs text-slate-500">
              বর্তমান ব্রাউজার সেশন সক্রিয় রয়েছে।
            </div>
          ) : (
            devices.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200/60 bg-[#F9FCFA]"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#E8F6EE] text-[#006648] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="7" y="2.5" width="10" height="19" rx="2" />
                      <path d="M11 18.5h2" />
                    </svg>
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#0F2920] text-sm">
                        {d.deviceName || "অজ্ঞাত ডিভাইস"}
                      </span>
                      {d.isCurrent && (
                        <span className="bg-[#E2F5EB] text-[#006648] text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          এই ডিভাইস
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-500 block mt-0.5">
                      {d.ipAddress} · সর্বশেষ সক্রিয়:{" "}
                      {new Date(d.lastActive).toLocaleDateString("bn-BD")}
                    </span>
                  </div>
                </div>

                {!d.isCurrent && (
                  confirmRevokeId === d.id ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRevokeDevice(d.id)}
                        className="text-xs text-white bg-rose-600 hover:bg-rose-700 font-bold px-2.5 py-1.5 rounded-lg cursor-pointer"
                      >
                        নিশ্চিত
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRevokeId(null)}
                        className="text-xs text-slate-600 bg-slate-100 px-2.5 py-1.5 rounded-lg cursor-pointer"
                      >
                        বাতিল
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRevokeId(d.id)}
                      className="text-xs text-rose-600 hover:text-rose-800 font-semibold px-2.5 py-1.5 min-h-[38px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-lg"
                    >
                      সাইন আউট
                    </button>
                  )
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Mobile Number Change Step-Up Modal */}
      {isMobileModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-200">
            <h3 className="font-bold text-lg text-gray-900 mb-2">
              মোবাইল নম্বর পরিবর্তন
            </h3>

            {mobileMsg && (
              <div className="mb-3 p-2.5 bg-green-50 text-green-800 text-xs rounded-lg">
                {mobileMsg}
              </div>
            )}
            {mobileErr && (
              <div className="mb-3 p-2.5 bg-red-50 text-red-700 text-xs rounded-lg">
                {mobileErr}
              </div>
            )}

            {mobileStep === "STEP_UP" && (
              <div className="space-y-3">
                <p className="text-xs text-gray-600">
                  নিরাপত্তার স্বার্থে আপনার বর্তমান নম্বরে পাঠানো ৬-সংখ্যার ওটিপি
                  কোডটি লিখুন:
                </p>
                <input
                  type="text"
                  placeholder="৬-সংখ্যার কোড"
                  value={stepUpCode}
                  onChange={(e) => setStepUpCode(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-center tracking-widest font-bold min-h-[48px] focus:ring-2 focus:ring-primary outline-none"
                />
                <button
                  onClick={handleVerifyStepUpOtp}
                  className="w-full bg-primary hover:bg-primary-dark text-white py-3 rounded-lg font-bold min-h-[48px] cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  যাচাই করে এগিয়ে যান
                </button>
              </div>
            )}

            {mobileStep === "NEW_NUM" && (
              <div className="space-y-3">
                <p className="text-xs text-gray-600">
                  আপনার নতুন মোবাইল নম্বর লিখুন:
                </p>
                <input
                  type="tel"
                  placeholder="01XXXXXXXXX"
                  value={newMobile}
                  onChange={(e) => setNewMobile(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg min-h-[48px] focus:ring-2 focus:ring-primary outline-none"
                />
                <button
                  onClick={handleRequestNewMobile}
                  className="w-full bg-primary hover:bg-primary-dark text-white py-3 rounded-lg font-bold min-h-[48px] cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  যাচাইকরণ কোড পাঠান
                </button>
              </div>
            )}

            {mobileStep === "VERIFY" && (
              <div className="space-y-3">
                <p className="text-xs text-gray-600">
                  উভয় নম্বরে পাঠানো কোড দিয়ে চূড়ান্ত যাচাই সম্পন্ন করুন:
                </p>
                <input
                  type="text"
                  placeholder="পুরাতন নম্বরের কোড"
                  value={oldCode}
                  onChange={(e) => setOldCode(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg min-h-[44px] focus:ring-2 focus:ring-primary outline-none"
                />
                <input
                  type="text"
                  placeholder="নতুন নম্বরের কোড"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg min-h-[44px] focus:ring-2 focus:ring-primary outline-none"
                />
                <button
                  onClick={handleFinalizeMobileChange}
                  className="w-full bg-primary hover:bg-primary-dark text-white py-3 rounded-lg font-bold min-h-[48px] cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  নম্বর পরিবর্তন চূড়ান্ত করুন
                </button>
              </div>
            )}

            <button
              onClick={() => setIsMobileModalOpen(false)}
              className="w-full mt-3 border border-gray-300 text-gray-700 py-2.5 rounded-lg text-sm font-semibold min-h-[44px] cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              বাতিল করুন
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
