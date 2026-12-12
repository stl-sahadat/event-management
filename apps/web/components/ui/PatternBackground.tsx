"use client";

import React from "react";

export interface PatternBackgroundProps extends React.HTMLAttributes<HTMLDivElement> {
  opacity?: number;
  patternVariant?: "islamic";
  children?: React.ReactNode;
  className?: string;
  "data-testid"?: string;
}

export function PatternBackground({
  opacity = 0.05,
  patternVariant = "islamic",
  children,
  className = "",
  "data-testid": testId = "pattern-background",
  ...props
}: PatternBackgroundProps) {
  const patternClass = patternVariant === "islamic" ? "pattern-islamic" : "";

  return (
    <div
      data-testid={testId}
      className={`relative overflow-hidden ${className}`}
      {...props}
    >
      <div
        className={`absolute inset-0 ${patternClass} pointer-events-none`}
        style={{ opacity }}
        aria-hidden="true"
      />
      <div className="relative z-1">{children}</div>
    </div>
  );
}
