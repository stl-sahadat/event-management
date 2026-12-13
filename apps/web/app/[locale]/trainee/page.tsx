"use client";

// Module: Trainee Portal Dashboard
// Purpose: World-class institutional dashboard for authenticated trainees with Bangla greeting, next class, points & badges, report status
// Key Features: Mosque-Forest & Warm Parchment craft, STRICTLY NO star rating (points & badges only), 3G offline caching, 48px touch targets

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { traineeFetch } from "../../../lib/trainee-auth";
import {
  cacheDashboardData,
  getCachedDashboardData,
} from "../../../lib/offline-storage";
import {
  KhatamSeal,
  ArrowRightIcon,
} from "../../../components/home/IslamicMotifs";
import { toBengaliDigits } from "../../../lib/date-utils";

interface DashboardData {
  profile: {
    id: string;
    name: string;
    mobile: string;
    email?: string;
    district: string;
    category: string;
    totalPoints: number;
  };
  greeting: string;
  nextClass: {
    id: string;
    title: string;
    trainingTitle: string;
    scheduleStart: string;
    scheduleEnd: string;
    type: string;
    venue: string;
    joinUrl: string | null;
    trainer: {
      id: string;
      name: string;
      bio: string;
      photoUrl: string;
    };
    timeRemaining: string;
  } | null;
  monthlyReportStatus: {
    currentMonth: string;
    status: string;
    deadline: string;
    daysRemaining: number;
    pointsEarned: number;
    isSubmitted: boolean;
  };
  gamification: {
    totalPoints: number;
    badges: Array<{
      id: string;
      name: string;
      icon: string;
      description: string;
      earnedAt: string;
    }>;
    pointsHistory: Array<{
      id: string;
      date: string;
      title: string;
      points: string;
    }>;
  };
  newResources: Array<{
    id: string;
    title: string;
    type: string;
    topic: string;
    publishDate: string;
    fileUrl: string;
    fileSize: number;
  }>;
  trainings?: Array<{
    id: string;
    title: string;
    batchName: string;
    enrollmentDate: string;
    status: string;
    progress: number;
    totalModules: number;
    completedModules: number;
    venue: string;
    schedule: string;
    trainers: Array<{ id: string; name: string; bio?: string }>;
    certificateNumber?: string;
    hasCertificate?: boolean;
  }>;
}

const initialData: DashboardData = {
  profile: {
    id: "",
    name: "সম্মানিত ট্রেইনি",
    mobile: "",
    district: "ঢাকা",
    category: "TRAINEE",
    totalPoints: 0,
  },
  greeting: "আসসালামু আলাইকুম, সম্মানিত ট্রেইনি! আস্-সুন্নাহ ট্রেইনি পোর্টালে স্বাগতম",
  nextClass: null,
  monthlyReportStatus: {
    currentMonth: "নভেম্বর ২০২৬",
    status: "PENDING",
    deadline: "২০২৬-১১-৩০",
    daysRemaining: 0,
    pointsEarned: 0,
    isSubmitted: false,
  },
  gamification: {
    totalPoints: 0,
    badges: [],
    pointsHistory: [],
  },
  newResources: [],
  trainings: [],
};

