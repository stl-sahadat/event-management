"use client";

// Module: Event Management Admin
// Purpose: Export manager component for CSV and print-friendly PDF downloads with Bangla font support.
// Key Features: Direct CSV download, new-tab print view for PDF, UTF-8 BOM compliance, and attendance exports.

import React, { useState } from "react";

interface Props {
  eventId: string;
}

export default function EventExports({ eventId }: Props) {
  const [downloading, setDownloading] = useState<string | null>(null);

  const handleDownload = async (
    type: "applicants" | "selected" | "attendance",
    format: "csv" | "pdf",
  ) => {
    const key = `${type}-${format}`;
    setDownloading(key);

    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const headers: Record<string, string> = token
        ? { Authorization: `Bearer ${token}` }
        : {};
      const url = `/api/events/${eventId}/export/${type}?format=${format}${token ? `&token=${token}` : ""}`;

      if (format === "pdf") {
        // Open print-friendly HTML view in a new window for instant printing/saving as PDF
        window.open(url, "_blank");
      } else {
        // Direct CSV file download
        const response = await fetch(url, { headers });
        if (!response.ok) {
          throw new Error(
            `Export download failed with status ${response.status}`,
          );
        }
        const blob = await response.blob();
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = downloadUrl;
        a.download = `${type}-${eventId}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(downloadUrl);
      }
    } catch (err) {
      console.error("Export failed:", err);
      alert("Failed to generate export. Please try again.");
    } finally {
      setDownloading(null);
    }
  };

  const exportCards = [
    {
      id: "applicants",
      title: "Master Applicant List",
      titleBn: "আবেদনকারীদের পূর্ণাঙ্গ তালিকা",
      description:
        "Contains complete registration records including contact numbers, districts, and categories.",
      type: "applicants" as const,
    },
    {
      id: "selected",
      title: "Selected Candidates List",
      titleBn: "নির্বাচিত অংশগ্রহণকারীদের তালিকা",
      description:
        "Includes all participants who passed screening and were issued digital QR tokens.",
      type: "selected" as const,
    },
    {
      id: "attendance",
      title: "Gate Attendance Sheet",
      titleBn: "অডিটোরিয়াম উপস্থিতি শিট",
      description:
        "Verified real-time scan logs, check-in timestamps, walk-in records, and gate designations.",
      type: "attendance" as const,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#EBF5EF] border border-[#007A3D]/25 p-4 rounded-xl flex items-start gap-3">
        <div>
          <h4 className="text-sm font-bold text-[#0F2920]">
            Bangla Font &amp; Excel Compatibility
          </h4>
          <p className="text-xs text-[#264A3D] mt-0.5">
            CSV exports are embedded with UTF-8 BOM (`\uFEFF`) to prevent
            distorted Bengali characters in Microsoft Excel. Print-friendly PDF
            views load Kalpurush and Noto Sans Bengali typography for crisp
            hard-copy sheets.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {exportCards.map((card) => (
          <div
            key={card.id}
            className="bg-white border border-[#0F2920]/12 rounded-xl p-5 shadow-sm flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold px-2 py-0.5 bg-[#FAF7F1] border border-[#0F2920]/12 text-[#3F564C] rounded">
                  Official Record
                </span>
              </div>
              <h3 className="font-bold text-[#0F2920] text-base">
                {card.title}
              </h3>
              <p className="text-xs text-[#005C2E] font-medium">
                {card.titleBn}
              </p>
              <p className="text-xs text-[#3F564C] mt-2 leading-relaxed">
                {card.description}
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-[#0F2920]/10 flex flex-col gap-2">
              <button
                onClick={() => handleDownload(card.type, "csv")}
                disabled={downloading === `${card.type}-csv`}
                className="w-full py-2 px-3 bg-[#FAF7F1] hover:bg-[#EBF5EF] border border-[#0F2920]/15 rounded-lg text-xs font-semibold text-[#0F2920] flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {downloading === `${card.type}-csv`
                  ? "Generating CSV..."
                  : "Download CSV (.csv)"}
              </button>

              <button
                onClick={() => handleDownload(card.type, "pdf")}
                disabled={downloading === `${card.type}-pdf`}
                className="w-full py-2 px-3 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {downloading === `${card.type}-pdf`
                  ? "Preparing PDF..."
                  : "Print / Save PDF (বাংলা)"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
