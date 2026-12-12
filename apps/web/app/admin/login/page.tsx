"use client";

// Module: Admin Login
// Purpose: Bilingual administrative login screen with Argon2id credentials and TOTP verification
// Key Features: English/Bangla toggle, 5-try lockout feedback, TOTP step, session redirect

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { KhatamMark } from "@/components/admin/AdminIcons";
import { AsSunnahLogo } from "@/components/AsSunnahLogo";

export default function AdminLoginPage() {
  const router = useRouter();
  const [lang, setLang] = useState<"bn" | "en">("bn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [showTotpInput, setShowTotpInput] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const isDemoLoginEnabled =
    process.env.NEXT_PUBLIC_ENABLE_DEMO_ADMIN_LOGIN === "true";

  React.useEffect(() => {
    document.title = "আস্-সুন্নাহ ফাউন্ডেশন | অ্যাডমিন পোর্টাল লগইন";
    if (!document.documentElement.lang) {
      document.documentElement.lang = "bn";
    }
  }, []);

  const t = {
    bn: {
      org: "আস্-সুন্নাহ ফাউন্ডেশন",
      portalBadge: "প্রশাসনিক পোর্টাল",
      title: "অ্যাডমিন পোর্টাল লগইন",
      subtitle: "আস্-সুন্নাহ ফাউন্ডেশন ইভেন্ট ম্যানেজমেন্ট সিস্টেম",
      emailLabel: "ইমেইল ঠিকানা",
      passwordLabel: "পাসওয়ার্ড",
      totpLabel: "গুগল প্রমাণীকরণ (TOTP) কোড",
      totpPlaceholder: "৬ ডিজিটের ওটিপি কোড (যেমন: 123456)",
      loginBtn: "লগইন করুন",
      verifying: "যাচাই করা হচ্ছে...",
      needTotpPrompt:
        "আপনার অ্যাকাউন্টে ২-ধাপ যাচাইকরণ (TOTP) সক্রিয় রয়েছে। প্রমাণীকরণ কোডটি প্রদান করুন।",
      genericError: "লগইন ব্যর্থ হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।",
      langBtn: "English",
      securityNote: "নিরাপদ ও এনক্রিপ্টেড প্রশাসনিক প্রবেশাধিকার",
    },
    en: {
      org: "As-Sunnah Foundation",
      portalBadge: "Administrative Portal",
      title: "Admin Portal Login",
      subtitle: "As-Sunnah Foundation Event Management System",
      emailLabel: "Email Address",
      passwordLabel: "Password",
      totpLabel: "Google Authenticator (TOTP) Code",
      totpPlaceholder: "6-digit OTP code (e.g. 123456)",
      loginBtn: "Sign In",
      verifying: "Authenticating...",
      needTotpPrompt:
        "Two-factor authentication (TOTP) is enabled. Please enter your 6-digit code.",
      genericError: "Login failed. Please check your credentials.",
      langBtn: "বাংলা",
      securityNote: "Protected and encrypted administrative access",
    },
  }[lang];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim(),
          password,
          code: totpCode.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.message || t.genericError);
        setLoading(false);
        return;
      }

      if (data.requireTotp && !totpCode) {
        setShowTotpInput(true);
        setError("");
        setLoading(false);
        return;
      }

      // Check if password change or TOTP setup is forced on first login
      if (data.mustChangePassword) {
        router.push("/admin/change-password");
      } else if (data.requireTotpSetup) {
        router.push("/admin/totp-setup");
      } else {
        router.push("/admin");
      }
    } catch {
      setError(t.genericError);
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError("");
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/admin/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setError(data?.message || t.genericError);
        setDemoLoading(false);
        return;
      }
      router.push("/admin");
    } catch {
      setError(t.genericError);
      setDemoLoading(false);
    }
  };

  return (
    <main
      className="relative min-h-[100dvh] w-full overflow-hidden bg-[#FDFEF6] flex flex-col justify-center items-center px-3 py-5 sm:p-6"
      style={{
        backgroundImage:
          "radial-gradient(circle at 10% 14%, rgba(230, 254, 176, 0.78) 0%, transparent 45%), radial-gradient(circle at 90% 86%, rgba(230, 254, 176, 0.72) 0%, transparent 46%), radial-gradient(ellipse 65% 55% at 50% 50%, rgba(232, 251, 240, 0.85) 0%, transparent 72%)",
      }}
    >
      {/* Top As-Sunnah Brand Accent Hairline */}
      <div
        className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-[#004737] via-[#8DC13A] to-[#004737] pointer-events-none"
        aria-hidden="true"
      />

      {/* Single Large Subtle As-Sunnah Logo Watermark Blended Into Background */}
      <div
        className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden"
        aria-hidden="true"
      >
        <AsSunnahLogo className="w-[92vw] max-w-[1040px] h-auto opacity-[0.08] mix-blend-multiply" />
      </div>

      {/* Subtle Bottom Institutional Mint Horizon */}
      <div
        className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#E8FBF0]/90 via-[#E8FBF0]/35 to-transparent pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-white/95 backdrop-blur-md rounded-2xl border border-[#1B5F38]/20 shadow-[0_24px_60px_-15px_rgba(0,71,55,0.22)] overflow-hidden">
        {/* Sunlit As-Sunnah Emerald Institutional Header */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#0E5A38] via-[#0B462C] to-[#083823] border-b-[3px] border-[#F2B84B] px-5 sm:px-7 py-5 sm:py-6 text-white">
          <div className="relative z-10 flex justify-between items-center gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Image
                src="/assets/logo.webp"
                alt="As-Sunnah Foundation Logo"
                width={40}
                height={40}
                priority
                className="w-10 h-10 rounded-xl object-contain bg-white/95 p-1 border border-[#F2B84B]/50 shadow-sm shrink-0"
              />
              <div className="min-w-0">
                <span className="block font-semibold text-white text-sm sm:text-base truncate">
                  {t.org}
                </span>
                <span className="block text-xs text-[#FEF08A] font-medium">
                  {t.portalBadge}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLang(lang === "bn" ? "en" : "bn")}
              className="text-xs font-medium bg-[#072E1D]/70 hover:bg-[#072E1D] border border-[#F2B84B]/45 rounded-lg px-3 py-1.5 text-[#FEF08A] transition-colors shrink-0 cursor-pointer"
            >
              {t.langBtn}
            </button>
          </div>

          <div className="relative z-10 mt-5">
            <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
              {t.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#E6F4EC]/90 mt-1">
              {t.subtitle}
            </p>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-5 sm:p-7">
          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm font-medium"
            >
              {error}
            </div>
          )}

          {showTotpInput && (
            <div className="mb-5 p-3.5 rounded-lg bg-[#FEF3C7]/70 border border-[#B45309]/25 text-[#78350F] text-xs font-medium leading-relaxed">
              {t.needTotpPrompt}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-semibold text-[#1E3A2F] mb-1.5"
              >
                {t.emailLabel}
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@assunnah.org"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F1] border border-[#0F2920]/20 text-sm text-[#0F2920] placeholder:text-[#3F564C]/70 focus:outline-none focus:bg-white focus:border-[#007A3D] focus:ring-2 focus:ring-[#007A3D]/20 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold text-[#1E3A2F] mb-1.5"
              >
                {t.passwordLabel}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F1] border border-[#0F2920]/20 text-sm text-[#0F2920] placeholder:text-[#3F564C]/70 focus:outline-none focus:bg-white focus:border-[#007A3D] focus:ring-2 focus:ring-[#007A3D]/20 transition-colors"
              />
            </div>

            {showTotpInput && (
              <div className="pt-2">
                <label
                  htmlFor="admin-totp"
                  className="block text-xs font-semibold text-[#005C2E] mb-1.5"
                >
                  {t.totpLabel}
                </label>
                <input
                  id="admin-totp"
                  type="text"
                  autoFocus
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) =>
                    setTotpCode(e.target.value.replace(/\D/g, ""))
                  }
                  placeholder={t.totpPlaceholder}
                  className="w-full px-3.5 py-2.5 text-center tracking-widest font-mono text-lg font-semibold rounded-lg bg-[#FAF7F1] border-2 border-[#007A3D] text-[#0F2920] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#007A3D]/25"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading || demoLoading}
              className="w-full mt-2 bg-[#007A3D] hover:bg-[#005C2E] text-white font-semibold py-2.5 px-4 rounded-lg min-h-[44px] transition-colors disabled:opacity-50"
            >
              {loading ? t.verifying : t.loginBtn}
            </button>
          </form>

          {isDemoLoginEnabled && (
            <div className="mt-4 pt-4 border-t border-[#0F2920]/10">
              <button
                type="button"
                data-testid="demo-super-admin-login-btn"
                onClick={handleDemoLogin}
                disabled={loading || demoLoading}
                className="w-full bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#007A3D]/30 font-semibold py-2.5 px-4 rounded-lg min-h-[44px] text-sm transition-colors disabled:opacity-50"
              >
                {demoLoading ? t.verifying : "Demo Super Admin Login"}
              </button>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-[#0F2920]/10 flex items-center justify-center gap-2 text-xs text-[#3F564C]">
            <KhatamMark className="w-3.5 h-3.5 text-[#007A3D] shrink-0" />
            <span>{t.securityNote}</span>
          </div>
        </div>
      </div>
    </main>
  );
}
