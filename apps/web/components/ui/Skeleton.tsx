"use client";

import React from "react";

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "text" | "rect" | "circle" | "card";
  width?: string | number;
  height?: string | number;
  className?: string;
  "data-testid"?: string;
}

export function Skeleton({
  variant = "text",
  width,
  height,
  className = "",
  style,
  "data-testid": testId = "skeleton",
  ...props
}: SkeletonProps) {
  const baseStyles =
    "animate-pulse bg-[var(--color-surface-subtle)] rounded-lg";

  const variantStyles = {
    text: "h-4 w-full rounded",
    rect: "h-24 w-full rounded-xl",
    circle: "rounded-full shrink-0",
    card: "h-48 w-full rounded-2xl border border-[var(--color-border-subtle)]",
  }[variant];

  const inlineStyles: React.CSSProperties = {
    width: width !== undefined ? width : undefined,
    height: height !== undefined ? height : undefined,
    ...style,
  };

  return (
    <div
      role="status"
      aria-label="Loading content"
      data-testid={testId}
      className={`${baseStyles} ${variantStyles} ${className}`}
      style={inlineStyles}
      {...props}
    >
      <span className="sr-only">Loading</span>
    </div>
  );
}
