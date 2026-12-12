"use client";

import React from "react";
import { IconButton } from "./IconButton";

export interface ToastProps {
  id?: string;
  type?: "success" | "error" | "warning" | "info";
  title?: React.ReactNode;
  message: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
  "data-testid"?: string;
}

export function Toast({
  type = "info",
  title,
  message,
  onDismiss,
  className = "",
  "data-testid": testId = "toast",
}: ToastProps) {
  const typeStyles = {
    success:
      "bg-[var(--color-success-surface)] border-[var(--color-success)]/30 text-[var(--color-success)]",
    error:
      "bg-[var(--color-error-surface)] border-[var(--color-error)]/30 text-[var(--color-error)]",
    warning:
      "bg-[var(--color-warning-surface)] border-[var(--color-warning)]/30 text-[var(--color-warning)]",
    info: "bg-[var(--color-info-surface)] border-[var(--color-info)]/30 text-[var(--color-info)]",
  }[type];

  const iconMap = {
    success: (
      <svg
        className="w-5 h-5 text-[var(--color-success)] shrink-0"
        viewBox="0 0 20 20"
        fill="currentColor"
      >
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
          clipRule="evenodd"
        />
      </svg>
    ),
    error: (
      <svg
        className="w-5 h-5 text-[var(--color-error)] shrink-0"
        viewBox="0 0 20 20"
        fill="currentColor"
      >
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.586 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
          clipRule="evenodd"
        />
      </svg>
    ),
    warning: (
      <svg
        className="w-5 h-5 text-[var(--color-warning)] shrink-0"
        viewBox="0 0 20 20"
        fill="currentColor"
      >
        <path
          fillRule="evenodd"
          d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
          clipRule="evenodd"
        />
      </svg>
    ),
    info: (
      <svg
        className="w-5 h-5 text-[var(--color-info)] shrink-0"
        viewBox="0 0 20 20"
        fill="currentColor"
      >
        <path
          fillRule="evenodd"
          d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
          clipRule="evenodd"
        />
      </svg>
    ),
  }[type];

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={testId}
      className={`flex items-start gap-3 p-4 rounded-xl border shadow-[var(--shadow-card)] max-w-md w-full transition-all duration-200 ${typeStyles} ${className}`}
    >
      <div className="pt-0.5">{iconMap}</div>
      <div className="flex-1 space-y-0.5 text-left">
        {title && (
          <p className="font-semibold text-sm leading-tight">{title}</p>
        )}
        <p className="text-xs text-[var(--color-foreground)] leading-relaxed">
          {message}
        </p>
      </div>
      {onDismiss && (
        <IconButton
          aria-label="বার্তা বন্ধ করুন"
          variant="ghost"
          size="sm"
          onClick={onDismiss}
          className="-mr-1.5 -mt-1.5"
        >
          <svg
            className="w-4 h-4 text-current"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
              clipRule="evenodd"
            />
          </svg>
        </IconButton>
      )}
    </div>
  );
}
