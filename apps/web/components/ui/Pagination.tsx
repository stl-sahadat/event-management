"use client";

import React from "react";
import { Button } from "./Button";

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
  "data-testid"?: string;
}

// Convert numbers to Bengali numerals (1 -> ১, 2 -> ২, etc.)
function toBengaliDigits(num: number): string {
  const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return num
    .toString()
    .split("")
    .map((d) => bnDigits[parseInt(d, 10)] || d)
    .join("");
}

export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  className = "",
  "data-testid": testId = "pagination",
}: PaginationProps) {
  if (totalPages <= 1) return null;

  // Generate visible pages window (e.g., 1, 2, 3 ... 10)
  const getPageNumbers = () => {
    const pages: (number | "ellipsis")[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push("ellipsis");

      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i++) pages.push(i);

      if (currentPage < totalPages - 2) pages.push("ellipsis");
      pages.push(totalPages);
    }
    return pages;
  };

  return (
    <nav
      role="navigation"
      aria-label="পৃষ্ঠা নেভিগেশন"
      data-testid={testId}
      className={`flex items-center justify-center gap-1.5 sm:gap-2 select-none ${className}`}
    >
      {/* Previous Button */}
      <Button
        variant="outline"
        size="sm"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(currentPage - 1)}
        aria-label="পূর্ববর্তী পৃষ্ঠা"
        className="px-3"
      >
        <span aria-hidden="true">«</span>
        <span className="hidden sm:inline">পূর্ববর্তী</span>
      </Button>

      {/* Page Numbers */}
      <div className="flex items-center gap-1">
        {getPageNumbers().map((p, idx) => {
          if (p === "ellipsis") {
            return (
              <span
                key={`ellipsis-${idx}`}
                className="px-2 py-1 text-sm text-[var(--color-foreground-muted)]"
              >
                …
              </span>
            );
          }

          const isCurrent = p === currentPage;
          return (
            <button
              key={p}
              type="button"
              aria-label={`পৃষ্ঠা ${toBengaliDigits(p)}`}
              aria-current={isCurrent ? "page" : undefined}
              onClick={() => onPageChange(p)}
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-sm font-semibold transition-all duration-150 cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
                isCurrent
                  ? "bg-[var(--color-primary)] text-white shadow-xs"
                  : "bg-white border border-[var(--color-border)] text-[var(--color-foreground)] hover:bg-[var(--color-primary-surface)] hover:text-[var(--color-primary-text)]"
              }`}
            >
              {toBengaliDigits(p)}
            </button>
          );
        })}
      </div>

      {/* Next Button */}
      <Button
        variant="outline"
        size="sm"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(currentPage + 1)}
        aria-label="পরবর্তী পৃষ্ঠা"
        className="px-3"
      >
        <span className="hidden sm:inline">পরবর্তী</span>
        <span aria-hidden="true">»</span>
      </Button>
    </nav>
  );
}
