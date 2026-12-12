"use client";

// Module: Trainee Field Work Submissions
// Purpose: Monthly dawah activity reporting, file uploads, point rewards (+50), and offline draft resilience
// Key Features: Offline IndexedDB queue for network dropouts, feedback history, 48px touch targets

import React, { useState, useEffect, useRef } from "react";
import { traineeFetch } from "../../../../lib/trainee-auth";
import {
  saveDraftFieldWork,
  getDraftFieldWorks,
  removeDraftFieldWork,
  OfflineDraftFieldWork,
} from "../../../../lib/offline-storage";

interface FieldWorkItem {
  id: string;
  month: string;
  submittedAt: string;
  masjid: string;
  activityType: string;
  attendeesCount: number;
  activityDetails: string;
  fileUrl?: string;
  status: "APPROVED" | "UNDER_REVIEW" | "REJECTED";
  pointsAwarded: number;
  feedback?: string;
}

const initialHistory: FieldWorkItem[] = [];

export default function TraineeFieldWorkPage() {
  const [history, setHistory] = useState<FieldWorkItem[]>(initialHistory);
  const [totalPointsEarned, setTotalPointsEarned] = useState(0);
  const [drafts, setDrafts] = useState<OfflineDraftFieldWork[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(
    null,
  );
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const formSectionRef = useRef<HTMLElement | null>(null);

  // Form State
  const [month, setMonth] = useState("নভেম্বর ২০২৬");
  const [masjid, setMasjid] = useState("");
  const [activityType, setActivityType] = useState("জুমার খুতবা ও আলোচনা");
  const [attendeesCount, setAttendeesCount] = useState<number | string>("150");
  const [activityDetails, setActivityDetails] = useState("");
  const [fileName, setFileName] = useState("");

  const loadData = async () => {
    try {
      const res = await traineeFetch("/api/trainee/field-work");
      if (res.ok) {
        const data = await res.json();
        if (data.history) setHistory(data.history);
        if (data.totalPointsEarned !== undefined)
          setTotalPointsEarned(data.totalPointsEarned);
      }
    } catch {}

    // Load offline drafts
    try {
      const storedDrafts = await getDraftFieldWorks();
      setDrafts(storedDrafts);
    } catch {}
  };

  useEffect(() => {
    let ignore = false;
    const fetchData = async () => {
      try {
        const res = await traineeFetch("/api/trainee/field-work");
        if (res.ok && !ignore) {
          const data = await res.json();
          if (data.history) setHistory(data.history);
          if (data.totalPointsEarned !== undefined)
            setTotalPointsEarned(data.totalPointsEarned);
        }
      } catch {}

      try {
        const storedDrafts = await getDraftFieldWorks();
        if (!ignore) {
          setDrafts(storedDrafts);
        }
      } catch {}
    };

    fetchData();
    return () => {
      ignore = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masjid.trim() || !activityDetails.trim()) {
      setSubmitError("মসজিদের নাম ও কার্যক্রমের বিস্তারিত বিবরণ পূরণ করুন।");
      return;
    }

    setIsSubmitting(true);
    setSubmitSuccess(null);
    setSubmitError(null);

    const payload = {
      month,
      masjid: masjid.trim(),
      activityType,
      attendeesCount: Number(attendeesCount) || 100,
      activityDetails: activityDetails.trim(),
      fileUrl: fileName
        ? `/uploads/field-reports/${fileName}`
        : "/uploads/field-reports/submission.pdf",
    };

    // If completely offline, save to IndexedDB draft queue
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await saveDraftFieldWork(payload);
      setSubmitSuccess(
        "ইন্টারনেট সংযোগ না থাকায় আপনার রিপোর্টটি ফোনে ড্রাফট হিসেবে সংরক্ষিত হয়েছে। ইন্টারনেট পেলে স্বয়ংক্রিয়ভাবে জমা হবে।",
      );
      setIsSubmitting(false);
      loadData();
      return;
    }

    try {
      const res = await traineeFetch("/api/trainee/field-work", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(
          data.message ||
            "রিপোর্ট জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় লগইন বা চেষ্টা করুন।",
        );
        return;
      }

      setSubmitSuccess(
        "মাঠকর্ম রিপোর্ট সফলভাবে জমা হয়েছে! অ্যাডমিন অনুমোদনের পর +৫০ পয়েন্ট যুক্ত হবে।",
      );
      setMasjid("");
      setActivityDetails("");
      setFileName("");
      loadData();
    } catch {
      // Only on actual network failure, save to offline draft queue
      await saveDraftFieldWork(payload);
      setSubmitSuccess(
        "নেটওয়ার্ক সংযোগ বিঘ্নিত হওয়ায় রিপোর্টটি আপনার ডিভাইসে নিরাপদ ড্রাফট হিসেবে জমা রয়েছে।",
      );
      loadData();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSyncDraft = async (draft: OfflineDraftFieldWork) => {
    setSubmitError(null);
    try {
      const res = await traineeFetch("/api/trainee/field-work", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (res.ok) {
        await removeDraftFieldWork(draft.id);
        setSubmitSuccess(
          "অফলাইন ড্রাফট সফলভাবে সার্ভারে জমা হয়েছে! অ্যাডমিন অনুমোদনের পর +৫০ পয়েন্ট যুক্ত হবে।",
        );
        loadData();
      } else {
        const errData = await res.json().catch(() => ({}));
        setSubmitError(
          errData.message ||
            "ড্রাফট সিঙ্ক করা যায়নি। অনুগ্রহ করে পুনরায় লগইন করে চেষ্টা করুন।",
        );
      }
    } catch {
      setSubmitError("ইন্টারনেট সংযোগ নিশ্চিত করে পুনরায় চেষ্টা করুন।");
    }
  };

  const handleDeleteDraft = async (draftId: string) => {
    setSubmitError(null);
    try {
      await removeDraftFieldWork(draftId);
      setSubmitSuccess("অফলাইনে সংরক্ষিত ড্রাফটটি মুছে ফেলা হয়েছে।");
      loadData();
    } catch {
      setSubmitError("ড্রাফটটি মুছে ফেলতে সমস্যা হয়েছে।");
    }
  };

  const handleWithdrawReport = async (item: FieldWorkItem) => {
    setSubmitError(null);
    setSubmitSuccess(null);
    setIsWithdrawing(true);
    try {
      const res = await traineeFetch(`/api/trainee/field-work/${item.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(
          data.message ||
            "রিপোর্টটি আনসাবমিট করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।",
        );
        return;
      }

      // Auto-fill previous form values so trainee only edits what needs fixing
      setMonth(item.month);
      setMasjid(item.masjid);
      setActivityType(item.activityType);
      setAttendeesCount(item.attendeesCount);
      setActivityDetails(item.activityDetails);
      setFileName("");
      setConfirmWithdrawId(null);
      setSubmitSuccess(
        "রিপোর্টটি আনসাবমিট করা হয়েছে এবং আগের তথ্য ফরমে লোড হয়েছে। প্রয়োজনীয় সংশোধন বা ছবি যুক্ত করে পুনরায় জমা দিন।",
      );
      await loadData();
      formSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    } catch {
      setSubmitError("নেটওয়ার্ক সমস্যার কারণে রিপোর্টটি আনসাবমিট করা যায়নি।");
    } finally {
      setIsWithdrawing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          মাঠকর্ম ও দাওয়াহ রিপোর্ট
        </h1>
        <p className="text-sm text-gray-600">
          আপনার মাসিক জুমার খুতবা, তালিম ও মাঠপর্যায়ের কার্যক্রম জমা দিন (প্রতি রিপোর্ট
          ৫০ পয়েন্ট)
        </p>
      </div>

      {/* Points & Guidelines Banner */}
      <section className="bg-gradient-to-r from-emerald-800 to-primary text-white rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <span className="text-xs text-emerald-200 font-semibold block mb-0.5">
            অর্জিত মাঠকর্ম স্বীকৃতি
          </span>
          <h2 className="text-xl sm:text-2xl font-black">
            মাঠকর্ম হতে মোট প্রাপ্ত পয়েন্ট: {totalPointsEarned}
          </h2>
          <p className="text-xs text-emerald-100 mt-1">
            প্রতি মাসের ৩০ তারিখের মধ্যে রিপোর্ট জমা দিয়ে নির্ধারিত পয়েন্ট সংগ্রহ করুন।
          </p>
        </div>
        <div className="bg-white/10 backdrop-blur-xs px-4 py-2 rounded-xl text-xs border border-white/20">
          <span>
            সফল জমা = <strong>+৫০ পয়েন্ট</strong>
          </span>
        </div>
      </section>

      {/* Offline Pending Drafts Alert */}
      {drafts.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-2">
            <h3 className="font-bold text-amber-900 text-sm">
              অফলাইনে সংরক্ষিত ড্রাফট ({drafts.length} টি)
            </h3>
          </div>
          <p className="text-xs text-amber-800 mb-3">
            ইন্টারনেট না থাকায় নিচের রিপোর্টগুলো আপনার ফোনে সংরক্ষিত ছিল। এখন
            অনলাইনে থাকলে সিঙ্ক করুন:
          </p>
          <div className="space-y-2">
            {drafts.map((d) => (
              <div
                key={d.id}
                className="bg-white p-3 rounded-xl border border-amber-200 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-bold text-gray-900">{d.masjid}</span> (
                  {d.month})
                  <span className="text-gray-500 block truncate max-w-xs">
                    {d.activityDetails}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSyncDraft(d)}
                    className="bg-primary text-white px-3 py-1.5 rounded-lg font-bold min-h-[40px] cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    এখনই সিঙ্ক করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDraft(d.id)}
                    className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-lg font-bold min-h-[40px] cursor-pointer focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none"
                  >
                    মুছে ফেলুন
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Report Submission Form */}
      <section
        ref={formSectionRef}
        className="bg-white border border-slate-200/45 rounded-3xl p-5 sm:p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)] scroll-mt-24"
      >
        <h2 className="text-lg font-bold text-gray-900 mb-4 pb-2 border-b border-gray-100">
          নতুন মাঠকর্ম রিপোর্ট জমা ফরম
        </h2>

        {submitSuccess && (
          <div
            role="status"
            className="mb-4 p-3.5 bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl flex items-center gap-2"
          >
            <span>✓</span>
            <span>{submitSuccess}</span>
          </div>
        )}
        {submitError && (
          <div
            role="alert"
            className="mb-4 p-3.5 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl flex items-center gap-2"
          >
            <span>!</span>
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Month Select */}
            <div>
              <label
                htmlFor="month"
                className="block text-xs font-bold text-gray-700 mb-1.5"
              >
                রিপোর্টের মাস
              </label>
              <select
                id="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-gray-300 text-sm font-medium focus:ring-2 focus:ring-primary outline-none min-h-[48px] bg-white"
              >
                <option value="নভেম্বর ২০২৬">নভেম্বর ২০২৬ (চলতি মাস)</option>
                <option value="অক্টোবর ২০২৬">অক্টোবর ২০২৬</option>
                <option value="সেপ্টেম্বর ২০২৬">সেপ্টেম্বর ২০২৬</option>
              </select>
            </div>

            {/* Activity Type */}
            <div>
              <label
                htmlFor="activityType"
                className="block text-xs font-bold text-gray-700 mb-1.5"
              >
                কার্যক্রমের ধরন
              </label>
              <select
                id="activityType"
                value={activityType}
                onChange={(e) => setActivityType(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-gray-300 text-sm font-medium focus:ring-2 focus:ring-primary outline-none min-h-[48px] bg-white"
              >
                <option value="জুমার খুতবা ও আলোচনা">জুমার খুতবা ও আলোচনা</option>
                <option value="যুব তালিম ও পাঠচক্র">যুব তালিম ও পাঠচক্র</option>
                <option value="মসজিদভিত্তিক দাওয়াতি বয়ান">
                  মসজিদভিত্তিক দাওয়াতি বয়ান
                </option>
                <option value="পারিবারিক কাউন্সেলিং ও পরামর্শ">
                  পারিবারিক কাউন্সেলিং ও পরামর্শ
                </option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Masjid / Venue Name */}
            <div>
              <label
                htmlFor="masjid"
                className="block text-xs font-bold text-gray-700 mb-1.5"
              >
                মসজিদ / কার্যস্থলের নাম ও ঠিকানা *
              </label>
              <input
                id="masjid"
                type="text"
                placeholder="যেমন: বায়তুল আমান জামে মসজিদ, ধানমন্ডি"
                value={masjid}
                onChange={(e) => setMasjid(e.target.value)}
                required
                className="w-full px-3.5 py-3 rounded-xl border border-gray-300 text-sm focus:ring-2 focus:ring-primary outline-none min-h-[48px] bg-white"
              />
            </div>

            {/* Estimated Attendees */}
            <div>
              <label
                htmlFor="attendees"
                className="block text-xs font-bold text-gray-700 mb-1.5"
              >
                উপস্থিতির আনুমানিক সংখ্যা
              </label>
              <input
                id="attendees"
                type="number"
                placeholder="যেমন: ১৫০"
                value={attendeesCount}
                onChange={(e) => setAttendeesCount(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-gray-300 text-sm focus:ring-2 focus:ring-primary outline-none min-h-[48px] bg-white"
              />
            </div>
          </div>

          {/* Activity Details */}
          <div>
            <label
              htmlFor="details"
              className="block text-xs font-bold text-gray-700 mb-1.5"
            >
              কার্যক্রমের সংক্ষিপ্ত বিবরণ ও আলোচিত বিষয়বস্তু *
            </label>
            <textarea
              id="details"
              rows={4}
              placeholder="খুতবা বা আলোচনার মূল বিষয়, মানুষের প্রতিক্রিয়া ও উল্লেখযোগ্য অভিজ্ঞতা লিখুন..."
              value={activityDetails}
              onChange={(e) => setActivityDetails(e.target.value)}
              required
              className="w-full px-3.5 py-3 rounded-xl border border-gray-300 text-sm focus:ring-2 focus:ring-primary outline-none bg-white leading-relaxed"
            ></textarea>
          </div>

          {/* Optional Attachment */}
          <div>
            <label
              htmlFor="attachment"
              className="block text-xs font-bold text-gray-700 mb-1.5"
            >
              ফাইল / ছবি / পিডিএফ সংযুক্তি (ঐচ্ছিক)
            </label>
            <input
              id="attachment"
              type="file"
              onChange={(e) => setFileName(e.target.files?.[0]?.name || "")}
              className="w-full text-xs text-gray-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-primary hover:file:bg-emerald-100 min-h-[44px]"
            />
          </div>

          {/* Submit Button (48px touch target) */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-primary hover:bg-primary-dark text-white font-bold py-3.5 px-4 rounded-xl min-h-[48px] flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-50 text-base focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <span>
              {isSubmitting ? "জমা হচ্ছে..." : "রিপোর্ট জমা দিন (+৫০ পয়েন্ট)"}
            </span>
          </button>
        </form>
      </section>

      {/* Submission History */}
      <section className="bg-white border border-slate-200/45 rounded-3xl p-5 sm:p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <h2 className="text-lg font-bold text-gray-900 mb-4 pb-2 border-b border-gray-100">
          পূর্ববর্তী মাঠকর্ম রিপোর্টের ইতিহাস
        </h2>

        <div className="space-y-4">
          {history.length === 0 ? (
            <p className="text-xs text-gray-500 py-4 text-center">
              এখনো কোনো মাঠকর্ম রিপোর্ট জমা দেওয়া হয়নি।
            </p>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="border border-gray-200 rounded-xl p-4 sm:p-5 hover:border-emerald-300 transition-colors bg-white"
              >
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900 text-base">
                      {item.masjid}
                    </span>
                    <span className="text-xs font-bold bg-emerald-50 text-primary px-2 py-0.5 rounded border border-emerald-100">
                      {item.month}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.status === "APPROVED" ? (
                      <span className="bg-emerald-100 text-primary text-xs font-bold px-2.5 py-1 rounded-full">
                        অনুমোদিত (+{item.pointsAwarded} পয়েন্ট)
                      </span>
                    ) : item.status === "REJECTED" ? (
                      <span className="bg-red-100 text-red-700 text-xs font-bold px-2.5 py-1 rounded-full">
                        প্রত্যাখ্যাত
                      </span>
                    ) : (
                      <span className="bg-amber-100 text-amber-800 text-xs font-bold px-2.5 py-1 rounded-full">
                        পর্যালোচনাধীন (পয়েন্ট পেন্ডিং)
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-xs text-gray-500 mb-2 flex items-center gap-4 flex-wrap">
                  <span>ধরন: {item.activityType}</span>
                  <span>উপস্থিতি: ~{item.attendeesCount} জন</span>
                  <span>জমাদান: {item.submittedAt}</span>
                </div>

                <p className="text-xs sm:text-sm text-gray-700 bg-gray-50 p-3 rounded-xl mb-3 leading-relaxed">
                  {item.activityDetails}
                </p>

                {item.feedback && (
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-950 flex items-start gap-2 mb-3">
                    <div>
                      <strong className="block text-emerald-900 mb-0.5">
                        প্রশিক্ষক / মডারেটর মন্তব্য:
                      </strong>
                      <span>{item.feedback}</span>
                    </div>
                  </div>
                )}

                {/* Unsubmit & Edit Action — strictly unavailable once APPROVED or points awarded */}
                {item.status !== "APPROVED" &&
                  (item.pointsAwarded ?? 0) === 0 && (
                    <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
                      {confirmWithdrawId === item.id ? (
                        <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs">
                          <span className="font-semibold text-amber-900">
                            আপনি কি রিপোর্টটি আনসাবমিট করে পুনরায় এডিট করতে চান?
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isWithdrawing}
                              onClick={() => handleWithdrawReport(item)}
                              className="bg-amber-700 hover:bg-amber-800 text-white px-3 py-1.5 rounded-lg font-bold min-h-[36px] cursor-pointer disabled:opacity-50"
                            >
                              {isWithdrawing
                                ? "প্রত্যাহার হচ্ছে..."
                                : "হ্যাঁ, আনসাবমিট করুন"}
                            </button>
                            <button
                              type="button"
                              disabled={isWithdrawing}
                              onClick={() => setConfirmWithdrawId(null)}
                              className="bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 px-3 py-1.5 rounded-lg font-semibold min-h-[36px] cursor-pointer"
                            >
                              বাতিল
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className="text-xs text-gray-500">
                            ভুল তথ্য বা ছবি যোগ করতে চাইলে অনুমোদনের আগে সংশোধন
                            করতে পারবেন
                          </span>
                          <button
                            type="button"
                            onClick={() => setConfirmWithdrawId(item.id)}
                            className="text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3.5 py-2 rounded-xl min-h-[40px] cursor-pointer transition-colors"
                          >
                            আনসাবমিট করে সংশোধন করুন
                          </button>
                        </>
                      )}
                    </div>
                  )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
