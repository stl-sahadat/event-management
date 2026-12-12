"use client";

import React, { forwardRef, useId } from "react";

export interface CheckboxProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type"
> {
  label?: React.ReactNode;
  description?: string;
  error?: string;
  "data-testid"?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      label,
      description,
      error,
      id,
      disabled,
      className = "",
      "data-testid": testId = "checkbox",
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const checkboxId = id || generatedId;

    return (
      <div className="flex items-start gap-3 select-none">
        <div className="relative flex items-center justify-center min-w-[24px] min-h-[24px] pt-0.5">
          <input
            ref={ref}
            type="checkbox"
            id={checkboxId}
            disabled={disabled}
            data-testid={testId}
            className={`peer h-5 w-5 appearance-none rounded-md border transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 checked:bg-[var(--color-primary)] checked:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50 ${
              error
                ? "border-[var(--color-error)]"
                : "border-[var(--color-border)] hover:border-[var(--color-primary)]"
            } ${className}`}
            {...props}
          />
          <svg
            className="pointer-events-none absolute w-3.5 h-3.5 text-white opacity-0 peer-checked:opacity-100 transition-opacity duration-150"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
              clipRule="evenodd"
            />
          </svg>
        </div>

        {(label || description) && (
          <label htmlFor={checkboxId} className="cursor-pointer text-left">
            {label && (
              <span className="block text-sm font-medium text-[var(--color-foreground)] leading-tight">
                {label}
              </span>
            )}
            {description && (
              <span className="block text-xs text-[var(--color-foreground-muted)] mt-0.5">
                {description}
              </span>
            )}
            {error && (
              <span
                role="alert"
                className="block text-xs text-[var(--color-error)] mt-1 font-medium"
              >
                {error}
              </span>
            )}
          </label>
        )}
      </div>
    );
  },
);

Checkbox.displayName = "Checkbox";
