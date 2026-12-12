"use client";

// Module: Trainee Profile & Trainings Page
// Purpose: Manage personal identity, enrolled courses/batches, assigned trainers, and device sessions
// Key Features: Trainer bio & contacts, multi-device management, step-up verification, 48px touch targets

import React, { useState, useEffect, useCallback } from "react";
import { traineeFetch } from "../../../../lib/trainee-auth";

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

interface ProfileData {
  id: string;
  name: string;
  mobile: string;
  email?: string;
  category: string;
  status: string;
  total_points: number;
  division?: { nameBn?: string; name?: string };
  district?: { nameBn?: string; name?: string };
  upazila?: { nameBn?: string; name?: string };
  union?: { nameBn?: string; name?: string };
  createdAt: string;
}

export default function TraineeProfilePage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [devices, setDevices] = useState<DeviceSession[]>([]);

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
    // 1. Fetch Profile
    traineeFetch("/api/trainee/profile")
      .then((profRes) => (profRes.ok ? profRes.json() : null))
      .then((data) => {
        if (!ignore && data) {
          setProfile(data.profile);
          if (data.trainings) setTrainings(data.trainings);
        }
      })
      .catch(() => {});

    // 2. Fetch Trainings
    traineeFetch("/api/trainee/trainings")
      .then((trainRes) => (trainRes.ok ? trainRes.json() : null))
      .then((tData) => {
        if (!ignore && tData?.trainings) setTrainings(tData.trainings);
      })
      .catch(() => {});

    // 3. Fetch Devices
    traineeFetch("/api/trainee/devices")
      .then((devRes) => (devRes.ok ? devRes.json() : null))
      .then((dData) => {
        if (!ignore && dData) setDevices(dData.devices || []);
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    const cleanup = fetchData();
    return cleanup;
  }, [fetchData]);

  const handleRevokeDevice = async (id: string) => {
    if (!confirm("আপনি কি এই ডিভাইসটি সাইন আউট করতে চান?")) return;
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
    if (!confirm("অন্যান্য সকল ডিভাইস থেকে সাইন আউট করতে চান?")) return;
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

      alert("মোবাইল নম্বর সফলভাবে পরিবর্তিত হয়েছে!");
      setIsMobileModalOpen(false);
      fetchData();
    } catch (e: unknown) {
      setMobileErr(e instanceof Error ? e.message : "যাচাইকরণ ব্যর্থ হয়েছে।");
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          প্রোফাইল ও প্রশিক্ষণ বিবরণ
        </h1>
        <p className="text-sm text-gray-600">
          ব্যক্তিগত তথ্য, ব্যাচ ও প্রশিক্ষক পরিচিতি
        </p>
      </div>

      {/* 1. Personal Information Card */}
      <section className="bg-white border border-slate-200/45 rounded-3xl p-5 sm:p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-5 border-b border-gray-100 pb-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-primary text-white flex items-center justify-center font-bold text-2xl shadow-xs">
              {profile?.name ? profile.name.charAt(0) : "ট্রা"}
            </div>
            <div>
              <h2 className="font-bold text-gray-900 text-lg">
                {profile?.name || "সম্মানিত ট্রেইনি"}
              </h2>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-primary">
                {profile?.status === "ACTIVE"
                  ? "সক্রিয় ট্রেইনি"
                  : profile?.status === "INACTIVE"
                    ? "নিষ্ক্রিয়"
                    : "সক্রিয়"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setIsMobileModalOpen(true);
                setMobileStep("STEP_UP");
                setMobileMsg(null);
                setMobileErr(null);
                handleSendStepUpOtp();
              }}
              className="bg-emerald-50 hover:bg-emerald-100 text-primary border border-emerald-200 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold min-h-[44px] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              মোবাইল নম্বর পরিবর্তন
            </button>
          </div>
        </div>

        {/* Profile Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="p-3 bg-gray-50 rounded-xl">
            <span className="text-xs text-gray-500 block">মোবাইল নম্বর</span>
            <span className="font-bold text-gray-900">
              {profile?.mobile || "প্রযোজ্য নয়"}
            </span>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl">
            <span className="text-xs text-gray-500 block">ইমেইল ঠিকানা</span>
            <span className="font-bold text-gray-900">
              {profile?.email || "সংযুক্ত নেই"}
            </span>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl">
            <span className="text-xs text-gray-500 block">
              ঠিকানা / এলাকা (বিভাগ, জেলা, উপজেলা, ইউনিয়ন)
            </span>
            <span className="font-bold text-gray-900">
              {[
                profile?.union?.nameBn || profile?.union?.name,
                profile?.upazila?.nameBn || profile?.upazila?.name,
                profile?.district?.nameBn || profile?.district?.name,
                profile?.division?.nameBn || profile?.division?.name,
              ]
                .filter(Boolean)
                .join(", ") || "ঢাকা"}
            </span>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl">
            <span className="text-xs text-gray-500 block">ক্যাটাগরি</span>
            <span className="font-bold text-gray-900">
              {profile?.category === "STAFF" ? "স্টাফ" : "প্রশিক্ষণার্থী"}
            </span>
          </div>
        </div>
      </section>

      {/* 2. Enrolled Trainings with Assigned Trainer Info */}
      <section className="bg-white border border-slate-200/45 rounded-3xl p-5 sm:p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-gray-900 text-lg">
              নিবন্ধিত প্রশিক্ষণ ও প্রশিক্ষকবৃন্দ
            </h2>
            <p className="text-xs text-gray-500">
              আপনার বর্তমান ব্যাচ ও দায়িত্বপ্রাপ্ত উস্তাদগণ
            </p>
          </div>
        </div>

        <div className="space-y-5">
          {trainings.map((t) => (
            <div
              key={t.id}
              className="border border-slate-200/60 rounded-2xl p-4 sm:p-5 hover:border-emerald-300 transition-colors bg-[#F7FAF8]/65"
            >
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-bold bg-primary text-white px-2.5 py-0.5 rounded-full">
                      {t.batchName}
                    </span>
                    <span className="text-xs font-semibold text-gray-500">
                      {t.status}
                    </span>
                  </div>
                  <h3 className="font-bold text-gray-900 text-base sm:text-lg">
                    {t.title}
                  </h3>
                </div>

                <div className="text-right">
                  <span className="text-xs text-gray-500 block">অগ্রগতি</span>
                  <span className="text-sm font-bold text-primary">
                    {t.progress}% সম্পন্ন
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-gray-100 rounded-full h-2.5 mb-4 overflow-hidden">
                <div
                  className="bg-primary h-2.5 rounded-full transition-all duration-500"
                  style={{ width: `${t.progress}%` }}
                ></div>
              </div>

              <div className="text-xs sm:text-sm text-gray-600 mb-4 space-y-1">
                <p>ভেন্যু: {t.venue}</p>
                <p>সূচি: {t.schedule}</p>
              </div>

              {/* Assigned Trainers Section */}
              <div className="mt-4 pt-4 border-t border-gray-100">
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                  দায়িত্বপ্রাপ্ত প্রশিক্ষকবৃন্দ
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {t.trainers.map((tr) => (
                    <div
                      key={tr.id}
                      className="flex items-start gap-3 p-3 rounded-xl bg-surface-subtle border border-border"
                    >
                      <div className="w-10 h-10 rounded-full bg-emerald-100 text-primary flex items-center justify-center font-bold text-base shrink-0">
                        {tr.name.charAt(0)}
                      </div>
                      <div>
                        <h5 className="font-bold text-gray-900 text-sm">
                          {tr.name}
                        </h5>
                        <p className="text-xs text-gray-600 leading-tight mb-1">
                          {tr.bio}
                        </p>
                        {tr.contact && (
                          <span className="text-[11px] text-primary font-medium block">
                            {tr.contact}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Active Device Sessions */}
      <section className="bg-white border border-slate-200/45 rounded-3xl p-5 sm:p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
          <div>
            <h2 className="font-bold text-gray-900 text-lg">
              নিরাপদ ডিভাইস সেশন
            </h2>
            <p className="text-xs text-gray-500">
              আপনার অ্যাকাউন্টে যুক্ত থাকা সক্রিয় ফোন ও কম্পিউটারসমূহ
            </p>
          </div>
          {devices.length > 1 && (
            <button
              onClick={handleRevokeAllOtherDevices}
              className="text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold px-3 py-2 rounded-lg min-h-[40px] cursor-pointer"
            >
              অন্যান্য সব ডিভাইস থেকে সাইন আউট করুন
            </button>
          )}
        </div>

        <div className="space-y-3">
          {devices.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between p-3.5 rounded-xl border border-gray-200 bg-white"
            >
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-xs font-semibold text-gray-700">
                  {d.deviceName?.includes("Mobile") ? "Phone" : "PC"}
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900 text-sm">
                      {d.deviceName || "অজ্ঞাত ডিভাইস"}
                    </span>
                    {d.isCurrent && (
                      <span className="bg-emerald-100 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                        এই ডিভাইস
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-gray-500 block">
                    আইপি: {d.ipAddress} • সর্বশেষ সক্রিয়:{" "}
                    {new Date(d.lastActive).toLocaleDateString("bn-BD")}
                  </span>
                </div>
              </div>

              {!d.isCurrent && (
                <button
                  onClick={() => handleRevokeDevice(d.id)}
                  className="text-xs text-red-600 hover:text-red-800 font-semibold px-2 py-1 min-h-[40px] cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none rounded"
                >
                  সাইন আউট
                </button>
              )}
            </div>
          ))}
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
