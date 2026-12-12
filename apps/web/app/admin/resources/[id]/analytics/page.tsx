"use client";

// Module: Admin Resource Analytics Dashboard
// Purpose: Granular analytics interface tracking views, downloads, unique profiles, and readership logs
// Key Features: KPI cards, category/district demographics, real-time reader logs, virus security audit

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

interface AnalyticsData {
  resourceId: string;
  title: string;
  type: string;
  topic: string;
  totalViews: number;
  totalDownloads: number;
  uniqueViewersCount: number;
  uniqueDownloadersCount: number;
  demographics: {
    byCategory: Record<string, number>;
    byDistrict: Record<string, number>;
  };
  recentAccessLogs: {
    id: string;
    profileId: string;
    profileName: string;
    mobile?: string;
    category?: string;
    district?: string;
    openedAt?: string | null;
    downloadedAt?: string | null;
    ipAddress?: string | null;
  }[];
}

const emptyAnalytics: AnalyticsData = {
  resourceId: "",
  title: "",
  type: "",
  topic: "",
  totalViews: 0,
  totalDownloads: 0,
  uniqueViewersCount: 0,
  uniqueDownloadersCount: 0,
  demographics: {
    byCategory: {},
    byDistrict: {},
  },
  recentAccessLogs: [],
};

export default function ResourceAnalyticsPage() {
  const params = useParams();
  const id = params?.id as string;
  const [data, setData] = useState<AnalyticsData>(emptyAnalytics);
  useEffect(() => {
    if (!id) return;
    fetch(`/api/resources/${id}/analytics`)
      .then((res) => (res.ok ? res.json() : null))
      .then((resData) => {
        if (resData) setData(resData);
      })
      .catch(() => {});
  }, [id]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex justify-between items-center bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25">
              {data.type}
            </span>
            <h1 className="text-lg font-bold text-[#0F2920]">{data.title}</h1>
          </div>
          <p className="text-xs text-[#3F564C] mt-1">
            বিষয়: {data.topic} | রিসোর্স আইডি: {data.resourceId}
          </p>
        </div>
        <Link
          href="/admin/resources"
          className="text-xs text-[#0F2920] bg-[#FAF7F1] hover:bg-[#EBF5EF] border border-[#0F2920]/15 px-3 py-1.5 rounded-lg font-medium"
        >
          তালিকায় ফিরে যান
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <p className="text-xs text-[#3F564C] font-medium">
            মোট ভিউ (Total Views)
          </p>
          <p className="text-2xl font-bold text-[#005C2E] mt-1">
            {data.totalViews}
          </p>
          <p className="text-[11px] text-[#3F564C] mt-0.5">রিসোর্স ওপেন সংখ্যা</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <p className="text-xs text-[#3F564C] font-medium">
            মোট ডাউনলোড (Downloads)
          </p>
          <p className="text-2xl font-bold text-[#0F2920] mt-1">
            {data.totalDownloads}
          </p>
          <p className="text-[11px] text-[#3F564C] mt-0.5">
            ফাইল ডাউনলোড সংখ্যা
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <p className="text-xs text-[#3F564C] font-medium">
            ইউনিক পাঠক (Unique Readers)
          </p>
          <p className="text-2xl font-bold text-[#92400E] mt-1">
            {data.uniqueViewersCount}
          </p>
          <p className="text-[11px] text-[#3F564C] mt-0.5">
            ভিন্ন ভিন্ন ব্যবহারকারী
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <p className="text-xs text-[#3F564C] font-medium">
            ইউনিক ডাউনলোডার (Downloaders)
          </p>
          <p className="text-2xl font-bold text-[#264A3D] mt-1">
            {data.uniqueDownloadersCount}
          </p>
          <p className="text-[11px] text-[#3F564C] mt-0.5">
            সংরক্ষণকারী ব্যবহারকারী
          </p>
        </div>
      </div>

      {/* Demographics Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-sm space-y-3">
          <h3 className="text-xs font-bold text-[#0F2920]">
            ক্যাটাগরি ভিত্তিক পাঠক বণ্টন
          </h3>
          <div className="space-y-2 text-xs">
            {Object.entries(data.demographics.byCategory || {}).map(
              ([cat, count]) => (
                <div
                  key={cat}
                  className="flex justify-between items-center border-b border-[#0F2920]/10 pb-1.5"
                >
                  <span className="font-medium text-[#264A3D]">{cat}</span>
                  <span className="font-bold text-[#005C2E]">{count} জন</span>
                </div>
              ),
            )}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-sm space-y-3">
          <h3 className="text-xs font-bold text-[#0F2920]">
            জেলা ভিত্তিক পাঠক বণ্টন
          </h3>
          <div className="space-y-2 text-xs">
            {Object.entries(data.demographics.byDistrict || {}).map(
              ([dist, count]) => (
                <div
                  key={dist}
                  className="flex justify-between items-center border-b border-[#0F2920]/10 pb-1.5"
                >
                  <span className="font-medium text-[#264A3D]">{dist}</span>
                  <span className="font-bold text-[#0F2920]">{count} জন</span>
                </div>
              ),
            )}
          </div>
        </div>
      </div>

      {/* Recent Access Logs Table */}
      <div className="bg-white border border-[#0F2920]/12 rounded-xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-[#0F2920]/10 bg-[#FAF7F1] flex justify-between items-center">
          <h3 className="text-xs font-bold text-[#0F2920]">
            সর্বশেষ অ্যাক্সেস লগ (Recent Reader &amp; Download Logs)
          </h3>
          <span className="text-[11px] text-[#3F564C]">
            সর্বশেষ {data.recentAccessLogs.length} টি রেকর্ড
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F1] border-b border-[#0F2920]/12 text-[#3F564C] font-semibold">
              <tr>
                <th className="p-3">ব্যবহারকারী (User)</th>
                <th className="p-3">মোবাইল</th>
                <th className="p-3">ক্যাটাগরি</th>
                <th className="p-3">জেলা</th>
                <th className="p-3">পড়ার সময় (Opened At)</th>
                <th className="p-3">ডাউনলোড সময়</th>
                <th className="p-3 text-right">আইপি</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8">
              {data.recentAccessLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#FAF7F1] transition">
                  <td className="p-3 font-semibold text-[#0F2920]">
                    {log.profileName}
                  </td>
                  <td className="p-3 font-mono text-[#3F564C]">
                    {log.mobile || "-"}
                  </td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#FAF7F1] border border-[#0F2920]/12 text-[#0F2920]">
                      {log.category || "N/A"}
                    </span>
                  </td>
                  <td className="p-3 text-[#264A3D]">
                    {log.district || "Unassigned"}
                  </td>
                  <td className="p-3 text-[#005C2E]">
                    {log.openedAt
                      ? new Date(log.openedAt).toLocaleString("bn-BD")
                      : "-"}
                  </td>
                  <td className="p-3 text-[#264A3D]">
                    {log.downloadedAt
                      ? new Date(log.downloadedAt).toLocaleString("bn-BD")
                      : "-"}
                  </td>
                  <td className="p-3 text-right font-mono text-[#3F564C]">
                    {log.ipAddress || "-"}
                  </td>
                </tr>
              ))}
              {data.recentAccessLogs.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-[#3F564C]">
                    এখনও পর্যন্ত কোন অ্যাক্সেস লগ পাওয়া যায়নি।
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
