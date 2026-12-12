// Module: Khutba Confirmation Magic Action Page
// Purpose: One-tap Friday Khutba confirmation interface for Imams via Smart Magic Link
// Key Features: Fast single-tap confirmation, optional attendee count, instant verification feedback

"use client";

import React, { useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useMagicToken } from "../../../../lib/magic-token";

function KhutbaConfirmationContent() {
  const router = useRouter();
  const token = useMagicToken();

  const [attendeeCount, setAttendeeCount] = useState<string>("");
  const [topic, setTopic] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!token) {
      setError("লিংকের টোকেন পাওয়া যায়নি।");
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
          expectedScope: "KHUTBA_CONFIRMATION",
          actionData: {
            confirmed: true,
            attendeeCount: attendeeCount
              ? parseInt(attendeeCount, 10)
              : undefined,
            khutbaTopic: topic.trim() || undefined,
            confirmedAt: new Date().toISOString(),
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
        throw new Error(data.message || "খুতবা নিশ্চিতকরণে ত্রুটি হয়েছে।");
      }

      setConfirmed(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 p-6 md:p-8 max-w-lg w-full text-center">
        {confirmed ? (
          <div>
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
              জাজাকুমুল্লাহু খাইরান!
            </h1>
            <p className="text-foreground-muted text-base mb-6 leading-relaxed">
              আপনার জুমার খুতবা প্রদানের তথ্য সফলভাবে নিশ্চিত ও রেকর্ড করা হয়েছে।
            </p>
            <div className="bg-amber-50/60 border border-amber-200/60 p-4 rounded-xl text-sm text-foreground">
              আস-সুন্নাহ ফাউন্ডেশনের দ্বীনি কার্যক্রমে আপনার অবদানের জন্য ধন্যবাদ।
            </div>
          </div>
        ) : (
          <div>
            <div className="w-14 h-14 bg-amber-50 border border-amber-200/60 rounded-full flex items-center justify-center mx-auto mb-4 text-primary">
              <svg
                className="w-7 h-7"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-foreground mb-2">
              জুমার খুতবা নিশ্চিতকরণ
            </h1>
            <p className="text-foreground-muted text-sm mb-6 leading-relaxed">
              আজকের জুমার খুতবা সফলভাবে সম্পন্ন হলে নিচের বোতামে চাপ দিয়ে নিশ্চিত
              করুন।
            </p>

            {error && (
              <div className="p-3.5 mb-4 bg-rose-50 text-rose-800 border border-rose-200 rounded-xl text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleConfirm} className="space-y-4 text-left mb-6">
              <div>
                <label className="block text-sm font-semibold text-foreground-muted mb-1.5">
                  খুতবার মূল বিষয় (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="যেমন: তাকওয়া ও পারস্পরিক সহানুভূতি"
                  className="w-full border border-border rounded-xl p-3 text-sm min-h-[48px] focus:ring-2 focus:ring-primary focus:border-primary focus:outline-none bg-white"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground-muted mb-1.5">
                  আনুমানিক মুসল্লি উপস্থিতি (ঐচ্ছিক)
                </label>
                <input
                  type="number"
                  value={attendeeCount}
                  onChange={(e) => setAttendeeCount(e.target.value)}
                  placeholder="যেমন: ৩৫০"
                  className="w-full border border-border rounded-xl p-3 text-sm min-h-[48px] focus:ring-2 focus:ring-primary focus:border-primary focus:outline-none bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary hover:bg-primary-dark disabled:bg-gray-400 text-white font-bold py-3.5 px-5 rounded-xl min-h-[48px] transition-colors shadow-xs cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                {loading ? (
                  <span>প্রক্রিয়াধীন...</span>
                ) : (
                  <span>এক ক্লিকে খুতবা নিশ্চিত করুন</span>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default function KhutbaConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-gray-500">
          লোড হচ্ছে...
        </div>
      }
    >
      <KhutbaConfirmationContent />
    </Suspense>
  );
}
