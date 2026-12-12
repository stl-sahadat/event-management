"use client";

import React, { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";

export interface CountUpProps {
  end: number;
  start?: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  locale?: string;
  className?: string;
  "data-testid"?: string;
}

function toBengaliDigits(num: number | string): string {
  const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return num
    .toString()
    .split("")
    .map((d) => (d >= "0" && d <= "9" ? bnDigits[parseInt(d, 10)] : d))
    .join("");
}

export function CountUp({
  end,
  start = 0,
  duration = 1600,
  prefix = "",
  suffix = "",
  locale,
  className = "",
  "data-testid": testId = "motion-count-up",
}: CountUpProps) {
  const currentLocale = useLocale();
  const activeLocale = locale || currentLocale || "bn";
  const [value, setValue] = useState(start);
  const ref = useRef<HTMLSpanElement>(null);
  const startedRef = useRef(false);
  const finishedRef = useRef(false);
  const prevEndRef = useRef(end);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (prevEndRef.current !== end) {
      prevEndRef.current = end;
      startedRef.current = false;
      finishedRef.current = false;
    }

    if (finishedRef.current) {
      setValue(end);
      return;
    }

    const animate = () => {
      if (startedRef.current) return;
      startedRef.current = true;

      if (
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ) {
        finishedRef.current = true;
        setValue(end);
        return;
      }

      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(start + (end - start) * eased);
        setValue(current);
        if (progress < 1) {
          rafIdRef.current = requestAnimationFrame(step);
        } else {
          rafIdRef.current = null;
          finishedRef.current = true;
        }
      };

      rafIdRef.current = requestAnimationFrame(step);
    };

    const isInOrAboveViewport = () => {
      const rect = el.getBoundingClientRect();
      return rect.top <= window.innerHeight + 120;
    };

    if (isInOrAboveViewport()) {
      animate();
      return () => {
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
      };
    }

    const onScroll = () => {
      if (isInOrAboveViewport()) {
        animate();
        window.removeEventListener("scroll", onScroll);
        observer.disconnect();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) || isInOrAboveViewport()) {
          animate();
          window.removeEventListener("scroll", onScroll);
          observer.disconnect();
        }
      },
      { threshold: 0.01, rootMargin: "120px 0px 120px 0px" },
    );

    observer.observe(el);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [end, start, duration]);

  const formatted =
    activeLocale === "en" || activeLocale === "ar"
      ? value.toLocaleString("en-US")
      : toBengaliDigits(value);

  return (
    <span ref={ref} data-testid={testId} className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
