"use client";

// Module: Admin Shell Layout
// Purpose: Provides the dense, calm structural shell and client-side authentication guard for administrative routes
// Key Features: Collapsible permissioned sidebar, dynamic breadcrumbs, global search with Ctrl+K, status indicators, unauthenticated redirect to /admin/login

import React, { useEffect, useState, useMemo, useRef } from "react";
import { Noto_Serif } from "next/font/google";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import bnMessages from "@/messages/bn.json";
import { getCsrfToken } from "../../lib/csrf";
import {
  AdminNavIcon,
  CloseIcon,
  ExternalLinkIcon,
  KhatamMark,
} from "@/components/admin/AdminIcons";
import "../globals.css";
import "./admin.css";

const notoSerif = Noto_Serif({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-serif",
  display: "swap",
  preload: true,
});

interface AdminUserSession {
  id: string;
  email: string;
  role: string;
  permissions?: string[];
  totpEnabled?: boolean;
}

interface MenuItem {
  name: string;
  path: string;
  icon: string;
  badge?: string;
  requiredPermission?: string;
}

interface MenuGroup {
  title: string;
  items: MenuItem[];
}

function hasPermission(
  user: AdminUserSession | null,
  permission?: string,
): boolean {
  if (!permission) return true;
  if (!user) return false;
  const role = user.role?.toLowerCase() || "";
  if (role === "super_admin" || role === "admin") return true;
  const perms = user.permissions || [];
  if (
    perms.includes("*") ||
    perms.includes("admin") ||
    perms.includes("super_admin")
  )
    return true;
  return perms.includes(permission);
}

