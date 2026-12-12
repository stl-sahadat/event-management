"use client";

import React, { useId } from "react";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  "data-testid"?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
  className = "",
  "data-testid": testId = "switch",
}: SwitchProps) {
  const generatedId = useId();
  const switchId = id || generatedId;

  return (
    <div
      className={`flex items-center justify-between gap-4 select-none ${className}`}
    >
      {(label || description) && (
        <label htmlFor={switchId} className="cursor-pointer text-left">
          {label && (
            <span className="block text-sm font-medium text-[var(--color-foreground)]">
              {label}
            </span>
          )}
          {description && (
            <span className="block text-xs text-[var(--color-foreground-muted)] mt-0.5">
              {description}
            </span>
          )}
        </label>
      )}

      <button
        type="button"
        role="switch"
        id={switchId}
        aria-checked={checked}
        disabled={disabled}
        data-testid={testId}
        onClick={() => !disabled && onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-h-[44px] min-w-[44px] items-center justify-center p-0.5 ${
          checked ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
            checked ? "translate-x-2.5" : "-translate-x-2.5"
          }`}
        />
      </button>
    </div>
  );
}
