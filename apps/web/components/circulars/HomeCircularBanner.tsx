import React from "react";
import Link from "next/link";
import type { CircularTickerItem } from "./CircularBreakingTicker";

export default function HomeCircularBanner({
  items,
}: {
  items: CircularTickerItem[];
}) {
  const openItems = (items || []).filter(
    (i) => i.state === "OPEN" || i.state === "CLOSING_SOON",
  );
  if (openItems.length === 0) return null;

  return (
    <div
      data-testid="home-circular-banner"
      className="w-full bg-[#EBF5EF] border-y border-[#007A3D]/20"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2 text-sm font-bold text-[#005C2E]">
          <span>নতুন প্রশিক্ষণ সার্কুলার: জেলাভিত্তিক আবেদন করুন</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/circulars"
            className="inline-flex min-h-[36px] items-center rounded-lg bg-[#007A3D] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#005C2E] transition-colors"
          >
            সার্কুলার দেখুন
          </Link>
          <Link
            href="/circulars/track"
            className="inline-flex min-h-[36px] items-center rounded-lg border border-[#007A3D] bg-white px-3 py-1.5 text-xs font-bold text-[#005C2E] hover:bg-[#FAF7F1] transition-colors"
          >
            আবেদনের অবস্থা জানুন
          </Link>
        </div>
      </div>
    </div>
  );
}
