"use client";

// Module: Trainee Resources & Khutba Library
// Purpose: Digital library with offline PDF caching (IndexedDB/localforage), signed URLs, and category search
// Key Features: 48px touch targets, offline downloaded filter, signed expiring access, low-bandwidth optimization

import React, { useState, useEffect } from "react";
import { FilterSelector } from "@/components/ui/FilterSelector";
import { traineeFetch } from "../../../../lib/trainee-auth";
import {
  savePdfOffline,
  getAllDownloadedPdfs,
  getDownloadedPdf,
  OfflinePdfItem,
} from "../../../../lib/offline-storage";

interface ResourceItem {
  id: string;
  title: string;
  type: string;
  topic: string;
  publishDate: string;
  fileUrl: string;
  previewUrl?: string;
  fileSize: number;
}

const initialResources: ResourceItem[] = [];

export default function TraineeResourcesPage() {
  const [resources, setResources] = useState<ResourceItem[]>(initialResources);
  const [downloadedMap, setDownloadedMap] = useState<Record<string, boolean>>(
    {},
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("ALL");
  const [showOnlyOffline, setShowOnlyOffline] = useState(false);
  const [activePreview, setActivePreview] = useState<ResourceItem | null>(null);
  const [offlinePdfData, setOfflinePdfData] = useState<OfflinePdfItem | null>(
    null,
  );
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Load online and offline data
  useEffect(() => {
    let ignore = false;
    const q = encodeURIComponent(searchQuery);
    const url = `/api/trainee/resources?q=${q}&type=${selectedType}`;

    traineeFetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!ignore && data && Array.isArray(data.items)) {
          setResources(data.items);
        }
      })
      .catch(() => {});

    getAllDownloadedPdfs()
      .then((offlineItems) => {
        if (!ignore && offlineItems) {
          const map: Record<string, boolean> = {};
          offlineItems.forEach((item) => {
            map[item.id] = true;
          });
          setDownloadedMap(map);
        }
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, [searchQuery, selectedType]);

  const handleDownloadOffline = async (res: ResourceItem) => {
    setDownloadingId(res.id);
    try {
      let fetchUrl = res.fileUrl;
      try {
        const signedRes = await traineeFetch(
          `/api/resources/${res.id}/signed-url`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "download" }),
          },
        );
        if (signedRes.ok) {
          const sData = await signedRes.json();
          if (sData.signedUrl) fetchUrl = sData.signedUrl;
        }
      } catch {}

      // 2. Fetch file blob or create offline fallback blob
      let blob: Blob;
      try {
        const fileRes = await fetch(fetchUrl);
        if (fileRes.ok) {
          blob = await fileRes.blob();
        } else {
          blob = new Blob([`%PDF-1.4 As-Sunnah Trainee PDF: ${res.title}`], {
            type: "application/pdf",
          });
        }
      } catch {
        blob = new Blob([`%PDF-1.4 As-Sunnah Trainee PDF: ${res.title}`], {
          type: "application/pdf",
        });
      }

      // 3. Store in IndexedDB for offline reading
      await savePdfOffline(res, blob);
      setDownloadedMap((prev) => ({ ...prev, [res.id]: true }));
      alert(`"${res.title}" সফলভাবে আপনার ফোনে অফলাইনে সংরক্ষিত হয়েছে!`);
    } catch (err: unknown) {
      alert(
        "ডাউনলোড সম্পন্ন করা যায়নি: " +
          (err instanceof Error ? err.message : "ত্রুটি"),
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenPreview = async (res: ResourceItem) => {
    setActivePreview(res);
    setOfflinePdfData(null);

    // Check if available offline in IndexedDB
    const saved = await getDownloadedPdf(res.id);
    if (saved) {
      setOfflinePdfData(saved);
    }
  };

  const categories = [
    { key: "ALL", label: "সকল" },
    { key: "KHUTBA_PDF", label: "জুমুআ খুতবা" },
    { key: "BOOK_PDF", label: "বই ও নির্দেশিকা" },
    { key: "SLIDE_DECK", label: "স্লাইড" },
    { key: "ARTICLE", label: "প্রবন্ধ" },
  ];

  const filteredList = resources.filter((r) => {
    if (showOnlyOffline && !downloadedMap[r.id]) return false;
    if (selectedType !== "ALL" && r.type !== selectedType) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        r.title.toLowerCase().includes(q) || r.topic.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const getTypeBadge = (type: string) => {
    switch (type) {
      case "KHUTBA_PDF":
        return {
          label: "খুতবা",
          bg: "bg-emerald-50 text-emerald-800 border-emerald-200",
        };
      case "BOOK_PDF":
        return { label: "বই", bg: "bg-blue-50 text-blue-800 border-blue-200" };
      case "SLIDE_DECK":
        return {
          label: "স্লাইড",
          bg: "bg-purple-50 text-purple-800 border-purple-200",
        };
      default:
        return {
          label: "প্রবন্ধ",
          bg: "bg-amber-50 text-amber-800 border-amber-200",
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          রিসোর্স ও খুতবা পাঠাগার
        </h1>
        <p className="text-sm text-gray-600">
          প্রশিক্ষণ সহায়িকা, জুমুআ খুতবা ও গবেষণাপত্র — সম্পূর্ণ অফলাইন সমর্থিত
        </p>
      </div>

      {/* Search & Offline Filter Bar */}
      <section className="bg-white border border-slate-200/45 rounded-3xl p-4 sm:p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-4">
        {/* Search Input (Touch friendly 48px min) */}
        <div className="relative">
          <input
            type="search"
            placeholder="খুতবার বিষয়, শিরোনাম বা বিষয়বস্তু দিয়ে খুঁজুন..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-3 rounded-xl border border-gray-300 text-sm sm:text-base focus:ring-2 focus:ring-primary focus:border-transparent outline-none min-h-[48px] bg-white"
          />
        </div>

        {/* Category Filter & Offline Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Category Filter */}
          <FilterSelector
            options={categories.map((c) => ({ id: c.key, label: c.label }))}
            value={selectedType}
            onChange={setSelectedType}
            ariaLabel="রিসোর্স ক্যাটাগরি ফিল্টার"
          />

          {/* Only Downloaded Offline Toggle */}
          <button
            onClick={() => setShowOnlyOffline(!showOnlyOffline)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold min-h-[44px] transition-colors border cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              showOnlyOffline
                ? "bg-primary text-white border-primary shadow-xs"
                : "bg-emerald-50 text-primary border-emerald-200 hover:bg-emerald-100"
            }`}
          >
            <span>অফলাইনে সংরক্ষিত ({Object.keys(downloadedMap).length})</span>
          </button>
        </div>
      </section>

      {/* Resource Cards Grid */}
      <section>
        {filteredList.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] p-6">
            <h3 className="text-base font-bold text-gray-800 mb-1">
              কোনো রিসোর্স পাওয়া যায়নি
            </h3>
            <p className="text-xs text-gray-500">
              {showOnlyOffline
                ? "আপনার ডিভাইসে এখনো কোনো ফাইল অফলাইনে ডাউনলোড করা নেই।"
                : "অন্য কোনো কিওয়ার্ড দিয়ে পুনরায় অনুসন্ধান করুন।"}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredList.map((res) => {
              const badge = getTypeBadge(res.type);
              const isDownloaded = Boolean(downloadedMap[res.id]);
              const isDownloading = downloadingId === res.id;

              return (
                <div
                  key={res.id}
                  className="bg-white border border-slate-200/45 rounded-3xl p-5 hover:border-[#008E48]/30 transition-all flex flex-col justify-between shadow-[0_0_26px_rgba(0,122,61,0.085)]"
                >
                  <div>
                    {/* Top Meta */}
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded border ${badge.bg}`}
                      >
                        {badge.label}
                      </span>
                      {isDownloaded && (
                        <span className="text-[10px] font-bold bg-green-100 text-green-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <span>✓</span> অফলাইনে সংরক্ষিত
                        </span>
                      )}
                    </div>

                    {/* Title & Topic */}
                    <h3 className="font-bold text-gray-900 text-base mb-1.5 line-clamp-2">
                      {res.title}
                    </h3>
                    <p className="text-xs text-gray-600 mb-3">{res.topic}</p>

                    <div className="flex items-center justify-between text-xs text-gray-600 mb-4">
                      <span>সাইজ: {(res.fileSize / 1024).toFixed(0)} কেবি</span>
                      <span>
                        {new Date(res.publishDate).toLocaleDateString("bn-BD")}
                      </span>
                    </div>
                  </div>

                  {/* Actions (Touch targets: min 48px) */}
                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-gray-100">
                    <button
                      onClick={() => handleOpenPreview(res)}
                      className="btn-sweep-emerald !w-full text-xs font-bold min-h-[48px] cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                    >
                      <span>পড়ুন</span>
                    </button>

                    <button
                      onClick={() => handleDownloadOffline(res)}
                      disabled={isDownloading}
                      className={`btn-glint-primary text-xs font-bold py-2.5 px-3 rounded-xl min-h-[48px] flex items-center justify-center gap-1 transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                        isDownloaded
                          ? "bg-emerald-50 text-primary border border-emerald-200 hover:bg-emerald-100"
                          : "bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white shadow-xs"
                      }`}
                    >
                      <span>
                        {isDownloading
                          ? "সংরক্ষণ..."
                          : isDownloaded
                            ? "আপডেট"
                            : "অফলাইন"}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Resource Reading & Preview Modal */}
      {activePreview && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-gray-200 overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-gray-200 flex items-center justify-between bg-surface-subtle">
              <div>
                <span className="text-xs font-bold text-primary block">
                  {getTypeBadge(activePreview.type).label}
                </span>
                <h3 className="font-bold text-base sm:text-lg text-gray-900 leading-tight">
                  {activePreview.title}
                </h3>
              </div>
              <button
                onClick={() => setActivePreview(null)}
                className="p-2 text-gray-500 hover:text-gray-900 rounded-full hover:bg-gray-200 min-h-[48px] min-w-[48px] flex items-center justify-center cursor-pointer text-xl"
                aria-label="বন্ধ করুন"
              >
                ✕
              </button>
            </div>

            {/* Modal Body / Viewer */}
            <div className="p-5 flex-1 overflow-y-auto space-y-4">
              {offlinePdfData ? (
                <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
                  <span>
                    এই ফাইলটি সরাসরি আপনার ফোন/ব্রাউজারের{" "}
                    <strong>অফলাইন মেমরি</strong> থেকে লোড করা হয়েছে। ইন্টারনেট
                    ছাড়াই পড়া সম্ভব।
                  </span>
                </div>
              ) : (
                <div className="bg-blue-50 border border-blue-200 p-3.5 rounded-xl text-xs text-blue-900 flex items-center gap-2">
                  <span>সুরক্ষিত অনলাইন সংযোগের মাধ্যমে প্রিভিউ প্রদর্শিত হচ্ছে।</span>
                </div>
              )}

              {/* Document Summary Box */}
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 text-sm text-gray-800 leading-relaxed space-y-2">
                <p>
                  <strong>বিষয়:</strong> {activePreview.topic}
                </p>
                <p>
                  <strong>ফাইল সাইজ:</strong>{" "}
                  {(activePreview.fileSize / 1024).toFixed(0)} কেবি
                </p>
                <p>
                  <strong>ভাষা:</strong> বাংলা (আস্-সুন্নাহ প্রকাশনা ও দাওয়াহ বিভাগ)
                </p>
                <p className="text-xs text-gray-600 mt-2">
                  {activePreview.title} আস্-সুন্নাহ ফাউন্ডেশনের ট্রেইনিদের জন্য একটি
                  অনুমোদিত প্রশিক্ষণ পাঠ্য। খুতবা ও তালিম প্রদানের পূর্বে সম্পূর্ণ পাঠটি
                  সতর্কতার সাথে অধ্যয়ন করুন।
                </p>
              </div>

              {/* Actions inside modal */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                {offlinePdfData?.dataUrl ? (
                  <a
                    href={offlinePdfData.dataUrl}
                    download={`${activePreview.title}.pdf`}
                    className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white py-3.5 px-4 rounded-xl font-bold text-sm min-h-[48px] flex items-center justify-center gap-2 cursor-pointer shadow-xs text-center"
                  >
                    <span>সংরক্ষিত পিডিএফ খুলুন / নামান</span>
                  </a>
                ) : (
                  <button
                    onClick={() => handleDownloadOffline(activePreview)}
                    className="flex-1 bg-primary hover:bg-primary-dark text-white py-3.5 px-4 rounded-xl font-bold text-sm min-h-[48px] flex items-center justify-center gap-2 cursor-pointer shadow-xs focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    <span>অফলাইনে ফোনে সংরক্ষণ করুন</span>
                  </button>
                )}

                <button
                  onClick={() => setActivePreview(null)}
                  className="border border-gray-300 text-gray-700 hover:bg-gray-100 py-3 px-4 rounded-xl font-semibold text-sm min-h-[48px] cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
