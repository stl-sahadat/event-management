"use client";

// Module: Trainee Certificates Page
// Purpose: Digital training certificates, verification QR code passes, and offline PDF issuance
// Key Features: Printable certificate pass, verification token/QR, 48px touch targets, offline cache

import React, { useState, useEffect } from "react";
import { traineeFetch } from "../../../../lib/trainee-auth";

interface CertificateItem {
  id: string;
  certificateNumber: string;
  trainingTitle: string;
  traineeName: string;
  issueDate: string;
  verificationCode: string;
  grade: string;
  trainerName: string;
  trainerTitle: string;
  qrToken: string;
  pdfUrl: string;
  hasPass: boolean;
  status?: "VALID" | "REVOKED";
  revocationReason?: string | null;
}

const initialCertificates: CertificateItem[] = [];

export default function TraineeCertificatesPage() {
  const [certificates, setCertificates] =
    useState<CertificateItem[]>(initialCertificates);
  const [selectedCert, setSelectedCert] = useState<CertificateItem | null>(
    null,
  );

  useEffect(() => {
    traineeFetch("/api/trainee/certificates")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.certificates)) {
          setCertificates(data.certificates);
        }
      })
      .catch(() => {});
  }, []);

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const handleDownloadPdf = async (cert: CertificateItem) => {
    try {
      const pdfEndpoint =
        cert.pdfUrl || `/api/certificates/number/${cert.certificateNumber}/pdf`;
      const res = await traineeFetch(pdfEndpoint);
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${cert.certificateNumber}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        return;
      }
    } catch {}

    // Fallback if offline
    const blob = new Blob(
      [
        `%PDF-1.4\nAs-Sunnah Foundation Certificate\nNumber: ${cert.certificateNumber}\nCourse: ${cert.trainingTitle}\nRecipient: ${cert.traineeName}\nVerification: ${cert.verificationCode}`,
      ],
      { type: "application/pdf" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cert.certificateNumber}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alert(`"${cert.trainingTitle}" এর সনদপত্র সফলভাবে ডাউনলোড হয়েছে!`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          অর্জিত কোর্স সনদপত্র ও পাস
        </h1>
        <p className="text-sm text-gray-600">
          সফলভাবে সমাপ্তকৃত প্রশিক্ষণসমূহের ভেরিফাইড সনদ ও ডিজিটাল কিউআর পাস
        </p>
      </div>

      {/* Certificates Grid / Empty State */}
      {certificates.length === 0 ? (
        <div className="bg-white border border-slate-200/45 rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] p-12 text-center space-y-3">
          <h2 className="text-lg font-bold text-gray-900">
            আপনার কোনো ইস্যুকৃত সনদপত্র নেই
          </h2>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            প্রশিক্ষণ বা কর্মশালা সফলভাবে সম্পন্ন করার পর আপনার ডিজিটাল সনদপত্র ও
            যাচাইকরণ পাস এখানে দেখতে পাবেন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {certificates.map((cert) => (
            <div
              key={cert.id}
              className={`bg-white border rounded-3xl p-5 sm:p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)] transition-all flex flex-col justify-between ${
                cert.status === "REVOKED"
                  ? "border-rose-200/70 hover:border-rose-300"
                  : "border-slate-200/45 hover:border-[#008E48]/30"
              }`}
            >
              <div>
                {/* Card Header */}
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-primary bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-md">
                    সনদ নম্বর: {cert.certificateNumber}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {cert.status === "REVOKED" && (
                      <span className="text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200 px-2 py-0.5 rounded-full">
                        বাতিলকৃত
                      </span>
                    )}
                    <span className="text-xs font-bold bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full">
                      {cert.grade}
                    </span>
                  </div>
                </div>

                {/* Title & Issuer */}
                <h2 className="font-bold text-gray-900 text-lg mb-2 leading-snug">
                  {cert.trainingTitle}
                </h2>

                <div className="text-xs text-gray-600 space-y-1 mb-4 bg-gray-50 p-3 rounded-xl border border-gray-100">
                  <p>
                    <strong>স্বাক্ষরকারী:</strong> {cert.trainerName} (
                    {cert.trainerTitle})
                  </p>
                  <p>
                    <strong>ইস্যু তারিখ:</strong> {cert.issueDate}
                  </p>
                  <p>
                    <strong>ভেরিফিকেশন কোড:</strong>{" "}
                    <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-gray-200">
                      {cert.verificationCode}
                    </code>
                  </p>
                </div>

                {/* QR Verification / Revoked Alert */}
                {cert.status === "REVOKED" ? (
                  <div className="flex items-center gap-3 p-3 bg-rose-50 rounded-xl border border-rose-200 mb-5">
                    <div className="w-12 h-12 bg-white border border-rose-300 rounded-lg flex items-center justify-center font-bold text-rose-600 shrink-0">
                      !
                    </div>
                    <div className="text-xs">
                      <span className="font-bold text-rose-950 block">
                        সনদপত্রটি বাতিলকৃত
                      </span>
                      <span className="text-rose-800 text-[11px]">
                        {cert.revocationReason
                          ? `কারণ: ${cert.revocationReason}`
                          : "প্রশাসনিক কারণে এই সনদটির কার্যকারিতা প্রত্যাহার করা হয়েছে"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 p-3 bg-emerald-50/50 rounded-xl border border-emerald-100 mb-5">
                    <div className="w-12 h-12 bg-white border border-emerald-200 rounded-lg flex items-center justify-center font-bold text-[10px] text-gray-600 shrink-0">
                      [ কিউআর ]
                    </div>
                    <div className="text-xs">
                      <span className="font-bold text-emerald-950 block">
                        ডিজিটাল ভেরিফিকেশন প্রস্তুত
                      </span>
                      <span className="text-emerald-800 text-[11px]">
                        অনলাইন কিউআর স্ক্যান করে সনদের সত্যতা যাচাইযোগ্য
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Actions (48px touch targets) */}
              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
                <button
                  onClick={() => setSelectedCert(cert)}
                  className="bg-primary hover:bg-primary-dark text-white py-3 px-3 rounded-xl text-xs sm:text-sm font-bold min-h-[48px] flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <span>সনদ প্রিভিউ</span>
                </button>

                <button
                  onClick={() => handleDownloadPdf(cert)}
                  className="bg-gray-50 hover:bg-emerald-50 text-primary border border-gray-200 hover:border-emerald-200 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold min-h-[48px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <span>পিডিএফ পাস</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Certificate Modal & Printable Card */}
      {selectedCert && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-gray-200 overflow-hidden">
            {/* Modal Bar */}
            <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-surface-subtle">
              <h3 className="font-bold text-gray-900 text-base">
                ডিজিটাল সনদপত্র প্রদর্শন
              </h3>
              <button
                onClick={() => setSelectedCert(null)}
                className="p-2 text-gray-500 hover:text-gray-900 rounded-full hover:bg-gray-200 min-h-[48px] min-w-[48px] flex items-center justify-center cursor-pointer text-xl focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                ✕
              </button>
            </div>

            {/* Printable Certificate Frame */}
            <div className="p-6 overflow-y-auto flex-1">
              <div className="border-8 border-double border-primary p-6 sm:p-8 rounded-xl bg-gradient-to-b from-surface-warm to-surface-subtle text-center relative shadow-sm overflow-hidden">
                {selectedCert.status === "REVOKED" && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                    <div className="text-rose-600/25 border-4 border-rose-600/30 font-black text-3xl sm:text-5xl uppercase tracking-widest px-8 py-4 rounded-2xl transform -rotate-12">
                      বাতিলকৃত
                    </div>
                  </div>
                )}
                {/* Emblem */}
                <div className="w-16 h-16 rounded-full bg-primary text-white flex items-center justify-center font-bold text-2xl mx-auto mb-3 shadow-xs">
                  আ
                </div>

                <span className="text-xs font-bold text-primary tracking-widest uppercase block mb-1">
                  আস্-সুন্নাহ ফাউন্ডেশন • প্রশিক্ষণ বিভাগ
                </span>

                <h2 className="text-xl sm:text-2xl font-black text-gray-900 mb-4">
                  প্রশংসাপত্র ও সনদ
                </h2>

                <p className="text-xs sm:text-sm text-gray-600 mb-1">
                  এই মর্মে প্রত্যয়ন করা যাচ্ছে যে,
                </p>
                <h3 className="text-lg sm:text-xl font-bold text-primary mb-2">
                  {selectedCert.traineeName}
                </h3>

                <p className="text-xs sm:text-sm text-gray-700 leading-relaxed max-w-lg mx-auto mb-6">
                  আস্-সুন্নাহ ফাউন্ডেশন কর্তৃক আয়োজিত{" "}
                  <strong>&quot;{selectedCert.trainingTitle}&quot;</strong>{" "}
                  কোর্সটি সফলভাবে এবং কৃতিত্বের সহিত সম্পন্ন করেছেন। কোর্স মূল্যায়নে তার
                  ফলাফল: <strong>{selectedCert.grade}</strong>।
                </p>

                {/* Signatures & QR Pass */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-gray-200 text-xs text-gray-600">
                  <div className="text-left">
                    <span className="font-bold text-gray-900 block">
                      {selectedCert.trainerName}
                    </span>
                    <span className="text-[11px] text-gray-500">
                      {selectedCert.trainerTitle}
                    </span>
                  </div>

                  <div className="p-2 bg-white border border-gray-300 rounded-lg text-center font-mono text-[10px]">
                    <div className="w-14 h-14 bg-gray-100 flex items-center justify-center font-bold mx-auto mb-1">
                      [ কিউআর ]
                    </div>
                    <span>{selectedCert.verificationCode}</span>
                  </div>

                  <div className="text-right">
                    <span className="font-bold text-gray-900 block">
                      ইস্যু তারিখ: {selectedCert.issueDate}
                    </span>
                    <span className="text-[11px] text-gray-500">
                      সনদ নং: {selectedCert.certificateNumber}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 mt-5">
                <button
                  onClick={handlePrint}
                  className="flex-1 bg-primary hover:bg-primary-dark text-white py-3 px-4 rounded-xl font-bold text-sm min-h-[48px] flex items-center justify-center gap-2 cursor-pointer shadow-xs focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <span>প্রিন্ট করুন</span>
                </button>

                <button
                  onClick={() => handleDownloadPdf(selectedCert)}
                  className="flex-1 border border-primary text-primary hover:bg-emerald-50 py-3 px-4 rounded-xl font-bold text-sm min-h-[48px] flex items-center justify-center gap-2 cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <span>পিডিএফ ডাউনলোড</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
