"use client";

// Module: Admin Resource Creation & Chunked Uploader
// Purpose: Create resource with chunked file uploads, audience targeting constraints, and instant virus scanning
// Key Features: Slice-based chunked streaming, progress percentage tracking, checksum display, audience configuration

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getCsrfToken } from "@/lib/csrf";

export default function NewResourcePage() {
  const router = useRouter();

  // Form states
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [type, setType] = useState("KHUTBA_PDF");
  const [language, setLanguage] = useState("bn");

  // Audience targeting states
  const [targetCategories, setTargetCategories] = useState<string[]>([
    "USER",
    "PARTNER",
    "STAFF",
  ]);
  const [targetDistricts, setTargetDistricts] = useState("");
  const [targetEvents, setTargetEvents] = useState("");

  // Upload states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadStatusText, setUploadStatusText] = useState<string>("");
  const [uploadedFileData, setUploadedFileData] = useState<{
    fileUrl: string;
    checksum: string;
    fileSize: number;
    mimeType: string;
  } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const toggleCategory = (cat: string) => {
    setTargetCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setUploadedFileData(null);
      setUploadProgress(0);
      setUploadStatusText("");
    }
  };

  const handleChunkedUpload = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    setUploadProgress(0);
    setUploadStatusText("আপলোড সেশন প্রস্তুত হচ্ছে...");
    setErrorMsg("");

    const CHUNK_SIZE = 512 * 1024; // 512KB chunk size
    const totalChunks = Math.ceil(selectedFile.size / CHUNK_SIZE);

    try {
      const csrf = getCsrfToken();
      const mutationHeaders = {
        "Content-Type": "application/json",
        ...(csrf ? { "x-csrf-token": csrf } : {}),
      };

      // 1. Initiate upload
      const initRes = await fetch("/api/resources/upload/initiate", {
        method: "POST",
        credentials: "include",
        headers: mutationHeaders,
        body: JSON.stringify({
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          totalChunks,
          mimeType: selectedFile.type || "application/pdf",
        }),
      });

      if (!initRes.ok) throw new Error("আপলোড সেশন তৈরি করতে ব্যর্থ হয়েছে");
      const { uploadId } = await initRes.json();

      // 2. Upload chunks sequentially
      for (let index = 0; index < totalChunks; index++) {
        const start = index * CHUNK_SIZE;
        const end = Math.min(selectedFile.size, start + CHUNK_SIZE);
        const chunkBlob = selectedFile.slice(start, end);

        // Convert blob to base64 using browser-native FileReader
        const base64Chunk = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const resultStr = (reader.result as string) || "";
            const commaIndex = resultStr.indexOf(",");
            resolve(
              commaIndex >= 0 ? resultStr.substring(commaIndex + 1) : resultStr,
            );
          };
          reader.onerror = () => reject(new Error("চাঙ্ক রূপান্তর ব্যর্থ হয়েছে"));
          reader.readAsDataURL(chunkBlob);
        });

        setUploadStatusText(
          `চাঙ্ক আপলোড হচ্ছে: ${index + 1} / ${totalChunks}...`,
        );

        const chunkRes = await fetch("/api/resources/upload/chunk", {
          method: "POST",
          credentials: "include",
          headers: mutationHeaders,
          body: JSON.stringify({
            uploadId,
            chunkIndex: index,
            chunkData: base64Chunk,
          }),
        });

        if (!chunkRes.ok) throw new Error(`চাঙ্ক ${index} আপলোডে ব্যর্থ হয়েছে`);

        const progressPercent = Math.round(((index + 1) / totalChunks) * 100);
        setUploadProgress(progressPercent);
      }

      // 3. Complete and assemble upload
      setUploadStatusText("ফাইল একত্রিত ও ইন্টিগ্রিটি চেক সম্পন্ন হচ্ছে...");
      const completeRes = await fetch("/api/resources/upload/complete", {
        method: "POST",
        credentials: "include",
        headers: mutationHeaders,
        body: JSON.stringify({
          uploadId,
          fileName: selectedFile.name,
        }),
      });

      if (!completeRes.ok) throw new Error("ফাইল একত্রীকরণ ব্যর্থ হয়েছে");
      const completeData = await completeRes.json();

      setUploadedFileData(completeData);
      setUploadStatusText("সফলভাবে আপলোড ও হ্যাশ তৈরি সম্পন্ন!");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "আপলোড ব্যর্থ হয়েছে");
      setUploadStatusText("ত্রুটি দেখা দিয়েছে");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !topic) {
      setErrorMsg("শিরোনাম এবং বিষয় অবশ্যই পূরণ করতে হবে");
      return;
    }

    if (!uploadedFileData) {
      setErrorMsg("অনুগ্রহ করে প্রথমে ফাইলটি আপলোড সম্পন্ন করুন");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const csrf = getCsrfToken();
      const audienceCriteria = {
        categories: targetCategories.length > 0 ? targetCategories : undefined,
        districtIds: targetDistricts
          ? targetDistricts
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
        eventIds: targetEvents
          ? targetEvents
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      };

      const res = await fetch("/api/resources", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify({
          title,
          topic,
          type,
          language,
          fileUrl: uploadedFileData.fileUrl,
          checksum: uploadedFileData.checksum,
          fileSize: uploadedFileData.fileSize,
          mimeType: uploadedFileData.mimeType,
          audienceCriteria,
          isPublished: true,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || "রিসোর্স সংরক্ষণ করতে ব্যর্থ হয়েছে");
      }

      router.push("/admin/resources");
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "রিসোর্স সংরক্ষণ ব্যর্থ হয়েছে",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex justify-between items-center bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-[#0F2920]">
            নতুন রিসোর্স যোগ করুন
          </h1>
          <p className="text-xs text-[#3F564C]">
            চাঙ্কড আপলোড, অডিয়েন্স টার্গেটিং ও স্বয়ংক্রিয় ভাইরাস স্ক্যান।
          </p>
        </div>
        <Link
          href="/admin/resources"
          className="text-xs text-[#0F2920] bg-[#FAF7F1] hover:bg-[#EBF5EF] border border-[#0F2920]/15 px-3 py-1.5 rounded-lg font-medium"
        >
          ফিরে যান
        </Link>
      </div>

      {errorMsg && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl text-xs">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Details */}
        <div className="bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-[#0F2920] border-b border-[#0F2920]/10 pb-2">
            ১. মূল বিবরণী (Basic Information)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[#0F2920] font-medium mb-1">
                রিসোর্স শিরোনাম *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="যেমন: জুমুআ খুতবা: তাকওয়া ও আখিরাত"
                className="w-full border border-[#0F2920]/20 text-[#0F2920] rounded-lg p-2 focus:ring-2 focus:ring-[#007A3D] outline-none"
              />
            </div>
            <div>
              <label className="block text-[#0F2920] font-medium mb-1">
                রিসোর্স বিষয় (Topic) *
              </label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="যেমন: তাকওয়া, যাকাত, হালাল উপার্জন"
                className="w-full border border-[#0F2920]/20 text-[#0F2920] rounded-lg p-2 focus:ring-2 focus:ring-[#007A3D] outline-none"
              />
            </div>
            <div>
              <label className="block text-[#0F2920] font-medium mb-1">
                রিসোর্সের ধরণ
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full border border-[#0F2920]/20 text-[#0F2920] rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-[#007A3D]"
              >
                <option value="KHUTBA_PDF">খুতবা পিডিএফ (KHUTBA_PDF)</option>
                <option value="BOOK_PDF">বই / ম্যানুয়াল (BOOK_PDF)</option>
                <option value="ARTICLE">প্রবন্ধ / লিফলেট (ARTICLE)</option>
                <option value="VIDEO">ভিডিও টিউটোরিয়াল (VIDEO)</option>
                <option value="SLIDE_DECK">স্লাইড ডেক (SLIDE_DECK)</option>
              </select>
            </div>
            <div>
              <label className="block text-[#0F2920] font-medium mb-1">
                ভাষা
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full border border-[#0F2920]/20 text-[#0F2920] rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-[#007A3D]"
              >
                <option value="bn">বাংলা (Bengali)</option>
                <option value="ar">আরবি (Arabic)</option>
                <option value="en">ইংরেজি (English)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Chunked File Upload */}
        <div className="bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-[#0F2920] border-b border-[#0F2920]/10 pb-2">
            ২. ফাইল আপলোড (Chunked Resumable Upload)
          </h3>
          <div className="space-y-3 text-xs">
            <input
              type="file"
              onChange={handleFileChange}
              className="block w-full text-xs text-[#3F564C] file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#EBF5EF] file:text-[#005C2E] hover:file:bg-[#007A3D]/15 cursor-pointer"
            />

            {selectedFile && !uploadedFileData && (
              <button
                type="button"
                onClick={handleChunkedUpload}
                disabled={isUploading}
                className="px-4 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg font-medium transition disabled:opacity-50 cursor-pointer"
              >
                {isUploading ? "আপলোড হচ্ছে..." : "চাঙ্কড আপলোড শুরু করুন"}
              </button>
            )}

            {isUploading && (
              <div className="space-y-1">
                <div className="w-full bg-[#FAF7F1] border border-[#0F2920]/12 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-[#007A3D] h-2.5 transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  ></div>
                </div>
                <div className="flex justify-between text-[11px] text-[#3F564C]">
                  <span>{uploadStatusText}</span>
                  <span className="">{uploadProgress}%</span>
                </div>
              </div>
            )}

            {uploadedFileData && (
              <div className="p-3 bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] rounded-lg space-y-1 text-[11px]">
                <p className="font-semibold">
                  ফাইল সফলভাবে আপলোড ও ভেরিফাই হয়েছে
                </p>
                <p className="font-mono text-[10px] text-[#264A3D]">
                  SHA-256: {uploadedFileData.checksum}
                </p>
                <p className="text-[#264A3D]">
                  আকার: {(uploadedFileData.fileSize / 1024).toFixed(1)} KB
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Audience Targeting */}
        <div className="bg-white p-5 rounded-xl border border-[#0F2920]/12 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-[#0F2920] border-b border-[#0F2920]/10 pb-2">
            ৩. অডিয়েন্স টার্গেটিং নিয়মাবলী (Audience Targeting)
          </h3>
          <p className="text-xs text-[#3F564C]">
            নির্দিষ্ট ক্যাটাগরি, জেলা বা ইভেন্ট অংশগ্রহণকারীদের জন্য অ্যাক্সেস সীমিত
            করুন। ফাঁকা রাখলে সবাই দেখতে পাবে।
          </p>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[#0F2920] font-medium mb-1.5">
                অনুমোদিত প্রোফাইল ক্যাটাগরি:
              </label>
              <div className="flex gap-4">
                {["USER", "PARTNER", "STAFF"].map((cat) => (
                  <label
                    key={cat}
                    className="flex items-center gap-1.5 cursor-pointer text-[#0F2920]"
                  >
                    <input
                      type="checkbox"
                      checked={targetCategories.includes(cat)}
                      onChange={() => toggleCategory(cat)}
                      className="rounded text-[#007A3D]"
                    />
                    <span>{cat}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[#0F2920] font-medium mb-1">
                  টার্গেট জেলা আইডি (কমা দিয়ে পৃথক করুন):
                </label>
                <input
                  type="text"
                  value={targetDistricts}
                  onChange={(e) => setTargetDistricts(e.target.value)}
                  placeholder="যেমন: dist-dhaka, dist-chittagong"
                  className="w-full border border-[#0F2920]/20 text-[#0F2920] rounded-lg p-2 focus:ring-2 focus:ring-[#007A3D] outline-none"
                />
              </div>
              <div>
                <label className="block text-[#0F2920] font-medium mb-1">
                  টার্গেট ইভেন্ট/ব্যাচ আইডি (কমা দিয়ে পৃথক করুন):
                </label>
                <input
                  type="text"
                  value={targetEvents}
                  onChange={(e) => setTargetEvents(e.target.value)}
                  placeholder="যেমন: event-101, batch-ramadan-2026"
                  className="w-full border border-[#0F2920]/20 text-[#0F2920] rounded-lg p-2 focus:ring-2 focus:ring-[#007A3D] outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="flex justify-end gap-3">
          <Link
            href="/admin/resources"
            className="px-4 py-2 border border-[#0F2920]/15 bg-[#FAF7F1] text-[#0F2920] rounded-lg text-xs hover:bg-[#EBF5EF]"
          >
            বাতিল করুন
          </Link>
          <button
            type="submit"
            disabled={isSubmitting || !uploadedFileData}
            className="px-5 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg text-xs font-semibold shadow-sm transition disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ ও প্রকাশ করুন"}
          </button>
        </div>
      </form>
    </div>
  );
}
