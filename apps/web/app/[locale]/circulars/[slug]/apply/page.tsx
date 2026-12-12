import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CircularBreakingTicker, {
  type CircularTickerItem,
} from "@/components/circulars/CircularBreakingTicker";
import {
  computeCircularWindowState,
  fetchPublicCircularJson,
  PublicCircularDetail,
} from "../../_lib/public-circular-api";
import CircularApplyWizard from "./_components/CircularApplyWizard";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const detail = await fetchPublicCircularJson<PublicCircularDetail | null>(
    `/circulars/${encodeURIComponent(slug)}`,
    null,
  );
  return {
    title: detail
      ? `আবেদন ফর্ম — ${detail.title} | আস্-সুন্নাহ ফাউন্ডেশন`
      : "আবেদন ফর্ম | আস্-সুন্নাহ ফাউন্ডেশন",
    description: detail?.summary || "জেলাভিত্তিক ইমাম প্রশিক্ষণ আবেদন ফর্ম।",
  };
}

export default async function PublicCircularApplyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ districtId?: string }>;
}) {
  const { locale, slug } = await params;
  const { districtId } = await searchParams;
  const prefix = !locale || locale === "bn" ? "" : `/${locale}`;

  const [detail, tickerItems] = await Promise.all([
    fetchPublicCircularJson<PublicCircularDetail | null>(
      `/circulars/${encodeURIComponent(slug)}`,
      null,
    ),
    fetchPublicCircularJson<CircularTickerItem[]>("/circulars/ticker", []),
  ]);

  if (!detail) {
    notFound();
  }

  const win = computeCircularWindowState(
    detail.event.applicationWindowStart,
    detail.event.applicationWindowEnd,
  );
  const windowOpen = win.kind === "OPEN" || win.kind === "CLOSING_SOON";

  return (
    <div
      className="min-h-screen bg-[#FDFEF6]"
      style={{
        backgroundImage:
          "radial-gradient(circle at 8% 12%, rgba(230, 254, 176, 0.45) 0%, transparent 42%), radial-gradient(circle at 92% 88%, rgba(230, 254, 176, 0.4) 0%, transparent 42%)",
      }}
    >
      <CircularBreakingTicker items={tickerItems} />

      <div className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-10 space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#3F564C]">
          <Link href={`${prefix}/circulars`} className="underline">
            সকল সার্কুলার
          </Link>
          <span>/</span>
          <Link
            href={`${prefix}/circulars/${detail.slug}`}
            className="underline"
          >
            {detail.circularNo}
          </Link>
          <span>/</span>
          <span>আবেদন</span>
        </div>

        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F2920]">
            {detail.title} — আবেদন ফর্ম
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#3F564C]">
            বিজ্ঞপ্তি নং: {detail.circularNo}
          </p>
        </div>

        <CircularApplyWizard
          detail={detail}
          localePrefix={prefix}
          preselectedDistrictId={districtId}
          windowOpen={windowOpen}
        />
      </div>
    </div>
  );
}
