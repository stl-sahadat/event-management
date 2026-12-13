"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";

export interface FilterSelectorOption {
  id: string;
  label: string;
  href?: string;
  icon?: React.ReactNode;
  count?: number;
}

interface FilterSelectorProps {
  options: FilterSelectorOption[];
  value: string;
  onChange?: (id: string) => void;
  prefixLabel?: string;
  ariaLabel?: string;
  variant?: "pill" | "subnav" | "emerald" | "clean";
  size?: "md" | "lg";
  className?: string;
  desktopClassName?: string;
  mobileClassName?: string;
  isRtl?: boolean;
  /** Render the compact dropdown popup on viewports below lg instead of md */
  mobileBreakpoint?: "md" | "lg";
}

/**
 * Shared filter/navigation selector that renders inline pills on desktop
 * and a single compact trigger pill opening a branded emerald/white popup on mobile.
 */
export function FilterSelector({
  options,
  value,
  onChange,
  prefixLabel,
  ariaLabel,
  variant = "pill",
  size = "md",
  className = "",
  desktopClassName = "",
  mobileClassName = "",
  isRtl = false,
  mobileBreakpoint = "md",
}: FilterSelectorProps) {
  const [open, setOpen] = useState(false);
  const [popupLayout, setPopupLayout] = useState<{
    left: number;
    width: number;
    openAbove: boolean;
  }>({ left: 0, width: 260, openAbove: false });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mobileTriggerWrapRef = useRef<HTMLDivElement | null>(null);
  const popupId = useId();

  const activeOption =
    options.find((opt) => opt.id === value) ?? options[0] ?? null;

  const updatePopupLayout = React.useCallback(() => {
    if (typeof window === "undefined" || !mobileTriggerWrapRef.current) return;
    const rect = mobileTriggerWrapRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const safeMargin = 16;
    const maxAllowedWidth = Math.max(200, vw - safeMargin * 2);
    const desiredWidth = Math.min(
      Math.max(rect.width, 260),
      Math.min(340, maxAllowedWidth),
    );

    const triggerCenter = rect.left + rect.width / 2;
    const preferRightAlign = isRtl
      ? triggerCenter >= vw * 0.35
      : triggerCenter > vw * 0.5;
    const idealViewportLeft = preferRightAlign
      ? rect.right - desiredWidth
      : rect.left;

    const clampedViewportLeft = Math.max(
      safeMargin,
      Math.min(idealViewportLeft, vw - desiredWidth - safeMargin),
    );

    const spaceBelow = vh - rect.bottom;
    const openAbove = spaceBelow < 240 && rect.top > 260;

    setPopupLayout({
      left: Math.round(clampedViewportLeft - rect.left),
      width: Math.round(desiredWidth),
      openAbove,
    });
  }, [isRtl]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    window.addEventListener("resize", updatePopupLayout);
    window.addEventListener("scroll", updatePopupLayout, { passive: true });
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("resize", updatePopupLayout);
      window.removeEventListener("scroll", updatePopupLayout);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, updatePopupLayout]);

  const handleSelect = (opt: FilterSelectorOption) => {
    setOpen(false);
    if (onChange) {
      onChange(opt.id);
    }
  };

  const desktopVisibility =
    variant === "subnav"
      ? mobileBreakpoint === "lg"
        ? "hidden lg:inline-flex"
        : "hidden md:inline-flex"
      : mobileBreakpoint === "lg"
        ? "hidden lg:flex"
        : "hidden md:flex";
  const mobileVisibility =
    mobileBreakpoint === "lg" ? "lg:hidden" : "md:hidden";

  const desktopActiveClass =
    variant === "clean"
      ? "bg-[#E2F5EB] text-[#006648] border border-[#008E48]/25 shadow-2xs"
      : variant === "subnav"
        ? "bg-gradient-to-r from-[#008E48] to-[#006648] text-white border-transparent shadow-[0_4px_14px_rgba(0,122,61,0.26)]"
        : "bg-gradient-to-r from-[#008E48] to-[#006648] text-white border-transparent shadow-[0_6px_16px_rgba(0,122,61,0.25)]";

  const desktopInactiveClass =
    variant === "clean"
      ? "bg-transparent text-[#0F2920]/75 border border-transparent hover:bg-white hover:text-[#006648] hover:border-slate-200/60"
      : variant === "subnav"
        ? "bg-transparent text-[#0F2920]/85 border border-transparent hover:bg-white hover:text-[#006648] hover:shadow-2xs"
        : "bg-[#F4F8F6] text-[#0F2920] border border-slate-200/80 hover:bg-[#E2F5EB] hover:text-[#006648] hover:border-[#008E48]/30";

  const desktopSizeClass =
    size === "lg"
      ? "px-5 sm:px-6 py-2.5 text-base sm:text-[17px] font-bold"
      : variant === "subnav"
        ? "px-4 py-2.5 text-xs sm:text-sm font-semibold min-h-[42px]"
        : "px-4 py-2 text-xs sm:text-sm font-semibold";

  const itemShapeClass = variant === "subnav" ? "rounded-xl" : "rounded-full";
  const desktopWrapperClass =
    variant === "subnav"
      ? `${desktopVisibility} items-center gap-1.5 flex-wrap p-1.5 rounded-2xl bg-[#F4F8F6] border border-slate-200/55 shadow-[0_2px_12px_rgba(0,122,61,0.04)] ${desktopClassName}`
      : `${desktopVisibility} items-center gap-2 flex-wrap ${desktopClassName}`;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Desktop Inline Pills / Segmented Subnav Tabs */}
      <div
        role="group"
        aria-label={ariaLabel}
        className={desktopWrapperClass}
      >
        {options.map((opt) => {
          const isActive = opt.id === value;
          const classes = `inline-flex items-center gap-2 ${itemShapeClass} whitespace-nowrap transition-all duration-200 cursor-pointer focus-visible:ring-2 focus-visible:ring-[#008E48] focus-visible:outline-none ${desktopSizeClass} ${
            isActive ? desktopActiveClass : desktopInactiveClass
          }`;

          if (opt.href) {
            return (
              <Link
                key={opt.id}
                href={opt.href}
                aria-current={isActive ? "page" : undefined}
                className={classes}
              >
                {opt.icon ? <span className="shrink-0">{opt.icon}</span> : null}
                <span>{opt.label}</span>
                {typeof opt.count === "number" ? (
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${
                      isActive ? "bg-white/20 text-white" : "bg-white text-[#006648]"
                    }`}
                  >
                    {opt.count}
                  </span>
                ) : null}
              </Link>
            );
          }

          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelect(opt)}
              aria-pressed={isActive}
              className={classes}
            >
              {opt.icon ? <span className="shrink-0">{opt.icon}</span> : null}
              <span>{opt.label}</span>
              {typeof opt.count === "number" ? (
                <span
                  className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${
                    isActive ? "bg-white/20 text-white" : "bg-white text-[#006648]"
                  }`}
                >
                  {opt.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Mobile Compact Dropdown Trigger + Viewport-Clamped Branded Popup */}
      <div
        ref={mobileTriggerWrapRef}
        className={`${mobileVisibility} relative inline-block max-w-full ${mobileClassName}`}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={popupId}
          aria-label={ariaLabel || activeOption?.label || "Filter"}
          onClick={() => {
            if (!open) updatePopupLayout();
            setOpen((prev) => !prev);
          }}
          className={`max-w-full inline-flex items-center justify-between gap-2.5 px-4 py-2 ${itemShapeClass} bg-gradient-to-r from-[#008E48] to-[#006648] text-white text-xs sm:text-sm font-semibold shadow-[0_6px_16px_rgba(0,122,61,0.28)] border border-[#00A859]/30 transition-all duration-200 active:scale-[0.98] cursor-pointer focus-visible:ring-2 focus-visible:ring-[#008E48] focus-visible:outline-none min-h-[40px]`}
        >
          <span className="inline-flex items-center gap-2 truncate">
            {activeOption?.icon ? (
              <span className="shrink-0">{activeOption.icon}</span>
            ) : null}
            {prefixLabel ? (
              <span className="text-white/80 font-medium">{prefixLabel}:</span>
            ) : null}
            <span className="truncate">{activeOption?.label}</span>
          </span>
          <svg
            aria-hidden="true"
            className={`w-4 h-4 shrink-0 text-white/90 transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 8.25l-7.5 7.5-7.5-7.5"
            />
          </svg>
        </button>

        {open ? (
          <div
            id={popupId}
            role="menu"
            style={{
              left: `${popupLayout.left}px`,
              width: `${popupLayout.width}px`,
              maxWidth: "calc(100vw - 32px)",
            }}
            className={`absolute ${
              popupLayout.openAbove ? "bottom-full mb-2" : "top-full mt-2"
            } max-h-[min(60vh,340px)] overflow-y-auto overscroll-contain rounded-2xl bg-white border border-slate-200/85 shadow-[0_14px_38px_rgba(0,46,41,0.18)] ring-1 ring-[#008E48]/15 p-1.5 z-50 flex flex-col gap-1`}
          >
            {options.map((opt) => {
              const isActive = opt.id === value;
              const itemClasses = `w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                isRtl ? "text-right" : "text-left"
              } ${
                isActive
                  ? "bg-gradient-to-r from-[#008E48] to-[#006648] text-white shadow-[0_4px_12px_rgba(0,122,61,0.22)]"
                  : "text-[#0F2920] hover:bg-[#E8F6EE] hover:text-[#006648]"
              }`;

              const inner = (
                <>
                  <span className="inline-flex items-center gap-2 min-w-0">
                    {opt.icon ? <span className="shrink-0">{opt.icon}</span> : null}
                    <span className="whitespace-normal leading-snug break-words">{opt.label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    {typeof opt.count === "number" ? (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-[#F4F8F6] text-[#006648]"
                        }`}
                      >
                        {opt.count}
                      </span>
                    ) : null}
                    {isActive ? (
                      <svg
                        aria-hidden="true"
                        className="w-4 h-4 text-white shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2.5}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4.5 12.75l6 6 9-13.5"
                        />
                      </svg>
                    ) : null}
                  </span>
                </>
              );

              if (opt.href) {
                return (
                  <Link
                    key={opt.id}
                    href={opt.href}
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className={itemClasses}
                  >
                    {inner}
                  </Link>
                );
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelect(opt)}
                  className={itemClasses}
                >
                  {inner}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
export default FilterSelector;
