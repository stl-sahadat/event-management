"use client";

import React, { forwardRef } from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "elevated" | "interactive" | "outline";
  padding?: "none" | "sm" | "md" | "lg";
  "data-testid"?: string;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  (
    {
      children,
      variant = "default",
      padding = "md",
      className = "",
      "data-testid": testId = "card",
      ...props
    },
    ref,
  ) => {
    const baseStyles =
      "rounded-3xl transition-all duration-300 overflow-hidden";

    const variantStyles = {
      default:
        "bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]",
      elevated:
        "bg-white border border-slate-200/45 shadow-[0_0_28px_rgba(0,122,61,0.1)]",
      interactive:
        "bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_0_30px_rgba(0,122,61,0.12)] hover:border-[#008E48]/30 cursor-pointer",
      outline: "bg-transparent border border-slate-200/80",
    }[variant];

    const paddingStyles = {
      none: "",
      sm: "p-4",
      md: "p-6",
      lg: "p-8",
    }[padding];

    return (
      <div
        ref={ref}
        data-testid={testId}
        className={`${baseStyles} ${variantStyles} ${paddingStyles} ${className}`}
        {...props}
      >
        {children}
      </div>
    );
  },
);

Card.displayName = "Card";

export function CardHeader({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`space-y-1.5 mb-4 ${className}`}>{children}</div>;
}

export function CardTitle({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h3
      className={`text-xl font-bold text-[var(--color-foreground)] leading-tight ${className}`}
    >
      {children}
    </h3>
  );
}

export function CardDescription({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={`text-sm text-[var(--color-foreground-muted)] ${className}`}>
      {children}
    </p>
  );
}

export function CardContent({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`space-y-4 ${className}`}>{children}</div>;
}

export function CardFooter({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mt-6 pt-4 border-t border-[var(--color-border-subtle)] flex items-center justify-between gap-4 ${className}`}
    >
      {children}
    </div>
  );
}
