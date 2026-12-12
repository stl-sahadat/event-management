// Module: Report & Photo Upload Magic Action Page
// Purpose: Mobile-friendly form allowing Imams to submit event photos and field reports via Smart Magic Link
// Key Features: Image preview, report summary input, scoped validation, single-use enforcement

"use client";

import React, { useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useMagicToken } from "../../../../lib/magic-token";

function ReportUploadContent() {
  const router = useRouter();
  const token = useMagicToken();

  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [reportSummary, setReportSummary] = useState<string>("");
  const [attendeeCount, setAttendeeCount] = useState<string>("");
  const [activityDate, setActivityDate] = useState<string>(
    new Date().toISOString().split("T")[0],
  );

  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError("লিংকের টোকেন পাওয়া যায়নি।");
      return;
    }

    if (!reportSummary.trim()) {
      setError("অনুগ্রহ করে প্রতিবেদনের বিবরণ লিখুন।");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/magic-link/consume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          expectedScope: "REPORT_UPLOAD",
          actionData: {
            photoUrl: photoUrl.trim() || undefined,
            reportSummary: reportSummary.trim(),
            attendeeCount: attendeeCount
              ? parseInt(attendeeCount, 10)
              : undefined,
            activityDate,
            submittedAt: new Date().toISOString(),
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.message?.includes("expired")) {
          router.push(`/bn/magic/status?status=expired&token=${token}`);
          return;
        }
        if (data.message?.includes("already been used")) {
          router.push(`/bn/magic/status?status=used&token=${token}`);
          return;
        }
        throw new Error(data.message || "প্রতিবেদন জমা দিতে সমস্যা হয়েছে।");
      }

      setSubmitted(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 p-6 md:p-8 max-w-lg w-full text-left">
        {submitted ? (
          <div className="text-center">
            <div className="w-16 h-16 bg-primary/10 border border-primary/20 rounded-full flex items-center justify-center mx-auto mb-4 text-primary">
              <svg
                className="w-8 h-8"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-primary mb-2">
              প্রতিবেদন জমা হয়েছে!
            </h1>
            <p className="text-foreground-muted text-base mb-6 leading-relaxed">
              আপনার পাঠানো ছবি ও তথ্য সফলভাবে সংরক্ষিত হয়েছে। জাজাকুমুল্লাহু খাইরান।
            </p>
          </div>
        ) : (
          <div>
            <div className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 mb-3">
              ইভেন্ট প্রতিবেদন ও ছবি
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-foreground mb-2">
              প্রতিবেদন দাখিল ফরম
            </h1>
            <p className="text-foreground-muted text-sm mb-6 leading-relaxed">
              আপনার এলাকার ইভেন্ট বা কার্যসম্পাদনের তথ্য ও ছবি নিচে সংযুক্ত করুন।
            </p>

            {error && (
              <div className="p-3.5 mb-4 bg-rose-50 text-rose-800 border border-rose-200 rounded-xl text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="activityDate"
                  className="block text-sm font-semibold text-foreground-muted mb-1.5"
                >
                  তারিখ
                </label>
                <input
                  id="activityDate"
                  type="date"
                  value={activityDate}
                  onChange={(e) => setActivityDate(e.target.value)}
                  className="w-full border border-border rounded-xl p-3 text-sm min-h-[48px] focus:ring-2 focus:ring-primary focus:border-primary focus:outline-none bg-white"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="attendeeCount"
                  className="block text-sm font-semibold text-foreground-muted mb-1.5"
                >
                  অংশগ্রহণকারী / মুসল্লি সংখ্যা
                </label>
                <input
                  id="attendeeCount"
                  type="number"
                  value={attendeeCount}
                  onChange={(e) => setAttendeeCount(e.target.value)}
                  placeholder="যেমন: ২৫০"
                  className="w-full border border-border rounded-xl p-3 text-sm min-h-[48px] focus:ring-2 focus:ring-primary focus:border-primary focus:outline-none bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="photoUrl"
                  className="block text-sm font-semibold text-foreground-muted mb-1.5"
                >
                  ছবির লিংক / URL (ঐচ্ছিক)
                </label>
                <input
                  id="photoUrl"
                  type="url"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="https://example.com/photo.jpg"
                  className="w-full border border-border rounded-xl p-3 text-sm min-h-[48px] focus:ring-2 focus:ring-primary focus:border-primary focus:outline-none bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="reportSummary"
                  className="block text-sm font-semibold text-foreground-muted mb-1.5"
                >
                  প্রতিবেদনের বিবরণ / সারসংক্ষেপ *
                </label>
                <textarea
                  id="reportSummary"
                  rows={4}
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  placeholder="ইভেন্টের বিস্তারিত কার্যক্রম, উল্লেখযোগ্য আলোচনা বা মন্তব্য লিখুন..."
                  className="w-full border border-border rounded-xl p-3 text-sm focus:ring-2 focus:ring-primary focus:border-primary focus:outline-none bg-white"
                  required
                ></textarea>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary hover:bg-primary-dark disabled:bg-gray-400 text-white font-bold py-3.5 px-5 rounded-xl min-h-[48px] transition-colors shadow-xs cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-4 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                {loading ? (
                  <span>জমা দেওয়া হচ্ছে...</span>
                ) : (
                  <span>প্রতিবেদন জমা দিন</span>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ReportUploadPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-gray-500">
          লোড হচ্ছে...
        </div>
      }
    >
      <ReportUploadContent />
    </Suspense>
  );
}
