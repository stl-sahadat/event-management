"use client";

import React from "react";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | "primary"
    | "gold"
    | "success"
    | "warning"
    | "error"
    | "neutral"
    | "outline";
  size?: "sm" | "md";
  pill?: boolean;
  dot?: boolean;
  "data-testid"?: string;
}

export function Badge({
  children,
  variant = "primary",
  size = "md",
  pill = true,
  dot = false,
  className = "",
  "data-testid": testId = "badge",
  ...props
}: BadgeProps) {
  const sizeStyles = {
    sm: "text-xs px-2.5 py-0.5 gap-1",
    md: "text-xs sm:text-sm px-3 py-1 gap-1.5",
  }[size];

  const variantStyles = {
    primary:
      "bg-[var(--color-primary-surface)] text-[var(--color-primary-text)] border border-[var(--color-primary)]/20",
    gold: "bg-[var(--color-gold-surface)] text-[var(--color-accent-gold)] border border-[var(--color-gold-border)]/40",
    success:
      "bg-[var(--color-success-surface)] text-[var(--color-success)] border border-[var(--color-success)]/20",
    warning:
      "bg-[var(--color-warning-surface)] text-[var(--color-warning)] border border-[var(--color-warning)]/30",
    error:
      "bg-[var(--color-error-surface)] text-[var(--color-error)] border border-[var(--color-error)]/20",
    neutral:
      "bg-[var(--color-surface-subtle)] text-[var(--color-foreground-muted)] border border-[var(--color-border-subtle)]",
    outline:
      "bg-transparent text-[var(--color-foreground)] border border-[var(--color-border)]",
  }[variant];

  const dotColors = {
    primary: "bg-[var(--color-primary)]",
    gold: "bg-[var(--color-accent-gold)]",
    success: "bg-[var(--color-success)]",
    warning: "bg-[var(--color-warning)]",
    error: "bg-[var(--color-error)]",
    neutral: "bg-[var(--color-foreground-muted)]",
    outline: "bg-current",
  }[variant];

  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center font-medium select-none ${
        pill ? "rounded-full" : "rounded-lg"
      } ${sizeStyles} ${variantStyles} ${className}`}
      {...props}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors}`}
          aria-hidden="true"
        />
      )}
      <span>{children}</span>
    </span>
  );
}
