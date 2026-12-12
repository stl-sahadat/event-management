"use client";

import React, { useEffect, useRef, useId } from "react";
import { IconButton } from "./IconButton";

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  position?: "right" | "left" | "bottom";
  size?: "sm" | "md" | "lg";
  hideHeaderBorder?: boolean;
  "data-testid"?: string;
}

export function Drawer({
  isOpen,
  onClose,
  title,
  children,
  position = "right",
  size = "md",
  hideHeaderBorder = false,
  "data-testid": testId = "drawer",
}: DrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const baseId = useId();
  const titleId = `${baseId}-drawer-title`;

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    const timer = setTimeout(() => {
      if (drawerRef.current) {
        const first = drawerRef.current.querySelector<HTMLElement>(
          "button, input, [href]",
        );
        first?.focus();
      }
    }, 50);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      clearTimeout(timer);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sizeClasses = {
    right: {
      sm: "max-w-xs",
      md: "max-w-md",
      lg: "max-w-lg",
    }[size],
    left: {
      sm: "max-w-xs",
      md: "max-w-md",
      lg: "max-w-lg",
    }[size],
    bottom: "w-full max-h-[85vh]",
  }[position];

  const posClasses = {
    right: "inset-y-0 right-0",
    left: "inset-y-0 left-0",
    bottom: "inset-x-0 bottom-0 rounded-t-2xl",
  }[position];

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-[var(--z-drawer)] bg-black/50 backdrop-blur-xs transition-opacity duration-300"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        data-testid={testId}
        className={`fixed ${posClasses} ${sizeClasses} w-full bg-white text-[#0F2920] shadow-[var(--shadow-dropdown)] border-l border-[var(--color-border-subtle)] flex flex-col transition-transform duration-300 ease-[var(--motion-ease-smooth)]`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between p-5 ${
            hideHeaderBorder
              ? ""
              : "border-b border-[var(--color-border-subtle)]"
          }`}
        >
          {title && (
            <h2 id={titleId} className="text-lg font-bold text-[#0F2920]">
              {title}
            </h2>
          )}
          <IconButton
            aria-label="বন্ধ করুন"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 w-9 h-9 flex items-center justify-center transition-colors cursor-pointer"
          >
            <svg
              className="w-5 h-5 text-slate-700"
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
        </div>

        {/* Content */}
        <div className="p-5 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
