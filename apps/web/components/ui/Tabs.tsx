"use client";

import React, { useState, useRef, useId } from "react";

export interface TabItem {
  id: string;
  label: React.ReactNode;
  content: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  defaultTab?: string;
  activeTab?: string;
  onChange?: (tabId: string) => void;
  variant?: "pill" | "line";
  className?: string;
  "data-testid"?: string;
}

export function Tabs({
  items,
  defaultTab,
  activeTab: controlledActiveTab,
  onChange,
  variant = "pill",
  className = "",
  "data-testid": testId = "tabs",
}: TabsProps) {
  const [internalTab, setInternalTab] = useState<string>(
    defaultTab || (items.length > 0 ? items[0].id : ""),
  );
  const currentTab =
    controlledActiveTab !== undefined ? controlledActiveTab : internalTab;
  const tabListRef = useRef<HTMLDivElement>(null);
  const baseId = useId();

  const handleSelect = (id: string) => {
    if (controlledActiveTab === undefined) {
      setInternalTab(id);
    }
    onChange?.(id);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const enabledIndices = items
      .map((item, idx) => (!item.disabled ? idx : -1))
      .filter((idx) => idx !== -1);

    const currentPos = enabledIndices.indexOf(index);
    if (currentPos === -1) return;

    let targetIndex = -1;

    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const nextPos = (currentPos + 1) % enabledIndices.length;
      targetIndex = enabledIndices[nextPos];
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const prevPos =
        (currentPos - 1 + enabledIndices.length) % enabledIndices.length;
      targetIndex = enabledIndices[prevPos];
    } else if (e.key === "Home") {
      e.preventDefault();
      targetIndex = enabledIndices[0];
    } else if (e.key === "End") {
      e.preventDefault();
      targetIndex = enabledIndices[enabledIndices.length - 1];
    }

    if (targetIndex !== -1 && tabListRef.current) {
      const buttons =
        tabListRef.current.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons[targetIndex]?.focus();
      handleSelect(items[targetIndex].id);
    }
  };

  const activeItem = items.find((item) => item.id === currentTab);

  return (
    <div className={`w-full space-y-4 ${className}`} data-testid={testId}>
      {/* Tab List */}
      <div
        ref={tabListRef}
        role="tablist"
        aria-orientation="horizontal"
        className={`flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none ${
          variant === "pill"
            ? "p-1.5 bg-[var(--color-surface-subtle)] rounded-xl border border-[var(--color-border-subtle)]"
            : "border-b border-[var(--color-border)]"
        }`}
      >
        {items.map((tab, idx) => {
          const isSelected = tab.id === currentTab;
          const tabId = `${baseId}-tab-${tab.id}`;
          const panelId = `${baseId}-panel-${tab.id}`;

          const tabStyles =
            variant === "pill"
              ? isSelected
                ? "bg-[var(--color-primary)] text-white shadow-xs"
                : "text-[var(--color-foreground-muted)] hover:text-[var(--color-foreground)] hover:bg-white/60"
              : isSelected
                ? "border-b-2 border-[var(--color-primary)] text-[var(--color-primary)] font-semibold"
                : "border-b-2 border-transparent text-[var(--color-foreground-muted)] hover:text-[var(--color-foreground)]";

          return (
            <button
              key={tab.id}
              role="tab"
              id={tabId}
              type="button"
              tabIndex={isSelected ? 0 : -1}
              aria-selected={isSelected}
              aria-controls={panelId}
              disabled={tab.disabled}
              onClick={() => handleSelect(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40 min-h-[44px] flex items-center justify-center ${tabStyles}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Panel */}
      {activeItem && (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${activeItem.id}`}
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          tabIndex={0}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-xl"
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}
