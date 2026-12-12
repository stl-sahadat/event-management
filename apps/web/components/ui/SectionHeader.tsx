"use client";

import React, { useEffect, useRef, useState } from "react";

export interface SectionHeaderProps {
  badge?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  align?: "left" | "center";
  className?: string;
  "data-testid"?: string;
}

export function SectionHeader({
  title,
  align = "center",
  className = "",
  "data-testid": testId = "section-header",
}: SectionHeaderProps) {
  const isCenter = align === "center";
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px 120px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-testid={testId}
      className={`space-y-3 transition-all duration-700 ease-out ${
        shown ? "opacity-100 translate-y-0" : "opacity-0 translate-y-5"
      } ${isCenter ? "text-center mx-auto max-w-2xl" : "text-left max-w-2xl"} ${className}`}
    >
      <h2 className="text-2xl sm:text-3xl lg:text-4xl font-semibold text-[var(--color-foreground)] tracking-tight leading-[1.35] font-serif py-0.5">
        {title}
      </h2>
    </div>
  );
}
