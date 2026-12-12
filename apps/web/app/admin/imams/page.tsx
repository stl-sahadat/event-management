"use client";

import React, { useState, useEffect, useCallback } from "react";
import { getCsrfToken } from "../../../lib/csrf";
import { CloseIcon } from "@/components/admin/AdminIcons";

interface VerifiedImam {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  imam_role: string | null;
  is_verified_imam: boolean;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  total_points: number;
  createdAt: string;
  updatedAt: string;
  district?: { id: string; nameBn: string } | null;
}

interface Stats {
  total: number;
  verified: number;
  unverified: number;
}

export default function AdminVerifiedImamsPage() {
  const [imams, setImams] = useState<VerifiedImam[]>([]);
  const [stats, setStats] = useState<Stats>({
    total: 0,
    verified: 0,
    unverified: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "verified" | "unverified">(
    "all",
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    mobile: "",
    email: "",
    imamRole: "ইমাম ও খতীব",
    isVerified: true,
  });

  const fetchImams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      params.set("filter", filter);
      const res = await fetch(`/api/admin/imams?${params.toString()}`, {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error("ভেরিফাইড ইমামদের তালিকা লোড করা যায়নি");
      }
      const json = await res.json();
      setImams(json.data || []);
      setStats(json.stats || { total: 0, verified: 0, unverified: 0 });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "তালিকা লোড করতে সমস্যা হয়েছে",
      );
    } finally {
      setLoading(false);
    }
  }, [search, filter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchImams();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchImams]);

  const openAddModal = () => {
    setEditingId(null);
    setFormData({
      name: "",
      mobile: "",
      email: "",
      imamRole: "ইমাম ও খতীব",
      isVerified: true,
    });
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (imam: VerifiedImam) => {
    setEditingId(imam.id);
    setFormData({
      name: imam.name || "",
      mobile: imam.mobile,
      email: imam.email || "",
      imamRole: imam.imam_role || "ইমাম ও খতীব",
      isVerified: imam.is_verified_imam,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const csrfToken = await getCsrfToken();
      const endpoint = editingId
        ? `/api/admin/imams/${editingId}`
        : "/api/admin/imams";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken || "",
        },
        credentials: "include",
        body: JSON.stringify({
          name: formData.name.trim(),
          mobile: formData.mobile.trim(),
          email: formData.email.trim() || null,
          imamRole: formData.imamRole.trim() || "ইমাম ও খতীব",
          isVerified: formData.isVerified,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "তথ্য সংরক্ষণ করা যায়নি");
      }

      setModalOpen(false);
      setSuccess(
        editingId
          ? "ইমামের তথ্য সফলভাবে আপডেট করা হয়েছে।"
          : "নতুন ভেরিফাইড ইমাম সফলভাবে যুক্ত করা হয়েছে।",
      );
      await fetchImams();
    } catch (err) {
      setError(err instanceof Error ? err.message : "সংরক্ষণ করতে সমস্যা হয়েছে");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVerified = async (imam: VerifiedImam) => {
    setError(null);
    setSuccess(null);
    try {
      const csrfToken = await getCsrfToken();
      const res = await fetch(`/api/admin/imams/${imam.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken || "",
        },
        credentials: "include",
        body: JSON.stringify({
          isVerified: !imam.is_verified_imam,
          ...(imam.status !== "ACTIVE" && !imam.is_verified_imam
            ? { status: "ACTIVE" }
            : {}),
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message || "স্ট্যাটাস পরিবর্তন করা যায়নি");
      }
      setSuccess(
        !imam.is_verified_imam
          ? `${imam.name || imam.mobile} কে ভেরিফাইড হিসেবে অনুমোদন দেওয়া হয়েছে।`
          : `${imam.name || imam.mobile}-এর লগইন অনুমোদন স্থগিত করা হয়েছে।`,
      );
      await fetchImams();
    } catch (err) {
      setError(err instanceof Error ? err.message : "স্ট্যাটাস আপডেট ব্যর্থ হয়েছে");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200/45 rounded-3xl p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#92400E] bg-[#FAF7F1] border border-[#F2B84B]/35 px-2.5 py-0.5 rounded-md mb-2">
            অ্যাক্সেস কন্ট্রোল ও যাচাইকরণ
          </span>
          <h1 className="text-xl sm:text-2xl font-bold font-serif text-[#0F2920]">
            ভেরিফাইড ইমাম ও ট্রেইনি তালিকা
          </h1>
          <p className="text-xs sm:text-sm text-[#3F564C] mt-1">
            কেবল এখানে ভেরিফাইড হিসেবে যুক্ত মোবাইল নম্বরগুলোই ট্রেইনি পোর্টালে লগইন
            করতে পারবে।
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="bg-[#005C2E] hover:bg-[#0E5A38] text-white font-semibold text-sm px-5 py-3 rounded-xl min-h-[44px] shadow-xs transition-colors cursor-pointer shrink-0"
        >
          + নতুন ইমাম যুক্ত করুন
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/45 rounded-3xl p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
          <span className="text-xs text-[#3F564C] block mb-1">মোট প্রোফাইল</span>
          <span className="text-2xl font-bold font-serif text-[#0F2920]">
            {stats.total.toLocaleString("bn-BD")}
          </span>
        </div>
        <div className="bg-[#FAF7F1] border border-[#005C2E]/25 rounded-2xl p-5 shadow-xs">
          <span className="text-xs text-[#005C2E] font-medium block mb-1">
            ভেরিফাইড (লগইন অনুমোদিত)
          </span>
          <span className="text-2xl font-bold font-serif text-[#005C2E]">
            {stats.verified.toLocaleString("bn-BD")}
          </span>
        </div>
        <div className="bg-white border border-slate-200/45 rounded-3xl p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
          <span className="text-xs text-[#92400E] font-medium block mb-1">
            অননুমোদিত / স্থগিত
          </span>
          <span className="text-2xl font-bold font-serif text-[#92400E]">
            {stats.unverified.toLocaleString("bn-BD")}
          </span>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-[#991B1B] text-sm"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#005C2E] text-sm"
        >
          {success}
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-[#0F2920]/12 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="নাম, মোবাইল নম্বর, ইমেইল বা রোল দিয়ে খুঁজুন..."
          className="flex-1 px-4 py-2.5 rounded-xl border border-[#0F2920]/15 bg-[#FAF7F1]/50 text-sm text-[#0F2920] focus:outline-none focus:ring-2 focus:ring-[#005C2E]"
        />
        <div className="flex items-center gap-1.5 bg-[#FAF7F1] p-1 rounded-xl border border-[#0F2920]/10">
          {[
            { key: "all", label: "সকল" },
            { key: "verified", label: "ভেরিফাইড" },
            { key: "unverified", label: "অননুমোদিত" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() =>
                setFilter(tab.key as "all" | "verified" | "unverified")
              }
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filter === tab.key
                  ? "bg-[#0E5A38] text-white"
                  : "text-[#3F564C] hover:text-[#0F2920]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#0F2920]/12 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAF7F1] border-b border-[#0F2920]/10 text-xs font-semibold text-[#3F564C]">
                <th className="py-3.5 px-4">নাম ও জেলা</th>
                <th className="py-3.5 px-4">মোবাইল নম্বর</th>
                <th className="py-3.5 px-4">ইমেইল</th>
                <th className="py-3.5 px-4">রোল / পদবি</th>
                <th className="py-3.5 px-4">ভেরিফিকেশন</th>
                <th className="py-3.5 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8 text-sm">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-sm text-[#3F564C]"
                  >
                    লোড হচ্ছে...
                  </td>
                </tr>
              ) : imams.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-sm text-[#3F564C]"
                  >
                    কোনো ইমাম বা ট্রেইনি পাওয়া যায়নি। &quot;+ নতুন ইমাম যুক্ত
                    করুন&quot; বাটনে ক্লিক করে যুক্ত করুন।
                  </td>
                </tr>
              ) : (
                imams.map((imam) => (
                  <tr
                    key={imam.id}
                    className="hover:bg-[#FAF7F1]/60 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0F2920]">
                        {imam.name || "নাম সংরক্ষিত নেই"}
                      </div>
                      {imam.district?.nameBn && (
                        <div className="text-xs text-[#3F564C]">
                          {imam.district.nameBn}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#0F2920]">
                      {imam.mobile}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#3F564C]">
                      {imam.email || "—"}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-block text-xs font-medium bg-[#FAF7F1] border border-[#0F2920]/12 text-[#0F2920] px-2.5 py-1 rounded-md">
                        {imam.imam_role || "ইমাম ও খতীব"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleVerified(imam)}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border cursor-pointer transition-colors ${
                          imam.is_verified_imam && imam.status === "ACTIVE"
                            ? "bg-emerald-50 text-[#005C2E] border-emerald-200 hover:bg-emerald-100"
                            : "bg-red-50 text-[#991B1B] border-red-200 hover:bg-red-100"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            imam.is_verified_imam && imam.status === "ACTIVE"
                              ? "bg-[#007A3D]"
                              : "bg-[#991B1B]"
                          }`}
                        />
                        <span>
                          {imam.is_verified_imam && imam.status === "ACTIVE"
                            ? "ভেরিফাইড"
                            : "অননুমোদিত"}
                        </span>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(imam)}
                        className="text-xs font-semibold text-[#005C2E] hover:underline px-2.5 py-1.5 cursor-pointer"
                      >
                        এডিট করুন
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#0F2920]/15 shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#0F2920]/10">
              <h2 className="text-lg font-bold font-serif text-[#0F2920]">
                {editingId
                  ? "ইমামের তথ্য আপডেট করুন"
                  : "নতুন ভেরিফাইড ইমাম যুক্ত করুন"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#3F564C] hover:bg-[#FAF7F1] cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  পূর্ণ নাম *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="যেমন: মাওলানা আব্দুর রহমান"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#005C2E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  মোবাইল নম্বর *
                </label>
                <input
                  type="tel"
                  required
                  value={formData.mobile}
                  onChange={(e) =>
                    setFormData({ ...formData, mobile: e.target.value })
                  }
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#005C2E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  ইমেইল (ঐচ্ছিক)
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  placeholder="imam@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#005C2E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  রোল / পদবি
                </label>
                <input
                  type="text"
                  value={formData.imamRole}
                  onChange={(e) =>
                    setFormData({ ...formData, imamRole: e.target.value })
                  }
                  placeholder="ইমাম ও খতীব / প্রশিক্ষণার্থী"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#0F2920]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#005C2E]"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF7F1] border border-[#0F2920]/12 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isVerified}
                  onChange={(e) =>
                    setFormData({ ...formData, isVerified: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#005C2E]"
                />
                <span className="text-xs font-semibold text-[#0F2920]">
                  ভেরিফাইড (ট্রেইনি পোর্টালে লগইন অনুমোদিত)
                </span>
              </label>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#0F2920]/15 text-xs font-semibold text-[#3F564C] hover:bg-[#FAF7F1] cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#005C2E] hover:bg-[#0E5A38] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
