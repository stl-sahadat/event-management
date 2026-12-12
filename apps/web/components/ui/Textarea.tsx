"use client";

import React, { forwardRef, useId } from "react";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
  maxCharacters?: number;
  "data-testid"?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      label,
      helperText,
      error,
      maxCharacters,
      id,
      disabled,
      className = "",
      value,
      "data-testid": testId = "textarea",
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const textareaId = id || generatedId;
    const errorId = `${textareaId}-error`;
    const helperId = `${textareaId}-helper`;

    const charCount = typeof value === "string" ? value.length : 0;

    return (
      <div className="w-full space-y-1.5 text-left">
        <div className="flex items-center justify-between">
          {label && (
            <label
              htmlFor={textareaId}
              className="block text-sm font-medium text-[var(--color-foreground)] select-none"
            >
              {label}
              {props.required && (
                <span className="text-[var(--color-error)] ml-1">*</span>
              )}
            </label>
          )}

          {maxCharacters && (
            <span className="text-xs text-[var(--color-foreground-muted)] font-mono">
              {charCount}/{maxCharacters}
            </span>
          )}
        </div>

        <textarea
          ref={ref}
          id={textareaId}
          disabled={disabled}
          data-testid={testId}
          value={value}
          maxLength={maxCharacters}
          rows={props.rows || 4}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-foreground-muted)]/60 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:bg-[var(--color-surface-subtle)] disabled:text-[var(--color-foreground-muted)] ${
            error
              ? "border-[var(--color-error)] text-[var(--color-error)] focus-visible:ring-[var(--color-error)]"
              : "border-[var(--color-border)] hover:border-[var(--color-foreground-muted)]/40"
          } ${className}`}
          {...props}
        />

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

Textarea.displayName = "Textarea";
