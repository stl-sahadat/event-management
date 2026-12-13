"use client";

// Module: Trainee Portal Login Page
// Purpose: Seamless passwordless login via Mobile + OTP or Magic Link, setting sliding session
// Key Features: Large touch targets, instant feedback, automatic redirect to portal dashboard

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  setSessionToken,
  getSessionToken,
  traineeFetch,
} from "../../../../lib/trainee-auth";
import TurnstileWidget from "../../../../components/TurnstileWidget";

const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";

function normalizeDigits(raw: string): string {
  return raw.replace(/[০-৯]/g, (d) => String(BENGALI_DIGITS.indexOf(d)));
}

function sanitizeMobileInput(raw: string): string {
  return normalizeDigits(raw).replace(/[^0-9]/g, "").slice(0, 11);
}

function sanitizeOtpInput(raw: string): string {
  return normalizeDigits(raw).replace(/[^0-9]/g, "").slice(0, 6);
}

function isValidBdMobile(mobile: string): boolean {
  return /^01[3-9]\d{8}$/.test(mobile);
}

function handleDigitBeforeInput(e: React.FormEvent<HTMLInputElement>) {
  const inputEvent = e.nativeEvent as InputEvent | undefined;
  const charData = inputEvent?.data;
  if (charData && /[^0-9০-৯]/.test(charData)) {
    e.preventDefault();
  }
}

function TraineeLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useLocale() || "bn";
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = locale === "bn" ? "" : `/${locale}`;
  const [isHydrated, setIsHydrated] = useState(false);
  const [authMethod, setAuthMethod] = useState<"OTP" | "MAGIC">("OTP");

  // Form states
  const [mobile, setMobile] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [step, setStep] = useState<"INPUT_MOBILE" | "INPUT_OTP">(
    "INPUT_MOBILE",
  );

  const [isLoading, setIsLoading] = useState(() =>
    Boolean(searchParams.get("token")),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState("");
  const exchangedTokenRef = useRef<string | null>(null);

  const nextParam = searchParams.get("next");
  const safeRedirectTarget =
    nextParam &&
    /^\/(?:(?:bn|en|ar)\/)?trainee(?:\/|$)/.test(nextParam) &&
    !nextParam.startsWith("//") &&
    !nextParam.includes("/login")
      ? nextParam
      : `${prefix}/trainee`;

  const completeLoginRedirect = React.useCallback(
    (res?: Response | null, bodySessionToken?: string) => {
      const headerToken = res?.headers.get("x-trainee-session-token") || "";
      const token = bodySessionToken || headerToken;
      if (token) {
        setSessionToken(token);
      }
      setIsRedirecting(true);
      router.replace(safeRedirectTarget);
      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          if (window.location.pathname.includes("/login")) {
            window.location.replace(safeRedirectTarget);
          }
        }, 450);
      }
    },
    [router, safeRedirectTarget],
  );

  useEffect(() => {
    const timer = setTimeout(() => setIsHydrated(true), 0);
    if (typeof document !== "undefined") {
      document.body.setAttribute("data-hydrated", "true");
    }
    return () => clearTimeout(timer);
  }, []);

  // Check if token was provided in URL query (e.g. magic link redirect)
  useEffect(() => {
    const urlToken = searchParams.get("token");
    if (urlToken) {
      if (exchangedTokenRef.current === urlToken) return;
      exchangedTokenRef.current = urlToken;

      fetch("/api/magic-link/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: urlToken,
          expectedScope: "PORTAL_LOGIN",
        }),
      })
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok)
            throw new Error(
              data.message || "ম্যাজিক লিংক যাচাইকরণে ত্রুটি হয়েছে।",
            );
          if (data.sessionToken) {
            setSessionToken(data.sessionToken);
          }
          setMessage("লগইন সফল হয়েছে! ড্যাশবোর্ডে নিয়ে যাওয়া হচ্ছে...");
          completeLoginRedirect(res, data.sessionToken);
        })
        .catch((err: unknown) => {
          setError(
            err instanceof Error
              ? err.message
              : "ম্যাজিক লিংকটি অবৈধ অথবা এর মেয়াদ শেষ হয়ে গেছে।",
          );
        })
        .finally(() => {
          setIsLoading(false);
        });
    } else {
      const existing = getSessionToken();
      if (existing) {
        traineeFetch("/api/trainee/dashboard")
          .then((res) => {
            if (res.ok) completeLoginRedirect(res);
          })
          .catch(() => {});
      }
    }
  }, [searchParams, completeLoginRedirect]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobile.trim()) {
      setError("অনুগ্রহ করে মোবাইল নম্বর প্রদান করুন");
      return;
    }
    if (!isValidBdMobile(mobile)) {
      setError(
        isEn
          ? "Please enter a valid 11-digit Bangladeshi mobile number (e.g. 017XXXXXXXX)."
          : isAr
            ? "يرجى إدخال رقم جوال صحيح مكون من ١١ رقماً."
            : "সঠিক ১১-সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।",
      );
      return;
    }

    setIsLoading(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch("/api/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: mobile.trim(),
          purpose: "AUTH",
          ...(captchaToken ? { captchaToken } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "ওটিপি পাঠাতে সমস্যা হয়েছে।");

      setOtpCode("");
      setStep("INPUT_OTP");
      setMessage("আপনার মোবাইলে একটি ৬-সংখ্যার ওটিপি কোড পাঠানো হয়েছে।");
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "ওটিপি পাঠাতে ব্যর্থ হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim() || otpCode.trim().length < 4) {
      setError("সঠিক ওটিপি কোড প্রদান করুন");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: mobile.trim(),
          code: otpCode.trim(),
          purpose: "AUTH",
          deviceName: "Mobile Web Browser",
        }),
      });

      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "ভুল বা মেয়াদোত্তীর্ণ ওটিপি কোড।");

      setMessage("লগইন সফল হয়েছে! ড্যাশবোর্ডে প্রবেশ করা হচ্ছে...");
      completeLoginRedirect(res, data.sessionToken);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "ওটিপি যাচাই করা সম্ভব হয়নি।",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobile.trim()) {
      setError("অনুগ্রহ করে মোবাইল নম্বর প্রদান করুন");
      return;
    }
    if (!isValidBdMobile(mobile)) {
      setError(
        isEn
          ? "Please enter a valid 11-digit Bangladeshi mobile number (e.g. 017XXXXXXXX)."
          : isAr
            ? "يرجى إدخال رقم جوال صحيح مكون من ١١ رقماً."
            : "সঠিক ১১-সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।",
      );
      return;
    }

    setIsLoading(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch("/api/auth/magic-link/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: mobile.trim(),
          ...(captchaToken ? { captchaToken } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "ম্যাজিক লিংক পাঠানো সম্ভব হয়নি।");

      setMessage("আপনার মোবাইলে একটি সুরক্ষিত ম্যাজিক লগইন লিংক পাঠানো হয়েছে।");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "ম্যাজিক লিংক পাঠাতে ব্যর্থ হয়েছে।",
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Demo Access for quick evaluation / testing
  const handleDemoLogin = async () => {
    setIsLoading(true);
    setError(null);
    setMessage(null);
    let entered = false;
    try {
      const res = await fetch("/api/auth/trainee/demo-login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || "ডেমো ট্রেইনি লগইন এই মুহূর্তে সক্রিয় নয়।");
      }
      entered = true;
      setMessage("ডেমো ট্রেইনি হিসেবে লগইন সফল হয়েছে! প্রবেশ করা হচ্ছে...");
      completeLoginRedirect(res, data?.sessionToken);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "ডেমো ট্রেইনি লগইন ব্যর্থ হয়েছে।",
      );
    } finally {
      if (!entered) {
        setIsLoading(false);
      }
    }
  };

  return (
    <div
      data-hydrated={isHydrated ? "true" : "false"}
      className="relative isolate min-h-screen bg-[#061E16] flex flex-col justify-center items-center px-4 py-12 antialiased overflow-hidden"
    >
      {/* Rich Deep Emerald Background Image & Scrim matching Hero */}
      <div className="absolute inset-0 -z-20 pointer-events-none">
        <img
          src="/images/official/official-hero-bg.jpg"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover opacity-35"
        />
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#041711]/92 via-[#06241B]/82 to-[#04140E]/92"
          aria-hidden="true"
        />
      </div>

      {/* Frosted Crystal Glass Login Card (Hero Mihrab Style) */}
      <div className="w-full max-w-md rounded-3xl border border-white/25 ring-1 ring-amber-400/25 bg-gradient-to-b from-[#072B20]/72 via-[#052118]/68 to-[#072E22]/74 p-6 sm:p-8 shadow-[0_24px_60px_rgba(0,12,8,0.6),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-xl text-ivory">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <img
            src="/as-sunnah-logo-light.svg"
            alt={isEn ? "As-Sunnah Foundation" : isAr ? "مؤسسة السنة" : "আস-সুন্নাহ ফাউন্ডেশন"}
            className="h-14 w-auto mx-auto mb-3 drop-shadow-sm select-none"
          />
          <h1 className="text-2xl font-bold !text-white mb-1">
            {isEn ? "Trainee Portal Login" : isAr ? "دخول بوابة المتدرب" : "ট্রেইনি পোর্টাল লগইন"}
          </h1>
          <p className="text-sm text-ivory/80">
            {isEn
              ? "As-Sunnah Foundation Training & Khutbah Library Portal"
              : isAr
                ? "بوابة مؤسسة السنة للتدريب ومكتبة الخطب"
                : "আস্-সুন্নাহ ফাউন্ডেশন প্রশিক্ষণ ও খুতবা পাঠাগার প্ল্যাটফর্ম"}
          </p>
        </div>

        {/* Tab Selection: Mobile + OTP vs SMS Direct Link */}
        <div className="flex bg-white/10 p-1 rounded-2xl mb-6 border border-white/15 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => {
              setAuthMethod("OTP");
              setStep("INPUT_MOBILE");
              setError(null);
              setMessage(null);
            }}
            className={`flex-1 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all min-h-[44px] flex items-center justify-center cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none ${
              authMethod === "OTP"
                ? "bg-white text-[#062E22] shadow-sm font-bold"
                : "text-ivory/80 hover:text-white"
            }`}
          >
            {isEn ? "Mobile & OTP" : isAr ? "الجوال ورمز OTP" : "মোবাইল ও ওটিপি"}
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMethod("MAGIC");
              setError(null);
              setMessage(null);
            }}
            className={`flex-1 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all min-h-[44px] flex items-center justify-center cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none ${
              authMethod === "MAGIC"
                ? "bg-white text-[#062E22] shadow-sm font-bold"
                : "text-ivory/80 hover:text-white"
            }`}
          >
            {isEn ? "SMS Direct Link" : isAr ? "رابط SMS المباشر" : "এসএমএস লিংক"}
          </button>
        </div>

        {/* Status Messages */}
        {error && (
          <div
            role="alert"
            className="mb-4 p-3.5 bg-rose-950/70 border border-rose-400/40 text-rose-100 text-sm rounded-xl flex items-start gap-2"
          >
            <span>{error}</span>
          </div>
        )}
        {message && (
          <div
            role="status"
            className="mb-4 p-3.5 bg-emerald-950/70 border border-emerald-400/40 text-emerald-100 text-sm rounded-xl flex flex-col gap-2.5"
          >
            <div className="flex items-start gap-2">
              <span>✓</span>
              <span>{message}</span>
            </div>
            {isRedirecting && (
              <a
                href={safeRedirectTarget}
                className="inline-flex items-center justify-center rounded-lg bg-lime-400 text-[#041D14] px-3 py-1.5 text-xs font-bold hover:bg-lime-300 transition-colors w-fit"
              >
                {isEn ? "Open Trainee Dashboard →" : "ট্রেইনি ড্যাশবোর্ডে প্রবেশ করুন →"}
              </a>
            )}
          </div>
        )}

        {/* Form: Mobile + OTP */}
        {authMethod === "OTP" && (
          <div>
            {step === "INPUT_MOBILE" ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="mobile"
                    className="block text-sm font-semibold text-ivory/95 mb-1.5"
                  >
                    {isEn ? "Mobile Number" : isAr ? "رقم الجوال" : "মোবাইল নম্বর"}
                  </label>
                  <input
                    id="mobile"
                    type="tel"
                    inputMode="numeric"
                    pattern="01[3-9][0-9]{8}"
                    maxLength={11}
                    autoComplete="tel-national"
                    placeholder="017XXXXXXXX"
                    value={mobile}
                    onBeforeInput={handleDigitBeforeInput}
                    onChange={(e) => setMobile(sanitizeMobileInput(e.target.value))}
                    required
                    className="w-full px-4 py-3 rounded-xl border border-white/25 bg-white/12 text-white placeholder:text-ivory/50 text-base focus:ring-2 focus:ring-amber-400 focus:border-transparent outline-none min-h-[48px] backdrop-blur-sm"
                  />
                  <span className="text-xs text-ivory/75 mt-1.5 block">
                    {isEn
                      ? "Enter your registered 11-digit Bangladeshi mobile number."
                      : isAr
                        ? "أدخل رقم الجوال المسجل المكون من ١١ رقماً."
                        : "আপনার নিবন্ধিত ১১-সংখ্যার বাংলাদেশি মোবাইল নম্বর লিখুন।"}
                  </span>
                </div>

                <TurnstileWidget onToken={setCaptchaToken} />

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-accent-500 hover:bg-accent-300 text-brand-950 font-bold py-3.5 px-4 rounded-xl min-h-[48px] shadow-lg shadow-accent-700/25 transition-all duration-200 flex items-center justify-center text-base cursor-pointer disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none"
                >
                  {isLoading
                    ? isEn ? "Sending OTP..." : isAr ? "جاري إرسال الرمز..." : "ওটিপি পাঠানো হচ্ছে..."
                    : isEn ? "Send OTP Code" : isAr ? "إرسال رمز التحقق" : "ওটিপি কোড পাঠান"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label
                      htmlFor="otp"
                      className="block text-sm font-semibold text-ivory/95"
                    >
                      {isEn ? "OTP Code" : isAr ? "رمز التحقق" : "ওটিপি কোড"}
                    </label>
                    <button
                      type="button"
                      onClick={() => setStep("INPUT_MOBILE")}
                      className="text-xs text-amber-300 hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none rounded"
                    >
                      {isEn ? "Change number" : isAr ? "تغيير الرقم" : "নম্বর পরিবর্তন করুন"}
                    </button>
                  </div>
                  <input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    placeholder={isEn ? "Enter 6-digit code" : isAr ? "أدخل الرمز المكون من ٦ أرقام" : "৬-সংখ্যার কোড লিখুন"}
                    value={otpCode}
                    onBeforeInput={handleDigitBeforeInput}
                    onChange={(e) => setOtpCode(sanitizeOtpInput(e.target.value))}
                    required
                    className="w-full px-4 py-3 rounded-xl border border-white/25 bg-white/12 text-white placeholder:text-ivory/50 text-center tracking-widest text-xl font-bold focus:ring-2 focus:ring-amber-400 focus:border-transparent outline-none min-h-[48px]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-accent-500 hover:bg-accent-300 text-brand-950 font-bold py-3.5 px-4 rounded-xl min-h-[48px] shadow-lg transition-all duration-200 flex items-center justify-center text-base cursor-pointer disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none"
                >
                  {isLoading
                    ? isEn ? "Verifying..." : isAr ? "جاري التحقق..." : "যাচাই করা হচ্ছে..."
                    : isEn ? "Complete Login" : isAr ? "إتمام الدخول" : "লগইন সম্পন্ন করুন"}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Form: SMS Direct Link */}
        {authMethod === "MAGIC" && (
          <form onSubmit={handleSendMagicLink} className="space-y-4">
            <div>
              <label
                htmlFor="magic-mobile"
                className="block text-sm font-semibold text-ivory/95 mb-1.5"
              >
                {isEn ? "Mobile Number" : isAr ? "رقم الجوال" : "মোবাইল নম্বর"}
              </label>
              <input
                id="magic-mobile"
                type="tel"
                inputMode="numeric"
                pattern="01[3-9][0-9]{8}"
                maxLength={11}
                autoComplete="tel-national"
                placeholder="017XXXXXXXX"
                value={mobile}
                onBeforeInput={handleDigitBeforeInput}
                onChange={(e) => setMobile(sanitizeMobileInput(e.target.value))}
                required
                className="w-full px-4 py-3 rounded-xl border border-white/25 bg-white/12 text-white placeholder:text-ivory/50 text-base focus:ring-2 focus:ring-amber-400 focus:border-transparent outline-none min-h-[48px] backdrop-blur-sm"
              />
              <span className="text-xs text-ivory/75 mt-1.5 block">
                {isEn
                  ? "A secure one-tap login link will be sent via SMS — no password or OTP typing needed."
                  : isAr
                    ? "سيتم إرسال رابط دخول آمن بنقرة واحدة عبر الرسائل القصيرة."
                    : "ওটিপি টাইপ করা ছাড়াই সরাসরি এসএমএসে পাঠানো এক-ক্লিক সুরক্ষিত লিংক দিয়ে প্রবেশ করুন।"}
              </span>
            </div>

            <TurnstileWidget onToken={setCaptchaToken} />

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-accent-500 hover:bg-accent-300 text-brand-950 font-bold py-3.5 px-4 rounded-xl min-h-[48px] shadow-lg shadow-accent-700/25 transition-all duration-200 flex items-center justify-center text-base cursor-pointer disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none"
            >
              {isLoading
                ? isEn ? "Sending Link..." : isAr ? "جاري إرسال الرابط..." : "লিংক তৈরি হচ্ছে..."
                : isEn ? "Send SMS Login Link" : isAr ? "إرسال رابط الدخول" : "এসএমএস লগইন লিংক পাঠান"}
            </button>
          </form>
        )}

        {/* Divider */}
        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-white/15"></div>
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-[#06241B] px-3 text-ivory/75 rounded-full">
              {isEn ? "OR" : isAr ? "أو" : "অথবা"}
            </span>
          </div>
        </div>

        {/* Direct Demo / Fast Access Button */}
        <button
          type="button"
          onClick={handleDemoLogin}
          disabled={isLoading}
          className="w-full border border-lime-400/45 text-lime-200 bg-lime-500/15 hover:bg-lime-500/25 font-semibold py-3 px-4 rounded-xl min-h-[48px] transition-colors flex items-center justify-center gap-2 text-sm cursor-pointer backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-lime-300 focus-visible:outline-none"
        >
          <span>
            {isEn
              ? "Instant Demo Trainee Access"
              : isAr
                ? "دخول تجريبي فوري للمتدرب"
                : "ডেমো ট্রেইনি হিসেবে তাৎক্ষণিক প্রবেশ করুন"}
          </span>
        </button>

        {/* Registration Guidance + Back Home */}
        <div className="mt-6 pt-4 border-t border-white/15 text-center space-y-2 text-xs">
          <p className="text-ivory/85">
            {isEn
              ? "New trainee? Apply first — portal opens after Admin approval:"
              : isAr
                ? "متدرب جديد؟ قدّم أولاً وسيتاح الدخول بعد موافقة الإدارة:"
                : "নতুন প্রশিক্ষণার্থী? সাইনআপ বা নিবন্ধনের জন্য চলমান প্রশিক্ষণে আবেদন করুন (অ্যাডমিন অনুমোদনের পর লগইন চালু হবে):"}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href={`${prefix}/events`}
              className="text-amber-300 font-semibold hover:underline"
            >
              {isEn
                ? "Apply to Event →"
                : isAr
                  ? "قدّم على الفعاليات ←"
                  : "আবেদন করুন →"}
            </Link>
            <span className="text-white/30">|</span>
            <Link
              href={`${prefix}/events/status`}
              className="text-emerald-200 font-semibold hover:underline"
            >
              {isEn
                ? "Check Approval Status"
                : isAr
                  ? "حالة الطلب"
                  : "অনুমোদনের অবস্থা যাচাই"}
            </Link>
          </div>
          <Link
            href={prefix}
            className="text-ivory/75 hover:text-white hover:underline min-h-[40px] inline-flex items-center justify-center px-4 py-1.5 rounded"
          >
            {isEn
              ? "Return to Main Website"
              : isAr
                ? "العودة إلى الموقع الرئيسي"
                : "মূল ওয়েবসাইটে ফিরে যান"}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function TraineeLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#061E16] flex items-center justify-center text-ivory/80">
          লোড হচ্ছে...
        </div>
      }
    >
      <TraineeLoginContent />
    </Suspense>
  );
}
