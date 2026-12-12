"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AsSunnahLogo } from "./AsSunnahLogo";
import { useLocaleSwitch } from "./LocaleSwitchProvider";
import { getHomeHref, getLocalePrefix } from "@/lib/locale-path";

interface NavChild {
  href: string;
  label: string;
  desc?: string;
}

interface NavItem {
  href: string;
  label: string;
  children?: NavChild[];
}

export default function Header({
  districtCircularsEnabled = false,
}: {
  districtCircularsEnabled?: boolean;
}) {
  const t = useTranslations("Navigation");
  const pathname = usePathname();
  const { locale, switchLocale } = useLocaleSwitch();
  const isBn = locale === "bn";
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const localePrefix = getLocalePrefix(locale);
  const homeHref = getHomeHref(locale);
  const normalizedPath = (pathname || "/").replace(/^\/bn(?=\/|$)/, "") || "/";
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [hiddenPath, setHiddenPath] = useState<string | null>(null);
  const [hoveredState, setHoveredState] = useState<{ path: string; href: string } | null>(null);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>(null);

  const open = openPath === normalizedPath;
  const visible = hiddenPath !== normalizedPath;
  const hoveredMenu =
    hoveredState?.path === normalizedPath ? hoveredState.href : null;

  const setOpen = React.useCallback(
    (next: boolean) => setOpenPath(next ? normalizedPath : null),
    [normalizedPath],
  );
  const setVisible = React.useCallback(
    (next: boolean) => setHiddenPath(next ? null : normalizedPath),
    [normalizedPath],
  );
  const setHoveredMenu = React.useCallback(
    (href: string | null) =>
      setHoveredState(href ? { path: normalizedPath, href } : null),
    [normalizedPath],
  );

  const navLinks: NavItem[] = [
    { href: homeHref, label: t("home") },
    {
      href: `${localePrefix}/about`,
      label: t("about"),
    },
    {
      href: `${localePrefix}/events`,
      label: t("events"),
      children: [
        {
          href: `${localePrefix}/events`,
          label: isEn ? "Upcoming & Ongoing Events" : isAr ? "الفعاليات الجارية والقادمة" : "চলমান ও আসন্ন ইভেন্ট",
        },
        {
          href: `${localePrefix}/events/calendar`,
          label: t("eventCalendar"),
        },
        {
          href: `${localePrefix}/events/archive`,
          label: isEn ? "Past Events" : isAr ? "أرشيف الفعاليات" : "পূর্ববর্তী ইভেন্ট",
        },
        {
          href: `${localePrefix}/events/status`,
          label: isEn ? "Track Application" : isAr ? "تتبع الطلب" : "আবেদন যাচাই",
        },
        {
          href: `${localePrefix}/check-in`,
          label: isEn ? "Venue QR Check-In" : isAr ? "تسجيل الحضور QR" : "ভেন্যু QR চেক-ইন",
        },
      ],
    },
    {
      href: `${localePrefix}/gallery`,
      label: t("gallery"),
      children: [
        {
          href: `${localePrefix}/gallery?tab=photos`,
          label: isEn ? "Photos" : isAr ? "الصور" : "ছবি",
        },
        {
          href: `${localePrefix}/gallery?tab=videos`,
          label: isEn ? "Videos" : isAr ? "الفيديو" : "ভিডিও",
        },
      ],
    },
    {
      href: `${localePrefix}/resources`,
      label: t("resources"),
    },
    {
      href: `${localePrefix}/blog`,
      label: isEn ? "Blog" : isAr ? "المدونة" : "ব্লগ",
    },
    {
      href: `${localePrefix}/notice`,
      label: t("notice"),
      children: [
        {
          href: `${localePrefix}/notice`,
          label: isEn ? "All Notices" : isAr ? "جميع الإعلانات" : "সকল নোটিশ",
        },
        {
          href: `${localePrefix}/notice?category=URGENT`,
          label: isEn ? "Urgent Announcements" : isAr ? "إعلانات عاجلة" : "জরুরি ঘোষণা",
        },
        {
          href: `${localePrefix}/notice?category=EXAM`,
          label: isEn ? "Exams & Classes" : isAr ? "الاختبارات والدروس" : "পরীক্ষা ও ক্লাস",
        },
        {
          href: `${localePrefix}/notice?category=GENERAL`,
          label: isEn ? "General Notices" : isAr ? "إعلانات عامة" : "সাধারণ",
        },
        ...(districtCircularsEnabled
          ? [
              {
                href: `${localePrefix}/circulars`,
                label: isEn ? "Training Circulars" : isAr ? "نشرات التدريب" : "প্রশিক্ষণ সার্কুলার",
              },
            ]
          : []),
      ],
    },
    { href: `${localePrefix}/contact`, label: t("contact") },
  ];

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y <= 24) {
        setVisible(true);
      } else if (y > lastY + 4 && !open) {
        setVisible(false);
        setHoveredMenu(null);
      } else if (y < lastY - 4) {
        setVisible(true);
      }
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [open, setHoveredMenu, setVisible]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setHoveredMenu(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [open, setHoveredMenu, setOpen]);

  if (
    pathname?.startsWith("/admin") ||
    /^\/(?:(bn|en|ar)\/)?trainee(?:\/|$)/.test(pathname || "")
  ) {
    return null;
  }

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-transform duration-300 ease-out ${
        visible ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      {/* Bright Pearl Frosted Glass Bar: Crisp contrast over dark Hero & clean on scroll */}
      <div className="w-full bg-white/90 backdrop-blur-xl border-b border-emerald-950/10 px-4 sm:px-6 lg:px-8 py-3 shadow-[0_6px_28px_-6px_rgba(0,46,41,0.12)]">
        <div className="mx-auto w-full max-w-7xl flex items-center justify-between gap-4">
          {/* 1. Left: Official As-Sunnah Logo */}
          <Link
            href={homeHref}
            aria-label={isEn ? "As-Sunnah Foundation Home" : "আস-সুন্নাহ ফাউন্ডেশন হোম"}
            className="flex items-center gap-2 shrink-0 transition-opacity hover:opacity-90 cursor-pointer"
          >
            <AsSunnahLogo />
          </Link>

          {/* 2. Center: Desktop Horizontal Navigation Links with Hover Dropdowns */}
          <nav
            className="hidden lg:flex items-center gap-4 xl:gap-6 text-[14.5px] xl:text-[15.5px] font-normal text-ink"
            aria-label={isEn ? "Main Navigation" : isAr ? "التنقل الرئيسي" : "প্রধান নেভিগেশন"}
          >
            {navLinks.map((item) => {
              const isActive =
                item.href === homeHref
                  ? normalizedPath === "/" || normalizedPath === homeHref
                  : normalizedPath === item.href ||
                    normalizedPath.startsWith(item.href + "/") ||
                    Boolean(
                      item.children?.some((c) =>
                        normalizedPath.startsWith(c.href.split("#")[0]),
                      ),
                    );
              const isOpen = hoveredMenu === item.href;

              return (
                <div
                  key={item.href}
                  className="relative"
                  onMouseEnter={() =>
                    item.children && setHoveredMenu(item.href)
                  }
                  onMouseLeave={() => setHoveredMenu(null)}
                >
                  <Link
                    href={item.href}
                    prefetch={false}
                    className={`inline-flex items-center gap-1 transition-all duration-150 py-1.5 border-b-2 cursor-pointer whitespace-nowrap leading-6 ${
                      isActive
                        ? "text-brand-600 font-normal border-brand-600"
                        : "border-transparent text-ink hover:text-brand-600 hover:border-brand-600/40"
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.children && (
                      <svg
                        className={`size-3.5 transition-transform duration-150 ${
                          isOpen ? "rotate-180 text-brand-600" : "text-muted"
                        }`}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    )}
                  </Link>

                  {/* Frosted Glassmorphic Hover Dropdown Panel with Animated Color Sweep */}
                  {item.children && isOpen && (
                    <div className="absolute left-0 top-full pt-2.5 w-64 z-50">
                      <div className="animate-dropdown-glass rounded-2xl border border-white/70 bg-white/88 backdrop-blur-2xl p-1.5 shadow-[0_20px_50px_-12px_rgba(0,46,41,0.22),0_4px_16px_-4px_rgba(0,46,41,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] ring-1 ring-emerald-950/5 space-y-0.5">
                        {item.children.map((child) => {
                          const childPath = child.href.split("?")[0];
                          const hasQuery = child.href.includes("?");
                          const isChildActive = !hasQuery && pathname === childPath;
                          return (
                            <Link
                              key={child.href}
                              href={child.href}
                              prefetch={false}
                              onClick={() => setHoveredMenu(null)}
                              className="group/item relative overflow-hidden flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 transition-all duration-300"
                            >
                              {/* Animated Left-to-Right Emerald Color Sweep on Hover */}
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-0 origin-left bg-gradient-to-r from-[#006648] via-[#007A52] to-[#008E48] transition-all duration-300 ease-out ${
                                  isChildActive
                                    ? "opacity-100 scale-x-100"
                                    : "opacity-0 scale-x-0 group-hover/item:opacity-100 group-hover/item:scale-x-100"
                                }`}
                              />
                              <span
                                className={`relative z-10 text-[14px] font-semibold transition-colors duration-300 ${
                                  isChildActive
                                    ? "text-white"
                                    : "text-[#062E22] group-hover/item:text-white"
                                }`}
                              >
                                {child.label}
                              </span>
                              <span
                                aria-hidden="true"
                                className={`relative z-10 text-xs font-bold transition-all duration-300 ${
                                  isChildActive
                                    ? "text-lime-200 opacity-100 translate-x-0"
                                    : "text-lime-200 opacity-0 -translate-x-2 group-hover/item:opacity-100 group-hover/item:translate-x-0"
                                }`}
                              >
                                →
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* 3. Right: Utility Actions (Language Pill, Trainee Icon, Portal CTA & Mobile Toggle) */}
          <div className="flex items-center gap-2.5">
            <div
              className="hidden sm:inline-flex items-center rounded-xl bg-sand/80 p-0.5 text-xs border border-gray-200"
              role="group"
              aria-label={isEn ? "Language" : "ভাষা"}
            >
              <button
                type="button"
                onClick={() => switchLocale("bn")}
                aria-pressed={isBn}
                className={`rounded-lg px-2.5 py-1 font-bold transition-colors cursor-pointer ${
                  isBn
                    ? "bg-brand-600 text-white shadow-2xs"
                    : "text-muted hover:text-brand-900"
                }`}
                title="বাংলা"
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => switchLocale("en")}
                aria-pressed={isEn}
                className={`rounded-lg px-2 py-1 font-semibold transition-colors cursor-pointer ${
                  isEn
                    ? "bg-brand-600 text-white shadow-2xs"
                    : "text-muted hover:text-brand-900"
                }`}
                title="English"
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => switchLocale("ar")}
                aria-pressed={isAr}
                lang="ar"
                className={`rounded-lg px-2.5 py-1 font-bold transition-colors cursor-pointer ${
                  isAr
                    ? "bg-brand-600 text-white shadow-2xs"
                    : "text-muted hover:text-brand-900"
                }`}
                title="العربية"
              >
                العربية
              </button>
            </div>
            <Link
              href={`${localePrefix}/trainee/login`}
              className="inline-flex items-center justify-center size-9 rounded-xl bg-amber-100/80 hover:bg-amber-100 text-amber-900 border border-amber-300/50 transition-colors active:scale-95 cursor-pointer shadow-2xs"
              aria-label={isEn ? "Trainee Login" : "প্রশিক্ষণার্থী লগইন"}
              title={isEn ? "Trainee Login" : "প্রশিক্ষণার্থী লগইন"}
            >
              <svg
                className="size-4.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </Link>

            <Link
              href={`${localePrefix}/trainee`}
              className="btn-glint-primary inline-flex items-center justify-center px-4 py-2 rounded-xl bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white font-medium text-sm sm:text-[15px] shadow-[0_4px_14px_rgba(0,122,61,0.24)] cursor-pointer whitespace-nowrap"
            >
              <span>{t("traineePortal") || (isEn ? "Trainee Portal" : "প্রশিক্ষণার্থী পোর্টাল")}</span>
            </Link>

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setOpen(!open)}
              className="lg:hidden p-2 rounded-xl text-ink/80 hover:bg-sand/40 active:scale-95 transition cursor-pointer"
              aria-label={
                open
                  ? isEn
                    ? "Close menu"
                    : "মেনু বন্ধ করুন"
                  : isEn
                    ? "Open menu"
                    : "মেনু খুলুন"
              }
              aria-expanded={open}
            >
              {open ? (
                <svg
                  className="size-6 text-brand-900"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              ) : (
                <svg
                  className="size-6 text-brand-900"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Floating Dropdown Card */}
      {open && (
        <div className="lg:hidden mt-1 mx-auto w-full px-3 sm:px-6">
          <div className="rounded-2xl bg-white border border-sand/90 shadow-2xl p-5 space-y-2 max-h-[80vh] overflow-y-auto">
            <nav
              className="space-y-1"
              aria-label={isEn ? "Mobile navigation" : "মোবাইল নেভিগেশন"}
            >
              {navLinks.map((item) => {
                const isActive =
                  item.href === homeHref
                    ? normalizedPath === "/" || normalizedPath === homeHref
                    : normalizedPath === item.href ||
                      normalizedPath.startsWith(item.href + "/");
                const isExpanded = mobileExpanded === item.href;

                return (
                  <div key={item.href}>
                    <div className="flex items-center justify-between">
                      <Link
                        href={item.href}
                        prefetch={false}
                        onClick={() => setOpen(false)}
                        className={`flex-1 flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? "bg-sand/80 text-brand-950 font-bold border-l-4 border-lime-500 rounded-l-none"
                            : "text-ink/85 hover:bg-sand/40 hover:text-brand-900"
                        }`}
                      >
                        <span>{item.label}</span>
                      </Link>
                      {item.children && (
                        <button
                          type="button"
                          onClick={() =>
                            setMobileExpanded(isExpanded ? null : item.href)
                          }
                          className="p-2.5 text-muted hover:text-brand-800"
                          aria-label={
                            isEn
                              ? `${item.label} submenu`
                              : `${item.label} সাবমেনু`
                          }
                        >
                          <svg
                            className={`size-4 transition-transform ${
                              isExpanded ? "rotate-180" : ""
                            }`}
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                          >
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </button>
                      )}
                    </div>
                    {item.children && isExpanded && (
                      <div className="ml-4 mt-1 space-y-1 border-l-2 border-lime-500/40 pl-3">
                        {item.children.map((child) => (
                          <Link
                            key={child.href}
                            href={child.href}
                            prefetch={false}
                            onClick={() => setOpen(false)}
                            className="block rounded-lg px-3 py-2 text-xs font-semibold text-ink/80 hover:bg-lime-100/60 hover:text-brand-900"
                          >
                            {child.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-sand/80 flex items-center gap-2.5">
              <div
                className="inline-flex items-center rounded-xl bg-sand/80 p-0.5 text-xs border border-gray-200 shrink-0"
                role="group"
                aria-label={isEn ? "Language" : "ভাষা"}
              >
                <button
                  type="button"
                  onClick={() => {
                    switchLocale("bn");
                    setOpen(false);
                  }}
                  aria-pressed={isBn}
                  className={`rounded-lg px-2.5 py-2 font-bold transition-colors cursor-pointer ${
                    isBn
                      ? "bg-brand-600 text-white shadow-2xs"
                      : "text-muted hover:text-brand-900"
                  }`}
                >
                  বাংলা
                </button>
                <button
                  type="button"
                  onClick={() => {
                    switchLocale("en");
                    setOpen(false);
                  }}
                  aria-pressed={isEn}
                  className={`rounded-lg px-2 py-2 font-semibold transition-colors cursor-pointer ${
                    isEn
                      ? "bg-brand-600 text-white shadow-2xs"
                      : "text-muted hover:text-brand-900"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    switchLocale("ar");
                    setOpen(false);
                  }}
                  aria-pressed={isAr}
                  lang="ar"
                  className={`rounded-lg px-2.5 py-2 font-bold transition-colors cursor-pointer ${
                    isAr
                      ? "bg-brand-600 text-white shadow-2xs"
                      : "text-muted hover:text-brand-900"
                  }`}
                >
                  العربية
                </button>
              </div>
              <Link
                href={`${localePrefix}/trainee`}
                onClick={() => setOpen(false)}
                className="btn-glint-primary flex-1 inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#008E48] to-[#006648] text-white font-bold text-xs shadow-[0_4px_12px_rgba(0,122,61,0.22)] text-center"
              >
                {t("traineePortal") || (isEn ? "Trainee Portal" : "প্রশিক্ষণার্থী পোর্টাল")}
              </Link>
              <Link
                href="/admin/login"
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-sand bg-sand/40 text-brand-900 font-bold text-xs text-center"
              >
                {isEn ? "Admin" : "অ্যাডমিন"}
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
