"use client";

import React from "react";

export interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  color?: "primary" | "white" | "current";
  className?: string;
  "data-testid"?: string;
}

export function Spinner({
  size = "md",
  color = "primary",
  className = "",
  "data-testid": testId = "spinner",
}: SpinnerProps) {
  const sizeMap = {
    sm: "w-4 h-4 border-2",
    md: "w-6 h-6 border-2",
    lg: "w-8 h-8 border-3",
  }[size];

  const colorMap = {
    primary: "border-[var(--color-primary)]/20 border-t-[var(--color-primary)]",
    white: "border-white/30 border-t-white",
    current: "border-current/30 border-t-current",
  }[color];

  return (
    <div
      role="status"
      aria-label="Loading"
      data-testid={testId}
      className={`inline-block rounded-full animate-spin ${sizeMap} ${colorMap} ${className}`}
    >
      <span className="sr-only">Loading</span>
    </div>
  );
}
