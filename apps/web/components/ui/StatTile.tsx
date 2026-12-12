"use client";

import React from "react";

export interface StatTileProps {
  value: React.ReactNode;
  label: React.ReactNode;
  icon?: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  "data-testid"?: string;
}

export function StatTile({
  value,
  label,
  icon,
  description,
  className = "",
  "data-testid": testId = "stat-tile",
}: StatTileProps) {
  return (
    <div
      data-testid={testId}
      className={`p-6 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] flex flex-col justify-between space-y-4 hover:shadow-[0_0_30px_rgba(0,122,61,0.12)] hover:border-[#008E48]/30 transition-all duration-300 select-none ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-[var(--color-foreground-muted)] leading-tight">
          {label}
        </span>
        {icon && (
          <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-surface)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
            {icon}
          </div>
        )}
      </div>

      <div className="space-y-1">
        <div className="text-3xl sm:text-4xl font-bold text-[var(--color-primary)] font-sans tracking-tight">
          {value}
        </div>
        {description && (
          <p className="text-xs text-[var(--color-foreground-muted)]">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}
