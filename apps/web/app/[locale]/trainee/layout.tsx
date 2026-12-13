"use client";

// Module: Trainee Portal Layout
// Purpose: PWA mobile-first shell with Bangla navigation, offline network banner, points badge, and touch targets
// Key Features: Large 48x48px touch targets, points indicator (NO stars), offline notification, bottom bar

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { traineeFetch, clearSession } from "../../../lib/trainee-auth";
import { AsSunnahLogo } from "../../../components/AsSunnahLogo";

export default function TraineeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isHydrated, setIsHydrated] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [unreadCount, setUnreadCount] = useState(0);
  const [points, setPoints] = useState<number>(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const isLoginPage = pathname?.includes("/trainee/login");
  const normalizedPath =
    pathname?.replace(/^\/(bn|en|ar)(?=\/|$)/, "") || "/";

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setIsScrolled(y > 24);
      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(
        maxScroll > 0 ? Math.min(1, Math.max(0, y / maxScroll)) : 0,
      );
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setIsHydrated(true), 0);
    if (typeof document !== "undefined") {
      document.body.setAttribute("data-hydrated", "true");
    }

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Register PWA Service Worker for App Shell Caching & Offline capability
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          if (reg.waiting) {
            reg.waiting.postMessage({ type: "SKIP_WAITING" });
          }
        })
        .catch((err) => {
          console.warn("[PWA] Service worker registration failed:", err);
        });
    }

    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Sync points/unread immediately when TraineeDashboardPage refreshes
  useEffect(() => {
    const handleSync = (evt: Event) => {
      const detail = (evt as CustomEvent<{ points?: number; unread?: number }>).detail;
      if (typeof detail?.points === "number") setPoints(detail.points);
      if (typeof detail?.unread === "number") setUnreadCount(detail.unread);
    };
    window.addEventListener("trainee-dashboard-points", handleSync);
    return () => window.removeEventListener("trainee-dashboard-points", handleSync);
  }, []);

  // Fetch summary for top bar and enforce auth redirect on 401/403
  useEffect(() => {
    if (isLoginPage) return;

    const localeMatch = pathname?.match(/^\/(bn|en|ar)(\/|$)/);
    const loginPath = localeMatch
      ? `/${localeMatch[1]}/trainee/login`
      : "/trainee/login";

    traineeFetch("/api/trainee/dashboard", { cache: "no-store" })
      .then((res) => {
        if (res.status === 401 || res.status === 403) {
          clearSession();
          router.replace(loginPath);
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (data) {
          const livePoints =
            data.gamification?.totalPoints ??
            data.pointsSummary?.total ??
            data.profile?.totalPoints ??
            data.profile?.total_points;
          if (livePoints !== undefined) setPoints(livePoints);
          if (data.unreadNotificationsCount !== undefined)
            setUnreadCount(data.unreadNotificationsCount);

          // Register Web Push subscription when VAPID is configured
          if (
            typeof window !== "undefined" &&
            "serviceWorker" in navigator &&
            "PushManager" in window &&
            "Notification" in window &&
            Notification.permission !== "denied"
          ) {
            const subscribePush = async () => {
              const cfgRes = await traineeFetch("/api/trainee/push/vapid-public-key");
              if (!cfgRes.ok) return;
              const cfg = await cfgRes.json();
              if (!cfg?.enabled || !cfg?.publicKey) return;

              if (Notification.permission === "default") {
                const perm = await Notification.requestPermission();
                if (perm !== "granted") return;
              }

              const reg = await navigator.serviceWorker.ready;
              const existing = await reg.pushManager.getSubscription();
              if (existing) return;

              const padding = "=".repeat((4 - (cfg.publicKey.length % 4)) % 4);
              const base64 = (cfg.publicKey + padding)
                .replace(/-/g, "+")
                .replace(/_/g, "/");
              const rawData = atob(base64);
              const keyArray = new Uint8Array(rawData.length);
              for (let i = 0; i < rawData.length; ++i) {
                keyArray[i] = rawData.charCodeAt(i);
              }
              const sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: keyArray,
              });
              const json = sub.toJSON();
              if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
                await traineeFetch("/api/trainee/push/subscribe", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    endpoint: json.endpoint,
                    keys: json.keys,
                  }),
                });
              }
            };

            if (Notification.permission === "granted") {
              subscribePush().catch(() => {});
            } else {
              const onFirstGesture = () => {
                document.removeEventListener("click", onFirstGesture);
                subscribePush().catch(() => {});
              };
              document.addEventListener("click", onFirstGesture, { once: true });
            }
          }
        }
      })
      .catch(() => {});
  }, [pathname, isLoginPage, router]);

  const handleLogout = async () => {
    try {
      await traineeFetch("/api/trainee/logout", { method: "POST" });
    } catch {}
    clearSession();
    router.push("/trainee/login");
  };

  if (isLoginPage) {
    return <div data-hydrated={isHydrated ? "true" : "false"}>{children}</div>;
  }

  const navItems = [
    {
      label: "ড্যাশবোর্ড",
      href: "/trainee",
      exact: true,
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
          />
        </svg>
      ),
    },
    {
      label: "ক্লাসসমূহ",
      href: "/trainee/classes",
      exact: false,
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
          />
        </svg>
      ),
    },
    {
      label: "রিসোর্স",
      href: "/trainee/resources",
      exact: false,
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
          />
        </svg>
      ),
    },
    {
      label: "মাঠকর্ম",
      href: "/trainee/field-work",
      exact: false,
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
          />
        </svg>
      ),
    },
    {
      label: "প্রোফাইল",
      href: "/trainee/profile",
      exact: false,
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
          />
        </svg>
      ),
    },
  ];

  return (
    <div
      data-hydrated={isHydrated ? "true" : "false"}
      className="trainee-portal min-h-screen bg-[#F9FCF9] bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(0,142,72,0.07),transparent)] flex flex-col text-[#0E381E] antialiased font-sans"
    >
      {/* Main-Site Matched Sticky Header Bar (Standalone Portal Shell, no main-site header/footer) */}
      <header className="sticky top-0 z-50 w-full">
        <div className="w-full bg-white/90 backdrop-blur-xl border-b border-emerald-950/10 px-4 sm:px-6 lg:px-8 py-3 shadow-[0_6px_28px_-6px_rgba(0,46,41,0.12)]">
          <div className="relative mx-auto w-full max-w-7xl flex items-center justify-between gap-4">
            {/* Left: Official As-Sunnah Logo + Portal Label */}
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <Link
                href="/trainee"
                className="flex items-center gap-2.5 min-h-[40px] focus-visible:ring-2 focus-visible:ring-[#007A3D] focus-visible:outline-none rounded-xl shrink-0 group"
              >
                <AsSunnahLogo />
                <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#007A3D]/10 text-[#007A3D] border border-[#007A3D]/20">
                  ট্রেইনি পোর্টাল
                </span>
              </Link>

              <span
                aria-hidden="true"
                className="hidden md:block h-6 w-px bg-emerald-950/12 shrink-0"
              />

              {/* Desktop Navigation (Same Font, Underline & Hover Motion as Main Website) */}
              <nav
                aria-label="ট্রেইনি পোর্টাল নেভিগেশন"
                className="hidden md:flex items-center gap-4 lg:gap-5 shrink-0"
              >
                {navItems.map((item) => {
                  const isActive = item.exact
                    ? normalizedPath === item.href ||
                      normalizedPath === "/trainee/dashboard"
                    : normalizedPath.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`group relative py-2 px-1 inline-flex items-center gap-1.5 text-[14.5px] xl:text-[15.5px] font-sans font-semibold whitespace-nowrap transition-colors duration-200 focus-visible:outline-none ${
                        isActive
                          ? "text-[#007A3D]"
                          : "text-[#0F2920] hover:text-[#007A3D]"
                      }`}
                    >
                      <span
                        className={`[&>svg]:w-4 [&>svg]:h-4 transition-colors duration-200 ${
                          isActive
                            ? "text-[#007A3D]"
                            : "text-[#527867] group-hover:text-[#007A3D]"
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-[#007A3D] to-[#C59B27] origin-left transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isActive
                            ? "scale-x-100"
                            : "scale-x-0 group-hover:scale-x-100"
                        }`}
                      />
                    </Link>
                  );
                })}
              </nav>
            </div>

            {/* Right: Points, Notifications & Utility Actions */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {/* Gamification Points Indicator (STRICTLY NO STARS) */}
              <Link
                href="/trainee#points"
                className="inline-flex items-center gap-2 bg-[#FEF7EC] hover:bg-[#FDEFD9] border border-[#C59B27]/45 text-[#92400E] px-3 h-9 rounded-lg font-sans font-bold text-xs sm:text-[13px] transition-colors focus-visible:ring-2 focus-visible:ring-[#007A3D] focus-visible:outline-none"
                title="আপনার অর্জিত মোট পয়েন্ট"
              >
                <span
                  className="w-2 h-2 rounded-full bg-[#D97706]"
                  aria-hidden="true"
                />
                <span>{points.toLocaleString("bn-BD")} পয়েন্ট</span>
              </Link>

              {/* Notifications Bell */}
              <Link
                href="/trainee/notifications"
                className="relative h-9 w-9 rounded-lg text-[#0F2920] hover:text-[#007A3D] hover:bg-[#EEF5F1]/60 border border-transparent hover:border-[#007A3D]/15 transition-colors flex items-center justify-center focus-visible:ring-2 focus-visible:ring-[#007A3D] focus-visible:outline-none"
                aria-label="নোটিফিকেশন"
              >
                <svg
                  className="w-[18px] h-[18px]"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                  />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 bg-[#B91C1C] text-white text-[10px] font-bold rounded-full h-4 w-4 flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>

              <span
                aria-hidden="true"
                className="hidden lg:block h-5 w-px bg-emerald-950/12"
              />

              {/* Return to Main Website */}
              <Link
                href="/"
                className="hidden lg:inline-flex items-center gap-1.5 text-[#0F2920] hover:text-[#007A3D] text-xs sm:text-[13px] font-sans font-semibold px-2.5 h-9 rounded-lg hover:bg-[#EEF5F1]/60 transition-colors"
                title="মূল ওয়েবসাইটে ফিরে যান"
              >
                <span>মূল সাইট</span>
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                  />
                </svg>
              </Link>

              {/* Sign Out Button */}
              <button
                onClick={handleLogout}
                className="hidden sm:inline-flex items-center gap-1.5 text-[#0F2920] hover:text-[#B91C1C] text-xs sm:text-[13px] font-sans font-semibold px-3 h-9 rounded-lg border border-emerald-950/12 hover:border-[#B91C1C]/30 hover:bg-red-50/60 transition-colors cursor-pointer active:scale-[0.98]"
                title="লগআউট"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                  />
                </svg>
                <span>লগআউট</span>
              </button>
            </div>
          </div>

          {/* Subtle Scroll Progress Hairline */}
          {isScrolled && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden"
            >
              <div
                className="h-full w-full bg-gradient-to-r from-[#007A3D] via-[#10B981] to-[#F2B84B] origin-left transition-transform duration-100 ease-out"
                style={{ transform: `scaleX(${scrollProgress})` }}
              />
            </div>
          )}
        </div>
      </header>

      {/* Offline Alert Banner */}
      {isHydrated && !isOnline && (
        <div
          role="status"
          className="bg-[#92400E] text-white text-xs sm:text-sm py-2 px-4 text-center font-medium shadow-sm flex items-center justify-center gap-2"
        >
          <span>
            আপনি বর্তমানে অফলাইনে আছেন। সংরক্ষিত রিসোর্স ও পাঠ্যক্রমসমূহ অফলাইনে
            ব্যবহারযোগ্য।
          </span>
        </div>
      )}

      {/* Main Content Area (Aligned with Header max-w-7xl, clean top/bottom breathing room) */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-8 pb-24 md:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="মোবাইল নেভিগেশন"
        className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-lg border-t border-emerald-950/10 shadow-[0_-4px_20px_-8px_rgba(15,41,32,0.12)] z-40 md:hidden"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {navItems.map((item) => {
            const isActive = item.exact
              ? normalizedPath === item.href ||
                normalizedPath === "/trainee/dashboard"
              : normalizedPath.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center min-h-[48px] min-w-[48px] text-[11.5px] font-sans transition-colors focus-visible:ring-2 focus-visible:ring-[#007A3D] focus-visible:outline-none ${
                  isActive
                    ? "text-[#007A3D] font-bold"
                    : "text-[#527867] hover:text-[#0F2920] font-medium"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-[2.5px] rounded-b-full bg-gradient-to-r from-[#007A3D] to-[#C59B27]"
                  />
                )}
                <div
                  className={`p-1 rounded-lg [&>svg]:w-5 [&>svg]:h-5 ${
                    isActive ? "text-[#007A3D]" : ""
                  }`}
                >
                  {item.icon}
                </div>
                <span className="truncate max-w-[68px]">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
