// Module: Portal Session Magic Login Page
// Purpose: Passwordless portal login interface exchanging Smart Magic Link for a 30-day sliding device session
// Key Features: Automatic token exchange, sliding cookie issuance, automatic redirection

"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter } from "next/navigation";
import {
  setSessionToken,
  setCachedProfile,
} from "../../../../lib/trainee-auth";
import { useMagicToken } from "../../../../lib/magic-token";

function SessionLoginContent() {
  const router = useRouter();
  const token = useMagicToken();

  const [loading, setLoading] = useState(() => Boolean(token));
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    !token ? "লিংকের টোকেন পাওয়া যায়নি।" : null,
  );

  useEffect(() => {
    if (!token) {
      return;
    }

    const exchangeSession = async () => {
      try {
        const response = await fetch("/api/magic-link/consume", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            expectedScope: "PORTAL_LOGIN",
            deviceId:
              "web-portal-" +
              (typeof window !== "undefined"
                ? window.navigator.userAgent.slice(0, 16)
                : "client"),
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
          throw new Error(data.message || "লগইন সম্পন্ন করতে সমস্যা হয়েছে।");
        }

        if (data.sessionToken) {
          setSessionToken(data.sessionToken);
        }
        if (data.profile) {
          setCachedProfile(data.profile);
        }

        setSuccess(true);
        // Automatically redirect to trainee dashboard
        setTimeout(() => {
          router.push(data.redirectUrl || "/bn/trainee/dashboard");
        }, 1000);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "ত্রুটি দেখা দিয়েছে";
        setError(msg);
      } finally {
        setLoading(false);
      }
    };

    exchangeSession();
  }, [token, router]);

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="bg-surface-warm rounded-2xl shadow-card border border-border p-6 md:p-8 max-w-lg w-full text-center">
        {loading ? (
          <div>
            <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-xs"></div>
            <div className="w-48 h-2 bg-gray-100 rounded-full mx-auto mb-4 overflow-hidden border border-gray-200">
              <div className="h-full bg-primary rounded-full animate-pulse w-3/4"></div>
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">
              লগইন সম্পন্ন করা হচ্ছে...
            </h1>
            <p className="text-gray-600 text-sm">
              আপনার নিরাপদ সেশন তৈরি করা হচ্ছে। অনুগ্রহ করে এক মুহূর্ত অপেক্ষা করুন।
            </p>
          </div>
        ) : success ? (
          <div>
            <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 rounded-full flex items-center justify-center mx-auto mb-4 text-primary">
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
              লগইন সফল হয়েছে!
            </h1>
            <p className="text-gray-700 text-base mb-6 leading-relaxed">
              স্বাগতম! আপনাকে মূল পোর্টালে নিয়ে যাওয়া হচ্ছে...
            </p>
            <button
              onClick={() => router.push("/bn/trainee")}
              className="bg-primary hover:bg-primary-dark text-white font-bold py-3.5 px-6 rounded-xl transition-colors shadow-xs cursor-pointer min-h-[48px] inline-flex items-center justify-center focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              এখনই পোর্টালে প্রবেশ করুন
            </button>
          </div>
        ) : (
          <div>
            <div className="w-14 h-14 bg-rose-50 text-rose-700 border border-rose-200 rounded-full flex items-center justify-center mx-auto mb-4">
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
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-rose-800 mb-2">
              লগইন ব্যর্থ হয়েছে
            </h1>
            <p className="text-gray-600 text-sm mb-6">{error}</p>
            <button
              onClick={() =>
                router.push(`/bn/magic/status?status=invalid&token=${token}`)
              }
              className="bg-primary hover:bg-primary-dark text-white font-bold py-3 px-6 rounded-xl transition-colors cursor-pointer min-h-[48px] inline-flex items-center justify-center focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              নতুন লিংক বা ওটিপি পান
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SessionLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-gray-500">
          লোড হচ্ছে...
        </div>
      }
    >
      <SessionLoginContent />
    </Suspense>
  );
}
