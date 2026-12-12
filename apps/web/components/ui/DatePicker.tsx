"use client";

import React, { forwardRef, useId } from "react";

export interface DatePickerProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type"
> {
  label?: string;
  helperText?: string;
  error?: string;
  "data-testid"?: string;
}

export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(
  (
    {
      label,
      helperText,
      error,
      id,
      disabled,
      className = "",
      "data-testid": testId = "date-picker",
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const dateId = id || generatedId;
    const errorId = `${dateId}-error`;
    const helperId = `${dateId}-helper`;

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label
            htmlFor={dateId}
            className="block text-sm font-medium text-[var(--color-foreground)] select-none"
          >
            {label}
            {props.required && (
              <span className="text-[var(--color-error)] ml-1">*</span>
            )}
          </label>
        )}

        <div className="relative flex items-center">
          <input
            ref={ref}
            type="date"
            id={dateId}
            disabled={disabled}
            data-testid={testId}
            aria-invalid={Boolean(error)}
            aria-describedby={
              error ? errorId : helperText ? helperId : undefined
            }
            className={`w-full min-h-[44px] rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[var(--color-foreground)] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:bg-[var(--color-surface-subtle)] disabled:text-[var(--color-foreground-muted)] ${
              error
                ? "border-[var(--color-error)] text-[var(--color-error)] focus-visible:ring-[var(--color-error)]"
                : "border-[var(--color-border)] hover:border-[var(--color-foreground-muted)]/40"
            } ${className}`}
            {...props}
          />
        </div>

        {error ? (
          <p
            id={errorId}
            role="alert"
            className="text-xs text-[var(--color-error)] font-medium"
          >
            {error}
          </p>
        ) : helperText ? (
          <p
            id={helperId}
            className="text-xs text-[var(--color-foreground-muted)]"
          >
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);

DatePicker.displayName = "DatePicker";
