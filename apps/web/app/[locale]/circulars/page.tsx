import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import CircularBreakingTicker, {
  type CircularTickerItem,
} from "@/components/circulars/CircularBreakingTicker";
import { Badge, Card, EmptyState, PageHeaderBanner } from "@/components/ui";
import {
  computeCircularWindowState,
  fetchPublicCircularJson,
  formatBnDateTime,
  PublicCircularListItem,
  toBnDigits,
} from "./_lib/public-circular-api";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "জেলাভিত্তিক ইমাম প্রশিক্ষণ সার্কুলার | আস্-সুন্নাহ ফাউন্ডেশন",
    description:
      "আস্-সুন্নাহ ফাউন্ডেশনের চলমান ও আসন্ন জেলাভিত্তিক ইমাম প্রশিক্ষণ সার্কুলার দেখুন এবং অনলাইনে আবেদন করুন।",
    openGraph: {
      title: "জেলাভিত্তিক ইমাম প্রশিক্ষণ সার্কুলার | আস্-সুন্নাহ ফাউন্ডেশন",
      description:
        "জেলাভিত্তিক আসন বণ্টনসহ ইমাম প্রশিক্ষণের সর্বশেষ বিজ্ঞপ্তি ও অনলাইন আবেদন।",
      type: "website",
    },
  };
}

export default async function PublicCircularsListPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const prefix = !locale || locale === "bn" ? "" : `/${locale}`;

  const [listRes, tickerItems] = await Promise.all([
    fetchPublicCircularJson<{ data: PublicCircularListItem[] }>("/circulars", {
      data: [],
    }),
    fetchPublicCircularJson<CircularTickerItem[]>("/circulars/ticker", []),
  ]);

  const items = Array.isArray(listRes?.data) ? listRes.data : [];

  return (
    <div className="min-h-screen bg-off-white">
      <CircularBreakingTicker items={tickerItems} />

      <PageHeaderBanner
        title="জেলাভিত্তিক ইমাম প্রশিক্ষণ সার্কুলার"
        subtitle="আপনার জেলার আসন ও সময়সীমা দেখে সরাসরি অনলাইনে আবেদন করুন।"
        imageSrc="/assets/images/mosque-courtyard.jpg"
        imageAlt="জেলাভিত্তিক ইমাম প্রশিক্ষণ সার্কুলার"
        actions={
          <Link
            href={`${prefix}/circulars/track`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#EC9C24] px-5 py-2.5 text-xs sm:text-sm font-bold text-[#0F2920] hover:bg-[#d88b17] transition-colors shadow-sm"
          >
            আবেদনের অবস্থা জানুন / সংশোধন
          </Link>
        }
      />

      <div className="container-site py-8 sm:py-10 space-y-6">

        {items.length === 0 ? (
          <EmptyState
            title="বর্তমানে কোনো প্রকাশিত সার্কুলার নেই"
            description="নতুন ইমাম প্রশিক্ষণ সার্কুলার প্রকাশিত হলে এখানে এবং নিউজ টিকারে দেখা যাবে।"
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {items.map((item) => {
              const win = computeCircularWindowState(
                item.event.applicationWindowStart,
                item.event.applicationWindowEnd,
              );
              const badgeVariant =
                win.kind === "OPEN"
                  ? "success"
                  : win.kind === "CLOSING_SOON"
                    ? "warning"
                    : win.kind === "COMING_SOON"
                      ? "primary"
                      : "error";

              return (
                <Card
                  key={item.id}
                  className="p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#3F564C]">
                        বিজ্ঞপ্তি নং: {item.circularNo}
                      </span>
                      <Badge variant={badgeVariant}>{win.labelBn}</Badge>
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-[#0F2920]">
                      {item.title}
                    </h2>
                    <p className="text-sm text-[#3F564C] line-clamp-3">
                      {item.summary}
                    </p>
                    <div className="pt-1 text-xs text-[#0F2920] space-y-1">
                      <p>
                        <strong>আবেদনের শেষ সময়:</strong>{" "}
                        {formatBnDateTime(item.event.applicationWindowEnd)}
                        {(win.kind === "OPEN" ||
                          win.kind === "CLOSING_SOON") && (
                          <span className="ml-2 font-bold text-[#005C2E]">
                            (আর {toBnDigits(win.daysLeft)} দিন বাকি)
                          </span>
                        )}
                      </p>
                      <p>
                        <strong>বরাদ্দকৃত জেলা:</strong>{" "}
                        {toBnDigits(item._count?.districtAllocations || 0)}টি
                        জেলা
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Link
                      href={`${prefix}/circulars/${item.slug}`}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-[#007A3D] px-4 py-2 text-xs font-bold text-white hover:bg-[#005C2E] transition-colors"
                    >
                      বিস্তারিত ও জেলা বোর্ড
                    </Link>
                    {(win.kind === "OPEN" || win.kind === "CLOSING_SOON") && (
                      <Link
                        href={`${prefix}/circulars/${item.slug}/apply`}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#007A3D] bg-white px-4 py-2 text-xs font-bold text-[#005C2E] hover:bg-[#EBF5EF] transition-colors"
                      >
                        আবেদন করুন
                      </Link>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