export default function TraineeDashboardPage() {
  const [data, setData] = useState<DashboardData>(initialData);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));

    const normalizeDashboard = (raw: Partial<DashboardData> & { pointsSummary?: { total?: number }; profile?: Partial<DashboardData["profile"]> & { total_points?: number } }): DashboardData => ({
      ...initialData,
      ...raw,
      profile: { ...initialData.profile, ...(raw.profile || {}) },
      monthlyReportStatus: {
        ...initialData.monthlyReportStatus,
        ...(raw.monthlyReportStatus || {}),
      },
      gamification: {
        totalPoints:
          raw.gamification?.totalPoints ??
          raw.pointsSummary?.total ??
          raw.profile?.totalPoints ??
          raw.profile?.total_points ??
          0,
        badges: Array.isArray(raw.gamification?.badges)
          ? raw.gamification.badges
          : [],
        pointsHistory: Array.isArray(raw.gamification?.pointsHistory)
          ? raw.gamification.pointsHistory
          : [],
      },
      newResources: Array.isArray(raw.newResources) ? raw.newResources : [],
      trainings: Array.isArray(raw.trainings) ? raw.trainings : [],
    });

    // 1. First load from IndexedDB cache for instant offline render on 3G
    getCachedDashboardData<DashboardData>().then((cached) => {
      if (cached && cached.profile) {
        setData(normalizeDashboard(cached));
      }
    });

    // 2. Refresh from live backend (bypass browser/SW cache)
    traineeFetch("/api/trainee/dashboard", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((live) => {
        if (live && live.profile) {
          const normalized = normalizeDashboard(live);
          setData(normalized);
          cacheDashboardData(normalized);
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("trainee-dashboard-points", {
                detail: {
                  points: normalized.gamification.totalPoints,
                  unread:
                    typeof live.unreadNotificationsCount === "number"
                      ? live.unreadNotificationsCount
                      : undefined,
                },
              }),
            );
          }
        }
      })
      .catch(() => {});

    return () => cancelAnimationFrame(raf);
  }, []);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "APPROVED":
        return (
          <span className="bg-emerald-50 text-[#005C2E] border border-emerald-200 px-2.5 py-0.5 rounded-full text-xs font-semibold">
            অনুমোদিত (+৫০ পয়েন্ট)
          </span>
        );
      case "UNDER_REVIEW":
        return (
          <span className="bg-amber-50 text-[#92400E] border border-amber-200 px-2.5 py-0.5 rounded-full text-xs font-semibold">
            পর্যালোচনাধীন
          </span>
        );
      default:
        return (
          <span className="bg-red-50 text-[#991B1B] border border-red-200 px-2.5 py-0.5 rounded-full text-xs font-semibold">
            জমা দেওয়া হয়নি
          </span>
        );
    }
  };

  const getResourceLabel = (type: string) => {
    switch (type) {
      case "KHUTBA_PDF":
        return {
          label: "খুতবা",
          bg: "bg-emerald-50 text-[#005C2E] border-emerald-200",
        };
      case "BOOK_PDF":
        return {
          label: "বই ও ম্যানুয়াল",
          bg: "bg-[#FAF7F1] text-[#0F2920] border-[#0F2920]/15",
        };
      case "SLIDE_DECK":
        return {
          label: "স্লাইড ডেক",
          bg: "bg-amber-50 text-[#92400E] border-amber-200",
        };
      default:
        return {
          label: "প্রবন্ধ",
          bg: "bg-[#FAF7F1] text-[#3F564C] border-[#0F2920]/15",
        };
    }
  };

  const motionCardClass = `transition-[transform,opacity,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
    entered ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
  }`;

  const totalPoints =
    data.gamification?.totalPoints ?? data.profile.totalPoints ?? 0;
  const totalTrainings = data.trainings?.length || 0;
  const earnedBadgesCount = data.gamification?.badges?.length || 0;

  return (
    <div className="space-y-6">
      {/* 1. Sunlit Emerald Hero Greeting Banner (Main-Site Hero Aesthetic) */}
      <section
        style={{ transitionDelay: "0ms" }}
        className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#002E29] via-[#004D36] to-[#006338] border border-emerald-400/20 border-b-[3px] border-b-[#F2B84B] text-white p-5 sm:p-8 shadow-[0_20px_50px_-15px_rgba(0,74,56,0.38)] ${motionCardClass}`}
      >
        {/* Subtle Islamic Geometric Lattice Overlay */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="trainee-hero-pattern"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M24 0L48 24L24 48L0 24Z"
                fill="none"
                stroke="#F2B84B"
                strokeWidth="1"
              />
              <circle
                cx="24"
                cy="24"
                r="8"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="0.75"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#trainee-hero-pattern)" />
        </svg>

        {/* Subtle Sunlit Ambient Glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#10B981]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-[#F2B84B]/12 blur-3xl"
        />

        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5 lg:gap-8">
          <div className="max-w-3xl">
            <h1 className="!text-white text-xl sm:text-2xl lg:text-[28px] font-bold leading-[1.38] mb-2">
              {data.greeting}
            </h1>

            <p className="text-[#D5E6DC] text-xs sm:text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F2B84B]" />
                জেলা: {data.profile.district || "ঢাকা"}
              </span>
              {data.profile.mobile && (
                <span className="inline-flex items-center gap-1.5 text-[#B7D7C7]">
                  <span aria-hidden="true" className="text-[#F2B84B]">•</span>
                  আইডি: {data.profile.mobile}
                </span>
              )}
            </p>
          </div>

          {/* Points Folio Box */}
          <Link
            href="#points"
            className="group w-full lg:w-auto lg:min-w-[210px] bg-white/10 hover:bg-white/15 backdrop-blur-md border border-[#F2B84B]/45 rounded-2xl px-5 py-3.5 sm:py-4 flex lg:block items-center justify-between text-left lg:text-right transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[#FEF08A] shrink-0 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.25)]"
          >
            <span className="text-xs font-medium text-[#D5E6DC] lg:block lg:mb-1">
              মোট অর্জিত পয়েন্ট
            </span>
            <div className="flex items-baseline lg:justify-end gap-1.5">
              <span className="text-2xl sm:text-4xl font-extrabold text-[#FEF08A] tracking-tight">
                {toBengaliDigits(totalPoints)}
              </span>
              <span className="text-xs font-medium text-[#D5E6DC]">পয়েন্ট</span>
            </div>
          </Link>
        </div>

        {/* Executive KPI Summary Strip */}
        <div className="relative z-10 mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-white/15 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Link
            href="/trainee/classes"
            className="group bg-white/[0.08] hover:bg-white/[0.15] backdrop-blur-sm border border-white/12 hover:border-white/25 rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 transition-all duration-200"
          >
            <span className="text-[11px] sm:text-xs text-[#B7D7C7] block">পরবর্তী ক্লাস</span>
            <span className="text-sm font-bold text-white truncate block mt-1">
              {data.nextClass ? data.nextClass.timeRemaining : "নির্ধারিত নেই"}
            </span>
          </Link>

          <Link
            href="/trainee/profile"
            className="group bg-white/[0.08] hover:bg-white/[0.15] backdrop-blur-sm border border-white/12 hover:border-white/25 rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 transition-all duration-200"
          >
            <span className="text-[11px] sm:text-xs text-[#B7D7C7] block">নথিভুক্ত কোর্স</span>
            <span className="text-sm font-bold text-white block mt-1">
              {toBengaliDigits(totalTrainings)} টি প্রশিক্ষণ
            </span>
          </Link>

          <Link
            href="/trainee/field-work"
            className="group bg-white/[0.08] hover:bg-white/[0.15] backdrop-blur-sm border border-white/12 hover:border-white/25 rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 transition-all duration-200"
          >
            <span className="text-[11px] sm:text-xs text-[#B7D7C7] block">মাসিক মাঠকর্ম</span>
            <span className="text-sm font-bold text-[#FEF08A] block mt-1">
              {data.monthlyReportStatus?.isSubmitted
                ? "জমা সম্পন্ন"
                : "জমা বাকি আছে"}
            </span>
          </Link>

          <Link
            href="/trainee/certificates"
            className="group bg-white/[0.08] hover:bg-white/[0.15] backdrop-blur-sm border border-white/12 hover:border-white/25 rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 transition-all duration-200"
          >
            <span className="text-[11px] sm:text-xs text-[#B7D7C7] block">
              অর্জিত ব্যাজ ও সনদ
            </span>
            <span className="text-sm font-bold text-white block mt-1">
              {toBengaliDigits(earnedBadgesCount)} টি ব্যাজ
            </span>
          </Link>
        </div>
      </section>

      {/* 2. Balanced 12-Column Institutional Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (8 Cols): Next Class, Trainings, Resources */}
        <div className="lg:col-span-8 space-y-6">
          {/* Next Upcoming Class Card */}
          <section
            style={{ transitionDelay: "70ms" }}
            className={`group relative overflow-hidden bg-white border border-slate-200/45 hover:border-[#008E48]/30 rounded-3xl p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)] ${motionCardClass}`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#92400E] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />

            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                {data.nextClass ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#007A3D]" />
                ) : (
                  <KhatamSeal className="w-4 h-4 text-[#92400E]" />
                )}
                <h2 className="font-bold text-[#0F2920] text-lg">
                  পরবর্তী ক্লাস
                </h2>
              </div>
              {data.nextClass && (
                <span className="text-xs font-semibold text-[#005C2E] bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                  {data.nextClass.type === "ONLINE"
                    ? "অনলাইন লাইভ"
                    : "সরাসরি অডিটোরিয়াম"}
                </span>
              )}
            </div>

            {data.nextClass ? (
              <>
                <div className="bg-[#FAF7F1] rounded-xl p-5 border border-[#0F2920]/10 mb-5">
                  <h3 className="font-bold text-[#0F2920] text-base sm:text-lg mb-1">
                    {data.nextClass.title}
                  </h3>
                  <p className="text-xs text-[#3F564C] mb-4">
                    {data.nextClass.trainingTitle}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-[#0F2920]">
                    <div>
                      <span className="text-[#3F564C]">সময়সূচি: </span>
                      <strong className="font-semibold">
                        {data.nextClass.timeRemaining}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#3F564C]">স্থান: </span>
                      <span>{data.nextClass.venue}</span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[#3F564C]">প্রশিক্ষক: </span>
                      <strong className="font-semibold">
                        {data.nextClass.trainer?.name || "আস্-সুন্নাহ প্রশিক্ষক"}
                      </strong>{" "}
                      {data.nextClass.trainer?.bio && (
                        <span className="text-[#3F564C]">
                          ({data.nextClass.trainer.bio})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  {data.nextClass.joinUrl ? (
                    <a
                      href={data.nextClass.joinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-glint-primary flex-1 bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] active:scale-[0.985] text-white text-center py-3 px-4 rounded-xl font-semibold text-sm min-h-[48px] flex items-center justify-center gap-2 transition-all duration-200 shadow-[0_6px_18px_-4px_rgba(0,142,72,0.4)] focus-visible:ring-2 focus-visible:ring-[#008E48] focus-visible:outline-none"
                    >
                      <span>সরাসরি ক্লাসে যোগ দিন</span>
                      <ArrowRightIcon className="w-4 h-4" />
                    </a>
                  ) : (
                    <Link
                      href="/trainee/classes"
                      className="btn-glint-primary flex-1 bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] active:scale-[0.985] text-white text-center py-3 px-4 rounded-xl font-semibold text-sm min-h-[48px] flex items-center justify-center gap-2 transition-all duration-200 shadow-[0_6px_18px_-4px_rgba(0,142,72,0.4)] focus-visible:ring-2 focus-visible:ring-[#008E48] focus-visible:outline-none"
                    >
                      <span>বিস্তারিত দেখুন</span>
                      <ArrowRightIcon className="w-4 h-4" />
                    </Link>
                  )}

                  <Link
                    href="/trainee/classes"
                    className="border border-[#0F2920]/15 text-[#0F2920] hover:bg-[#FAF7F1] text-center py-3 px-4 rounded-xl font-semibold text-sm min-h-[48px] flex items-center justify-center transition-colors focus-visible:ring-2 focus-visible:ring-[#005C2E] focus-visible:outline-none"
                  >
                    সকল ক্লাসের সময়সূচি ও উপস্থিতি
                  </Link>
                </div>
              </>
            ) : (
              <div className="bg-[#F5FAF7] rounded-2xl p-5 border border-emerald-900/10 text-center">
                <div className="w-11 h-11 rounded-xl bg-white border border-[#0F2920]/10 text-[#005C2E] flex items-center justify-center mx-auto mb-3">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <p className="text-base font-semibold text-[#0F2920] mb-1">
                  বর্তমানে কোনো নির্ধারিত ক্লাস নেই
                </p>
                <p className="text-xs text-[#3F564C] mb-5 max-w-md mx-auto">
                  নতুন ক্লাস বা লাইভ সেশন নির্ধারিত হলে এখানে বিস্তারিত ও সরাসরি
                  যোগদানের লিংক পাবেন।
                </p>
                <Link
                  href="/trainee/classes"
                  className="inline-flex items-center justify-center gap-2 bg-white border border-[#0F2920]/15 text-[#0F2920] hover:border-[#005C2E]/40 hover:text-[#005C2E] px-4 py-2.5 rounded-xl font-semibold text-xs min-h-[44px] transition-colors focus-visible:ring-2 focus-visible:ring-[#005C2E] focus-visible:outline-none"
                >
                  <span>সকল ক্লাসের সময়সূচি ও উপস্থিতি</span>
                  <ArrowRightIcon className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </section>

          {/* My Enrolled & Completed Trainings */}
          <section
            style={{ transitionDelay: "140ms" }}
            className={`group relative overflow-hidden bg-white border border-slate-200/45 rounded-3xl p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)] ${motionCardClass}`}
            data-testid="dashboard-trainings-section"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="font-bold text-[#0F2920] text-lg">
                  আমার প্রশিক্ষণ ও কোর্সসমূহ (
                  {toBengaliDigits(data.trainings?.length || 0)} টি কোর্স)
                </h2>
                <p className="text-xs text-[#3F564C]">
                  আপনার সমস্ত নথিভুক্ত ও সম্পন্ন প্রশিক্ষণ কার্যক্রম
                </p>
              </div>
              <Link
                href="/trainee/profile"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#005C2E] hover:underline min-h-[36px]"
              >
                <span>প্রোফাইলে সব দেখুন</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>

            {data.trainings && data.trainings.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {data.trainings.map((tr) => (
                  <div
                    key={tr.id}
                    className="bg-[#FAF7F1] border border-[#0F2920]/12 rounded-xl p-4 flex flex-col justify-between hover:border-[#005C2E]/40 transition-colors"
                    data-testid={`training-card-${tr.id}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-white text-[#005C2E] border border-[#0F2920]/10">
                          {tr.batchName}
                        </span>
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                            tr.status === "সম্পন্ন"
                              ? "bg-emerald-50 text-[#005C2E] border border-emerald-200"
                              : tr.status === "চলমান"
                                ? "bg-amber-50 text-[#92400E] border border-amber-200"
                                : "bg-white text-[#3F564C] border border-[#0F2920]/10"
                          }`}
                        >
                          {tr.status}
                        </span>
                      </div>
                      <h3 className="font-bold text-[#0F2920] text-sm sm:text-base mb-1.5 line-clamp-2">
                        {tr.title}
                      </h3>
                      <p className="text-xs text-[#3F564C] mb-3">
                        স্থান: {tr.venue} • সময়সূচি: {tr.schedule}
                      </p>
                    </div>

                    <div className="mt-2 pt-3 border-t border-[#0F2920]/10">
                      <div className="flex justify-between items-center text-xs mb-1.5">
                        <span className="text-[#3F564C]">
                          কোর্স অগ্রগতি ({toBengaliDigits(tr.completedModules)}/
                          {toBengaliDigits(tr.totalModules)} মডিউল)
                        </span>
                        <span className="font-bold text-[#005C2E]">
                          {toBengaliDigits(tr.progress)}%
                        </span>
                      </div>
                      <div className="w-full bg-[#0F2920]/10 rounded-full h-2 overflow-hidden mb-3">
                        <div
                          className="bg-[#005C2E] h-2 rounded-full transition-[width] duration-700 ease-out"
                          style={{ width: `${tr.progress}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        {tr.status === "সম্পন্ন" ? (
                          <Link
                            href="/trainee/certificates"
                            className="text-xs font-semibold text-white bg-[#005C2E] hover:bg-[#0A3022] px-3 py-1.5 rounded-lg inline-flex items-center gap-1 transition-colors"
                          >
                            <span>ডিজিটাল সনদপত্র</span>
                          </Link>
                        ) : (
                          <Link
                            href="/trainee/classes"
                            className="text-xs font-semibold text-[#0F2920] bg-white border border-[#0F2920]/15 hover:border-[#005C2E]/40 px-3 py-1.5 rounded-lg transition-colors"
                          >
                            ক্লাস সময়সূচি
                          </Link>
                        )}
                        <span className="text-[11px] text-[#3F564C] truncate">
                          প্রশিক্ষক:{" "}
                          {tr.trainers?.[0]?.name || "মাওলানা আহমাদুল্লাহ"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-[#F5FAF7] border border-emerald-900/10 rounded-2xl p-6 text-center">
                <p className="text-sm font-semibold text-[#0F2920] mb-1.5">
                  কোনো সক্রিয় প্রশিক্ষণ পাওয়া যায়নি
                </p>
                <Link
                  href="/events"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#007A3D] bg-white border border-emerald-900/15 hover:border-[#008E48]/50 hover:bg-emerald-50/50 px-4 py-2.5 rounded-xl transition-all shadow-xs"
                >
                  <span>আসন্ন ইভেন্ট ও প্রশিক্ষণ দেখুন</span>
                  <ArrowRightIcon className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </section>

          {/* Newly Released Resources (Touch-snap slider on mobile, 2-col grid on desktop) */}
          <section
            style={{ transitionDelay: "210ms" }}
            className={`bg-white border border-slate-200/45 rounded-3xl p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)] ${motionCardClass}`}
          >
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2 className="font-bold text-[#0F2920] text-lg">
                নতুন প্রকাশিত রিসোর্স ও খুতবা
              </h2>
              <Link
                href="/trainee/resources"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#007A3D] hover:underline"
              >
                <span>সব দেখুন</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>

            {data.newResources.length > 0 ? (
              <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:overflow-visible sm:pb-0">
                {data.newResources.map((res) => {
                  const badge = getResourceLabel(res.type);
                  return (
                    <div
                      key={res.id}
                      className="min-w-[260px] sm:min-w-0 snap-start p-5 rounded-2xl border border-emerald-900/10 hover:border-[#008E48]/40 bg-[#F6FAF7] hover:bg-white hover:shadow-[0_12px_28px_-12px_rgba(0,122,61,0.14)] transition-all duration-300 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span
                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${badge.bg}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <h3 className="font-bold text-[#0F2920] text-sm leading-snug mb-1.5 line-clamp-2">
                          {res.title}
                        </h3>
                        <p className="text-xs text-[#3F564C] mb-4 line-clamp-1">
                          {res.topic}
                        </p>
                      </div>
                      <Link
                        href="/trainee/resources"
                        className="w-full text-center bg-white hover:bg-[#007A3D] text-[#007A3D] hover:text-white border border-emerald-900/15 hover:border-[#007A3D] text-xs font-semibold py-2.5 px-3 rounded-xl min-h-[42px] flex items-center justify-center transition-colors shadow-xs"
                      >
                        দেখুন ও ডাউনলোড
                      </Link>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-[#F5FAF7] border border-emerald-900/10 rounded-2xl p-6 text-center">
                <p className="text-xs text-[#3F564C]">
                  এখনো কোনো নতুন রিসোর্স প্রকাশিত হয়নি।
                </p>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN (4 Cols): Monthly Report CTA, Points & Badges, Quick Shortcuts */}
        <div className="lg:col-span-4 space-y-6">
          {/* Monthly Field Report Action Card */}
          <section
            style={{ transitionDelay: "100ms" }}
            className={`group relative overflow-hidden bg-white border border-slate-200/45 hover:border-[#008E48]/30 rounded-3xl p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)] ${motionCardClass}`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#92400E] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />

            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="w-10 h-10 rounded-xl bg-[#FAF7F1] border border-[#C59B27]/35 text-[#92400E] flex items-center justify-center shrink-0">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
              </div>
              {getStatusBadge(data.monthlyReportStatus?.status || "PENDING")}
            </div>

            <h2 className="font-bold text-[#0F2920] text-base sm:text-lg mb-1">
              মাসিক মাঠকর্ম রিপোর্ট
            </h2>
            <p className="text-xs text-[#92400E] font-medium mb-3">
              {data.monthlyReportStatus?.currentMonth || "ডিসেম্বর ২০২৬"}
            </p>

            <div className="bg-[#F5FAF7] border border-emerald-900/10 rounded-2xl p-4 text-xs text-[#3F564C] space-y-1.5 mb-4">
              <div>
                শেষ সময়:{" "}
                <strong className="text-[#0F2920]">
                  {data.monthlyReportStatus?.deadline || "২০২৬-১২-৩১"}
                </strong>
              </div>
              <div>
                অবশিষ্ট সময়:{" "}
                <strong className="text-[#0F2920]">
                  {toBengaliDigits(data.monthlyReportStatus?.daysRemaining ?? 0)} দিন
                </strong>{" "}
                • প্রতি রিপোর্টে ৫০ পয়েন্ট
              </div>
            </div>

            <Link
              href="/trainee/field-work"
              className="btn-glint-primary w-full bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] active:scale-[0.985] text-white px-4 py-3 rounded-xl font-semibold text-sm min-h-[48px] flex items-center justify-center gap-2 transition-all duration-200 shadow-[0_6px_18px_-4px_rgba(0,142,72,0.4)] focus-visible:ring-2 focus-visible:ring-[#008E48] focus-visible:outline-none"
            >
              <span>
                {data.monthlyReportStatus?.isSubmitted
                  ? "রিপোর্ট বিস্তারিত দেখুন"
                  : "এখনই রিপোর্ট জমা দিন"}
              </span>
              <ArrowRightIcon className="w-4 h-4" />
            </Link>
          </section>

          {/* Points & Badges Folio (STRICTLY NO STAR RATINGS) */}
          <section
            id="points"
            style={{ transitionDelay: "180ms" }}
            className={`bg-white border border-slate-200/45 rounded-3xl p-6 shadow-[0_0_26px_rgba(0,122,61,0.085)] ${motionCardClass}`}
          >
            <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-[#0F2920]/10">
              <div>
                <h2 className="font-bold text-[#0F2920] text-base sm:text-lg">
                  পয়েন্ট ও অর্জিত ব্যাজ
                </h2>
                <p className="text-xs text-[#3F564C]">
                  সক্রিয় অংশগ্রহণ ও মাঠকর্মের স্বীকৃতি
                </p>
              </div>
              <div className="text-right">
                <span className="text-2xl font-bold text-[#005C2E] block leading-none">
                  {toBengaliDigits(totalPoints)}
                </span>
                <span className="text-[11px] text-[#3F564C]">মোট পয়েন্ট</span>
              </div>
            </div>

            {data.gamification?.badges && data.gamification.badges.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 mb-5">
                {data.gamification.badges.map((badge) => (
                  <div
                    key={badge.id}
                    className="bg-[#FAF7F1] border border-[#0F2920]/10 rounded-xl p-3 text-center flex flex-col items-center justify-center"
                  >
                    <span className="text-2xl mb-1">{badge.icon}</span>
                    <span className="font-bold text-[#0F2920] text-xs block">
                      {badge.name}
                    </span>
                    <span className="text-[11px] text-[#3F564C] line-clamp-2 mt-0.5 leading-tight">
                      {badge.description}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-[#F5FAF7] border border-emerald-900/10 rounded-2xl p-4 text-center mb-5">
                <p className="text-xs text-[#3F564C] leading-relaxed">
                  কোর্স ও মাঠকর্মে সক্রিয়তার ভিত্তিতে ব্যাজ প্রদান করা হবে।
                </p>
              </div>
            )}

            <div>
              <h3 className="font-semibold text-[#0F2920] text-xs mb-2.5">
                সাম্প্রতিক পয়েন্ট ইতিহাস
              </h3>
              {data.gamification?.pointsHistory &&
              data.gamification.pointsHistory.length > 0 ? (
                <div className="space-y-2">
                  {data.gamification.pointsHistory.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-[#F5FAF7] text-xs border border-emerald-900/10"
                    >
                      <div className="min-w-0 pr-2">
                        <span className="text-[#3F564C] text-[10px] block">
                          {h.date}
                        </span>
                        <span className="text-[#0F2920] font-medium truncate block">
                          {h.title}
                        </span>
                      </div>
                      <span className="font-bold text-[#007A3D] shrink-0">
                        {h.points}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#3F564C] bg-[#F5FAF7] p-3.5 rounded-2xl border border-emerald-900/10 leading-relaxed">
                  ক্লাস ও মাঠকর্ম রিপোর্টের মাধ্যমে পয়েন্ট অর্জন করুন।
                </p>
              )}
            </div>
          </section>

          {/* Quick Shortcuts */}
          <section
            style={{ transitionDelay: "240ms" }}
            className={`bg-white border border-slate-200/45 rounded-3xl p-5 shadow-[0_0_26px_rgba(0,122,61,0.085)] ${motionCardClass}`}
          >
            <h2 className="font-bold text-[#0F2920] text-sm mb-3">দ্রুত প্রবেশ</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  label: "অনলাইন ক্লাস",
                  href: "/trainee/classes",
                  icon: (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                  ),
                },
                {
                  label: "খুতবা লাইব্রেরি",
                  href: "/trainee/resources",
                  icon: (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                  ),
                },
                {
                  label: "মাঠকর্ম রিপোর্ট",
                  href: "/trainee/field-work",
                  icon: (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                    </svg>
                  ),
                },
                {
                  label: "সনদপত্র",
                  href: "/trainee/certificates",
                  icon: (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                    </svg>
                  ),
                },
              ].map((shortcut) => (
                <Link
                  key={shortcut.href}
                  href={shortcut.href}
                  className="group bg-[#F5FAF7] hover:bg-gradient-to-r hover:from-[#008E48] hover:to-[#006648] text-[#0F2920] hover:text-white border border-emerald-900/10 hover:border-transparent rounded-2xl p-3.5 text-center transition-all duration-200 min-h-[52px] flex items-center justify-center gap-2 text-xs font-semibold active:scale-[0.98] shadow-xs"
                >
                  <span className="text-[#007A3D] group-hover:text-white transition-colors">
                    {shortcut.icon}
                  </span>
                  <span>{shortcut.label}</span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
