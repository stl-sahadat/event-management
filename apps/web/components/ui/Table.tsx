"use client";

import React from "react";

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  render?: (row: T, index: number) => React.ReactNode;
  sortable?: boolean;
  align?: "left" | "center" | "right";
  width?: string;
}

export interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T, index: number) => string;
  sortKey?: string;
  sortDirection?: "asc" | "desc";
  onSort?: (key: string) => void;
  stickyHeader?: boolean;
  emptyText?: string;
  className?: string;
  "data-testid"?: string;
}

export function Table<T>({
  columns,
  data,
  keyExtractor,
  sortKey,
  sortDirection,
  onSort,
  stickyHeader = true,
  emptyText = "কোনো তথ্য পাওয়া যায়নি।",
  className = "",
  "data-testid": testId = "table",
}: TableProps<T>) {
  return (
    <div
      data-testid={testId}
      className={`w-full overflow-x-auto rounded-2xl border border-[var(--color-border-subtle)] bg-white shadow-[var(--shadow-card)] ${className}`}
    >
      <table className="w-full border-collapse text-left text-sm text-[var(--color-foreground)]">
        <thead>
          <tr
            className={`border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] ${
              stickyHeader ? "sticky top-0 z-10" : ""
            }`}
          >
            {columns.map((col) => {
              const isSorted = sortKey === col.key;
              const alignClass = {
                left: "text-left",
                center: "text-center",
                right: "text-right",
              }[col.align || "left"];

              return (
                <th
                  key={col.key}
                  scope="col"
                  style={{ width: col.width }}
                  className={`px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] select-none ${alignClass}`}
                >
                  {col.sortable ? (
                    <button
                      type="button"
                      onClick={() => onSort?.(col.key)}
                      className="inline-flex items-center gap-1.5 hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)] rounded cursor-pointer min-h-[36px]"
                    >
                      <span>{col.header}</span>
                      <span className="text-xs text-[var(--color-foreground-muted)]">
                        {isSorted ? (sortDirection === "asc" ? "▲" : "▼") : "↕"}
                      </span>
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border-subtle)]">
          {data.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-6 py-12 text-center text-sm text-[var(--color-foreground-muted)]"
              >
                {emptyText}
              </td>
            </tr>
          ) : (
            data.map((row, idx) => (
              <tr
                key={keyExtractor(row, idx)}
                className="hover:bg-[var(--color-primary-surface)]/40 transition-colors duration-150"
              >
                {columns.map((col) => {
                  const alignClass = {
                    left: "text-left",
                    center: "text-center",
                    right: "text-right",
                  }[col.align || "left"];

                  return (
                    <td
                      key={col.key}
                      className={`px-4 py-3.5 text-sm ${alignClass}`}
                    >
                      {col.render
                        ? col.render(row, idx)
                        : ((row as Record<string, unknown>)[
                            col.key
                          ] as React.ReactNode)}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
