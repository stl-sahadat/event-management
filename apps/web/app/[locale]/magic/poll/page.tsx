// Module: Poll Response Magic Action Page
// Purpose: One-tap poll and feedback submission interface for trainees and community Imams
// Key Features: One-tap answer selection, instant consumption, prevention of duplicate submissions

"use client";

import React, { useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useMagicToken } from "../../../../lib/magic-token";

function PollContent() {
  const router = useRouter();
  const token = useMagicToken();

  const [loading, setLoading] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollQuestion =
    "আপনি কি আগামী মাসের কেন্দ্রীয় ইমাম কর্মশালায় সশরীরে অংশগ্রহণ করতে ইচ্ছুক?";
  const pollOptions = [
    { id: "yes", label: "হ্যাঁ, ইনশাআল্লাহ অংশগ্রহণ করব" },
    { id: "online", label: "অনলাইনে অংশগ্রহণ করতে চাই" },
    { id: "no", label: "দুঃখিত, ব্যস্ততার কারণে পারব না" },
  ];

  const handleVote = async (optionId: string) => {
    if (!token) {
      setError("লিংকের টোকেন পাওয়া যায়নি।");
      return;
    }

    setSelectedOption(optionId);
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/magic-link/consume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          expectedScope: "POLL_RESPONSE",
          actionData: {
            pollId: "central-workshop-2026",
            answer: optionId,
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
        throw new Error(data.message || "ভোট গ্রহণে ত্রুটি হয়েছে।");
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
      <div className="bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 p-6 md:p-8 max-w-lg w-full text-center">
        {submitted ? (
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
              মতামত গৃহীত হয়েছে!
            </h1>
            <p className="text-foreground-muted text-base mb-6 leading-relaxed">
              আপনার মতামত সফলভাবে রেকর্ড করা হয়েছে। আস-সুন্নাহ ফাউন্ডেশনের সাথে
              থাকার জন্য ধন্যবাদ।
            </p>
          </div>
        ) : (
          <div>
            <div className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 mb-3">
              ইমাম মতামত জরিপ
            </div>
            <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-foreground mb-4 text-left leading-snug">
              {pollQuestion}
            </h1>

            {error && (
              <div className="p-3.5 mb-4 bg-rose-50 text-rose-800 border border-rose-200 rounded-xl text-sm text-left">
                {error}
              </div>
            )}

            <div className="space-y-3 mt-6">
              {pollOptions.map((opt) => (
                <button
                  key={opt.id}
                  disabled={loading}
                  onClick={() => handleVote(opt.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all duration-200 cursor-pointer min-h-[48px] flex items-center justify-between active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                    selectedOption === opt.id
                      ? "border-primary bg-primary/10 text-primary font-bold shadow-xs"
                      : "border-border bg-white hover:border-primary hover:bg-surface-subtle text-foreground"
                  }`}
                >
                  <span className="text-sm sm:text-base">{opt.label}</span>
                  {selectedOption === opt.id && loading ? (
                    <span className="text-xs text-primary font-medium">
                      সংরক্ষণ হচ্ছে...
                    </span>
                  ) : (
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ml-2 ${
                        selectedOption === opt.id
                          ? "border-primary bg-primary"
                          : "border-border"
                      }`}
                    >
                      {selectedOption === opt.id && (
                        <span className="w-2 h-2 rounded-full bg-white"></span>
                      )}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PollPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-gray-500">
          লোড হচ্ছে...
        </div>
      }
    >
      <PollContent />
    </Suspense>
  );
}
