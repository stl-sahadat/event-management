"use client";

// Module: Admin Certificate Management & Template Builder
// Purpose: Administrative interface for certificate templates, bulk generation, re-issuance, and revocation
// Key Features: Template CRUD with Bangla placeholder interpolation, bulk event generation, revoke with audit reason

import React, { useState, useEffect } from "react";
import { CertificateItem, TemplateItem } from "@as-sunnah/shared";
import { CloseIcon, ExternalLinkIcon } from "@/components/admin/AdminIcons";
import { getCsrfToken } from "@/lib/csrf";

interface EventOption {
  id: string;
  title: string;
  state: string;
}

export default function AdminCertificatesPage() {
  const [activeTab, setActiveTab] = useState<"certificates" | "templates">(
    "certificates",
  );

  // Certificates state
  const [certificates, setCertificates] = useState<CertificateItem[]>([]);
  const [loadingCerts, setLoadingCerts] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Templates state
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);

  // Events list for dropdowns
  const [events, setEvents] = useState<EventOption[]>([]);

  // Modals state
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [bulkGrade, setBulkGrade] = useState("উত্তীর্ণ (A+)");
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    title: "",
    layout: "CLASSIC_LANDSCAPE",
    wording:
      'তিনি আস্-সুন্নাহ ফাউন্ডেশন কর্তৃক আয়োজিত "{{event_title}}" সফলভাবে ও কৃতিত্বের সহিত সম্পন্ন করেছেন। প্রশিক্ষণ কার্যক্রমে তার সক্রিয় অংশগ্রহণ ও মেধা প্রশংসার দাবিদার। কোর্স মূল্যায়নে তার ফলাফল: {{grade}}।',
    signatoryName: "মাওলানা আহমাদুল্লাহ",
    signatoryTitle: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
    signatureUrl: "",
    logoUrl: "/assets/logo.png",
    isDefault: false,
    eventId: "",
  });

  const [reissueModalCert, setReissueModalCert] =
    useState<CertificateItem | null>(null);
  const [reissueReason, setReissueReason] = useState(
    "গ্রেড সংশোধন ও তথ্য হালনাগাদ",
  );
  const [reissueGrade, setReissueGrade] = useState("");

  const [revokeModalCert, setRevokeModalCert] =
    useState<CertificateItem | null>(null);
  const [revokeReason, setRevokeReason] = useState("");

  // Fetch certificates
  const fetchCertificates = () => {
    setLoadingCerts(true);
    let url = `/api/certificates?`;
    if (statusFilter !== "ALL") url += `status=${statusFilter}&`;
    if (search.trim()) url += `search=${encodeURIComponent(search.trim())}`;

    fetch(url)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setCertificates(data);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingCerts(false));
  };

  // Fetch templates
  const fetchTemplates = () => {
    setLoadingTemplates(true);
    fetch("/api/certificates/templates")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setTemplates(data);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingTemplates(false));
  };

  useEffect(() => {
    let url = `/api/certificates?`;
    if (statusFilter !== "ALL") url += `status=${statusFilter}&`;
    if (search.trim()) url += `search=${encodeURIComponent(search.trim())}`;

    fetch(url)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setCertificates(data);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingCerts(false));

    fetch("/api/certificates/templates")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setTemplates(data);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingTemplates(false));

    fetch("/api/events")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setEvents(data);
          if (data.length > 0 && !selectedEventId) {
            setSelectedEventId(data[0].id);
          }
        }
      })
      .catch(() => {});
  }, [statusFilter, search, selectedEventId]);

  // Handle Bulk Issue
  const handleBulkIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) {
      alert("অনুগ্রহ করে একটি ইভেন্ট নির্বাচন করুন");
      return;
    }

    setBulkSubmitting(true);
    try {
      const csrf = getCsrfToken();
      const res = await fetch("/api/certificates/bulk-issue", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify({
          eventId: selectedEventId,
          templateId: selectedTemplateId || undefined,
          grade: bulkGrade,
        }),
      });

      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "বাল্ক সার্টিফিকেট তৈরি ব্যর্থ হয়েছে");

      alert(data.message || "বাল্ক সার্টিফিকেট সফলভাবে ইস্যু করা হয়েছে!");
      setShowBulkModal(false);
      fetchCertificates();
    } catch (err: unknown) {
      alert(
        err instanceof Error ? err.message : "বাল্ক সার্টিফিকেট তৈরি ব্যর্থ হয়েছে",
      );
    } finally {
      setBulkSubmitting(false);
    }
  };

  // Handle Save Template
  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateForm.title || !templateForm.wording) {
      alert("টেমপ্লেট শিরোনাম ও বয়ান পূরণ করা আবশ্যক");
      return;
    }

    try {
      const csrf = getCsrfToken();
      const res = await fetch("/api/certificates/templates", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify(templateForm),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || "টেমপ্লেট সংরক্ষণ ব্যর্থ হয়েছে");
      }

      alert("নতুন টেমপ্লেট সফলভাবে সংরক্ষিত হয়েছে!");
      setShowTemplateModal(false);
      fetchTemplates();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "টেমপ্লেট সংরক্ষণ ব্যর্থ হয়েছে");
    }
  };

  // Handle Re-issue
  const handleReissue = async () => {
    if (!reissueModalCert) return;

    try {
      const csrf = getCsrfToken();
      const res = await fetch(
        `/api/certificates/${reissueModalCert.id}/reissue`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(csrf ? { "x-csrf-token": csrf } : {}),
          },
          body: JSON.stringify({
            grade: reissueGrade || reissueModalCert.grade,
            reason: reissueReason,
          }),
        },
      );

      if (!res.ok) throw new Error("পুনঃইস্যু সম্পন্ন করা সম্ভব হয়নি");

      alert(
        `সনদ নম্বর ${reissueModalCert.certificateNumber} সফলভাবে পুনঃইস্যু করা হয়েছে!`,
      );
      setReissueModalCert(null);
      fetchCertificates();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "পুনঃইস্যু সম্পন্ন করা সম্ভব হয়নি");
    }
  };

  // Handle Revoke
  const handleRevoke = async () => {
    if (!revokeModalCert || !revokeReason.trim()) {
      alert("বাতিলের কারণ উল্লেখ করা আবশ্যক");
      return;
    }

    try {
      const csrf = getCsrfToken();
      const res = await fetch(
        `/api/certificates/${revokeModalCert.id}/revoke`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(csrf ? { "x-csrf-token": csrf } : {}),
          },
          body: JSON.stringify({
            reason: revokeReason.trim(),
          }),
        },
      );

      if (!res.ok) throw new Error("সনদ বাতিল ব্যর্থ হয়েছে");

      alert(
        `সনদ নম্বর ${revokeModalCert.certificateNumber} বাতিল (REVOKED) হিসেবে চিহ্নিত হয়েছে!`,
      );
      setRevokeModalCert(null);
      setRevokeReason("");
      fetchCertificates();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "সনদ বাতিল ব্যর্থ হয়েছে");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            ডিজিটাল সনদপত্র ও টেমপ্লেট ব্যবস্থাপনা
          </h1>
          <p className="text-sm text-gray-600">
            প্রশিক্ষণ সমাপ্তি সনদ তৈরি, বাংলা যুক্তাক্ষর সমৃদ্ধ পিডিএফ মুদ্রণ এবং অনলাইন
            সত্যতা যাচাই
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowBulkModal(true)}
            className="bg-primary hover:bg-primary-dark text-white px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-xs cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <span>বাল্ক সার্টিফিকেট তৈরি</span>
          </button>

          <button
            onClick={() => setShowTemplateModal(true)}
            className="bg-[#FAF7F1] hover:bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/35 px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-xs cursor-pointer focus-visible:ring-2 focus-visible:ring-[#007A3D] focus-visible:outline-none"
          >
            <span>নতুন টেমপ্লেট</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 gap-6">
        <button
          onClick={() => setActiveTab("certificates")}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
            activeTab === "certificates"
              ? "border-primary text-primary"
              : "border-transparent text-gray-500 hover:text-gray-800"
          }`}
        >
          <span>ইস্যুকৃত সনদপত্রসমূহ ({certificates.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("templates")}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
            activeTab === "templates"
              ? "border-primary text-primary"
              : "border-transparent text-gray-500 hover:text-gray-800"
          }`}
        >
          <span>সার্টিফিকেট টেমপ্লেটসমূহ ({templates.length})</span>
        </button>
      </div>

      {/* TAB 1: Certificates List */}
      {activeTab === "certificates" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white p-4 rounded-2xl border border-gray-200 flex flex-col sm:flex-row gap-3 justify-between items-center">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                placeholder="সনদ নম্বর, নাম বা কোর্স খুঁজুন..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchCertificates()}
                className="border border-gray-300 rounded-xl px-3.5 py-2 text-sm w-full sm:w-72 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              <button
                onClick={fetchCertificates}
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2 rounded-xl text-sm font-semibold cursor-pointer"
              >
                খুঁজুন
              </button>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <span className="text-xs text-gray-500">স্ট্যাটাস:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="সনদপত্র স্ট্যাটাস"
                className="border border-[#0F2920]/20 text-[#0F2920] rounded-xl px-3 py-2 text-sm focus:outline-none bg-white cursor-pointer"
              >
                <option value="ALL">সকল সনদ</option>
                <option value="VALID">বৈধ (VALID)</option>
                <option value="REVOKED">বাতিলকৃত (REVOKED)</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAF7F1] border-b border-[#0F2920]/12 text-[#3F564C] text-xs font-bold">
                  <tr>
                    <th className="p-4">সনদ নম্বর</th>
                    <th className="p-4">অংশগ্রহণকারী</th>
                    <th className="p-4">কোর্স / ইভেন্ট</th>
                    <th className="p-4">গ্রেড / ফলাফল</th>
                    <th className="p-4">ভার্সন</th>
                    <th className="p-4">স্ট্যাটাস</th>
                    <th className="p-4 text-right">কার্যক্রম</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2920]/8">
                  {loadingCerts ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="p-8 text-center text-[#3F564C]"
                      >
                        লোড হচ্ছে...
                      </td>
                    </tr>
                  ) : certificates.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="p-8 text-center text-[#3F564C]"
                      >
                        কোনো সনদপত্র পাওয়া যায়নি। উপরে &quot;বাল্ক সার্টিফিকেট
                        তৈরি&quot; বোতামে ক্লিক করে নতুন সনদ ইস্যু করুন।
                      </td>
                    </tr>
                  ) : (
                    certificates.map((cert) => (
                      <tr
                        key={cert.id}
                        className="hover:bg-[#FAF7F1] transition-colors"
                      >
                        <td className="p-4 font-mono font-bold text-[#005C2E]">
                          <a
                            href={`/verify/${encodeURIComponent(cert.certificateNumber)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:underline flex items-center gap-1"
                          >
                            <span>{cert.certificateNumber}</span>
                            <ExternalLinkIcon className="w-3 h-3 text-[#3F564C]" />
                          </a>
                        </td>
                        <td className="p-4 font-semibold text-[#0F2920]">
                          {cert.traineeName}
                        </td>
                        <td className="p-4 text-gray-700 max-w-xs truncate">
                          {cert.eventTitle}
                        </td>
                        <td className="p-4">
                          <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold px-2 py-0.5 rounded">
                            {cert.grade || "উত্তীর্ণ (A+)"}
                          </span>
                        </td>
                        <td className="p-4 font-mono text-xs text-gray-500">
                          v{cert.version}
                        </td>
                        <td className="p-4">
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                              cert.status === "VALID"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            {cert.status === "VALID" ? "বৈধ" : "বাতিলকৃত"}
                          </span>
                        </td>
                        <td className="p-4 text-right space-x-2 whitespace-nowrap">
                          {/* Download PDF */}
                          <a
                            href={`/api/certificates/number/${encodeURIComponent(cert.certificateNumber)}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-primary px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors inline-block focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                            title="পিডিএফ ডাউনলোড"
                          >
                            পিডিএফ
                          </a>

                          {/* Re-issue */}
                          <button
                            onClick={() => {
                              setReissueModalCert(cert);
                              setReissueGrade(cert.grade || "উত্তীর্ণ (A+)");
                            }}
                            className="bg-amber-50 hover:bg-amber-100 text-amber-900 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                            title="পুনঃইস্যু"
                          >
                            পুনঃইস্যু
                          </button>

                          {/* Revoke */}
                          {cert.status === "VALID" && (
                            <button
                              onClick={() => {
                                setRevokeModalCert(cert);
                                setRevokeReason("");
                              }}
                              className="bg-rose-50 hover:bg-rose-100 text-rose-800 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              title="বাতিল করুন"
                            >
                              বাতিল
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Templates List */}
      {activeTab === "templates" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {loadingTemplates ? (
            <div className="p-8 text-center text-gray-500 col-span-2">
              লোড হচ্ছে...
            </div>
          ) : templates.length === 0 ? (
            <div className="p-8 text-center text-gray-500 col-span-2">
              কোনো টেমপ্লেট সংরক্ষিত নেই।
            </div>
          ) : (
            templates.map((tmpl) => (
              <div
                key={tmpl.id}
                className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between space-y-4 hover:border-emerald-300 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-gray-500 font-mono">
                      লেআউট: {tmpl.layout}
                    </span>
                    {tmpl.isDefault && (
                      <span className="bg-primary text-white text-[11px] font-bold px-2 py-0.5 rounded-md">
                        ডিফল্ট টেমপ্লেট
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-bold text-gray-900 mb-2">
                    {tmpl.title}
                  </h3>

                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 text-xs text-gray-600 mb-3 space-y-1">
                    <p>
                      <strong>স্বাক্ষরকারী:</strong> {tmpl.signatoryName} (
                      {tmpl.signatoryTitle})
                    </p>
                    {tmpl.event && (
                      <p>
                        <strong>সংযুক্ত ইভেন্ট:</strong> {tmpl.event.title}
                      </p>
                    )}
                    <p>
                      <strong>ইস্যুকৃত মোট সনদ:</strong>{" "}
                      {tmpl._count?.certificates || 0} টি
                    </p>
                  </div>

                  <div className="text-xs text-foreground-muted bg-surface-subtle p-3 rounded-xl border border-border leading-relaxed italic">
                    &quot;{tmpl.wording}&quot;
                  </div>
                </div>

                <div className="pt-3 border-t border-[#0F2920]/10 flex justify-between items-center text-xs">
                  <span className="text-[#3F564C]">
                    আইডি: {tmpl.id.slice(0, 8)}...
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MODAL 1: Bulk Issue */}
      {showBulkModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200">
            <div className="flex justify-between items-center mb-4 pb-2 border-b">
              <h3 className="font-bold text-gray-900 text-lg">
                বাল্ক সার্টিফিকেট তৈরি
              </h3>
              <button
                onClick={() => setShowBulkModal(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBulkIssue} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  প্রশিক্ষণ ইভেন্ট:
                </label>
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none"
                  required
                >
                  <option value="">ইভেন্ট নির্বাচন করুন...</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.state})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  সার্টিফিকেট টেমপ্লেট (ঐচ্ছিক):
                </label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none"
                >
                  <option value="">ডিফল্ট টেমপ্লেট ব্যবহার করুন</option>
                  {templates.map((tmpl) => (
                    <option key={tmpl.id} value={tmpl.id}>
                      {tmpl.title} {tmpl.isDefault ? "(Default)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  ডিফল্ট ফলাফল / গ্রেড:
                </label>
                <input
                  type="text"
                  value={bulkGrade}
                  onChange={(e) => setBulkGrade(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none"
                  placeholder="যেমন: উত্তীর্ণ (A+)"
                />
              </div>

              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100 text-xs text-emerald-900">
                এই ইভেন্টে উপস্থিত থাকা (CheckIn) সকল প্রশিক্ষণার্থীদের জন্য
                স্বয়ংক্রিয়ভাবে একটি করে স্বতন্ত্র সনদ নম্বর ও কিউআর কোডসহ পিডিএফ তৈরি
                হবে।
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={bulkSubmitting}
                  className="bg-primary hover:bg-primary-dark text-white px-5 py-2 rounded-xl text-sm font-bold shadow-xs cursor-pointer disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  {bulkSubmitting ? "প্রসেস হচ্ছে..." : "জেনারেট করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Create Template */}
      {showTemplateModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 pb-2 border-b">
              <h3 className="font-bold text-gray-900 text-lg">
                নতুন সার্টিফিকেট টেমপ্লেট
              </h3>
              <button
                onClick={() => setShowTemplateModal(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  টেমপ্লেট শিরোনাম:
                </label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: জাতীয় ইমাম সম্মেলন ২০২৬ বিশেষ সনদপত্র"
                  value={templateForm.title}
                  onChange={(e) =>
                    setTemplateForm({ ...templateForm, title: e.target.value })
                  }
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    স্বাক্ষরকারীর নাম:
                  </label>
                  <input
                    type="text"
                    required
                    value={templateForm.signatoryName}
                    onChange={(e) =>
                      setTemplateForm({
                        ...templateForm,
                        signatoryName: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    স্বাক্ষরকারীর পদবী:
                  </label>
                  <input
                    type="text"
                    required
                    value={templateForm.signatoryTitle}
                    onChange={(e) =>
                      setTemplateForm({
                        ...templateForm,
                        signatoryTitle: e.target.value,
                      })
                    }
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  সনদের মূল বয়ান / Wording (প্লেসহোল্ডারসহ):
                </label>
                <textarea
                  rows={4}
                  required
                  value={templateForm.wording}
                  onChange={(e) =>
                    setTemplateForm({
                      ...templateForm,
                      wording: e.target.value,
                    })
                  }
                  className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none font-sans"
                />
                <div className="text-[11px] text-gray-500 mt-1 flex flex-wrap gap-1">
                  <span className="font-semibold text-gray-700">
                    ব্যবহারযোগ্য প্লেসহোল্ডার:
                  </span>
                  <code className="bg-gray-100 px-1 rounded">
                    {"{{trainee_name}}"}
                  </code>
                  <code className="bg-gray-100 px-1 rounded">
                    {"{{event_title}}"}
                  </code>
                  <code className="bg-gray-100 px-1 rounded">
                    {"{{completion_date}}"}
                  </code>
                  <code className="bg-gray-100 px-1 rounded">
                    {"{{grade}}"}
                  </code>
                  <code className="bg-gray-100 px-1 rounded">
                    {"{{certificate_number}}"}
                  </code>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isDefaultTmpl"
                  checked={templateForm.isDefault}
                  onChange={(e) =>
                    setTemplateForm({
                      ...templateForm,
                      isDefault: e.target.checked,
                    })
                  }
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
                <label
                  htmlFor="isDefaultTmpl"
                  className="text-xs font-bold text-gray-700"
                >
                  এটিকে সিস্টেমের ডিফল্ট টেমপ্লেট হিসেবে সংরক্ষণ করুন
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="bg-primary hover:bg-primary-dark text-white px-5 py-2 rounded-xl text-sm font-bold shadow-xs cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  টেমপ্লেট সংরক্ষণ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Re-issue Certificate */}
      {reissueModalCert && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200">
            <h3 className="font-bold text-gray-900 text-lg mb-2">
              সনদপত্র পুনঃইস্যু
            </h3>
            <p className="text-xs text-gray-600 mb-4">
              সনদ নম্বর:{" "}
              <strong className="font-mono">
                {reissueModalCert.certificateNumber}
              </strong>{" "}
              ({reissueModalCert.traineeName})
            </p>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  গ্রেড / ফলাফল:
                </label>
                <input
                  type="text"
                  value={reissueGrade}
                  onChange={(e) => setReissueGrade(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  পুনঃইস্যুর কারণ:
                </label>
                <textarea
                  rows={2}
                  value={reissueReason}
                  onChange={(e) => setReissueReason(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl p-2 text-sm focus:outline-none"
                />
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900">
                পুনঃইস্যু করলে সনদের সংস্করণ বৃদ্ধি পাবে (v
                {reissueModalCert.version + 1}) এবং ইস্যু তারিখ আজকের তারিখে আপডেট
                হয়ে নতুন পিডিএফ তৈরি হবে।
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 mt-4 border-t">
              <button
                onClick={() => setReissueModalCert(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100"
              >
                বাতিল
              </button>
              <button
                onClick={handleReissue}
                className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2 rounded-xl text-sm font-bold shadow-xs cursor-pointer"
              >
                পুনঃইস্যু নিশ্চিত করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Revoke Certificate */}
      {revokeModalCert && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200">
            <h3 className="font-bold text-rose-900 text-lg mb-2">
              সনদপত্র বাতিলকরণ (Revoke)
            </h3>
            <p className="text-xs text-gray-600 mb-4">
              সনদ নম্বর:{" "}
              <strong className="font-mono">
                {revokeModalCert.certificateNumber}
              </strong>{" "}
              ({revokeModalCert.traineeName})
            </p>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  বাতিলের কারণ (বাধ্যতামূলক):
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="যেমন: অনিয়ম বা ভুয়া উপস্থিতির কারণে সনদ বাতিল করা হলো"
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  className="w-full border border-rose-300 rounded-xl p-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-200"
                />
              </div>

              <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 text-xs text-rose-900">
                সতর্কতা: বাতিল করলে পাবলিক ভেরিফিকেশন পেজে সনদটি &quot;বাতিলকৃত
                (REVOKED)&quot; হিসেবে প্রদর্শিত হবে এবং পিডিএফে ওয়াটারমার্ক যুক্ত
                হবে।
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 mt-4 border-t">
              <button
                onClick={() => setRevokeModalCert(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100"
              >
                বাতিল
              </button>
              <button
                onClick={handleRevoke}
                className="bg-rose-600 hover:bg-rose-700 text-white px-5 py-2 rounded-xl text-sm font-bold shadow-xs cursor-pointer"
              >
                সনদ বাতিল নিশ্চিত করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
