"use client";

import React, { useCallback, useEffect, useState } from "react";
import { getCsrfToken } from "@/lib/csrf";

interface AdminProfileItem {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  category: string;
  status: string;
  is_verified_imam: boolean;
  portal_enabled: boolean;
  portal_enabled_at: string | null;
  portal_enabled_reason: string | null;
}

export default function AdminProfilesPage() {
  const [profiles, setProfiles] = useState<AdminProfileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchProfiles = useCallback(async (query: string) => {
    const params = new URLSearchParams({ limit: "50" });
    if (query.trim()) params.set("search", query.trim());
    const res = await fetch(`/api/profiles?${params.toString()}`, {
      credentials: "include",
    });
    if (!res.ok) {
      throw new Error("প্রোফাইল তালিকা লোড করা যায়নি");
    }
    const data = await res.json();
    return Array.isArray(data?.data) ? (data.data as AdminProfileItem[]) : [];
  }, []);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchProfiles(search);
      setProfiles(items);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "লোড করতে সমস্যা হয়েছে");
    } finally {
      setLoading(false);
    }
  }, [fetchProfiles, search]);

  useEffect(() => {
    let active = true;
    fetchProfiles("")
      .then((items) => {
        if (active) setProfiles(items);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "লোড করতে সমস্যা হয়েছে");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchProfiles]);

  const handleTogglePortal = async (profile: AdminProfileItem) => {
    setTogglingId(profile.id);
    setError(null);
    try {
      const nextEnabled = !profile.portal_enabled;
      const csrf = getCsrfToken();
      const res = await fetch(`/api/profiles/${profile.id}/portal-access`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify({
          enabled: nextEnabled,
          reason: "admin",
        }),
      });
      if (!res.ok) {
        throw new Error("পোর্টাল অ্যাক্সেস আপডেট করা যায়নি");
      }
      await loadProfiles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "আপডেট ব্যর্থ হয়েছে");
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2920]">
            সকল প্রোফাইল ও পোর্টাল অ্যাক্সেস
          </h1>
          <p className="text-sm text-[#3F564C] mt-1">
            ইমাম, মাদরাসা শিক্ষক, স্বেচ্ছাসেবক ও সকল প্রশিক্ষণার্থীর ট্রেইনি পোর্টাল
            অ্যাক্সেস নিয়ন্ত্রণ করুন।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম বা মোবাইল দিয়ে খুঁজুন..."
            className="px-3 py-2 rounded-lg border border-[#0F2920]/20 text-sm bg-white"
          />
          <button
            type="button"
            onClick={loadProfiles}
            className="px-4 py-2 rounded-lg bg-[#005C2E] text-white text-sm font-medium"
          >
            খুঁজুন
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-[#0F2920]/12 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#F4F7F5] text-[#0F2920] font-semibold">
            <tr>
              <th className="px-4 py-3">নাম</th>
              <th className="px-4 py-3">মোবাইল</th>
              <th className="px-4 py-3">ক্যাটাগরি</th>
              <th className="px-4 py-3">ভেরিফাইড ইমাম</th>
              <th className="px-4 py-3">পোর্টাল অ্যাক্সেস</th>
              <th className="px-4 py-3">কারণ</th>
              <th className="px-4 py-3 text-right">অ্যাকশন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#0F2920]/10">
            {loading ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-[#3F564C]"
                >
                  লোড হচ্ছে...
                </td>
              </tr>
            ) : profiles.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-[#3F564C]"
                >
                  কোনো প্রোফাইল পাওয়া যায়নি
                </td>
              </tr>
            ) : (
              profiles.map((p) => (
                <tr key={p.id} className="hover:bg-[#F9FBFA]">
                  <td className="px-4 py-3 font-medium text-[#0F2920]">
                    {p.name || "নামহীন"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{p.mobile}</td>
                  <td className="px-4 py-3">{p.category}</td>
                  <td className="px-4 py-3">
                    {p.is_verified_imam ? "হ্যাঁ" : "না"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                        p.portal_enabled
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {p.portal_enabled ? "সক্রিয়" : "নিষ্ক্রিয়"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3F564C]">
                    {p.portal_enabled_reason || "-"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={togglingId === p.id}
                      onClick={() => handleTogglePortal(p)}
                      className="px-3 py-1.5 rounded-lg border border-[#0F2920]/20 text-xs font-medium hover:bg-[#F4F7F5] disabled:opacity-50"
                    >
                      {togglingId === p.id
                        ? "আপডেট হচ্ছে..."
                        : p.portal_enabled
                          ? "পোর্টাল বন্ধ করুন"
                          : "পোর্টাল চালু করুন"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
