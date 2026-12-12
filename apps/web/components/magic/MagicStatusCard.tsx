// Module: Magic Link Status Card Component
// Purpose: Displays friendly Bangla notices for expired, used, revoked, and invalid magic links
// Key Features: Clear status typography, design system color badges, recovery action triggers

"use client";

import React from "react";

export type MagicLinkStatusType =
  "expired" | "used" | "revoked" | "invalid" | "not_found" | "rate_limited";

interface MagicStatusCardProps {
  status: MagicLinkStatusType;
  onOpenRecovery: () => void;
}

export const MagicStatusCard: React.FC<MagicStatusCardProps> = ({
  status,
  onOpenRecovery,
}) => {
  const getStatusDetails = () => {
    switch (status) {
      case "expired":
        return {
          title: "লিংকটির মেয়াদ শেষ হয়ে গেছে",
          subtitle:
            "নিরাপত্তার স্বার্থে ম্যাজিক লিংকের নির্দিষ্ট মেয়াদ থাকে। আপনি ওটিপির মাধ্যমে সহজেই নতুন লিংক তৈরি করে নিতে পারেন।",
          badgeText: "মেয়াদোত্তীর্ণ",
          badgeColor: "bg-amber-100 text-amber-800 border-amber-300",
          iconColor: "text-amber-600",
        };
      case "used":
        return {
          title: "লিংকটি ইতিমধ্যে ব্যবহার করা হয়েছে",
          subtitle:
            "এই লিংকটি একবার ব্যবহারের জন্য প্রযোজ্য ছিল এবং এটি সম্পন্ন হয়েছে। নতুন কোনো কাজের জন্য ওটিপির মাধ্যমে নতুন লিংক নিন।",
          badgeText: "ব্যবহৃত",
          badgeColor: "bg-blue-100 text-blue-800 border-blue-300",
          iconColor: "text-blue-600",
        };
      case "revoked":
        return {
          title: "লিংকটি বাতিল করা হয়েছে",
          subtitle:
            "নিরাপত্তা বা অ্যাকাউন্টের নির্দেশনায় এই লিংকটি অকার্যকর করা হয়েছে। অনুগ্রহ করে একটি নতুন লিংক সংগ্রহ করুন।",
          badgeText: "বাতিলকৃত",
          badgeColor: "bg-error-surface text-error border-error/30",
          iconColor: "text-error",
        };
      case "rate_limited":
        return {
          title: "অতিরিক্ত প্রচেষ্টার কারণে সাময়িক বিরতি",
          subtitle:
            "অল্প সময়ের মধ্যে অনেকবার চেষ্টা করা হয়েছে। নিরাপত্তার জন্য কিছুক্ষণ পর পুনরায় চেষ্টা করুন অথবা ওটিপি ব্যবহার করুন।",
          badgeText: "সীমা অতিক্রম",
          badgeColor: "bg-orange-100 text-orange-800 border-orange-300",
          iconColor: "text-orange-600",
        };
      default:
        return {
          title: "অবৈধ বা ভুল লিংক",
          subtitle:
            "আপনার ক্লিক করা লিংকটির ফরম্যাট সঠিক নয় অথবা এটি আর খুঁজে পাওয়া যায়নি।",
          badgeText: "অবৈধ",
          badgeColor: "bg-gray-100 text-gray-800 border-gray-300",
          iconColor: "text-gray-500",
        };
    }
  };

  const details = getStatusDetails();

  return (
    <div className="bg-surface-warm rounded-2xl shadow-card border border-border p-6 md:p-8 max-w-lg mx-auto text-center">
      <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gold-surface border border-gold-border/40 mb-4">
        <svg
          className={`w-8 h-8 ${details.iconColor}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          />
        </svg>
      </div>

      <div className="mb-3">
        <span
          className={`inline-block px-3 py-1 rounded-full text-xs font-semibold border ${details.badgeColor}`}
        >
          {details.badgeText}
        </span>
      </div>

      <h1 className="text-xl sm:text-2xl font-bold text-foreground mb-2">
        {details.title}
      </h1>
      <p className="text-foreground-muted text-sm leading-relaxed mb-6 max-w-md mx-auto">
        {details.subtitle}
      </p>

      <button
        onClick={onOpenRecovery}
        className="w-full bg-primary hover:bg-primary-dark text-white font-bold py-3.5 px-5 rounded-xl min-h-[48px] transition-colors duration-200 shadow-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
      >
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
            d="M13 10V3L4 14h7v7l9-11h-7z"
          />
        </svg>
        <span>ওটিপির মাধ্যমে নতুন লিংক পান</span>
      </button>
    </div>
  );
};
