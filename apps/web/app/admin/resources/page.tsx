"use client";

// Module: Admin Resource Management
// Purpose: Administrative directory for digital library assets with filtering, virus scan states, and analytics entry points
// Key Features: Type-based filtering, virus security tags, view/download counters, direct links to analytics and calendar

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { DownloadIcon } from "@/components/admin/AdminIcons";

interface ResourceItem {
  id: string;
  title: string;
  type: string;
  topic: string;
  language: string;
  publishDate: string;
  fileUrl: string;
  virusScanStatus: "PENDING" | "CLEAN" | "INFECTED";
  viewCount: number;
  downloadCount: number;
  isPublished: boolean;
}

const initialResources: ResourceItem[] = [];

export default function ResourcesPage() {
  const [resources, setResources] = useState<ResourceItem[]>(initialResources);
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    fetch("/api/resources")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.items)) {
          setResources(data.items);
        }
      })
      .catch(() => {});
  }, []);

  const filteredResources = resources.filter((item) => {
    const matchesType = selectedType === "ALL" || item.type === selectedType;
    const matchesSearch =
      !searchQuery ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.topic.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner & Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-sm gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2920]">
            রিসোর্স ও পাঠাগার ব্যবস্থাপনা (Resource Library)
          </h1>
          <p className="text-xs text-[#3F564C] mt-1">
            খুতবা পিডিএফ, গ্রন্থ, প্রবন্ধ, অডিও-ভিডিও এবং স্লাইড ডেক ব্যবস্থাপনা ও
            অ্যানালিটিক্স।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/resources/khutba-calendar"
            className="px-3.5 py-2 bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-[#B45309]/25 rounded-lg text-xs font-semibold transition"
          >
            খুতবা ক্যালেন্ডার
          </Link>
          <Link
            href="/admin/resources/new"
            className="px-3.5 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg text-xs font-semibold shadow-sm transition"
          >
            + নতুন রিসোর্স যোগ করুন
          </Link>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 flex flex-wrap items-center gap-3 text-xs shadow-sm">
        <input
          type="text"
          placeholder="শিরোনাম বা বিষয় অনুসন্ধান..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="border border-[#0F2920]/20 text-[#0F2920] rounded-lg px-3 py-1.5 w-64 focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[#3F564C] mr-1">ধরণ:</span>
          {[
            "ALL",
            "KHUTBA_PDF",
            "BOOK_PDF",
            "ARTICLE",
            "VIDEO",
            "SLIDE_DECK",
          ].map((t) => (
            <button
              key={t}
              data-testid="resource-type-filter"
              onClick={() => setSelectedType(t)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                selectedType === t
                  ? "bg-[#007A3D] text-white"
                  : "bg-[#FAF7F1] text-[#3F564C] border border-[#0F2920]/12 hover:bg-[#EBF5EF]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Resources Table */}
      <div className="bg-white border border-[#0F2920]/12 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F1] border-b border-[#0F2920]/12 text-[#3F564C] font-semibold">
              <tr>
                <th className="p-3.5">শিরোনাম (Title)</th>
                <th className="p-3.5">ধরণ (Type)</th>
                <th className="p-3.5">বিষয় (Topic)</th>
                <th className="p-3.5">ভাইরাস স্ক্যান</th>
                <th className="p-3.5">ভিউ ও ডাউনলোড</th>
                <th className="p-3.5">অবস্থা</th>
                <th className="p-3.5 text-right">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8">
              {filteredResources.map((item) => (
                <tr key={item.id} className="hover:bg-[#FAF7F1] transition">
                  <td className="p-3.5 font-semibold text-[#0F2920] max-w-xs truncate">
                    {item.title}
                  </td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#FAF7F1] text-[#0F2920] border border-[#0F2920]/15">
                      {item.type}
                    </span>
                  </td>
                  <td className="p-3.5 text-[#3F564C]">{item.topic}</td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        item.virusScanStatus === "CLEAN"
                          ? "bg-[#EBF5EF] text-[#005C2E] border-[#007A3D]/25"
                          : item.virusScanStatus === "INFECTED"
                            ? "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]"
                            : "bg-[#FEF3C7] text-[#92400E] border-[#B45309]/25"
                      }`}
                    >
                      {item.virusScanStatus === "CLEAN"
                        ? "নিরাপদ (Clean)"
                        : item.virusScanStatus === "INFECTED"
                          ? "ঝুঁকিপূর্ণ (Infected)"
                          : "পেন্ডিং (Pending)"}
                    </span>
                  </td>
                  <td className="p-3.5 text-[#264A3D]">
                    <span className="font-semibold text-[#005C2E]">
                      ভিউ: {item.viewCount}
                    </span>{" "}
                    <span className="text-[#3F564C]">|</span>{" "}
                    <span className="font-semibold text-[#0F2920] inline-flex items-center gap-1">
                      <DownloadIcon className="w-3.5 h-3.5" />{" "}
                      {item.downloadCount}
                    </span>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.isPublished
                          ? "bg-[#EBF5EF] text-[#005C2E]"
                          : "bg-[#FAF7F1] text-[#3F564C]"
                      }`}
                    >
                      {item.isPublished ? "প্রকাশিত" : "খসড়া"}
                    </span>
                  </td>
                  <td className="p-3.5 text-right space-x-1">
                    <Link
                      href={`/admin/resources/${item.id}/analytics`}
                      className="inline-block px-2.5 py-1 bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/30 rounded-lg text-[11px] font-semibold transition"
                    >
                      অ্যানালিটিক্স
                    </Link>
                  </td>
                </tr>
              ))}
              {filteredResources.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#3F564C]">
                    কোন রিসোর্স পাওয়া যায়নি।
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
