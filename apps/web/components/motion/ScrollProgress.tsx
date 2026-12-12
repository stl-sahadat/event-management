"use client";

import React, { useState, useEffect } from "react";
import { useMotionOk } from "@/lib/motion.config";

export interface ScrollProgressProps {
  className?: string;
  "data-testid"?: string;
}

export function ScrollProgress({
  className = "",
  "data-testid": testId = "scroll-progress",
}: ScrollProgressProps) {
  const motionOk = useMotionOk();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!motionOk) return;

    const handleScroll = () => {
      const totalScroll = document.documentElement.scrollTop;
      const windowHeight =
        document.documentElement.scrollHeight -
        document.documentElement.clientHeight;
      if (windowHeight === 0) return setProgress(0);
      const scrollPercent = (totalScroll / windowHeight) * 100;
      setProgress(Math.min(100, Math.max(0, scrollPercent)));
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [motionOk]);

  if (!motionOk) return null;

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(progress)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="পৃষ্ঠার স্ক্রল অগ্রগতি"
      data-testid={testId}
      className={`fixed top-0 left-0 right-0 h-1 bg-transparent z-[var(--z-toast)] pointer-events-none ${className}`}
    >
      <div
        className="h-full w-full bg-[var(--color-primary)] origin-left transition-transform duration-75 ease-out"
        style={{ transform: `scaleX(${progress / 100})` }}
      />
    </div>
  );
}
