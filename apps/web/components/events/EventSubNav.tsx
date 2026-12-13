"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { FilterSelector } from "@/components/ui/FilterSelector";
import { getLocalePrefix } from "@/lib/locale-path";

interface EventSubNavProps {
  locale: string;
}

export default function EventSubNav({ locale }: EventSubNavProps) {
  const pathname = usePathname() || "";
  const activeLocale = useLocale() || locale;
  const baseLocale =
    activeLocale === "en" || activeLocale === "ar" ? activeLocale : "bn";
  const isEn = baseLocale === "en";
  const base = `${getLocalePrefix(baseLocale)}/events`;
  const normalizedPath = pathname.replace(/^\/bn(?=\/|$)/, "") || "/";

  const tabs = [
    {
      href: base,
      label: isEn ? "Upcoming Events" : "চলমান ও আসন্ন ইভেন্ট",
      exact: true,
      icon: (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
        </svg>
      ),
    },
    {
      href: `${base}/calendar`,
      label: isEn ? "Event Calendar" : "ইভেন্ট ক্যালেন্ডার",
      exact: false,
      icon: (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      ),
    },
    {
      href: `${base}/archive`,
      label: isEn ? "Past Events" : "সম্পন্ন ইভেন্ট আর্কাইভ",
      exact: false,
      icon: (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="5" rx="1" />
          <path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
        </svg>
      ),
    },
    {
      href: `${base}/status`,
      label: isEn ? "Track Application" : "আবেদন যাচাই",
      exact: false,
      icon: (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.35-4.35" />
        </svg>
      ),
    },
  ];

  const activeTab =
    tabs.find((tab) =>
      tab.exact ? normalizedPath === tab.href : normalizedPath.startsWith(tab.href),
    ) ?? tabs[0];

  const options = tabs.map((tab) => ({
    id: tab.href,
    label: tab.label,
    href: tab.href,
    icon: tab.icon,
  }));

  return (
    <div className="hidden md:block bg-white border-b border-slate-200/45 shadow-[0_2px_12px_rgba(0,122,61,0.04)]">
      <div className="container-site py-3">
        <nav aria-label={isEn ? "Event Navigation" : "ইভেন্ট সাব-মেনু"}>
          <FilterSelector
            options={options}
            value={activeTab.href}
            variant="subnav"
            ariaLabel={isEn ? "Event Navigation" : "ইভেন্ট সাব-মেনু"}
          />
        </nav>
      </div>
    </div>
  );
}
