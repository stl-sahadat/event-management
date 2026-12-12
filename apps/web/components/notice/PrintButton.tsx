"use client";

import React from "react";
import { useTranslations } from "next-intl";

export default function PrintButton() {
  const t = useTranslations("Notice");

  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== "undefined") {
          window.print();
        }
      }}
      className="no-print inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border/80 bg-white hover:bg-surface-subtle text-foreground text-xs sm:text-sm font-semibold transition-all min-h-[44px] shadow-xs cursor-pointer"
      title={t("printNotice")}
      aria-label={t("printNotice")}
    >
      <svg
        className="w-4 h-4 text-primary"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
        />
      </svg>
      <span>{t("printNotice")}</span>
    </button>
  );
}
