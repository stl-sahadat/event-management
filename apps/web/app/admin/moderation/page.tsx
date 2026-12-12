"use client";
/* eslint-disable @next/next/no-img-element */

// Module: Activity Moderation & Verification Console
// Purpose: Administrative inspection gallery, Big image viewer with perceptual hash & EXIF audit,
//          automated point reversal on cancellation, polite SMS notification, and random call-back sampling.

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { getCsrfToken } from "../../../lib/csrf";
import { CloseIcon, KhatamMark } from "@/components/admin/AdminIcons";

interface SubmissionPhoto {
  id: string;
  url: string;
  pHash: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  mimeType?: string;
  exifDate?: string;
}

interface TraineeProfile {
  id: string;
  name: string;
  mobile: string;
  category?: string;
  district?: { name: string } | null;
}

interface SubmissionItem {
  id: string;
  profileId: string;
  profile?: TraineeProfile;
  activityCode: string;
  title: string;
  description?: string;
  photoUrl?: string;
  pHash?: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "NEEDS_REVIEW";
  pointsAwarded: number;
  isSuspicious: boolean;
  suspiciousReasons?: string[];
  autoVerified: boolean;
  source: string;
  isMonthlyReport: boolean;
  reportMonth?: string;
  capturedAt?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  rejectionReason?: string;
  createdAt: string;
  photos?: SubmissionPhoto[];
}

interface RandomSampleItem {
  submissionId: string;
  profileId: string;
  traineeName: string;
  mobile: string;
  district?: string;
  activityCode: string;
  title: string;
  photoUrl?: string;
  pointsAwarded: number;
  submittedAt: string;
}

