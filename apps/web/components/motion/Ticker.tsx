"use client";

import React from "react";
import { useMotionOk } from "@/lib/motion.config";

export interface TickerProps {
  items: React.ReactNode[];
  speedSeconds?: number; // default 18s
  mode?: "marquee" | "vertical";
  className?: string;
  "data-testid"?: string;
}

export function Ticker({
  items,
  speedSeconds = 18,
  mode = "marquee",
  className = "",
  "data-testid": testId = "motion-ticker",
}: TickerProps) {
  const motionOk = useMotionOk();

  // If reduced motion or mobile static fallback is active, render as clean rectangular list without dots
  if (!motionOk) {
    return (
      <div
        data-testid={testId}
        className={`w-full overflow-x-auto px-4 py-3 rounded-2xl bg-white border border-slate-200/70 shadow-xs ${className}`}
      >
        <ul className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-4 text-sm text-[var(--color-foreground)] list-none m-0 p-0">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="font-medium border-b border-slate-100 pb-2 last:border-b-0 last:pb-0 sm:border-b-0 sm:pb-0"
            >
              {item}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (mode === "vertical") {
    return (
      <div
        data-testid={testId}
        className={`relative w-full overflow-hidden rounded-2xl bg-white border border-[#DFE5E2] p-2.5 ${className}`}
        aria-label="জরুরি নোটিশ তালিকা"
      >
        <div className="flex flex-col gap-2">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 text-sm text-[var(--color-foreground)] font-medium"
            >
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={testId}
      className={`group relative w-full overflow-hidden select-none ${className}`}
      aria-label="জরুরি আপডেট ও নোটিশ"
    >
      <div
        className="flex w-max whitespace-nowrap animate-[marquee_linear_infinite] group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]"
        style={{
          animationDuration: `${speedSeconds}s`,
        }}
      >
        {[0, 1].map((half) => (
          <div key={half} className="flex shrink-0 items-center">
            {[...items, ...items, ...items].map((item, idx) => (
              <div key={`${half}-${idx}`} className="inline-flex items-center shrink-0">
                {item}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
