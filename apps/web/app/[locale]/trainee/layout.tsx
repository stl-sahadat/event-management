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
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 01-1.5 1.5h-4a.5.5 0 01-.5-.5v-4.5a2 2 0 00-4 0V20a.5.5 0 01-.5.5h-4A1.5 1.5 0 014 19v-8.5z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M2.5 11.2L12 3.5l9.5 7.7"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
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
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="6"
            width="13"
            height="12"
            rx="3"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M16 10.2l4.15-2.35A1 1 0 0121.5 8.72v6.56a1 1 0 01-1.35.87L16 13.8v-3.6z"
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="12" r="1.5" fill="currentColor" />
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
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 5.5A2.5 2.5 0 016.5 3H12v16.5l-1.2-.55a5 5 0 00-4.3-.08L4 20V5.5z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M20 5.5A2.5 2.5 0 0017.5 3H12v16.5l1.2-.55a5 5 0 014.3-.08L20 20V5.5z"
            fill="currentColor"
            fillOpacity="0.26"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M7.5 7.5h2M7.5 10.5h2M14.5 7.5h2M14.5 10.5h2"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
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
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="5"
            y="4.5"
            width="14"
            height="16.5"
            rx="3"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <rect
            x="8.5"
            y="2.8"
            width="7"
            height="3.4"
            rx="1.2"
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="M9 13l2 2 4-4.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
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
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="8.2"
            r="3.7"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M5 19.5c.8-3.3 3.5-5 7-5s6.2 1.7 7 5"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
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

              {/* Return to Main Website (Visible on Mobile & Desktop) */}
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-[#0F2920] hover:text-[#007A3D] text-[11.5px] sm:text-[13px] font-sans font-semibold px-2.5 h-8 sm:h-9 rounded-lg border border-emerald-950/12 bg-[#F4F8F6] hover:bg-[#E2F5EB] transition-colors shrink-0 [-webkit-tap-highlight-color:transparent]"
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
                className="hidden sm:inline-flex items-center gap-1.5 text-[#0F2920] hover:text-[#B91C1C] text-xs sm:text-[13px] font-sans font-semibold px-3 h-9 rounded-lg border border-emerald-950/12 hover:border-[#B91C1C]/30 hover:bg-red-50/60 transition-colors cursor-pointer [-webkit-tap-highlight-color:transparent]"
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
                className={`relative flex flex-col items-center justify-center min-h-[48px] min-w-[48px] text-[11px] font-sans transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007A3D] [-webkit-tap-highlight-color:transparent] ${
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
                  className={`px-2.5 py-1 rounded-xl transition-colors [&>svg]:w-5 [&>svg]:h-5 ${
                    isActive ? "bg-[#E8F6EE] text-[#007A3D]" : "bg-transparent"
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
