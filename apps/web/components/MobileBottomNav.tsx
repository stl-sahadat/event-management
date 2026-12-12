"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";

interface NavTab {
  href: string;
  label: string;
  matchExact?: boolean;
  icon: (active: boolean) => React.ReactNode;
}

export default function MobileBottomNav({
  locale = "bn",
  districtCircularsEnabled = true,
}: {
  locale?: string;
  districtCircularsEnabled?: boolean;
}) {
  const pathname = usePathname() || "";
  const activeLocale = useLocale() || locale;
  const baseLocale =
    activeLocale === "en" ? "en" : activeLocale === "ar" ? "ar" : "bn";
  const isEn = baseLocale === "en";
  const isAr = baseLocale === "ar";

  // Do not overlap specialized trainee portal or magic-link flows
  if (
    pathname.includes("/trainee") ||
    pathname.includes("/magic/") ||
    pathname.includes("/check-in")
  ) {
    return null;
  }

  const tabs: NavTab[] = [
    {
      href: `/${baseLocale}`,
      label: isEn ? "Home" : isAr ? "الرئيسية" : "হোম",
      matchExact: true,
      icon: (active) => (
        <svg
          className="w-5 h-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={active ? 2.3 : 1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z" />
        </svg>
      ),
    },
    {
      href: `/${baseLocale}/events`,
      label: isEn ? "Events" : isAr ? "الفعاليات" : "ইভেন্ট",
      icon: (active) => (
        <svg
          className="w-5 h-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={active ? 2.3 : 1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      ),
    },
    {
      href: `/${baseLocale}/events/calendar`,
      label: isEn ? "Calendar" : isAr ? "التقويم" : "ক্যালেন্ডার",
      matchExact: true,
      icon: (active) => (
        <svg
          className="w-5 h-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={active ? 2.3 : 1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      ),
    },
    ...(districtCircularsEnabled
      ? [
          {
            href: `/${baseLocale}/circulars`,
            label: isEn ? "Circulars" : isAr ? "النشرات" : "সার্কুলার",
            icon: (active: boolean) => (
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={active ? 2.3 : 1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <path d="M14 2v6h6M8 13h8M8 17h6" />
              </svg>
            ),
          },
        ]
      : []),
    {
      href: `/${baseLocale}/trainee`,
      label: isEn ? "Portal" : isAr ? "البوابة" : "পোর্টাল",
      icon: (active) => (
        <svg
          className="w-5 h-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={active ? 2.3 : 1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      ),
    },
  ];

  const isTabActive = (tab: NavTab) => {
    if (tab.matchExact) return pathname === tab.href;
    if (tab.href.endsWith("/events")) {
      return (
        pathname.startsWith(tab.href) &&
        !pathname.startsWith(`/${baseLocale}/events/calendar`)
      );
    }
    return pathname.startsWith(tab.href);
  };

  return (
    <nav
      aria-label={isEn ? "Mobile navigation" : "মোবাইল নেভিগেশন"}
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FDFEF6]/95 backdrop-blur-md border-t border-[#1B5F38]/20 shadow-[0_-8px_24px_-12px_rgba(14,56,30,0.2)] pb-[env(safe-area-inset-bottom)]"
    >
      <div
        className={`grid ${tabs.length === 5 ? "grid-cols-5" : "grid-cols-4"} gap-1 px-1.5 py-1.5`}
      >
        {tabs.map((tab) => {
          const active = isTabActive(tab);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              prefetch={false}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl min-h-[52px] transition-colors ${
                active
                  ? "bg-[#E8FBF0] text-[#004737] font-bold"
                  : "text-[#2B4A37] hover:bg-[#E8FBF0]/50 font-medium"
              }`}
            >
              {tab.icon(active)}
              <span className="text-[10px] leading-tight truncate max-w-full">
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
