"use client";

// Module: Admin Khutba Topic Calendar
// Purpose: Friday prayer topic scheduler with Tuesday morning 06:00 Asia/Dhaka automated release triggers
// Key Features: Friday date alignment, Tuesday release calculation, manual release cron trigger, khutba assignment modal

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { getCsrfToken } from "@/lib/csrf";

interface KhutbaSlot {
  fridayDate: string;
  scheduledReleaseDate: string;
  schedule?: {
    id: string;
    topic: string;
    resourceId?: string;
    published: boolean;
    publishedAt?: string | null;
    resource?: {
      id: string;
      title: string;
      virusScanStatus: string;
    };
  } | null;
}

export default function KhutbaCalendarPage() {
  const [slots, setSlots] = useState<KhutbaSlot[]>([]);
  const [isAssigning, setIsAssigning] = useState<boolean>(false);
  const [selectedFriday, setSelectedFriday] = useState<string>("");
  const [topicInput, setTopicInput] = useState<string>("");
  const [resourceIdInput, setResourceIdInput] = useState<string>("");
  const [isTriggeringCron, setIsTriggeringCron] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>("");

  useEffect(() => {
    fetch("/api/resources/khutba/slots?count=8")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data)) {
          setSlots(data);
        }
      })
      .catch(() => {});
  }, []);

  const handleOpenAssignModal = (fridayIso: string) => {
    setSelectedFriday(fridayIso);
    setTopicInput("");
    setResourceIdInput("");
    setIsAssigning(true);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFriday || !topicInput) return;

    try {
      const csrf = getCsrfToken();
      const res = await fetch("/api/resources/khutba/assign", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify({
          fridayDate: selectedFriday,
          topic: topicInput,
          resourceId: resourceIdInput || undefined,
        }),
      });

      if (res.ok) {
        setStatusMsg("সফলভাবে খুতবা সিডিউল সম্পন্ন হয়েছে");
        setIsAssigning(false);
        // Refresh slots
        const refRes = await fetch("/api/resources/khutba/slots?count=8");
        if (refRes.ok) {
          const fresh = await refRes.json();
          if (Array.isArray(fresh) && fresh.length > 0) setSlots(fresh);
        }
      }
    } catch {
      setStatusMsg("সিডিউল সংরক্ষণ ব্যর্থ হয়েছে");
    }
  };

  const handleTriggerTuesdayRelease = async () => {
    setIsTriggeringCron(true);
    setStatusMsg("");
    try {
      const csrf = getCsrfToken();
      const res = await fetch("/api/resources/khutba/release-cron", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify({}),
      });

      if (res.ok) {
        const report = await res.json();
        setStatusMsg(
          `মঙ্গলবার সকালের রিলিজ সম্পন্ন! ${report.releasedCount || 0} টি খুতবা প্রকাশিত ও নোটিফিকেশন পাঠানো হয়েছে।`,
        );
        // Refresh
        const refRes = await fetch("/api/resources/khutba/slots?count=8");
        if (refRes.ok) {
          const fresh = await refRes.json();
          if (Array.isArray(fresh) && fresh.length > 0) setSlots(fresh);
        }
      }
    } catch {
      setStatusMsg("রিলিজ ইঞ্জিন চালু করতে ত্রুটি হয়েছে");
    } finally {
      setIsTriggeringCron(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-sm gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2920]">
            খুতবা টপিক ক্যালেন্ডার ও অটোমেশন
          </h1>
          <p className="text-xs text-[#3F564C] mt-1">
            প্রতি শুক্রবারের খুতবা নির্ধারণ করুন। নির্ধারিত খুতবা প্রতি মঙ্গলবার সকাল
            ০৬:০০ টায় স্বয়ংক্রিয়ভাবে রিলিজ হবে।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleTriggerTuesdayRelease}
            disabled={isTriggeringCron}
            className="px-3.5 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg text-xs font-semibold shadow-sm transition disabled:opacity-50 cursor-pointer"
          >
            {isTriggeringCron
              ? "প্রসেস হচ্ছে..."
              : "মঙ্গলবার সকালের রিলিজ চালান (Trigger Release)"}
          </button>
          <Link
            href="/admin/resources"
            className="text-xs text-[#0F2920] bg-[#FAF7F1] hover:bg-[#EBF5EF] border border-[#0F2920]/15 px-3 py-2 rounded-lg font-medium transition"
          >
            রিসোর্স তালিকা
          </Link>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3.5 bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] rounded-xl text-xs font-medium">
          {statusMsg}
        </div>
      )}

      {/* Calendar Grid / Table */}
      <div className="bg-white border border-[#0F2920]/12 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F1] border-b border-[#0F2920]/12 text-[#3F564C] font-semibold">
              <tr>
                <th className="p-3.5">শুক্রবার (Jummah Date)</th>
                <th className="p-3.5">নির্ধারিত রিলিজ (Tuesday 06:00 AM)</th>
                <th className="p-3.5">খুতবার বিষয় (Topic)</th>
                <th className="p-3.5">সংযুক্ত রিসোর্স</th>
                <th className="p-3.5">রিলিজ অবস্থা</th>
                <th className="p-3.5 text-right">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8">
              {slots.map((slot, index) => {
                const friday = new Date(slot.fridayDate);
                const tuesday = new Date(slot.scheduledReleaseDate);
                const hasSchedule = Boolean(slot.schedule);
                const isPublished = Boolean(slot.schedule?.published);

                return (
                  <tr key={index} className="hover:bg-[#FAF7F1] transition">
                    <td className="p-3.5 font-bold text-[#0F2920]">
                      {" "}
                      {friday.toLocaleDateString("bn-BD", {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </td>
                    <td className="p-3.5 text-[#3F564C] font-medium">
                      মঙ্গলবার সকাল ০৬:০০ (
                      {tuesday.toLocaleDateString("bn-BD", {
                        month: "short",
                        day: "numeric",
                      })}
                      )
                    </td>
                    <td className="p-3.5 font-semibold text-[#0F2920]">
                      {slot.schedule?.topic || (
                        <span className="text-[#3F564C] italic font-normal">
                          এখনও নির্ধারণ করা হয়নি
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-[#3F564C]">
                      {slot.schedule?.resource?.title || (
                        <span className="text-[#3F564C] text-[11px]">-</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          isPublished
                            ? "bg-[#EBF5EF] text-[#005C2E] border-[#007A3D]/25"
                            : hasSchedule
                              ? "bg-[#FEF3C7] text-[#92400E] border-[#B45309]/25"
                              : "bg-[#FAF7F1] text-[#3F564C] border-[#0F2920]/15"
                        }`}
                      >
                        {isPublished
                          ? "প্রকাশিত (Published)"
                          : hasSchedule
                            ? "সিডিউলড (Scheduled)"
                            : "ফাঁকা (Unassigned)"}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        onClick={() => handleOpenAssignModal(slot.fridayDate)}
                        className="px-3 py-1 bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/30 rounded-lg text-[11px] font-semibold transition cursor-pointer"
                      >
                        {hasSchedule ? "সম্পাদনা" : "+ নির্ধারণ করুন"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assignment Modal */}
      {isAssigning && (
        <div className="fixed inset-0 bg-[#0F2920]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-[#0F2920]/15 shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#0F2920] border-b border-[#0F2920]/10 pb-2">
              খুতবা নির্ধারণ করুন (
              {new Date(selectedFriday).toLocaleDateString("bn-BD", {
                month: "short",
                day: "numeric",
              })}
              )
            </h3>
            <form onSubmit={handleSaveAssignment} className="space-y-4 text-xs">
              <div>
                <label className="block text-[#0F2920] font-medium mb-1">
                  খুতবার বিষয় (Topic) *
                </label>
                <input
                  type="text"
                  required
                  value={topicInput}
                  onChange={(e) => setTopicInput(e.target.value)}
                  placeholder="যেমন: হালাল উপার্জন ও অর্থনৈতিক ন্যায়বিচার"
                  className="w-full border border-[#0F2920]/20 text-[#0F2920] rounded-lg p-2 focus:ring-2 focus:ring-[#007A3D] outline-none"
                />
              </div>
              <div>
                <label className="block text-[#0F2920] font-medium mb-1">
                  রিসোর্স আইডি (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={resourceIdInput}
                  onChange={(e) => setResourceIdInput(e.target.value)}
                  placeholder="যেমন: res-1"
                  className="w-full border border-[#0F2920]/20 text-[#0F2920] rounded-lg p-2 focus:ring-2 focus:ring-[#007A3D] outline-none"
                />
                <p className="text-[10px] text-[#3F564C] mt-1">
                  সংযুক্ত রিসোর্স থাকলে মঙ্গলবার সকালে স্বয়ংক্রিয়ভাবে প্রকাশিত হবে।
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAssigning(false)}
                  className="px-3 py-1.5 border border-[#0F2920]/20 rounded-lg text-[#3F564C] hover:bg-[#FAF7F1] cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg font-medium cursor-pointer"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