export default function ModerationConsolePage() {
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [activeTab, setActiveTab] = useState<
    "ALL" | "NEEDS_REVIEW" | "APPROVED" | "CANCELLED"
  >("ALL");
  const [selectedActivity, setSelectedActivity] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [districtFilter, setDistrictFilter] = useState<string>("");

  // Modals & Active Selections
  const [selectedSubmission, setSelectedSubmission] =
    useState<SubmissionItem | null>(null);
  const [cancellingSubmission, setCancellingSubmission] =
    useState<SubmissionItem | null>(null);
  const [cancellationReason, setCancellationReason] = useState<string>("");
  const [notifyTrainee, setNotifyTrainee] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Bulk Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Random Sampling Modal
  const [isSamplingModalOpen, setIsSamplingModalOpen] =
    useState<boolean>(false);
  const [sampleSize, setSampleSize] = useState<number>(5);
  const [samplePercentage, setSamplePercentage] = useState<number>(10);
  const [sampleMode, setSampleMode] = useState<"COUNT" | "PERCENTAGE">("COUNT");
  const [sampledItems, setSampledItems] = useState<RandomSampleItem[]>([]);
  const [samplingLoading, setSamplingLoading] = useState<boolean>(false);

  // Re-usable Fetch Callback
  const fetchSubmissions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let endpoint = "/api/admin/activities/submissions?limit=100";
      if (activeTab === "NEEDS_REVIEW") {
        endpoint = "/api/admin/activities/submissions/needs-review?limit=100";
      } else if (activeTab !== "ALL") {
        endpoint += `&status=${activeTab}`;
      }
      if (selectedActivity) {
        endpoint += `&activityCode=${encodeURIComponent(selectedActivity)}`;
      }

      const res = await fetch(endpoint, {
        headers: {
          Accept: "application/json",
        },
      });

      if (!res.ok) {
        throw new Error(`Failed to fetch submissions (${res.status})`);
      }

      const data = await res.json();
      setSubmissions(data.items || []);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "সাবমিশন তালিকা লোড করতে সমস্যা হয়েছে।";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedActivity]);

  useEffect(() => {
    let ignore = false;

    const loadData = async () => {
      try {
        let endpoint = "/api/admin/activities/submissions?limit=100";
        if (activeTab === "NEEDS_REVIEW") {
          endpoint = "/api/admin/activities/submissions/needs-review?limit=100";
        } else if (activeTab !== "ALL") {
          endpoint += `&status=${activeTab}`;
        }
        if (selectedActivity) {
          endpoint += `&activityCode=${encodeURIComponent(selectedActivity)}`;
        }

        const res = await fetch(endpoint, {
          headers: {
            Accept: "application/json",
          },
        });

        if (ignore) return;

        if (!res.ok) {
          throw new Error(`Failed to fetch submissions (${res.status})`);
        }

        const data = await res.json();
        setSubmissions(data.items || []);
      } catch (err: unknown) {
        if (!ignore) {
          const msg =
            err instanceof Error
              ? err.message
              : "সাবমিশন তালিকা লোড করতে সমস্যা হয়েছে।";
          setError(msg);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      ignore = true;
    };
  }, [activeTab, selectedActivity]);

  // Filtered List Client-Side (Search & District)
  const filteredSubmissions = useMemo(() => {
    return submissions.filter((item) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const nameMatch = item.profile?.name?.toLowerCase().includes(query);
        const mobileMatch = item.profile?.mobile?.includes(query);
        const titleMatch = item.title?.toLowerCase().includes(query);
        if (!nameMatch && !mobileMatch && !titleMatch) return false;
      }
      if (districtFilter.trim()) {
        const dist = item.profile?.district?.name?.toLowerCase() || "";
        if (!dist.includes(districtFilter.toLowerCase())) return false;
      }
      return true;
    });
  }, [submissions, searchQuery, districtFilter]);

  // KPIs
  const kpis = useMemo(() => {
    const total = submissions.length;
    const needsReview = submissions.filter(
      (s) => s.status === "NEEDS_REVIEW" || s.isSuspicious,
    ).length;
    const approved = submissions.filter((s) => s.status === "APPROVED").length;
    const cancelled = submissions.filter(
      (s) => s.status === "CANCELLED",
    ).length;
    const pointsTotal = submissions.reduce(
      (sum, s) => sum + (s.pointsAwarded || 0),
      0,
    );
    return { total, needsReview, approved, cancelled, pointsTotal };
  }, [submissions]);

  // Handle Cancellation Submission
  const handleConfirmCancel = async () => {
    if (!cancellingSubmission || !cancellationReason.trim()) {
      alert("বাতিলকরণের জন্য স্পষ্ট কারণ উল্লেখ করা আবশ্যক।");
      return;
    }

    setActionLoading(true);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(
        `/api/admin/activities/submissions/${cancellingSubmission.id}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-csrf-token": csrf,
          },
          body: JSON.stringify({
            reason: cancellationReason.trim(),
            notifyTrainee,
          }),
        },
      );

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.message || "বাতিলকরণ ব্যর্থ হয়েছে");
      }

      alert("সাবমিশনটি সফলভাবে বাতিল করা হয়েছে এবং পয়েন্ট সমন্বয় করা হয়েছে।");
      setCancellingSubmission(null);
      setCancellationReason("");
      fetchSubmissions();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "বাতিলকরণ প্রক্রিয়া ব্যর্থ হয়েছে";
      alert(`ত্রুটি: ${msg}`);
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Individual Quick Approval
  const handleApprove = async (id: string) => {
    if (!confirm("আপনি কি এই কার্যক্রমটি অনুমোদন এবং পয়েন্ট প্রদান করতে চান?"))
      return;
    setActionLoading(true);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(
        `/api/admin/activities/submissions/${id}/review`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-csrf-token": csrf,
          },
          body: JSON.stringify({
            approved: true,
            reason: "এডমিন কর্তৃক অনুমোদিত",
          }),
        },
      );

      if (!res.ok) {
        throw new Error("অনুমোদন ব্যর্থ হয়েছে");
      }

      alert("কার্যক্রম অনুমোদিত এবং পয়েন্ট যুক্ত হয়েছে।");
      fetchSubmissions();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "অনুমোদন প্রক্রিয়া ব্যর্থ হয়েছে";
      alert(`ত্রুটি: ${msg}`);
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Bulk Action
  const handleBulkAction = async (action: "APPROVE" | "CANCEL") => {
    if (selectedIds.length === 0) return;
    const actionLabel = action === "APPROVE" ? "অনুমোদন" : "বাতিল";

    let reason = "এডমিন কর্তৃক বাল্ক প্রসেসিং";
    if (action === "CANCEL") {
      const inputReason = prompt("নির্বাচিত সাবমিশনগুলো বাতিলের কারণ লিখুন:");
      if (!inputReason || !inputReason.trim()) {
        alert("বাতিলের কারণ বাধ্যতামূলক।");
        return;
      }
      reason = inputReason.trim();
    } else {
      if (
        !confirm(
          `আপনি কি নির্বাচিত ${selectedIds.length}টি সাবমিশন ${actionLabel} করতে চান?`,
        )
      )
        return;
    }

    setActionLoading(true);
    try {
      const csrf = getCsrfToken();
      const res = await fetch("/api/admin/activities/submissions/bulk-action", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrf,
        },
        body: JSON.stringify({
          action,
          submissionIds: selectedIds,
          reason,
          notifyTrainee: true,
        }),
      });

      if (!res.ok) {
        throw new Error("বাল্ক অপারেশন সম্পন্ন করা যায়নি");
      }

      alert(
        `সফলভাবে ${selectedIds.length}টি সাবমিশন ${actionLabel} সম্পন্ন হয়েছে।`,
      );
      setSelectedIds([]);
      fetchSubmissions();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "বাল্ক অপারেশন সম্পন্ন করা যায়নি";
      alert(`ত্রুটি: ${msg}`);
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Random Sampling Generation
  const handleGenerateSample = async () => {
    setSamplingLoading(true);
    try {
      const csrf = getCsrfToken();
      const payload: Record<string, unknown> = {
        status: "APPROVED",
      };
      if (selectedActivity) payload.activityCode = selectedActivity;

      if (sampleMode === "COUNT") {
        payload.sampleSize = sampleSize;
      } else {
        payload.percentage = samplePercentage;
      }

      const res = await fetch(
        "/api/admin/activities/submissions/random-sample",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-csrf-token": csrf,
          },
          body: JSON.stringify(payload),
        },
      );

      if (!res.ok) {
        throw new Error("র‍্যান্ডম স্যাম্পল তৈরি ব্যর্থ হয়েছে");
      }

      const data = await res.json();
      setSampledItems(data.items || []);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "র‍্যান্ডম স্যাম্পল তৈরি ব্যর্থ হয়েছে";
      alert(`ত্রুটি: ${msg}`);
    } finally {
      setSamplingLoading(false);
    }
  };

  // Helper activity name in Bangla
  const getActivityNameBn = (code: string) => {
    switch (code) {
      case "CLEANUP_CAMPAIGN":
        return "পরিচ্ছন্নতা অভিযান (+২০)";
      case "KHUTBA":
        return "জুমার খুতবা (+৫)";
      case "TREE_PLANTING":
        return "বৃক্ষরোপণ (+২০)";
      case "ONLINE_CLASS":
        return "অনলাইন ক্লাস (+২০)";
      case "HALAQA":
        return "তালিম / হালাকা (+১৫)";
      default:
        return code;
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Header & Title */}
      <div className="mb-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2920] tracking-tight flex items-center gap-2.5">
              <KhatamMark className="w-6 h-6 text-[#007A3D] shrink-0" />
              <span>কার্যক্রম যাচাই ও মডারেশন কনসোল</span>
            </h1>
            <p className="mt-1 text-sm text-[#3F564C]">
              মাঠ পর্যায়ের ছবি যাচাই, পারসেপচুয়াল হ্যাশ অডিট, স্বয়ংক্রিয় পয়েন্ট
              রিভার্সাল ও র্যান্ডম কল-ব্যাক ভেরিফিকেশন।
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSamplingModalOpen(true)}
              className="inline-flex items-center px-4 py-2 border border-[#007A3D] text-sm font-medium rounded-lg text-[#005C2E] bg-[#EBF5EF] hover:bg-[#007A3D]/15 shadow-xs transition cursor-pointer"
            >
              কল-ব্যাক স্যাম্পলিং টুল
            </button>
            <button
              onClick={() => fetchSubmissions()}
              className="inline-flex items-center px-4 py-2 border border-[#0F2920]/15 text-sm font-medium rounded-lg text-[#0F2920] bg-white hover:bg-[#FAF7F1] shadow-xs transition cursor-pointer"
            >
              রিফ্রেশ
            </button>
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-6">
          <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
            <span className="text-xs font-medium text-[#3F564C]">
              মোট সাবমিশন
            </span>
            <p className="text-2xl font-bold text-[#0F2920] mt-1">
              {kpis.total}
            </p>
          </div>
          <div
            className={`p-4 rounded-xl border shadow-sm ${kpis.needsReview > 0 ? "bg-[#FEF3C7] border-[#B45309]/30" : "bg-white border-[#0F2920]/12"}`}
          >
            <span className="text-xs font-medium text-[#92400E] flex items-center gap-1.5">
              {kpis.needsReview > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#B45309] inline-block" />
              )}
              পর্যালোচনা প্রয়োজন
            </span>
            <p className="text-2xl font-bold text-[#92400E] mt-1">
              {kpis.needsReview}
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
            <span className="text-xs font-medium text-[#005C2E]">অনুমোদিত</span>
            <p className="text-2xl font-bold text-[#007A3D] mt-1">
              {kpis.approved}
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
            <span className="text-xs font-medium text-[#991B1B]">বাতিলকৃত</span>
            <p className="text-2xl font-bold text-[#991B1B] mt-1">
              {kpis.cancelled}
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
            <span className="text-xs font-medium text-[#92400E]">
              প্রদত্ত মোট পয়েন্ট
            </span>
            <p className="text-2xl font-bold text-[#0F2920] mt-1">
              +{kpis.pointsTotal}
            </p>
          </div>
        </div>
      </div>

      <div>
        {/* Navigation Tabs & Filter Bar */}
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm mb-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#0F2920]/10 pb-4">
            {/* Tabs */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setActiveTab("ALL")}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${activeTab === "ALL" ? "bg-[#007A3D] text-white" : "bg-[#FAF7F1] text-[#3F564C] border border-[#0F2920]/12 hover:bg-[#EBF5EF]"}`}
              >
                সকল কার্যক্রম ({kpis.total})
              </button>
              <button
                onClick={() => setActiveTab("NEEDS_REVIEW")}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-1.5 cursor-pointer ${activeTab === "NEEDS_REVIEW" ? "bg-[#B45309] text-white" : "bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]"}`}
              >
                <span>পর্যালোচনা কিউ</span>
                {kpis.needsReview > 0 && (
                  <span className="bg-[#B91C1C] text-white text-xs px-1.5 py-0.5 rounded-full font-bold">
                    {kpis.needsReview}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("APPROVED")}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${activeTab === "APPROVED" ? "bg-[#005C2E] text-white" : "bg-[#EBF5EF] text-[#005C2E] hover:bg-[#007A3D]/15"}`}
              >
                অনুমোদিত ({kpis.approved})
              </button>
              <button
                onClick={() => setActiveTab("CANCELLED")}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${activeTab === "CANCELLED" ? "bg-[#991B1B] text-white" : "bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]"}`}
              >
                বাতিলকৃত ({kpis.cancelled})
              </button>
            </div>

            {/* Activity Dropdown Filter */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#3F564C]">
                অ্যাক্টিভিটি:
              </label>
              <select
                value={selectedActivity}
                onChange={(e) => setSelectedActivity(e.target.value)}
                className="text-sm border border-[#0F2920]/20 rounded-lg px-2.5 py-1.5 bg-white text-[#0F2920] focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
              >
                <option value="">সবগুলো কার্যক্রম</option>
                <option value="CLEANUP_CAMPAIGN">পরিচ্ছন্নতা অভিযান</option>
                <option value="KHUTBA">জুমার খুতবা</option>
                <option value="TREE_PLANTING">বৃক্ষরোপণ</option>
                <option value="ONLINE_CLASS">অনলাইন ক্লাস</option>
                <option value="HALAQA">তালিম / হালাকা</option>
              </select>
            </div>
          </div>

          {/* Search & District Filter Inputs */}
          <div className="flex flex-col sm:flex-row items-center gap-3 pt-4">
            <div className="relative flex-1 w-full">
              <input
                type="text"
                placeholder="ইমামের নাম, মোবাইল নম্বর বা শিরোনাম খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-sm border border-[#0F2920]/20 rounded-lg pl-9 pr-3 py-2 text-[#0F2920] placeholder-[#3F564C]/70 focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
              />
              <svg
                className="w-3.5 h-3.5 absolute left-3 top-3 text-[#3F564C] pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
            <div className="w-full sm:w-64">
              <input
                type="text"
                placeholder="জেলা ফিল্টার (যেমন: ঢাকা, ফেনী)..."
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="w-full text-sm border border-[#0F2920]/20 rounded-lg px-3 py-2 text-[#0F2920] placeholder-[#3F564C]/70 focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
              />
            </div>
          </div>
        </div>

        {/* Bulk Action Bar (Visible when items selected) */}
        {selectedIds.length > 0 && (
          <div className="bg-[#EBF5EF] border border-[#007A3D]/25 p-3 rounded-xl mb-4 flex items-center justify-between shadow-sm">
            <span className="text-sm font-semibold text-[#0F2920]">
              নির্বাচিত:{" "}
              <span className="font-bold text-[#005C2E]">
                {selectedIds.length}টি
              </span>{" "}
              সাবমিশন
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={actionLoading}
                onClick={() => handleBulkAction("APPROVE")}
                className="px-3 py-1.5 bg-[#007A3D] hover:bg-[#005C2E] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
              >
                বাল্ক অনুমোদন
              </button>
              <button
                disabled={actionLoading}
                onClick={() => handleBulkAction("CANCEL")}
                className="px-3 py-1.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
              >
                বাল্ক বাতিল
              </button>
              <button
                onClick={() => setSelectedIds([])}
                className="px-2.5 py-1.5 bg-white hover:bg-[#FAF7F1] border border-[#0F2920]/15 text-[#0F2920] text-xs font-medium rounded-lg transition cursor-pointer"
              >
                নির্বাচন বাতিল
              </button>
            </div>
          </div>
        )}

        {/* Gallery Card Grid */}
        {loading ? (
          <div className="py-20 text-center text-[#3F564C]">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#007A3D] border-t-transparent mb-2"></div>
            <p className="text-sm">সাবমিশন ও ছবি লোড হচ্ছে...</p>
          </div>
        ) : error ? (
          <div className="bg-[#FEF2F2] border border-[#FECACA] p-6 rounded-xl text-center text-[#991B1B] my-8">
            <p className="font-medium">{error}</p>
            <button
              onClick={() => fetchSubmissions()}
              className="mt-3 px-4 py-1.5 bg-[#B91C1C] text-white text-sm font-medium rounded-lg shadow-xs cursor-pointer"
            >
              পুনরায় চেষ্টা করুন
            </button>
          </div>
        ) : filteredSubmissions.length === 0 ? (
          <div className="bg-white p-12 rounded-xl border border-[#0F2920]/12 text-center text-[#3F564C] my-8">
            <p className="text-base font-medium text-[#0F2920]">
              কোনো সাবমিশন খুঁজে পাওয়া যায়নি।
            </p>
            <p className="text-xs text-[#3F564C] mt-1">
              ফিল্টার পরিবর্তন করে পুনরায় চেষ্টা করুন।
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredSubmissions.map((item) => {
              const isSelected = selectedIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-xl border transition-colors overflow-hidden shadow-sm flex flex-col justify-between ${
                    item.status === "NEEDS_REVIEW" || item.isSuspicious
                      ? "border-[#B45309] ring-2 ring-[#FEF3C7]"
                      : item.status === "CANCELLED"
                        ? "border-[#0F2920]/12 opacity-75"
                        : "border-[#0F2920]/12 hover:border-[#007A3D]/40"
                  }`}
                >
                  {/* Photo Header with Badges */}
                  <div
                    className="relative h-48 bg-[#FAF7F1] overflow-hidden cursor-pointer"
                    onClick={() => setSelectedSubmission(item)}
                  >
                    {item.photoUrl ? (
                      <img
                        src={item.photoUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#3F564C] text-sm">
                        ছবি নেই
                      </div>
                    )}

                    {/* Checkbox overlay */}
                    <div
                      className="absolute top-2 left-2 z-10"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedIds((prev) =>
                          isSelected
                            ? prev.filter((id) => id !== item.id)
                            : [...prev, item.id],
                        );
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="h-5 w-5 text-[#007A3D] rounded border-[#0F2920]/30 bg-white/90 shadow cursor-pointer"
                      />
                    </div>

                    {/* Status badge */}
                    <div className="absolute top-2 right-2">
                      {item.status === "APPROVED" && (
                        <span className="bg-[#007A3D] text-white text-xs font-bold px-2 py-0.5 rounded shadow">
                          অনুমোদিত (+{item.pointsAwarded})
                        </span>
                      )}
                      {item.status === "NEEDS_REVIEW" && (
                        <span className="bg-[#B45309] text-white text-xs font-bold px-2 py-0.5 rounded shadow">
                          পর্যালোচনা প্রয়োজন
                        </span>
                      )}
                      {item.status === "CANCELLED" && (
                        <span className="bg-[#B91C1C] text-white text-xs font-bold px-2 py-0.5 rounded shadow">
                          বাতিলকৃত
                        </span>
                      )}
                    </div>

                    {/* Suspicious Reasons Warning */}
                    {item.isSuspicious &&
                      item.suspiciousReasons &&
                      item.suspiciousReasons.length > 0 && (
                        <div className="absolute bottom-2 left-2 right-2 bg-[#7F1D1D]/90 backdrop-blur-sm text-white text-xs px-2 py-1 rounded">
                          {item.suspiciousReasons.join(", ")}
                        </div>
                      )}
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#3F564C] mb-1">
                        <span className="font-semibold text-[#005C2E] bg-[#EBF5EF] px-2 py-0.5 rounded">
                          {getActivityNameBn(item.activityCode)}
                        </span>
                        <span>
                          {new Date(item.createdAt).toLocaleDateString("bn-BD")}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-[#0F2920] mt-1 line-clamp-1">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-xs text-[#3F564C] mt-1 line-clamp-2">
                          {item.description}
                        </p>
                      )}

                      {/* Trainee Details */}
                      <div className="mt-3 pt-3 border-t border-[#0F2920]/10 text-xs text-[#3F564C] space-y-1">
                        <p className="font-semibold text-[#0F2920] flex items-center justify-between">
                          <span>{item.profile?.name || "নাম পাওয়া যায়নি"}</span>
                          {item.profile?.district && (
                            <span className="bg-[#FAF7F1] border border-[#0F2920]/12 text-[#264A3D] px-1.5 py-0.5 rounded text-[10px]">
                              {item.profile.district.name}
                            </span>
                          )}
                        </p>
                        <p className="text-[#3F564C]">
                          মোবাইল: {item.profile?.mobile || "N/A"}
                        </p>
                        {item.pHash && (
                          <p className="font-mono text-[10px] text-[#3F564C] truncate">
                            pHash: {item.pHash}
                          </p>
                        )}
                        {item.rejectionReason && (
                          <p className="text-[#991B1B] font-medium text-[11px] bg-[#FEF2F2] p-1.5 rounded">
                            বাতিলের কারণ: {item.rejectionReason}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="mt-4 pt-3 border-t border-[#0F2920]/10 flex items-center justify-between gap-2">
                      <button
                        onClick={() => setSelectedSubmission(item)}
                        className="text-xs font-medium text-[#005C2E] bg-[#EBF5EF] hover:bg-[#007A3D]/15 px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                      >
                        বিস্তারিত দেখুন
                      </button>

                      <div className="flex items-center gap-1.5">
                        {item.status === "NEEDS_REVIEW" && (
                          <button
                            disabled={actionLoading}
                            onClick={() => handleApprove(item.id)}
                            className="text-xs font-semibold text-white bg-[#007A3D] hover:bg-[#005C2E] px-2.5 py-1.5 rounded-lg shadow-xs transition cursor-pointer"
                          >
                            অনুমোদন
                          </button>
                        )}
                        {item.status !== "CANCELLED" && (
                          <button
                            onClick={() => {
                              setCancellingSubmission(item);
                              setCancellationReason("");
                            }}
                            className="text-xs font-semibold text-[#991B1B] hover:text-white hover:bg-[#B91C1C] border border-[#FECACA] px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                          >
                            বাতিল করুন
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* 1. BIG IMAGE VIEWER & METADATA MODAL                      */}
      {/* ========================================================= */}
      {selectedSubmission && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl border border-[#0F2920]/15 flex flex-col md:flex-row max-h-[90vh]">
            {/* Image Viewer */}
            <div className="md:w-3/5 admin-girih-panel flex items-center justify-center relative p-4">
              {selectedSubmission.photoUrl ? (
                <img
                  src={selectedSubmission.photoUrl}
                  alt={selectedSubmission.title}
                  className="max-h-[80vh] w-auto object-contain rounded-lg shadow border border-[#F2B84B]/30"
                />
              ) : (
                <div className="text-[#D5E6DC] text-sm">কোনো ছবি নেই</div>
              )}
            </div>

            {/* Metadata Sidebar */}
            <div className="md:w-2/5 p-6 flex flex-col justify-between overflow-y-auto bg-[#FAF7F1]">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-[#0F2920]/12">
                  <h3 className="font-bold text-[#0F2920] text-lg">
                    কার্যক্রম বিস্তারিত
                  </h3>
                  <button
                    onClick={() => setSelectedSubmission(null)}
                    className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                    aria-label="বন্ধ করুন"
                  >
                    <CloseIcon className="w-5 h-5" />
                  </button>
                </div>

                <div className="mt-4 space-y-3 text-xs text-[#264A3D]">
                  <div>
                    <span className="font-bold text-[#3F564C] text-[11px]">
                      অ্যাক্টিভিটি:
                    </span>
                    <p className="font-semibold text-sm text-[#005C2E]">
                      {getActivityNameBn(selectedSubmission.activityCode)}
                    </p>
                  </div>
                  <div>
                    <span className="font-bold text-[#3F564C] text-[11px]">
                      ইমাম / ট্রেইনি:
                    </span>
                    <p className="font-medium text-[#0F2920]">
                      {selectedSubmission.profile?.name} (
                      {selectedSubmission.profile?.mobile})
                    </p>
                    {selectedSubmission.profile?.district && (
                      <p className="text-[#3F564C] text-[11px]">
                        জেলা: {selectedSubmission.profile.district.name}
                      </p>
                    )}
                  </div>
                  <div>
                    <span className="font-bold text-[#3F564C] text-[11px]">
                      বিবরণ:
                    </span>
                    <p className="bg-white p-2.5 rounded-lg border border-[#0F2920]/12 text-[#0F2920] mt-1">
                      {selectedSubmission.description ||
                        "কোনো বিবরণ প্রদান করা হয়নি।"}
                    </p>
                  </div>

                  {/* Verification Tech Metadata */}
                  <div className="bg-[#EBF5EF] p-3 rounded-lg border border-[#007A3D]/25 space-y-1.5 font-mono text-[11px]">
                    <p className="font-sans font-bold text-[#0F2920] text-xs">
                      স্বয়ংক্রিয় অডিট যাচাই:
                    </p>
                    <p>
                      <span className="text-[#005C2E] font-bold">pHash:</span>{" "}
                      {selectedSubmission.pHash || "N/A"}
                    </p>
                    {selectedSubmission.capturedAt && (
                      <p>
                        <span className="text-[#005C2E] font-bold">
                          EXIF সময়:
                        </span>{" "}
                        {new Date(selectedSubmission.capturedAt).toLocaleString(
                          "bn-BD",
                        )}
                      </p>
                    )}
                    {typeof selectedSubmission.latitude === "number" && (
                      <p>
                        <span className="text-[#005C2E] font-bold">GPS:</span>{" "}
                        {selectedSubmission.latitude.toFixed(5)},{" "}
                        {selectedSubmission.longitude?.toFixed(5)}
                      </p>
                    )}
                    <p>
                      <span className="text-[#005C2E] font-bold">
                        পয়েন্ট স্ট্যাটাস:
                      </span>{" "}
                      +{selectedSubmission.pointsAwarded} পয়েন্ট (
                      {selectedSubmission.status})
                    </p>
                  </div>

                  {selectedSubmission.isSuspicious && (
                    <div className="bg-[#FEF2F2] border border-[#FECACA] p-2.5 rounded-lg text-[#991B1B]">
                      <p className="font-bold text-xs">সন্দেহভাজন সংকেত:</p>
                      <ul className="list-disc pl-4 mt-1 text-[11px]">
                        {selectedSubmission.suspiciousReasons?.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Action inside Viewer */}
              <div className="mt-6 pt-4 border-t border-[#0F2920]/12 flex items-center justify-end gap-2">
                {selectedSubmission.status === "NEEDS_REVIEW" && (
                  <button
                    onClick={() => {
                      const id = selectedSubmission.id;
                      setSelectedSubmission(null);
                      handleApprove(id);
                    }}
                    className="px-4 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer"
                  >
                    অনুমোদন করুন
                  </button>
                )}
                {selectedSubmission.status !== "CANCELLED" && (
                  <button
                    onClick={() => {
                      const sub = selectedSubmission;
                      setSelectedSubmission(null);
                      setCancellingSubmission(sub);
                    }}
                    className="px-4 py-2 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer"
                  >
                    বাতিল ও পয়েন্ট রিভার্স
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 2. CANCELLATION & AUTOMATIC REVERSAL DIALOG               */}
      {/* ========================================================= */}
      {cancellingSubmission && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#0F2920]/15">
            <div className="flex items-center gap-3 text-[#991B1B] mb-3">
              <h3 className="text-lg font-bold text-[#0F2920]">
                কার্যক্রম বাতিল ও পয়েন্ট সমন্বয়
              </h3>
            </div>

            <p className="text-xs text-[#3F564C] mb-4">
              আপনি কি নিশ্চিত যে আপনি{" "}
              <span className="font-bold text-[#0F2920]">
                {cancellingSubmission.profile?.name}
              </span>
              -এর{" "}
              <span className="font-bold text-[#005C2E]">
                {cancellingSubmission.title}
              </span>{" "}
              সাবমিশনটি বাতিল করতে চান?
            </p>

            <div className="bg-[#FEF3C7] border border-[#B45309]/25 p-3 rounded-xl mb-4 text-xs text-[#92400E]">
              <p className="font-bold">স্বয়ংক্রিয় সমন্বয় নোটিশ:</p>
              <p className="mt-0.5">
                এটি নিশ্চিত করলে লেজার থেকে অর্জিত পয়েন্ট (
                <span className="font-bold">
                  -{cancellingSubmission.pointsAwarded || 20} পয়েন্ট
                </span>
                ) সাথে সাথে বিপরীত (Reversal) হবে এবং প্রোফাইল ব্যালেন্স সমন্বয় হবে।
              </p>
            </div>

            <div className="mb-4">
              <label className="block text-xs font-bold text-[#0F2920] mb-1">
                বাতিলকরণের কারণ লিখুন (বাধ্যতামূলক):
              </label>
              <textarea
                rows={3}
                placeholder="যেমন: ছবিটি অস্পষ্ট, অন্য ওয়েবসাইট থেকে ডাউনলোড করা, বা একই ছবি পুনরায় ব্যবহৃত..."
                value={cancellationReason}
                onChange={(e) => setCancellationReason(e.target.value)}
                className="w-full text-sm border border-[#0F2920]/20 rounded-lg p-2.5 text-[#0F2920] focus:outline-none focus:ring-2 focus:ring-[#B91C1C]"
              />
            </div>

            <div className="flex items-center gap-2 mb-6">
              <input
                type="checkbox"
                id="notifyCheck"
                checked={notifyTrainee}
                onChange={(e) => setNotifyTrainee(e.target.checked)}
                className="h-4 w-4 text-[#B91C1C] rounded border-[#0F2920]/25 cursor-pointer"
              />
              <label
                htmlFor="notifyCheck"
                className="text-xs text-[#0F2920] cursor-pointer"
              >
                ইমামকে এসএমএসের মাধ্যমে নম্রভাবে বাতিলের বিষয়টি অবহিত করুন
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#0F2920]/10">
              <button
                disabled={actionLoading}
                onClick={() => setCancellingSubmission(null)}
                className="px-4 py-2 border border-[#0F2920]/15 text-xs font-medium rounded-lg text-[#0F2920] hover:bg-[#FAF7F1] cursor-pointer"
              >
                বাতিল করুন (Cancel)
              </button>
              <button
                disabled={actionLoading || !cancellationReason.trim()}
                onClick={handleConfirmCancel}
                className="px-4 py-2 bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-xs transition cursor-pointer"
              >
                {actionLoading ? "প্রক্রিয়াধীন..." : "নিশ্চিত বাতিল ও রিভার্স করুন"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 3. RANDOM CALL-BACK SAMPLING TOOL MODAL                   */}
      {/* ========================================================= */}
      {isSamplingModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-[#0F2920]/15 max-h-[90vh] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#0F2920]/10 mb-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-[#0F2920]">
                    র‍্যান্ডম কল-ব্যাক ভেরিফিকেশন স্যাম্পলিং
                  </h3>
                </div>
                <button
                  onClick={() => setIsSamplingModalOpen(false)}
                  className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-[#3F564C] mb-4">
                অনুমোদিত কার্যক্রমের মধ্য থেকে দৈবচয়ন (Cryptographic Random
                Sampling) পদ্ধতিতে যাচাইয়ের জন্য ইমামদের তালিকা প্রস্তুত করুন।
              </p>

              {/* Configuration controls */}
              <div className="bg-[#FAF7F1] p-4 rounded-xl border border-[#0F2920]/12 mb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F2920] mb-1">
                    স্যাম্পলিং মোড:
                  </label>
                  <div className="flex items-center gap-4 text-xs mt-2 text-[#0F2920]">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="radio"
                        checked={sampleMode === "COUNT"}
                        onChange={() => setSampleMode("COUNT")}
                      />
                      <span>নির্দিষ্ট সংখ্যা (Count)</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="radio"
                        checked={sampleMode === "PERCENTAGE"}
                        onChange={() => setSampleMode("PERCENTAGE")}
                      />
                      <span>শতাংশ (%)</span>
                    </label>
                  </div>
                </div>

                <div>
                  {sampleMode === "COUNT" ? (
                    <div>
                      <label className="block text-xs font-bold text-[#0F2920] mb-1">
                        স্যাম্পল সংখ্যা:
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={sampleSize}
                        onChange={(e) => setSampleSize(Number(e.target.value))}
                        className="w-full text-sm border border-[#0F2920]/20 bg-white text-[#0F2920] rounded-lg p-2"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-[#0F2920] mb-1">
                        শতাংশ (%):
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={samplePercentage}
                        onChange={(e) =>
                          setSamplePercentage(Number(e.target.value))
                        }
                        className="w-full text-sm border border-[#0F2920]/20 bg-white text-[#0F2920] rounded-lg p-2"
                      />
                    </div>
                  )}
                </div>
              </div>

              <button
                disabled={samplingLoading}
                onClick={handleGenerateSample}
                className="w-full py-2.5 bg-[#007A3D] hover:bg-[#005C2E] text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
              >
                {samplingLoading
                  ? "স্যাম্পল তৈরি হচ্ছে..."
                  : "নতুন র্যান্ডম স্যাম্পল প্রস্তুত করুন"}
              </button>

              {/* Sampled Roster View */}
              {sampledItems.length > 0 && (
                <div className="mt-4 max-h-60 overflow-y-auto border border-[#0F2920]/12 rounded-xl divide-y divide-[#0F2920]/8">
                  {sampledItems.map((item, idx) => (
                    <div
                      key={item.submissionId}
                      className="p-3 bg-white flex items-center justify-between text-xs hover:bg-[#FAF7F1]"
                    >
                      <div>
                        <p className="font-bold text-[#0F2920]">
                          {idx + 1}. {item.traineeName}{" "}
                          {item.district && `(${item.district})`}
                        </p>
                        <p className="text-[#3F564C] font-mono">
                          মোবাইল: {item.mobile}
                        </p>
                        <p className="text-[#005C2E] font-medium">
                          {item.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.photoUrl && (
                          <img
                            src={item.photoUrl}
                            alt="thumb"
                            className="w-10 h-10 object-cover rounded border border-[#0F2920]/15"
                          />
                        )}
                        <a
                          href={`tel:${item.mobile}`}
                          className="px-2.5 py-1 bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25 rounded font-bold hover:bg-[#007A3D]/15"
                        >
                          কল করুন
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#0F2920]/10 flex justify-end mt-4">
              <button
                onClick={() => setIsSamplingModalOpen(false)}
                className="px-4 py-2 bg-[#FAF7F1] border border-[#0F2920]/15 text-[#0F2920] text-xs font-semibold rounded-lg hover:bg-[#EBF5EF] cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
