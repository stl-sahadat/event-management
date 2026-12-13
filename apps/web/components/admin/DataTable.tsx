"use client";

// Module: Administrative Data Table
// Purpose: Reusable, dense, calm data table adhering to the Foundation design system
// Key Features: Sticky header, column visibility chooser, client search filter, Bengali numerals pagination, empty states

import React, { useState, useMemo } from "react";
import { SortIcon } from "./AdminIcons";

export interface ColumnDef<T> {
  header: string;
  accessor: string;
  sortable?: boolean;
  align?: "left" | "center" | "right";
  hidden?: boolean;
  render?: (value: unknown, row: T, index: number) => React.ReactNode;
}

export interface DataTableProps<
  T extends Record<string, unknown> = Record<string, unknown>,
> {
  data: T[];
  columns: ColumnDef<T>[];
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptySubtitle?: string;
  onRowClick?: (row: T) => void;
  actions?: (row: T) => React.ReactNode;
}

function toBnDigits(num: number | string): string {
  const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(num).replace(/[0-9]/g, (d) => bnDigits[Number(d)]);
}

export default function DataTable<
  T extends Record<string, unknown> = Record<string, unknown>,
>({
  data,
  columns,
  currentPage,
  totalPages,
  onPageChange,
  isLoading = false,
  searchable = false,
  searchPlaceholder = "তালিকায় অনুসন্ধান করুন...",
  emptyTitle = "কোন তথ্য পাওয়া যায়নি",
  emptySubtitle = "বর্তমানে প্রদর্শনের জন্য কোনো রেকর্ড নেই",
  onRowClick,
  actions,
}: DataTableProps<T>) {
  const [filterText, setFilterText] = useState("");
  const [visibleColKeys, setVisibleColKeys] = useState<Set<string>>(() => {
    return new Set(columns.filter((c) => !c.hidden).map((c) => c.accessor));
  });
  const [showColChooser, setShowColChooser] = useState(false);

  const toggleColumn = (key: string) => {
    setVisibleColKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size > 1) next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const activeColumns = useMemo(() => {
    return columns.filter((col) => visibleColKeys.has(col.accessor));
  }, [columns, visibleColKeys]);

  const filteredData = useMemo(() => {
    if (!filterText.trim()) return data;
    const term = filterText.toLowerCase();
    return data.filter((row) =>
      columns.some((col) => {
        const val = row[col.accessor];
        return val != null && String(val).toLowerCase().includes(term);
      }),
    );
  }, [data, columns, filterText]);

  return (
    <div className="border border-[#0F2920]/12 bg-white w-full rounded-xl overflow-hidden shadow-xs">
      {/* Table Toolbar (Search & Column Chooser) */}
      {(searchable || columns.length > 3) && (
        <div className="p-3 border-b border-[#0F2920]/10 bg-[#FAF7F1]/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          {searchable ? (
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <input
                type="text"
                placeholder={searchPlaceholder}
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-[#0F2920]/15 rounded-lg text-xs text-[#0F2920] placeholder-[#3F564C]/70 focus:outline-none focus:ring-2 focus:ring-[#007A3D]/20 focus:border-[#007A3D] transition"
              />
              <svg
                className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[#3F564C] pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => setShowColChooser(!showColChooser)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-[#FAF7F1] border border-[#0F2920]/15 rounded-lg text-[#0F2920] font-medium transition cursor-pointer"
            >
              <span>কলাম বিন্যাস</span>
            </button>

            {showColChooser && (
              <div className="absolute right-0 top-full mt-1.5 w-48 max-w-[calc(100vw-2rem)] bg-white border border-[#0F2920]/15 rounded-xl shadow-lg p-2.5 z-30">
                <p className="text-[11px] font-semibold text-[#3F564C] mb-2">
                  কলাম প্রদর্শন করুন
                </p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {columns.map((col) => (
                    <label
                      key={col.accessor}
                      className="flex items-center gap-2 text-xs text-[#0F2920] cursor-pointer hover:bg-[#FAF7F1] p-1 rounded"
                    >
                      <input
                        type="checkbox"
                        checked={visibleColKeys.has(col.accessor)}
                        onChange={() => toggleColumn(col.accessor)}
                        className="rounded text-[#007A3D] focus:ring-[#007A3D] h-3.5 w-3.5"
                      />
                      <span className="truncate">{col.header}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Table Body with Sticky Header */}
      <div className="overflow-x-auto relative">
        <table className="w-full text-xs text-[#0F2920] text-left">
          <thead className="sticky top-0 bg-[#FAF7F1]/95 backdrop-blur z-10 border-b border-[#0F2920]/12">
            <tr>
              {activeColumns.map((col, i) => (
                <th
                  key={i}
                  className={`py-3 px-3.5 font-semibold text-[#264A3D] text-xs ${
                    col.align === "center"
                      ? "text-center"
                      : col.align === "right"
                        ? "text-right"
                        : "text-left"
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.header}
                    {col.sortable && <SortIcon />}
                  </span>
                </th>
              ))}
              {actions && (
                <th className="py-3 px-3.5 font-semibold text-[#264A3D] text-xs text-right">
                  পদক্ষেপ
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#0F2920]/8">
            {isLoading ? (
              <tr>
                <td
                  colSpan={activeColumns.length + (actions ? 1 : 0)}
                  className="py-12 text-center text-[#3F564C]"
                >
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-6 h-6 border-2 border-[#007A3D] border-t-transparent rounded-full animate-spin" />
                    <span>তথ্য লোড হচ্ছে...</span>
                  </div>
                </td>
              </tr>
            ) : filteredData.length > 0 ? (
              filteredData.map((row, i) => (
                <tr
                  key={i}
                  onClick={() => onRowClick && onRowClick(row)}
                  className={`hover:bg-[#FAF7F1]/80 transition duration-150 ${
                    onRowClick ? "cursor-pointer" : ""
                  }`}
                >
                  {activeColumns.map((col, j) => {
                    const rawVal = row[col.accessor];
                    return (
                      <td
                        key={j}
                        className={`py-2.5 px-3.5 text-[#1E3A2F] ${
                          col.align === "center"
                            ? "text-center"
                            : col.align === "right"
                              ? "text-right"
                              : "text-left"
                        }`}
                      >
                        {col.render
                          ? col.render(rawVal, row, i)
                          : (rawVal as React.ReactNode)}
                      </td>
                    );
                  })}
                  {actions && (
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      {actions(row)}
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={activeColumns.length + (actions ? 1 : 0)}
                  className="py-12 text-center text-[#3F564C]"
                >
                  <div className="flex flex-col items-center justify-center gap-1.5">
                    <p className="font-semibold text-[#0F2920] text-xs">
                      {emptyTitle}
                    </p>
                    <p className="text-xs text-[#3F564C]">{emptySubtitle}</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="p-3 border-t border-[#0F2920]/10 bg-[#FAF7F1]/80 flex flex-wrap justify-between items-center gap-2 text-xs text-[#264A3D]">
        <button
          type="button"
          disabled={currentPage <= 1 || isLoading}
          onClick={() => onPageChange(currentPage - 1)}
          className="px-3 py-1.5 bg-white hover:bg-[#FAF7F1] border border-[#0F2920]/15 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed font-medium transition cursor-pointer"
        >
          পূর্ববর্তী
        </button>

        <span className="font-medium text-[#264A3D]">
          পৃষ্ঠা{" "}
          <strong className="text-[#0F2920]">{toBnDigits(currentPage)}</strong>{" "}
          এর{" "}
          <strong className="text-[#0F2920]">
            {toBnDigits(Math.max(1, totalPages))}
          </strong>
        </span>

        <button
          type="button"
          disabled={currentPage >= totalPages || isLoading}
          onClick={() => onPageChange(currentPage + 1)}
          className="px-3 py-1.5 bg-white hover:bg-[#FAF7F1] border border-[#0F2920]/15 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed font-medium transition cursor-pointer"
        >
          পরবর্তী
        </button>
      </div>
    </div>
  );
}
