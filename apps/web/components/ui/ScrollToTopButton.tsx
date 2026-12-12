"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Floating bottom-right scroll-to-top button that smoothly scrolls to the page header.
 */
export function ScrollToTopButton({ ariaLabel = "উপরে যান" }: { ariaLabel?: string }) {
  const [visible, setVisible] = useState(false);
  const pathname = usePathname() || "";
  const isTraineeRoute =
    pathname.includes("/trainee") && !pathname.includes("/trainee/login");

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 280);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <button
      type="button"
      onClick={handleScrollTop}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`fixed ${
        isTraineeRoute ? "bottom-20 md:bottom-8" : "bottom-6 sm:bottom-8"
      } right-5 sm:right-8 z-40 w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white border border-white/30 shadow-[0_8px_28px_rgba(0,122,61,0.36)] hover:shadow-[0_12px_34px_rgba(0,122,61,0.5)] hover:-translate-y-1 active:scale-95 transition-all duration-300 flex items-center justify-center cursor-pointer focus-visible:ring-2 focus-visible:ring-[#008E48] focus-visible:ring-offset-2 focus-visible:outline-none ${
        visible
          ? "opacity-100 translate-y-0 pointer-events-auto"
          : "opacity-0 translate-y-4 pointer-events-none"
      }`}
    >
      <svg
        aria-hidden="true"
        className="w-5 h-5 sm:w-6 sm:h-6"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.4}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 19V5m0 0l-6 6m6-6l6 6"
        />
      </svg>
    </button>
  );
}

export default ScrollToTopButton;
