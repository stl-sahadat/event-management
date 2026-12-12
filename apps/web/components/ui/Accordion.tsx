"use client";

import React, { useState, useId } from "react";

export interface AccordionItem {
  id: string;
  title: React.ReactNode;
  content: React.ReactNode;
  disabled?: boolean;
}

export interface AccordionProps {
  items: AccordionItem[];
  defaultOpenId?: string;
  allowMultiple?: boolean;
  className?: string;
  "data-testid"?: string;
}

export function Accordion({
  items,
  defaultOpenId,
  allowMultiple = false,
  className = "",
  "data-testid": testId = "accordion",
}: AccordionProps) {
  const [openIds, setOpenIds] = useState<string[]>(
    defaultOpenId ? [defaultOpenId] : [],
  );
  const baseId = useId();

  const toggle = (id: string) => {
    if (allowMultiple) {
      setOpenIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
      );
    } else {
      setOpenIds((prev) => (prev.includes(id) ? [] : [id]));
    }
  };

  return (
    <div
      data-testid={testId}
      className={`divide-y divide-[var(--color-border-subtle)] rounded-2xl border border-[var(--color-border-subtle)] bg-white shadow-[var(--shadow-card)] overflow-hidden ${className}`}
    >
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const headerId = `${baseId}-header-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;

        return (
          <div key={item.id} className="group">
            <h3>
              <button
                type="button"
                id={headerId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                disabled={item.disabled}
                onClick={() => toggle(item.id)}
                className="w-full flex items-center justify-between p-5 text-left text-base font-semibold text-[var(--color-foreground)] hover:text-[var(--color-primary-text)] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-40 min-h-[48px]"
              >
                <span>{item.title}</span>
                <span
                  className={`ml-4 shrink-0 transition-transform duration-300 ease-[var(--motion-ease-smooth)] text-[var(--color-foreground-muted)] ${
                    isOpen ? "rotate-180 text-[var(--color-primary)]" : ""
                  }`}
                  aria-hidden="true"
                >
                  <svg
                    className="w-5 h-5 fill-none stroke-current stroke-2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </span>
              </button>
            </h3>

            {/* Pure CSS grid-template-rows 0fr -> 1fr smooth height animation */}
            <div
              id={panelId}
              role="region"
              aria-labelledby={headerId}
              className={`grid transition-[grid-template-rows] duration-300 ease-[var(--motion-ease-smooth)] ${
                isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              }`}
            >
              <div className="overflow-hidden">
                <div className="px-5 pb-5 pt-1 text-sm text-[var(--color-foreground-muted)] leading-relaxed border-t border-transparent">
                  {item.content}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
