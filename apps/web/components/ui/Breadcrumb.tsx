"use client";

import React from "react";
import Link from "next/link";

export interface BreadcrumbItem {
  label: React.ReactNode;
  href?: string;
}

export interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
  "data-testid"?: string;
}

export function Breadcrumb({
  items,
  className = "",
  "data-testid": testId = "breadcrumb",
}: BreadcrumbProps) {
  if (items.length === 0) return null;

  return (
    <nav
      aria-label="ব্রেডক্রাম্ব নেভিগেশন"
      data-testid={testId}
      className={`flex items-center text-xs sm:text-sm text-[var(--color-foreground-muted)] select-none ${className}`}
    >
      <ol className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;

          return (
            <li key={idx} className="flex items-center gap-1.5 sm:gap-2">
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="hover:text-[var(--color-primary-text)] transition-colors hover:underline"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={
                    isLast ? "font-semibold text-[var(--color-foreground)]" : ""
                  }
                >
                  {item.label}
                </span>
              )}

              {!isLast && (
                <span
                  className="text-[var(--color-foreground-muted)]/50"
                  aria-hidden="true"
                >
                  /
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
