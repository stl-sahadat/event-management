"use client";
import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";

export default function ConsentNotice() {
  const [show, setShow] = useState(false);
  const t = useTranslations("Consent");

  useEffect(() => {
    try {
      const consent = localStorage.getItem("consent");
      if (consent) return;

      const onInteract = () => {
        setShow(true);
        cleanup();
      };
      const cleanup = () => {
        window.removeEventListener("scroll", onInteract);
        window.removeEventListener("click", onInteract);
        window.removeEventListener("keydown", onInteract);
      };

      window.addEventListener("scroll", onInteract, {
        passive: true,
        once: true,
      });
      window.addEventListener("click", onInteract, {
        passive: true,
        once: true,
      });
      window.addEventListener("keydown", onInteract, {
        passive: true,
        once: true,
      });

      // Fallback timer for stationary visitors
      const timer = setTimeout(() => setShow(true), 6000);

      return () => {
        cleanup();
        clearTimeout(timer);
      };
    } catch {}
  }, []);

  const accept = () => {
    try {
      localStorage.setItem("consent", "accepted");
    } catch {}
    setShow(false);
  };

  if (!show) return null;

  return (
    <aside
      aria-label="Cookie consent"
      className="fixed bottom-0 inset-x-0 p-3 sm:p-4 bg-charcoal-900/95 text-white backdrop-blur shadow-2xl z-50 transition-all"
    >
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
        <span className="text-charcoal-200 text-center sm:text-left">
          {t("message")}
        </span>
        <button
          onClick={accept}
          className="shrink-0 bg-primary-600 hover:bg-primary-700 text-white font-medium px-4 py-1.5 rounded-lg text-sm transition-colors cursor-pointer"
        >
          {t("accept")}
        </button>
      </div>
    </aside>
  );
}
