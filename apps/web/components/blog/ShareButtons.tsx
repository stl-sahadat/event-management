"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";

interface ShareButtonsProps {
  title: string;
}

export default function ShareButtons({ title }: ShareButtonsProps) {
  const t = useTranslations("Blog");
  const [copied, setCopied] = useState(false);

  const handleCopyLink = async () => {
    if (typeof window !== "undefined") {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        // fallback
      }
    }
  };

  const handleShareFacebook = () => {
    if (typeof window !== "undefined") {
      const url = encodeURIComponent(window.location.href);
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${url}`,
        "_blank",
        "noopener,noreferrer",
      );
    }
  };

  const handleShareTwitter = () => {
    if (typeof window !== "undefined") {
      const url = encodeURIComponent(window.location.href);
      const text = encodeURIComponent(title);
      window.open(
        `https://twitter.com/intent/tweet?url=${url}&text=${text}`,
        "_blank",
        "noopener,noreferrer",
      );
    }
  };

  const handleShareWhatsApp = () => {
    if (typeof window !== "undefined") {
      const text = encodeURIComponent(`${title}\n${window.location.href}`);
      window.open(
        `https://api.whatsapp.com/send?text=${text}`,
        "_blank",
        "noopener,noreferrer",
      );
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-bold text-foreground-muted mr-1">
        {t("shareArticle")}:
      </span>

      <button
        type="button"
        onClick={handleShareFacebook}
        aria-label="Share on Facebook"
        className="w-10 h-10 rounded-xl bg-surface-subtle hover:bg-blue-50 text-blue-600 hover:text-blue-700 border border-border/80 flex items-center justify-center transition-all min-h-[44px] min-w-[44px] cursor-pointer"
        title="Facebook এ শেয়ার করুন"
      >
        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      </button>

      <button
        type="button"
        onClick={handleShareTwitter}
        aria-label="Share on X"
        className="w-10 h-10 rounded-xl bg-surface-subtle hover:bg-slate-100 text-foreground-muted hover:text-foreground border border-border/80 flex items-center justify-center transition-all min-h-[44px] min-w-[44px] cursor-pointer"
        title="X এ শেয়ার করুন"
      >
        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </button>

      <button
        type="button"
        onClick={handleShareWhatsApp}
        aria-label="Share on WhatsApp"
        className="w-10 h-10 rounded-xl bg-surface-subtle hover:bg-emerald-50 text-emerald-600 hover:text-emerald-700 border border-border/80 flex items-center justify-center transition-all min-h-[44px] min-w-[44px] cursor-pointer"
        title="WhatsApp এ শেয়ার করুন"
      >
        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
          <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z" />
        </svg>
      </button>

      <button
        type="button"
        onClick={handleCopyLink}
        className="px-3.5 py-2 rounded-xl bg-surface-subtle hover:bg-primary-surface text-foreground-muted hover:text-primary border border-border/80 flex items-center gap-1.5 text-xs font-semibold transition-all min-h-[44px] cursor-pointer"
        title={t("copyLink")}
      >
        <span>{copied ? t("copiedLink") : t("copyLink")}</span>
      </button>
    </div>
  );
}
