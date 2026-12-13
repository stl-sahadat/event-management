"use client";

import React from "react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="bn">
      <body className="min-h-screen bg-[#F7FAF8] flex items-center justify-center px-4 py-16 font-sans antialiased">
        <div className="relative max-w-md w-full bg-white rounded-3xl border border-slate-200/60 shadow-[0_0_32px_rgba(0,122,61,0.09)] p-8 text-center overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#008E48] via-[#8DC63F] to-[#F0922B]"
          />
          <div className="relative mx-auto mb-5 w-16 h-16 rounded-2xl bg-[#EEF8F2] border border-[#008E48]/25 flex items-center justify-center text-[#007A3D] animate-bounce [animation-duration:3.2s]">
            <svg
              aria-hidden="true"
              className="w-8 h-8"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M12 8v4" />
              <path d="M12 16h.01" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-[#0F2920] mb-2">
            সাময়িক কারিগরি ত্রুটি দেখা দিয়েছে
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            অনুগ্রহ করে পুনরায় চেষ্টা করুন অথবা মূল ওয়েবসাইটে ফিরে যান।
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => reset()}
              className="px-6 py-3 rounded-xl bg-[#008E48] hover:bg-[#007A3D] text-white text-sm font-bold cursor-pointer"
            >
              পুনরায় চেষ্টা করুন
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.location.href = "/";
                }
              }}
              className="px-5 py-3 rounded-xl border border-slate-200 text-[#0F2920] text-sm font-semibold hover:bg-slate-50 cursor-pointer"
            >
              হোম পেজে যান
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
