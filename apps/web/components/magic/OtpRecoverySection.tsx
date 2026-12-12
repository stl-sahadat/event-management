// Module: OTP Recovery Section Component
// Purpose: Interactive Bangla modal/section allowing users to request and verify fresh magic links via OTP
// Key Features: 2-step OTP flow (request -> verify), 60-second cooldown timer, instant fresh link generation & direct access

"use client";

import React, { useState, useEffect } from "react";

interface OtpRecoverySectionProps {
  initialMobile?: string;
  scope?: string;
  purpose?: string;
  onSuccess?: (freshLink: string) => void;
}

export const OtpRecoverySection: React.FC<OtpRecoverySectionProps> = ({
  initialMobile = "",
  scope,
  purpose,
  onSuccess,
}) => {
  const [step, setStep] = useState<"request" | "verify" | "completed">(
    "request",
  );
  const [mobile, setMobile] = useState(initialMobile);
  const [otpCode, setOtpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [message, setMessage] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);
  const [issuedLink, setIssuedLink] = useState<string | null>(null);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (cooldown > 0) {
      timer = setTimeout(() => setCooldown((prev) => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobile.trim()) {
      setMessage({ text: "অনুগ্রহ করে মোবাইল নম্বর প্রদান করুন।", isError: true });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch("/api/magic-link/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: mobile.trim() }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "ওটিপি পাঠাতে সমস্যা হয়েছে। পরে চেষ্টা করুন।",
        );
      }

      setMessage({
        text: "আপনার মোবাইলে একটি ৬ সংখ্যার ভেরিফিকেশন কোড পাঠানো হয়েছে।",
        isError: false,
      });
      setCooldown(60);
      setStep("verify");
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
      setMessage({ text: errorMsg, isError: true });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim() || otpCode.trim().length < 4) {
      setMessage({ text: "অনুগ্রহ করে সঠিক ওটিপি কোডটি লিখুন।", isError: true });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch("/api/magic-link/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: mobile.trim(),
          code: otpCode.trim(),
          scope,
          purpose,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "ওটিপি যাচাইয়ে ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
        );
      }

      const freshUrl =
        data.freshLink || (data.rawToken ? `/l/${data.rawToken}` : "/bn");
      setIssuedLink(freshUrl);
      setStep("completed");
      setMessage({
        text: "ওটিপি সফলভাবে যাচাই করা হয়েছে এবং নতুন লিংক তৈরি হয়েছে!",
        isError: false,
      });

      if (onSuccess) {
        onSuccess(freshUrl);
      }
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error ? err.message : "ওটিপি যাচাইয়ে ত্রুটি হয়েছে";
      setMessage({ text: errorMsg, isError: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-surface-warm rounded-2xl shadow-card border border-border p-6 md:p-8 max-w-lg w-full mx-auto mt-6 text-left">
      <h2 className="text-xl font-bold text-primary mb-2 flex items-center gap-2">
        <svg
          className="w-5 h-5 text-accent-gold"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
        <span>নম্বর যাচাই করে নতুন লিংক পান</span>
      </h2>

      <p className="text-foreground-muted text-sm mb-4 leading-relaxed">
        {step === "request" &&
          "আপনার নিবন্ধিত মোবাইল নম্বরটি লিখুন। আমরা আপনাকে একটি নতুন ওটিপি ভেরিফিকেশন কোড পাঠাব।"}
        {step === "verify" &&
          `আপনার মোবাইল নম্বরে (${mobile}) পাঠানো ৬ সংখ্যার কোডটি নিচে প্রবেশ করান।`}
        {step === "completed" &&
          "আপনার নতুন ম্যাজিক লিংক প্রস্তুত। নিচের বোতামে চাপ দিয়ে সরাসরি প্রবেশ করুন।"}
      </p>

      {message && (
        <div
          className={`p-3.5 rounded-xl text-sm mb-4 ${
            message.isError
              ? "bg-rose-50 text-rose-800 border border-rose-200"
              : "bg-emerald-50 text-primary border border-emerald-200"
          }`}
        >
          {message.text}
        </div>
      )}

      {step === "request" && (
        <form onSubmit={handleRequestOtp} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">
              মোবাইল নম্বর
            </label>
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="01XXXXXXXXX"
              className="w-full border border-border rounded-xl p-3 text-base min-h-[48px] focus:ring-2 focus:ring-primary focus:border-primary focus:outline-none bg-white"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading || cooldown > 0}
            className="w-full bg-primary hover:bg-primary-dark disabled:bg-gray-400 text-white font-bold py-3 px-4 rounded-xl min-h-[48px] transition-colors duration-200 shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            {loading ? (
              <span>পাঠানো হচ্ছে...</span>
            ) : cooldown > 0 ? (
              <span>পুনরায় পাঠানোর অপেক্ষা: {cooldown}s</span>
            ) : (
              <span>ওটিপি পাঠান</span>
            )}
          </button>
        </form>
      )}

      {step === "verify" && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-foreground mb-1.5">
              ওটিপি কোড (৬ সংখ্যা)
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="w-full border border-border rounded-xl p-3 text-center text-2xl tracking-widest font-mono min-h-[48px] focus:ring-2 focus:ring-primary focus:border-primary focus:outline-none bg-white"
              required
              autoFocus
            />
          </div>

          <button
            type="submit"
            disabled={loading || otpCode.length < 4}
            className="w-full bg-primary hover:bg-primary-dark disabled:bg-gray-400 text-white font-bold py-3 px-4 rounded-xl min-h-[48px] transition-colors duration-200 shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            {loading ? (
              <span>যাচাই করা হচ্ছে...</span>
            ) : (
              <span>যাচাই করে নতুন লিংক নিন</span>
            )}
          </button>

          <div className="flex justify-between items-center text-xs text-foreground-subtle pt-2">
            <button
              type="button"
              onClick={() => {
                setStep("request");
                setMessage(null);
              }}
              className="hover:underline text-foreground-muted cursor-pointer min-h-[36px] flex items-center focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none rounded"
            >
              নম্বর পরিবর্তন করুন
            </button>
            {cooldown > 0 ? (
              <span>পুনরায় ওটিপি: {cooldown}s</span>
            ) : (
              <button
                type="button"
                onClick={handleRequestOtp}
                className="hover:underline text-primary font-bold cursor-pointer min-h-[36px] flex items-center focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none rounded"
              >
                আবার কোড পাঠান
              </button>
            )}
          </div>
        </form>
      )}

      {step === "completed" && issuedLink && (
        <div className="space-y-4">
          <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-sm text-foreground break-all font-mono">
            {issuedLink}
          </div>

          <a
            href={issuedLink}
            className="w-full bg-primary hover:bg-primary-dark text-white font-bold py-3.5 px-5 rounded-xl min-h-[48px] transition-colors duration-200 shadow-sm flex items-center justify-center gap-2 text-center cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <span>নতুন লিংকে প্রবেশ করুন</span>
            <svg
              className="w-5 h-5 text-accent-gold"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M14 5l7 7m0 0l-7 7m7-7H3"
              />
            </svg>
          </a>
        </div>
      )}
    </div>
  );
};
