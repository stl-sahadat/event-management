"use client";

import React, { forwardRef } from "react";
import { Spinner } from "./Spinner";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
  isSuccess?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  "data-testid"?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = "primary",
      size = "md",
      isLoading = false,
      isSuccess = false,
      leftIcon,
      rightIcon,
      disabled,
      className = "",
      type = "button",
      "data-testid": testId = "button",
      ...props
    },
    ref,
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium rounded-xl select-none transition-all duration-200 cursor-pointer min-h-[44px] min-w-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

    const sizeStyles = {
      sm: "text-xs px-3 py-2 gap-1.5",
      md: "text-sm px-4 py-2.5 gap-2",
      lg: "text-base px-6 py-3.5 gap-2.5",
    }[size];

    const variantStyles = {
      primary:
        "btn-glint-primary bg-gradient-to-r from-[#008E48] to-[#006648] text-white hover:from-[#007A3D] hover:to-[#005C2E] shadow-[0_6px_18px_rgba(0,122,61,0.22)] hover:shadow-[0_10px_24px_rgba(0,122,61,0.34)]",
      secondary:
        "btn-glint-primary bg-[var(--color-secondary)] text-white hover:brightness-95 active:brightness-90 shadow-sm",
      outline:
        "border border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary-surface)] hover:-translate-y-0.5",
      ghost:
        "bg-transparent text-[var(--color-foreground)] hover:bg-[var(--color-primary-surface)] hover:text-[var(--color-primary-text)]",
      destructive:
        "bg-[var(--color-error)] text-white hover:brightness-90 active:brightness-75 shadow-sm",
    }[variant];

    const isDisabled = disabled || isLoading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        data-testid={testId}
        className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
        aria-busy={isLoading}
        {...props}
      >
        {isLoading ? (
          <>
            <Spinner size={size === "lg" ? "md" : "sm"} color="current" />
            <span>অপেক্ষা করুন...</span>
          </>
        ) : isSuccess ? (
          <>
            <svg
              className="w-4 h-4 text-current"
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
            <span>{children}</span>
          </>
        ) : (
          <>
            {leftIcon && (
              <span className="inline-flex shrink-0">{leftIcon}</span>
            )}
            <span>{children}</span>
            {rightIcon && (
              <span className="inline-flex shrink-0">{rightIcon}</span>
            )}
          </>
        )}
      </button>
    );
  },
);

Button.displayName = "Button";
