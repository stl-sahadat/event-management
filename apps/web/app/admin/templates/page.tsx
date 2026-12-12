"use client";

// Module: Admin Bangla Template Manager
// Purpose: Manage notification templates with Bangla text, dynamic variable insertion pills,
//          live Unicode segment/cost preview, and immutable version history.
// Key Features: Versioning, live variable interpolation, SMS segment calculation, Tailwind styling.

import React, { useEffect, useState, useCallback } from "react";
import { getCsrfToken } from "../../../lib/csrf";
import { KhatamMark } from "@/components/admin/AdminIcons";

interface NotificationTemplateItem {
  id: string;
  name: string;
  subject: string | null;
  body: string;
  channel: string; // SMS, EMAIL, PUSH
  version: number;
  isActive: boolean;
  totalVersions?: number;
  allVersions?: number[];
  createdAt: string;
  updatedAt: string;
}

interface PreviewResult {
  renderedText: string;
  characterCount: number;
  segmentCount: number;
  estimatedCost: number;
  isUnicode: boolean;
}

const COMMON_VARIABLES = [
  { label: "{নাম}", description: "প্রশিক্ষণার্থীর নাম" },
  { label: "{মোবাইল}", description: "মোবাইল নম্বর" },
  { label: "{জেলা}", description: "জেলা" },
  { label: "{উপজেলা}", description: "উপজেলা" },
  { label: "{বিভাগ}", description: "বিভাগ" },
  { label: "{লিংক}", description: "ম্যাজিক লিংক" },
  { label: "{ইভেন্ট}", description: "ইভেন্ট শিরোনাম" },
  { label: "{তারিখ}", description: "তারিখ" },
  { label: "{সময়}", description: "সময়" },
  { label: "{ভেন্যু}", description: "ভেন্যু" },
  { label: "{বার}", description: "বার (সোমবার/বৃহস্পতিবার)" },
  { label: "{হিজরি_মাস}", description: "হিজরি মাস" },
];

