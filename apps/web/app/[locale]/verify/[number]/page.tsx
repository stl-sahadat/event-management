"use client";

// Module: Public Certificate Verification Page
// Purpose: Allows anyone scanning a certificate QR code to verify validity and view minimal public data
// Key Features: Participant name, event title, issue date, validity status (VALID/REVOKED), privacy protection

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

interface VerificationResult {
  found: boolean;
  certificateNumber: string;
  traineeName: string;
  eventTitle: string;
  issueDate: string;
  status: "VALID" | "REVOKED";
  statusBn: string;
  isValid: boolean;
  revocationReason?: string | null;
  revokedAt?: string | null;
  grade?: string;
  version?: number;
  downloadUrl?: string;
  downloadToken?: string;
}

export default function CertificateVerificationPage() {
  const params = useParams();
  const rawNumber = params?.number as string;
  const certificateNumber = rawNumber
    ? decodeURIComponent(rawNumber).trim()
    : "";

  const [loading, setLoading] = useState(() => Boolean(certificateNumber));
  const [data, setData] = useState<VerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!certificateNumber) return;

    fetch(`/api/certificates/verify/${encodeURIComponent(certificateNumber)}`)
      .then(async (res) => {
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || "সনদপত্রটি খুঁজে পাওয়া যায়নি");
        }
        return res.json();
      })
      .then((resData) => {
        setData(resData);
      })
      .catch((err) => {
        setError(err.message || "সনদপত্রটি বৈধ নয় বা খুঁজে পাওয়া যায়নি");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [certificateNumber]);

  return (
    <div className="min-h-screen bg-off-white py-8 px-4 sm:px-6 flex flex-col items-center justify-center font-sans">
      <div className="max-w-xl w-full bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 overflow-hidden">
        {/* Header Ribbon */}
        <div className="bg-primary text-white p-6 sm:p-8 text-center relative">
          <div className="w-16 h-16 rounded-full bg-white/10 border border-white/20 text-white flex items-center justify-center text-3xl font-bold mx-auto mb-3 shadow-inner">
            আ
          </div>
          <span className="text-xs uppercase tracking-widest text-emerald-100 font-bold block mb-1">
            আস্-সুন্নাহ ফাউন্ডেশন • ভেরিফিকেশন পোর্টাল
          </span>
          <h1 className="text-xl sm:text-2xl font-bold">
            ডিজিটাল সনদ সত্যতা যাচাই
          </h1>
          <p className="text-xs text-emerald-100 mt-1">
            Official Credential Verification Service
          </p>
        </div>

        {/* Content Section */}
        <div className="p-6 sm:p-8">
          {loading && (
            <div className="py-12 text-center text-foreground-muted space-y-3">
              <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
              <p className="text-sm">সনদের তথ্য যাচাই করা হচ্ছে...</p>
            </div>
          )}

          {error && !loading && (
            <div className="text-center py-8 space-y-4">
              <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center text-3xl mx-auto border border-red-200">
                ✕
              </div>
              <h2 className="text-xl font-bold text-foreground">
                সনদটি খুঁজে পাওয়া যায়নি
              </h2>
              <p className="text-sm text-foreground-muted max-w-sm mx-auto">
                {error}
              </p>
              <div className="text-xs text-foreground-muted font-mono bg-surface-subtle p-2 rounded-lg inline-block border border-border">
                সন্ধানকৃত নম্বর: {certificateNumber}
              </div>
            </div>
          )}

          {data && !loading && (
            <div className="space-y-6">
              {/* Validity Banner */}
              <div
                className={`p-4 rounded-2xl border flex items-center gap-4 ${
                  data.isValid
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl font-bold shrink-0 ${
                    data.isValid
                      ? "bg-emerald-600 text-white"
                      : "bg-rose-600 text-white"
                  }`}
                >
                  {data.isValid ? "✓" : "✕"}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base sm:text-lg">
                      {data.isValid
                        ? "বৈধ ও অনুমোদিত সনদ"
                        : "সনদপত্রটি বাতিলকৃত (REVOKED)"}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        data.isValid
                          ? "bg-emerald-200 text-emerald-950"
                          : "bg-rose-200 text-rose-950"
                      }`}
                    >
                      {data.statusBn} / {data.status}
                    </span>
                  </div>
                  <p className="text-xs mt-0.5 opacity-90">
                    {data.isValid
                      ? "এই সনদপত্রটি আস্-সুন্নাহ ফাউন্ডেশনের ডাটাবেজে সম্পূর্ণ সঠিক ও বৈধ হিসেবে সংরক্ষিত।"
                      : "প্রশাসনিক সিদ্ধান্তের কারণে এই সনদপত্রের কার্যকারিতা বাতিল করা হয়েছে।"}
                  </p>
                </div>
              </div>

              {/* Revocation Warning Box */}
              {!data.isValid && data.revocationReason && (
                <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-1">
                  <p>
                    <strong>বাতিলের কারণ:</strong> {data.revocationReason}
                  </p>
                  {data.revokedAt && (
                    <p className="text-[11px] text-rose-700">
                      <strong>বাতিলের তারিখ:</strong>{" "}
                      {new Date(data.revokedAt).toLocaleDateString("bn-BD")}
                    </p>
                  )}
                </div>
              )}

              {/* Verification Details Table */}
              <div className="bg-[#F7F9F8] p-5 rounded-2xl border border-slate-200/60 space-y-3.5 text-sm">
                <div className="flex justify-between items-start border-b border-border/70 pb-2.5">
                  <span className="text-foreground-muted text-xs">
                    সনদ নম্বর:
                  </span>
                  <span className="font-mono font-bold text-primary text-sm sm:text-base">
                    {data.certificateNumber}
                  </span>
                </div>

                <div className="flex justify-between items-start border-b border-border/70 pb-2.5">
                  <span className="text-foreground-muted text-xs">
                    অংশগ্রহণকারীর নাম:
                  </span>
                  <span className="font-bold text-foreground text-right text-base sm:text-lg">
                    {data.traineeName}
                  </span>
                </div>

                <div className="flex justify-between items-start border-b border-border/70 pb-2.5">
                  <span className="text-foreground-muted text-xs">
                    কোর্স / প্রশিক্ষণ:
                  </span>
                  <span className="font-bold text-foreground text-right max-w-[65%] leading-snug">
                    {data.eventTitle}
                  </span>
                </div>

                <div className="flex justify-between items-center border-b border-border/70 pb-2.5">
                  <span className="text-foreground-muted text-xs">
                    ফলাফল / গ্রেড:
                  </span>
                  <span className="font-semibold text-emerald-800 bg-emerald-100/60 px-2 py-0.5 rounded text-xs">
                    {data.grade || "উত্তীর্ণ (A+)"}
                  </span>
                </div>

                <div className="flex justify-between items-center border-b border-border/70 pb-2.5">
                  <span className="text-foreground-muted text-xs">
                    ইস্যু তারিখ:
                  </span>
                  <span className="font-medium text-foreground">
                    {data.issueDate}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-foreground-muted text-xs">
                    সনদ সংস্করণ:
                  </span>
                  <span className="text-foreground-muted font-mono text-xs">
                    v{data.version || 1}
                  </span>
                </div>
              </div>

              {/* Download PDF Action */}
              <div className="space-y-3">
                <a
                  href={
                    data.downloadUrl ||
                    `/api/certificates/number/${encodeURIComponent(data.certificateNumber)}/pdf${
                      data.downloadToken
                        ? `?token=${encodeURIComponent(data.downloadToken)}`
                        : ""
                    }`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-primary hover:bg-primary-dark text-white py-3.5 px-4 rounded-xl font-bold text-sm min-h-[48px] flex items-center justify-center gap-2 transition-colors shadow-sm focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <span>অফিসিয়াল পিডিএফ সনদপত্র ডাউনলোড করুন</span>
                </a>
              </div>

              {/* Privacy Protection Notice */}
              <div className="p-3 bg-surface-subtle rounded-xl border border-border text-center text-xs text-foreground-muted leading-relaxed">
                <strong>গোপনীয়তা রক্ষা:</strong> ব্যক্তিগত তথ্যের নিরাপত্তার স্বার্থে
                কেবল সনদ যাচাইয়ের জন্য প্রয়োজনীয় ন্যূনতম তথ্য জনসম্মুখে উন্মুক্ত করা
                হয়েছে। অংশগ্রহণকারীর ফোন নম্বর বা অন্যান্য সংবেদনশীল তথ্য গোপন রাখা
                হয়।
              </div>
            </div>
          )}

          {/* Footer Back Link */}
          <div className="mt-8 pt-4 border-t border-border text-center">
            <Link
              href="/"
              className="text-xs text-primary hover:underline font-semibold focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none rounded px-2 py-1"
            >
              ← আস্-সুন্নাহ ফাউন্ডেশন মূল পাতায় ফিরে যান
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
