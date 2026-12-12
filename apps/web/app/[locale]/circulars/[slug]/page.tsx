import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CircularBreakingTicker, {
  type CircularTickerItem,
} from "@/components/circulars/CircularBreakingTicker";
import { Badge, Card } from "@/components/ui";
import {
  computeCircularWindowState,
  fetchPublicCircularJson,
  formatBnDateTime,
  PublicCircularDetail,
  sanitizePublicHtml,
  toBnDigits,
} from "../_lib/public-circular-api";
import DistrictBoardClient from "./_components/DistrictBoardClient";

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
  if (!detail) {
    return { title: "সার্কুলার পাওয়া যায়নি | আস্-সুন্নাহ ফাউন্ডেশন" };
  }
  return {
    title: `${detail.title} | আস্-সুন্নাহ ফাউন্ডেশন`,
    description: detail.summary,
    openGraph: {
      title: detail.title,
      description: detail.summary,
      type: "article",
    },
  };
}

export default async function PublicCircularDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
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
  const pdfHref = detail.pdfUrl || `/api/circulars/${detail.slug}/pdf`;

  return (
    <div
      className="min-h-screen bg-[#FDFEF6]"
      style={{
        backgroundImage:
          "radial-gradient(circle at 8% 12%, rgba(230, 254, 176, 0.45) 0%, transparent 42%), radial-gradient(circle at 92% 88%, rgba(230, 254, 176, 0.4) 0%, transparent 42%)",
      }}
    >
      <CircularBreakingTicker items={tickerItems} />

      <div className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-10 space-y-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#3F564C]">
          <Link
            href={`${prefix}/circulars`}
            className="underline hover:text-[#005C2E]"
          >
            সকল সার্কুলার
          </Link>
          <span>/</span>
          <span>{detail.circularNo}</span>
        </div>

        {win.kind === "COMING_SOON" && (
          <div
            role="status"
            className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-900"
          >
            এই সার্কুলারের আবেদন এখনও শুরু হয়নি। আবেদন শুরু হবে:{" "}
            {formatBnDateTime(detail.event.applicationWindowStart)}
          </div>
        )}
        {win.kind === "CLOSED" && (
          <div
            role="status"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900"
          >
            এই সার্কুলারের আবেদনের সময়সীমা শেষ হয়েছে।
          </div>
        )}

        <Card className="p-5 sm:p-8 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    windowOpen
                      ? win.kind === "CLOSING_SOON"
                        ? "warning"
                        : "success"
                      : "error"
                  }
                >
                  {win.labelBn}
                </Badge>
                <span className="text-xs font-semibold text-[#3F564C]">
                  বিজ্ঞপ্তি নং: {detail.circularNo}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F2920]">
                {detail.title}
              </h1>
              <p className="text-xs text-[#3F564C]">
                প্রকাশের তারিখ: {formatBnDateTime(detail.issuedAt)}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={pdfHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#007A3D] bg-white px-4 py-2 text-xs font-bold text-[#005C2E] hover:bg-[#EBF5EF] transition-colors"
              >
                অফিশিয়াল PDF ডাউনলোড
              </a>
              <Link
                href={`${prefix}/circulars/track`}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-[#0F2920] hover:bg-slate-50 transition-colors"
              >
                আবেদনের অবস্থা জানুন
              </Link>
            </div>
          </div>

          <p className="text-sm sm:text-base font-medium text-[#0F2920]">
            {detail.summary}
          </p>

          <div className="grid grid-cols-1 gap-3 rounded-lg bg-[#FAF7F1] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="block font-bold text-[#005C2E]">
                আবেদনের সময়সীমা
              </span>
              <span>
                {formatBnDateTime(detail.event.applicationWindowStart)} –{" "}
                {formatBnDateTime(detail.event.applicationWindowEnd)}
              </span>
            </div>
            <div>
              <span className="block font-bold text-[#005C2E]">
                প্রশিক্ষণের তারিখ
              </span>
              <span>
                {formatBnDateTime(detail.event.scheduleStart)} –{" "}
                {formatBnDateTime(detail.event.scheduleEnd)}
              </span>
            </div>
            <div>
              <span className="block font-bold text-[#005C2E]">ভেন্যু</span>
              <span>{detail.event.venue || "নির্ধারিত প্রশিক্ষণ কেন্দ্র"}</span>
            </div>
            <div>
              <span className="block font-bold text-[#005C2E]">
                যোগ্যতা ও নিয়ম
              </span>
              <span>
                ইমাম ক্যাটাগরি |{" "}
                {detail.requireProfileDistrictMatch
                  ? "নিজ জেলার জন্য আবেদন"
                  : "সকল যোগ্য প্রার্থী"}
              </span>
            </div>
          </div>

          {detail.subjects.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-[#0F2920]">
                প্রশিক্ষণ বিষয়সমূহ ({toBnDigits(detail.subjects.length)})
              </h2>
              <div className="flex flex-wrap gap-2">
                {detail.subjects.map((sub) => (
                  <Badge key={sub.id} variant="neutral">
                    {sub.titleBn}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div
            className="prose prose-sm max-w-none text-sm text-[#0F2920]"
            dangerouslySetInnerHTML={{
              __html: sanitizePublicHtml(detail.body),
            }}
          />
        </Card>

        <DistrictBoardClient
          slug={detail.slug}
          localePrefix={prefix}
          board={detail.districtBoard}
          showCounts={detail.showCounts}
          windowOpen={windowOpen}
          windowKind={win.kind}
        />
      </div>
    </div>
  );
}