export default function AdminTemplateManagerPage() {
  const [templates, setTemplates] = useState<NotificationTemplateItem[]>([]);
  const [selectedTemplate, setSelectedTemplate] =
    useState<NotificationTemplateItem | null>(null);
  const [history, setHistory] = useState<NotificationTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Edit / Version creation state
  const [isEditing, setIsEditing] = useState(false);
  const [editBody, setEditBody] = useState("");
  const [editSubject, setEditSubject] = useState("");
  const [editChangeReason, setEditChangeReason] = useState("");

  // Live preview state
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const getAuthHeaders = useCallback(() => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const localToken =
      typeof window !== "undefined"
        ? localStorage.getItem("token") || localStorage.getItem("admin_token")
        : null;
    if (localToken) {
      headers["Authorization"] = `Bearer ${localToken}`;
    }
    const csrf = getCsrfToken();
    if (csrf) {
      headers["x-csrf-token"] = csrf;
    }
    return headers;
  }, []);

  const loadHistoryFor = useCallback(
    async (name: string) => {
      try {
        setHistoryLoading(true);
        const res = await fetch(
          `/api/admin/templates/${encodeURIComponent(name)}/versions`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );
        if (res.ok) {
          const data = (await res.json()) as NotificationTemplateItem[];
          setHistory(data);
        }
      } catch {
        // ignore history load error
      } finally {
        setHistoryLoading(false);
      }
    },
    [getAuthHeaders],
  );

  const handleSelectTemplate = useCallback(
    (tpl: NotificationTemplateItem) => {
      setSelectedTemplate(tpl);
      setIsEditing(false);
      setEditBody(tpl.body);
      setEditSubject(tpl.subject || "");
      loadHistoryFor(tpl.name);
    },
    [loadHistoryFor],
  );

  useEffect(() => {
    let ignore = false;
    const fetchTemplates = async () => {
      try {
        setLoading(true);
        const res = await fetch("/api/admin/templates", {
          headers: getAuthHeaders(),
          credentials: "include",
        });
        if (res.ok && !ignore) {
          const data = (await res.json()) as NotificationTemplateItem[];
          setTemplates(data);
          if (data.length > 0) {
            setSelectedTemplate(data[0]);
            setEditBody(data[0].body);
            setEditSubject(data[0].subject || "");
            loadHistoryFor(data[0].name);
          }
        }
      } catch {
        if (!ignore) {
          setStatusMessage({
            type: "error",
            text: "টেমপ্লেট তালিকা লোড করতে সমস্যা হয়েছে।",
          });
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    fetchTemplates();
    return () => {
      ignore = true;
    };
  }, [getAuthHeaders, loadHistoryFor]);

  // Calculate live preview when body changes
  useEffect(() => {
    let ignore = false;
    const bodyToPreview = isEditing ? editBody : selectedTemplate?.body || "";
    if (!bodyToPreview) {
      return;
    }

    const previewVariables: Record<string, string> = {
      নাম: "মাওলানা আব্দুল্লাহ",
      মোবাইল: "+8801700000001",
      জেলা: "ঢাকা",
      উপজেলা: "মিরপুর",
      বিভাগ: "ঢাকা",
      লিংক: "https://assunnah.org/m/k9f2",
      ইভেন্ট: "ইমাম প্রশিক্ষণ কর্মশালা ২০২৬",
      তারিখ: "১৫ ডিসেম্বর ২০২৬",
      সময়: "সকাল ১০:০০",
      ভেন্যু: "আস্-সুন্নাহ অডিটোরিয়াম, বাড্ডা, ঢাকা",
      বার: "সোমবারের",
      হিজরি_মাস: "রমজান",
      রিসোর্স_শিরোনাম: "বিশুদ্ধ জুমার খুতবা ও সামাজিক সচেতনতা নির্দেশিকা",
    };

    const timer = setTimeout(() => {
      fetch("/api/admin/templates/preview", {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify({
          body: bodyToPreview,
          variables: previewVariables,
        }),
      })
        .then((res) => (res.ok ? (res.json() as Promise<PreviewResult>) : null))
        .then((data) => {
          if (!ignore && data) setPreview(data);
        })
        .catch(() => {});
    }, 200);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [editBody, selectedTemplate, isEditing, getAuthHeaders]);

  const insertVariable = (variableTag: string) => {
    setEditBody((prev) => prev + " " + variableTag);
  };

  const handleSaveNewVersion = async () => {
    if (!selectedTemplate) return;
    try {
      setSaving(true);
      setStatusMessage(null);

      const res = await fetch(
        `/api/admin/templates/${encodeURIComponent(selectedTemplate.name)}/versions`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          credentials: "include",
          body: JSON.stringify({
            subject: editSubject,
            body: editBody,
            changeReason: editChangeReason,
          }),
        },
      );

      if (!res.ok) {
        const err = (await res.json()) as { message?: string };
        throw new Error(err.message || "সংরক্ষণ ব্যর্থ হয়েছে");
      }

      const updated = (await res.json()) as NotificationTemplateItem;
      setStatusMessage({
        type: "success",
        text: `টেমপ্লেট সফলভাবে আপডেট করা হয়েছে (নতুন সংস্করণ: v${updated.version})।`,
      });
      setIsEditing(false);
      setEditChangeReason("");
      handleSelectTemplate(updated);
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : "সংরক্ষণ করতে সমস্যা হয়েছে";
      setStatusMessage({ type: "error", text: errMsg });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#0F2920]/12 gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <KhatamMark className="w-6 h-6 text-[#007A3D] shrink-0" />
            <h1 className="text-2xl font-bold text-[#0F2920]">
              নোটিফিকেশন টেমপ্লেট ম্যানেজার
            </h1>
          </div>
          <p className="text-sm text-[#3F564C] mt-1">
            সাপ্তাহিক খুতবা, নফল রোজা, আইয়ামে বিজ, ইভেন্ট ও রিসোর্স বার্তার প্রাকৃতিক
            বাংলা টেমপ্লেট ব্যবস্থাপনা
          </p>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-4 rounded-xl text-sm font-medium border ${
            statusMessage.type === "success"
              ? "bg-[#EBF5EF] text-[#005C2E] border-[#007A3D]/25"
              : "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]"
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-[#3F564C]">
          টেমপ্লেট তালিকা লোড হচ্ছে...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Template List Sidebar (4 Cols) */}
          <div className="lg:col-span-4 bg-white rounded-xl shadow-sm border border-[#0F2920]/12 divide-y divide-[#0F2920]/8 overflow-hidden">
            <div className="p-4 bg-[#FAF7F1] font-semibold text-[#0F2920] text-sm flex justify-between items-center">
              <span>টেমপ্লেট তালিকা ({templates.length})</span>
            </div>
            <div className="max-h-[700px] overflow-y-auto divide-y divide-[#0F2920]/8">
              {templates.map((tpl) => {
                const isSelected = selectedTemplate?.name === tpl.name;
                return (
                  <button
                    key={tpl.id}
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`w-full text-left p-4 transition-colors hover:bg-[#FAF7F1] flex flex-col gap-1.5 cursor-pointer ${
                      isSelected
                        ? "bg-[#EBF5EF] border-l-4 border-[#007A3D]"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F2920] text-sm truncate max-w-[200px]">
                        {tpl.name}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-[#FAF7F1] border border-[#0F2920]/12 text-[#0F2920]">
                        v{tpl.version}
                      </span>
                    </div>
                    <p className="text-xs text-[#3F564C] line-clamp-2">
                      {tpl.body}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/20">
                        {tpl.channel}
                      </span>
                      {tpl.totalVersions && tpl.totalVersions > 1 && (
                        <span className="text-[11px] text-[#3F564C]">
                          {tpl.totalVersions}টি সংস্করণ
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Template Details & Live Preview (8 Cols) */}
          <div className="lg:col-span-8 space-y-6">
            {selectedTemplate ? (
              <>
                {/* Main Editor Card */}
                <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 p-6 space-y-5">
                  <div className="flex items-center justify-between pb-4 border-b border-[#0F2920]/10 gap-3 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold text-[#0F2920]">
                          {selectedTemplate.name}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25">
                          সক্রিয় (v{selectedTemplate.version})
                        </span>
                      </div>
                      <p className="text-xs text-[#3F564C] mt-0.5">
                        মাধ্যম: {selectedTemplate.channel} | সর্বশেষ পরিবর্তন:{" "}
                        {new Date(
                          selectedTemplate.updatedAt,
                        ).toLocaleDateString("bn-BD")}
                      </p>
                    </div>

                    {!isEditing ? (
                      <button
                        onClick={() => setIsEditing(true)}
                        className="px-4 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white font-medium text-xs rounded-lg transition-colors shadow-sm cursor-pointer"
                      >
                        নতুন সংস্করণ তৈরি করুন
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            setIsEditing(false);
                            setEditBody(selectedTemplate.body);
                            setEditSubject(selectedTemplate.subject || "");
                          }}
                          className="px-3 py-1.5 text-xs text-[#3F564C] hover:bg-[#FAF7F1] rounded-lg cursor-pointer"
                        >
                          বাতিল
                        </button>
                        <button
                          onClick={handleSaveNewVersion}
                          disabled={saving}
                          className="px-4 py-1.5 bg-[#007A3D] hover:bg-[#005C2E] disabled:opacity-50 text-white font-medium text-xs rounded-lg transition-colors shadow-sm cursor-pointer"
                        >
                          {saving
                            ? "সংরক্ষণ হচ্ছে..."
                            : "সংরক্ষণ করুন (v" +
                              (selectedTemplate.version + 1) +
                              ")"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Subject (for Email) */}
                  {(selectedTemplate.channel === "EMAIL" || isEditing) && (
                    <div>
                      <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                        ইমেইল বিষয় (Subject)
                      </label>
                      <input
                        type="text"
                        value={
                          isEditing
                            ? editSubject
                            : selectedTemplate.subject || ""
                        }
                        onChange={(e) => setEditSubject(e.target.value)}
                        disabled={!isEditing}
                        className="w-full px-3 py-2 border border-[#0F2920]/20 rounded-lg text-sm bg-white text-[#0F2920] disabled:bg-[#FAF7F1] focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
                        placeholder="বার্তার বিষয়..."
                      />
                    </div>
                  )}

                  {/* Dynamic Variable Quick-Insert Pills */}
                  {isEditing && (
                    <div className="p-3 bg-[#FAF7F1] border border-[#0F2920]/12 rounded-lg space-y-2">
                      <span className="text-xs font-semibold text-[#0F2920] block">
                        পিল ক্লিক করে ভ্যারিয়েবল যোগ করুন:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {COMMON_VARIABLES.map((v) => (
                          <button
                            key={v.label}
                            type="button"
                            onClick={() => insertVariable(v.label)}
                            className="px-2.5 py-1 bg-white hover:bg-[#EBF5EF] text-[#0F2920] hover:text-[#005C2E] border border-[#0F2920]/15 hover:border-[#007A3D]/40 rounded text-xs font-mono transition-colors cursor-pointer"
                            title={v.description}
                          >
                            {v.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Message Body */}
                  <div>
                    <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                      বার্তার মূল বিষয়বস্তু (Message Body)
                    </label>
                    <textarea
                      rows={5}
                      value={isEditing ? editBody : selectedTemplate.body}
                      onChange={(e) => setEditBody(e.target.value)}
                      disabled={!isEditing}
                      className="w-full px-3 py-2.5 border border-[#0F2920]/20 rounded-lg text-sm font-sans bg-white text-[#0F2920] disabled:bg-[#FAF7F1] focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
                      placeholder="এখানে বাংলা বার্তা লিখুন..."
                    />
                  </div>

                  {isEditing && (
                    <div>
                      <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                        পরিবর্তনের কারণ (ঐচ্ছিক অডিট নোট)
                      </label>
                      <input
                        type="text"
                        value={editChangeReason}
                        onChange={(e) => setEditChangeReason(e.target.value)}
                        className="w-full px-3 py-2 border border-[#0F2920]/20 rounded-lg text-xs text-[#0F2920] focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
                        placeholder="যেমন: খুতবার ভাষা আরও সহজ করা হলো..."
                      />
                    </div>
                  )}
                </div>

                {/* Live Preview & Character/Cost Card */}
                {preview && (
                  <div className="admin-girih-panel border-t-2 border-t-[#F2B84B] text-white rounded-xl p-6 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/15">
                      <span className="font-semibold text-sm text-[#FEF08A] flex items-center gap-2">
                        লাইভ মোবাইল প্রিভিউ (নমুনা তথ্যসহ)
                      </span>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className="bg-[#0B462C] border border-[#F2B84B]/30 px-2.5 py-0.5 rounded text-[#86EFAC]">
                          {preview.characterCount} অক্ষর
                        </span>
                        <span className="bg-[#0B462C] border border-[#F2B84B]/30 px-2.5 py-0.5 rounded text-[#FEF08A]">
                          {preview.segmentCount} এসএমএস অংশ
                        </span>
                        <span className="bg-[#0B462C] border border-[#F2B84B]/30 px-2.5 py-0.5 rounded text-[#D5E6DC]">
                          ~{preview.estimatedCost} ৳/প্রাপক
                        </span>
                      </div>
                    </div>

                    <div className="p-4 bg-[#FAF7F1] rounded-lg border border-[#F2B84B]/40 text-sm leading-relaxed font-sans text-[#0F2920] select-all">
                      {preview.renderedText}
                    </div>

                    <p className="text-[11px] text-[#D5E6DC]">
                      * বাংলা ইউনিকোড বিধিমোতাবেক প্রথম অংশ সর্বোচ্চ ৭০ অক্ষর,
                      পরবর্তী প্রতি অংশ ৬৭ অক্ষরে বিভক্ত হবে।
                    </p>
                  </div>
                )}

                {/* Version History Drawer/Section */}
                <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 p-6 space-y-4">
                  <h3 className="text-sm font-bold text-[#0F2920] flex items-center gap-2">
                    সংস্করণ ইতিহাস (Version History)
                  </h3>

                  {historyLoading ? (
                    <div className="text-xs text-[#3F564C]">
                      ইতিহাস লোড হচ্ছে...
                    </div>
                  ) : (
                    <div className="divide-y divide-[#0F2920]/8">
                      {history.map((ver) => (
                        <div
                          key={ver.id}
                          className="py-3 flex items-start justify-between text-xs"
                        >
                          <div className="space-y-1 max-w-[85%]">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#0F2920] font-mono">
                                v{ver.version}
                              </span>
                              {ver.isActive && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/20 font-medium">
                                  সক্রিয়
                                </span>
                              )}
                              <span className="text-[#3F564C]">
                                {new Date(ver.createdAt).toLocaleString(
                                  "bn-BD",
                                )}
                              </span>
                            </div>
                            <p className="text-[#264A3D] line-clamp-2">
                              {ver.body}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="p-12 text-center text-[#3F564C] bg-white rounded-xl border border-[#0F2920]/12">
                বাম পাশের তালিকা থেকে একটি টেমপ্লেট নির্বাচন করুন।
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