function AdminSidebarAndContent({
  children,
  user,
  pathname,
  handleLogout,
  districtCircularsEnabled = false,
}: {
  children: React.ReactNode;
  user: AdminUserSession | null;
  pathname: string;
  handleLogout: () => void;
  districtCircularsEnabled?: boolean;
}) {
  const t = useTranslations("Admin.menu");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const setSidebarWithPersist = (
    next: boolean | ((prev: boolean) => boolean),
  ) => {
    setSidebarOpen((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      try {
        window.localStorage.setItem("admin_sidebar_open", String(resolved));
      } catch {
        // Ignore storage restrictions
      }
      return resolved;
    });
  };

  useEffect(() => {
    try {
      if (window.localStorage.getItem("admin_sidebar_open") === "true") {
        requestAnimationFrame(() => setSidebarOpen(true));
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const menuGroups: MenuGroup[] = useMemo(
    () => [
      {
        title: "মূল নিয়ন্ত্রণ",
        items: [
          { name: t("dashboard"), path: "/admin", icon: "" },
          {
            name: "লেয়ার ৩ কমান্ড সেন্টার",
            path: "/admin/layer3",
            icon: "",
            badge: "LIVE",
          },
        ],
      },
      {
        title: "কার্যক্রম ও ইভেন্ট",
        items: [
          { name: t("events"), path: "/admin/events", icon: "" },
          ...(districtCircularsEnabled
            ? [
                {
                  name: t("circulars"),
                  path: "/admin/circulars",
                  icon: "",
                  requiredPermission: "circular.view",
                },
              ]
            : []),
          { name: t("sessions"), path: "/admin/sessions", icon: "" },
          { name: t("calendar"), path: "/admin/calendar", icon: "" },
          {
            name: t("khutbaCalendar"),
            path: "/admin/resources/khutba-calendar",
            icon: "",
          },
        ],
      },
      {
        title: "প্রশিক্ষণার্থী ও মূল্যায়ন",
        items: [
          {
            name: "প্রোফাইল ও পোর্টাল অ্যাক্সেস",
            path: "/admin/profiles",
            icon: "",
          },
          { name: "ভেরিফাইড ইমাম তালিকা", path: "/admin/imams", icon: "" },
          { name: t("certificates"), path: "/admin/certificates", icon: "" },
          { name: "স্বীকৃতি ও সম্মাননা", path: "/admin/recognition", icon: "" },
          {
            name: "মাঠকর্ম ও অ্যাক্টিভিটি রিভিউ",
            path: "/admin/moderation",
            icon: "",
          },
          { name: "রিপোর্ট ও কার্যবিবরণী", path: "/admin/reports", icon: "" },
          {
            name: "গোপন স্টার ও বাছাই",
            path: "/admin/ratings",
            icon: "",
            requiredPermission: "rating.view",
          },
          {
            name: "রেড ফ্ল্যাগ ও রিটেনশন",
            path: "/admin/retention",
            icon: "",
            requiredPermission: "retention.view",
          },
          { name: t("backfill"), path: "/admin/backfill", icon: "" },
        ],
      },
      {
        title: "কনটেন্ট ও যোগাযোগ",
        items: [
          { name: t("notices"), path: "/admin/notices", icon: "" },
          { name: "প্রশিক্ষকবৃন্দ", path: "/admin/trainers", icon: "" },
          { name: t("articles"), path: "/admin/articles", icon: "" },
          { name: t("gallery"), path: "/admin/gallery", icon: "" },
          { name: t("inbox"), path: "/admin/inquiries", icon: "" },
          { name: t("resources"), path: "/admin/resources", icon: "" },
          { name: t("templates"), path: "/admin/templates", icon: "" },
          { name: t("broadcasts"), path: "/admin/broadcasts", icon: "" },
          {
            name: t("emergency"),
            path: "/admin/emergency",
            icon: "",
            badge: "SOS",
          },
        ],
      },
      {
        title: "সিস্টেম ও অটোমেশন",
        items: [
          { name: t("automation"), path: "/admin/automation", icon: "" },
          {
            name: "প্রোডাকশন ডেটা ও কাট-ওভার",
            path: "/admin/production-data",
            icon: "",
            badge: "PROD",
          },
          { name: t("users"), path: "/admin/users", icon: "" },
          {
            name: "অডিট লগ",
            path: "/admin/audit-logs",
            icon: "",
            requiredPermission: "audit.view",
          },
          { name: t("settings"), path: "/admin/settings", icon: "" },
        ],
      },
    ],
    [t, districtCircularsEnabled],
  );

  // Flatten searchable items
  const allFilteredItems = useMemo(() => {
    const list: MenuItem[] = [];
    menuGroups.forEach((group) => {
      group.items.forEach((item) => {
        if (hasPermission(user, item.requiredPermission)) {
          if (
            !searchQuery.trim() ||
            item.name.toLowerCase().includes(searchQuery.toLowerCase())
          ) {
            list.push(item);
          }
        }
      });
    });
    return list;
  }, [menuGroups, user, searchQuery]);

  // Map route segment to human Bengali breadcrumbs
  const breadcrumbNameMap: Record<string, string> = {
    events: "ইভেন্টসমূহ",
    recognition: "স্বীকৃতি ও সম্মাননা",
    layer3: "লেয়ার ৩ কমান্ড সেন্টার",
    reports: "রিপোর্ট ও কার্যবিবরণী",
    automation: "অটোমেশন কন্ট্রোল",
    ratings: "গোপন স্টার ও বাছাই",
    retention: "রেড ফ্ল্যাগ ও রিটেনশন",
    users: "ব্যবহারকারী ও ২এফএ",
    certificates: "সনদপত্র",
    notices: "নোটিশ",
    articles: "ব্লগ ও নিবন্ধ",
    gallery: "ছবি গ্যালারি",
    inquiries: "যোগাযোগ ইনবক্স",
    resources: "রিসোর্স লাইব্রেরি",
    sessions: "অনলাইন সেশন",
    calendar: "ক্যালেন্ডার",
    templates: "মেসেজ টেমপ্লেট",
    broadcasts: "আঞ্চলিক সম্প্রচার",
    emergency: "জরুরি ত্রাণ সহায়তা",
    settings: "সেটিংস",
    backfill: "ব্যাকফিল",
  };

  const pathSegments = pathname
    .split("/")
    .filter(Boolean)
    .filter((s) => s !== "admin");

  return (
    <div className="admin-theme admin-parchment-bg min-h-screen flex text-[#0F2920] font-sans">
      {/* Mobile-only Backdrop (Desktop stays bright & side-by-side) */}
      <div
        aria-hidden={!sidebarOpen}
        onClick={() => setSidebarWithPersist(false)}
        className={`fixed inset-0 bg-[#062E1D]/35 backdrop-blur-[2px] z-40 lg:hidden transition-opacity duration-300 ${
          sidebarOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Full-HD Luminous As-Sunnah Emerald Push Sidebar (Desktop) / Drawer (Mobile) */}
      <aside
        aria-hidden={!sidebarOpen}
        className={`fixed lg:sticky top-0 left-0 h-screen bg-gradient-to-b from-[#0E623D] via-[#0B4D30] to-[#083B24] text-white z-50 lg:z-30 shrink-0 overflow-hidden transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          sidebarOpen
            ? "w-[268px] translate-x-0 pointer-events-auto border-r border-[#062D1B] shadow-[4px_0_24px_rgba(11,70,44,0.12)]"
            : "w-[268px] lg:w-0 -translate-x-full lg:translate-x-0 pointer-events-none border-r-0 shadow-none"
        }`}
      >
        <div className="w-[268px] flex flex-col justify-between h-full overflow-hidden">
          {/* Institutional Brand Header */}
          <div className="h-14 px-4 border-b border-white/15 flex items-center justify-between bg-[#09472C]/95 backdrop-blur-md shrink-0">
            <Link
              href="/admin"
              onClick={() => {
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                  setSidebarWithPersist(false);
                }
              }}
              className="flex items-center gap-2.5 group min-w-0"
            >
              <span className="w-9 h-9 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(0,0,0,0.18)] ring-1 ring-emerald-200/50">
                <Image
                  src="/assets/logo.webp"
                  alt="আস্-সুন্নাহ ফাউন্ডেশন"
                  width={36}
                  height={36}
                  className="w-full h-full rounded-lg object-contain"
                />
              </span>
              <div className="min-w-0">
                <span className="text-[14px] font-bold text-white block group-hover:text-[#FDE68A] transition-colors leading-tight truncate">
                  {t("portalTitle")}
                </span>
                <span className="text-[11.5px] text-[#FDE68A] font-semibold flex items-center gap-1 mt-0.5 truncate">
                  <KhatamMark className="w-3 h-3 text-[#FDE68A] shrink-0" />
                  <span className="truncate">{t("orgName")}</span>
                </span>
              </div>
            </Link>
            <button
              onClick={() => setSidebarWithPersist(false)}
              className="p-1.5 text-emerald-100 hover:text-white hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
              aria-label="Close sidebar"
              title="মেনু বন্ধ করুন"
            >
              <CloseIcon />
            </button>
          </div>

          {/* Navigation Items (Scrollable, crisp HD spacing & contrast) */}
          <nav className="flex-1 overflow-y-auto py-3.5 px-3 custom-scrollbar text-[13.5px]">
            {menuGroups.map((group, gIdx) => {
              const visibleItems = group.items.filter((item) =>
                hasPermission(user, item.requiredPermission),
              );
              if (visibleItems.length === 0) return null;

              return (
                <div
                  key={gIdx}
                  className={gIdx === 0 ? "space-y-1" : "mt-5 space-y-1"}
                >
                  <div className="px-2.5 pb-1 text-[11.5px] font-bold text-[#86EFAC]">
                    {group.title}
                  </div>
                  <ul className="space-y-1">
                    {visibleItems.map((item) => {
                      const isActive =
                        item.path === "/admin"
                          ? pathname === "/admin"
                          : pathname.startsWith(item.path);

                      const badgeStyle =
                        item.badge === "SOS"
                          ? isActive
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-rose-500/25 text-rose-100 border-rose-300/40"
                          : item.badge === "LIVE"
                            ? isActive
                              ? "bg-emerald-50 text-[#007A3D] border-emerald-200"
                              : "bg-emerald-400/20 text-[#A7F3D0] border-emerald-300/40"
                            : isActive
                              ? "bg-emerald-50 text-[#064E3B] border-emerald-200"
                              : "bg-white/15 text-white border-white/25";

                      return (
                        <li key={item.path}>
                          <Link
                            href={item.path}
                            onClick={() => {
                              if (
                                typeof window !== "undefined" &&
                                window.innerWidth < 1024
                              ) {
                                setSidebarWithPersist(false);
                              }
                            }}
                            className={`flex items-center justify-between gap-2 px-3 h-9 rounded-xl transition-all duration-150 ${
                              isActive
                                ? "bg-white text-[#064E3B] font-bold shadow-[0_2px_10px_rgba(0,0,0,0.22)] ring-1 ring-white/80"
                                : "text-white/95 font-medium hover:bg-white/12 hover:text-white"
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <AdminNavIcon
                                route={item.path}
                                className={`w-[17px] h-[17px] shrink-0 ${
                                  isActive ? "text-[#007A3D]" : "text-[#6EE7B7]"
                                }`}
                              />
                              <span className="truncate">{item.name}</span>
                            </span>
                            {item.badge && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border leading-none shrink-0 ${badgeStyle}`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </nav>

          {/* Crisp HD User Footer Panel */}
          <div className="p-3.5 border-t border-white/15 bg-[#062E1D]/90 backdrop-blur-md text-xs shrink-0">
            <div className="mb-2.5 px-1 min-w-0">
              <p className="font-bold text-white truncate text-[13px] leading-tight">
                {user?.email || "admin@assunnah.org"}
              </p>
              <p className="text-[11.5px] font-semibold text-[#86EFAC] mt-0.5 truncate">
                {user?.role || "admin"}
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="w-full text-center bg-white/15 hover:bg-rose-600 hover:text-white hover:border-rose-400 text-white h-8.5 px-3 rounded-xl font-semibold transition-colors text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-white/25 shadow-xs"
            >
              {t("logout")}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Header with Breadcrumbs & Global Search */}
        <header className="bg-[#F6FBF7]/90 backdrop-blur-sm px-4 sm:px-6 h-14 flex justify-between items-center border-b border-[#0F2920]/10 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            {/* Animated Three-Dot Pill Toggle Button (Desktop + Mobile) */}
            <button
              type="button"
              onClick={() => setSidebarWithPersist((prev) => !prev)}
              aria-expanded={sidebarOpen}
              aria-label={sidebarOpen ? "মেনু বন্ধ করুন" : "মেনু খুলুন"}
              title={sidebarOpen ? "মেনু বন্ধ করুন" : "মেনু খুলুন"}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold transition-all duration-200 cursor-pointer active:scale-95 shrink-0 ${
                sidebarOpen
                  ? "bg-[#0B4D30] text-white border-[#09472C] shadow-sm"
                  : "bg-[#ECF7F0] hover:bg-[#DCF2E4] text-[#064E3B] border-[#007A3D]/20 shadow-xs"
              }`}
            >
              <span className="relative w-4 h-4 flex items-center justify-center">
                {sidebarOpen ? (
                  <svg
                    className="w-4 h-4 transition-transform duration-200 rotate-90"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.2"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                ) : (
                  <svg
                    className="w-4 h-4 transition-transform duration-200"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="5.5" r="2" />
                    <circle cx="12" cy="12" r="2" />
                    <circle cx="12" cy="18.5" r="2" />
                  </svg>
                )}
              </span>
              <span className="hidden sm:inline">মেনু</span>
            </button>

            {/* Breadcrumb Trail */}
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs text-[#4B6358] truncate"
            >
              <Link
                href="/admin"
                className="hover:text-[#007A3D] font-medium flex items-center gap-1.5 transition-colors"
              >
                <KhatamMark className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                <span className="hidden sm:inline">{t("portalTitle")}</span>
              </Link>
              {pathSegments.map((segment, index) => {
                const isLast = index === pathSegments.length - 1;
                const pathUrl = `/admin/${pathSegments.slice(0, index + 1).join("/")}`;
                const label = breadcrumbNameMap[segment] || segment;

                return (
                  <React.Fragment key={pathUrl}>
                    <span className="text-[#0F2920]/25">/</span>
                    {isLast ? (
                      <span className="font-semibold text-[#0F2920] truncate">
                        {label}
                      </span>
                    ) : (
                      <Link
                        href={pathUrl}
                        className="hover:text-[#007A3D] transition-colors truncate"
                      >
                        {label}
                      </Link>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          {/* Search Bar & Actions */}
          <div className="flex items-center gap-2.5">
            {/* Quick Global Search */}
            <div className="relative hidden md:block">
              <div className="relative flex items-center">
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="মডিউল খুঁজুন"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 200)}
                  className="w-52 lg:w-64 pl-8 pr-14 h-9 bg-[#FAF7F1] hover:bg-white focus:bg-white border border-[#0F2920]/15 focus:border-[#007A3D] rounded-lg text-xs text-[#0F2920] placeholder-[#4B6358] focus:outline-none focus:ring-2 focus:ring-[#007A3D]/20 transition-colors"
                />
                <svg
                  className="w-3.5 h-3.5 absolute left-2.5 text-[#4B6358] pointer-events-none"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <kbd className="absolute right-2 px-1.5 py-0.5 text-[10px] font-mono text-[#264A3D] font-medium bg-[#EFE9DF] border border-[#0F2920]/12 rounded pointer-events-none">
                  Ctrl+K
                </kbd>
              </div>

              {/* Search Results Dropdown */}
              {searchFocused && searchQuery.trim() && (
                <div className="absolute right-0 top-full mt-1.5 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-[0_12px_32px_-4px_rgba(15,41,32,0.14)] border border-[#0F2920]/12 py-1.5 z-50">
                  <div className="px-3 py-1 text-[11px] font-medium text-[#4B6358]">
                    ম্যাচিং মডিউল ({allFilteredItems.length})
                  </div>
                  {allFilteredItems.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-[#4B6358]">
                      কোন ফলাফল পাওয়া যায়নি
                    </div>
                  ) : (
                    <ul className="max-h-60 overflow-y-auto">
                      {allFilteredItems.slice(0, 6).map((item) => (
                        <li key={item.path}>
                          <Link
                            href={item.path}
                            className="flex items-center gap-2.5 px-3 py-2 hover:bg-[#EEF5F1] text-xs text-[#0F2920] hover:text-[#005C2E] transition-colors font-medium"
                          >
                            <AdminNavIcon
                              route={item.path}
                              className="w-4 h-4 text-[#007A3D]"
                            />
                            <span>{item.name}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Public Site View */}
            <Link
              href="/bn"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 text-xs text-[#1E3A2F] hover:text-[#005C2E] bg-[#FAF7F1] hover:bg-[#EEF5F1] px-3 rounded-lg border border-[#0F2920]/15 transition-colors font-medium"
            >
              <span>ওয়েবসাইট</span>
              <ExternalLinkIcon className="w-3.5 h-3.5" />
            </Link>

            {/* Logout Button */}
            <button
              onClick={handleLogout}
              className="h-9 text-xs font-semibold text-[#991B1B] hover:text-[#7F1D1D] bg-[#FEF2F2] hover:bg-[#FEE2E2] px-3 rounded-lg border border-[#B91C1C]/20 transition-colors cursor-pointer flex items-center gap-1"
            >
              {t("logout")}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="p-4 sm:p-6 lg:p-8 flex-1">{children}</main>
      </div>
    </div>
  );
}

export default function AdminLayout({
  children,
  districtCircularsEnabled = false,
}: {
  children: React.ReactNode;
  districtCircularsEnabled?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isPublicAuthRoute =
    pathname === "/admin/login" || pathname === "/admin/totp-setup";
  const [user, setUser] = useState<AdminUserSession | null>(null);
  const [checking, setChecking] = useState(!isPublicAuthRoute);

  useEffect(() => {
    let isMounted = true;

    if (isPublicAuthRoute) {
      return;
    }

    async function checkAuth() {
      try {
        const headers: Record<string, string> = {};
        const localToken =
          typeof window !== "undefined"
            ? localStorage.getItem("token") ||
              localStorage.getItem("admin_token")
            : null;
        if (localToken) {
          headers["Authorization"] = `Bearer ${localToken}`;
        }

        const res = await fetch("/api/auth/admin/me", {
          credentials: "include",
          headers,
        });

        if (!res.ok) {
          router.push("/admin/login");
          return;
        }

        const data = await res.json();
        if (data?.user) {
          if (isMounted) {
            setUser(data.user);
            if (
              data.user.mustChangePassword === true &&
              pathname !== "/admin/change-password"
            ) {
              router.push("/admin/change-password");
              return;
            }
            if (
              data.user.totpEnabled === false &&
              pathname !== "/admin/totp-setup" &&
              pathname !== "/admin/change-password"
            ) {
              router.push("/admin/totp-setup");
              return;
            }
            setChecking(false);
          }
        } else {
          router.push("/admin/login");
        }
      } catch {
        router.push("/admin/login");
      }
    }

    checkAuth();

    return () => {
      isMounted = false;
    };
  }, [pathname, isPublicAuthRoute, router]);

  const handleLogout = async () => {
    try {
      const headers: Record<string, string> = {};
      const csrfToken = getCsrfToken();
      if (csrfToken) {
        headers["x-csrf-token"] = csrfToken;
      }
      const localToken =
        typeof window !== "undefined"
          ? localStorage.getItem("token") || localStorage.getItem("admin_token")
          : null;
      if (localToken) {
        headers["Authorization"] = `Bearer ${localToken}`;
      }
      await fetch("/api/auth/admin/logout", {
        method: "POST",
        credentials: "include",
        headers,
      });
    } catch {
      // ignore
    } finally {
      if (typeof window !== "undefined") {
        localStorage.removeItem("token");
        localStorage.removeItem("admin_token");
      }
      setUser(null);
      router.push("/admin/login");
    }
  };

  if (isPublicAuthRoute) {
    return (
      <html
        lang="bn"
        className={`${notoSerif.variable} admin-font-root antialiased`}
      >
        <head>
          <title>আস্-সুন্নাহ ফাউন্ডেশন | অ্যাডমিন পোর্টাল লগইন</title>
          <link
            rel="preload"
            href="/fonts/UbuntuSans.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
          <link
            rel="preload"
            href="/fonts/Bornomala-Regular.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
          <link
            rel="preload"
            href="/fonts/Bornomala-Bold.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        </head>
        <body className="admin-font-root antialiased font-sans bg-[#F6FBF7] text-[#0F2920]">
          <NextIntlClientProvider messages={bnMessages} locale="bn">
            {children}
          </NextIntlClientProvider>
        </body>
      </html>
    );
  }

  if (checking) {
    return (
      <html
        lang="bn"
        className={`${notoSerif.variable} admin-font-root antialiased`}
      >
        <head>
          <title>নিরাপত্তা যাচাই | আস্-সুন্নাহ ফাউন্ডেশন</title>
          <link
            rel="preload"
            href="/fonts/UbuntuSans.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
          <link
            rel="preload"
            href="/fonts/Bornomala-Regular.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
          <link
            rel="preload"
            href="/fonts/Bornomala-Bold.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        </head>
        <body className="admin-font-root antialiased font-sans bg-[#F6FBF7] text-[#0F2920] flex items-center justify-center min-h-screen">
          <div className="flex flex-col items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#EEF5F1] border border-[#007A3D]/25 flex items-center justify-center text-[#007A3D]">
              <KhatamMark className="w-5 h-5" />
            </div>
            <p className="text-xs text-[#264A3D] font-medium">
              নিরাপত্তা যাচাই করা হচ্ছে
            </p>
          </div>
        </body>
      </html>
    );
  }

  return (
    <html
      lang="bn"
      className={`${notoSerif.variable} admin-font-root antialiased`}
    >
      <head>
        <title>আস্-সুন্নাহ ফাউন্ডেশন | অ্যাডমিন কন্ট্রোল সেন্টার</title>
        <link
          rel="preload"
          href="/fonts/UbuntuSans.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/Bornomala-Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/Bornomala-Bold.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="admin-font-root antialiased font-sans">
        <NextIntlClientProvider messages={bnMessages} locale="bn">
          <AdminSidebarAndContent
            user={user}
            pathname={pathname}
            handleLogout={handleLogout}
            districtCircularsEnabled={districtCircularsEnabled}
          >
            {children}
          </AdminSidebarAndContent>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
