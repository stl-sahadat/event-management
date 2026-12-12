"use client";

import React, { forwardRef } from "react";

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  "aria-label": string;
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg";
  "data-testid"?: string;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      "aria-label": ariaLabel,
      variant = "ghost",
      size = "md",
      children,
      disabled,
      className = "",
      type = "button",
      "data-testid": testId = "icon-button",
      ...props
    },
    ref,
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center rounded-xl transition-all duration-200 cursor-pointer min-h-[44px] min-w-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

    const sizeStyles = {
      sm: "w-9 h-9 p-2 text-sm",
      md: "w-11 h-11 p-2.5 text-base",
      lg: "w-12 h-12 p-3 text-lg",
    }[size];

    const variantStyles = {
      primary:
        "bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-dark)] shadow-sm",
      secondary:
        "bg-[var(--color-secondary)] text-white hover:brightness-95 shadow-sm",
      outline:
        "border border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary-surface)]",
      ghost:
        "bg-transparent text-[var(--color-foreground)] hover:bg-[var(--color-primary-surface)] hover:text-[var(--color-primary-text)]",
      destructive:
        "bg-[var(--color-error)] text-white hover:brightness-90 shadow-sm",
    }[variant];

    return (
      <button
        ref={ref}
        type={type}
        aria-label={ariaLabel}
        disabled={disabled}
        data-testid={testId}
        className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
        {...props}
      >
        {children}
      </button>
    );
  },
);

IconButton.displayName = "IconButton";
