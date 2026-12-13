"use client";

import React, { useState, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { useLocale } from "next-intl";
import { parseDhakaEpoch, padZero, toBengaliDigits } from "../lib/date-utils";
import { localizeEvent } from "../lib/localize-content";
import { getLocalePrefix } from "@/lib/locale-path";

export { parseDhakaEpoch, padZero, toBengaliDigits };

export interface HeroEvent {
  id?: string;
  title?: string;
  scheduleStart?: string | Date;
  applicationWindowEnd?: string | Date;
  state?: string;
  venue?: string;
  capacity?: number;
  [key: string]: unknown;
}

interface HeroProps {
  event?: HeroEvent | null;
}

const HERO_SLIDES = [
  {
    src: "/images/official/hero-shaykh-clean.jpg",
    alt: "শায়খ আহমাদুল্লাহ — আস-সুন্নাহ ফাউন্ডেশনের বৃক্ষরোপণ ও দাওয়াহ কার্যক্রম",
    altEn: "Shaykh Ahmadullah — Tree Plantation & Da'wah Program of As-Sunnah Foundation",
    objectPosition: "100% 24%",
  },
  {
    src: "/images/official/asdri-2.jpg",
    alt: "বিশেষজ্ঞ আলোচকদের পরিচালনায় প্রশিক্ষণ ও দক্ষতা উন্নয়ন সেশন",
    altEn: "Interactive Training & Skill Development Session by Renowned Scholars",
    objectPosition: "center center",
  },
  {
    src: "/images/official/asdri-1.jpg",
    alt: "আস-সুন্নাহ ফাউন্ডেশন কমপ্লেক্স ও আবাসিক প্রশিক্ষণ কেন্দ্র",
    altEn: "As-Sunnah Foundation Complex & Residential Training Campus",
    objectPosition: "center center",
  },
  {
    src: "/assets/images/mosque-complex-v2.jpg",
    alt: "আস-সুন্নাহ মসজিদ কমপ্লেক্স ও গবেষণা কেন্দ্র",
    altEn: "As-Sunnah Mosque Complex & Research Center",
    objectPosition: "center center",
  },
];

const emptySubscribe = () => () => {};

export function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export default function Hero({ event: initialEvent }: HeroProps) {
  const isClient = useIsClient();
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = getLocalePrefix(locale);
  const fmtDigit = (n: number) =>
    isEn || isAr ? padZero(n) : toBengaliDigits(padZero(n));
  const [clientEvent, setClientEvent] = useState<HeroEvent | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const rawEvent = initialEvent || clientEvent;
  const event = React.useMemo(
    () =>
      rawEvent
        ? (localizeEvent(
            rawEvent as Record<string, unknown>,
            locale,
          ) as HeroEvent)
        : null,
    [rawEvent, locale],
  );

  const [timeLeft, setTimeLeft] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    isPast: false,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (initialEvent) return;
    fetch("/api/events")
      .then((res) => (res.ok ? res.json() : []))
      .then((raw: HeroEvent[] | { data?: HeroEvent[] }) => {
        const events = Array.isArray(raw) ? raw : raw?.data || [];
        if (events.length > 0) {
          const now = Date.now();
          const upcoming = events
            .filter(
              (e) =>
                e.state !== "COMPLETED" &&
                e.state !== "ARCHIVED" &&
                Boolean(e.scheduleStart),
            )
            .map((e) => ({
              ...e,
              startTime: parseDhakaEpoch(e.scheduleStart),
            }))
            .filter((e) => e.startTime > 0)
            .sort((a, b) => a.startTime - b.startTime);

          const isOpen = (s?: string) => {
            const v = (s || "").toUpperCase();
            return (
              v === "OPEN" || v === "APPLICATIONS_OPEN" || v === "PUBLISHED"
            );
          };

          const next =
            upcoming.find((e) => e.startTime > now && isOpen(e.state)) ||
            upcoming.find((e) => e.startTime > now) ||
            upcoming[0] ||
            null;
          if (next) {
            setClientEvent(
              localizeEvent(
                next as unknown as Record<string, unknown>,
                locale,
              ) as HeroEvent,
            );
          }
        }
      })
      .catch(() => {});
  }, [initialEvent, locale]);

  useEffect(() => {
    if (!event?.scheduleStart) return;
    const target = parseDhakaEpoch(event.scheduleStart);
    if (!target) return;

    const update = () => {
      const diff = target - Date.now();
      if (diff <= 0) {
        setTimeLeft({
          days: 0,
          hours: 0,
          minutes: 0,
          seconds: 0,
          isPast: true,
        });
        return;
      }
      setTimeLeft({
        days: Math.floor(diff / 86400000),
        hours: Math.floor((diff % 86400000) / 3600000),
        minutes: Math.floor((diff % 3600000) / 60000),
        seconds: Math.floor((diff % 60000) / 1000),
        isPast: false,
      });
    };

    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [event?.scheduleStart]);

  const hasEvent = Boolean(event?.id && event?.title);
  const currentSlide = HERO_SLIDES[slideIndex] || HERO_SLIDES[0];

  return (
    <section className="relative isolate overflow-hidden bg-[#061E16] pt-24 pb-12 text-ivory md:pt-28 md:pb-16">
      {/* Seamless Full-Width Right-Weighted Photo Slider */}
      <div className="absolute inset-0 -z-20 w-full overflow-hidden pointer-events-none">
        {HERO_SLIDES.map((slide, idx) => (
          <div
            key={slide.src}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              idx === slideIndex ? "opacity-90 lg:opacity-100" : "opacity-0"
            }`}
          >
            <Image
              src={slide.src}
              alt={isEn ? slide.altEn : slide.alt}
              fill
              priority={idx === 0}
              quality={95}
              style={{ objectPosition: slide.objectPosition || "right center" }}
              className="object-cover"
              sizes="100vw"
            />
          </div>
        ))}
        {/* Balanced Forest-Emerald Gradient keeping right showcase window crystal clear for Shaykh portrait */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, #061E16 0%, rgba(6,30,22,0.92) 22%, rgba(6,30,22,0.70) 43%, rgba(6,30,22,0.34) 63%, rgba(6,30,22,0.06) 79%, rgba(6,30,22,0.02) 100%)",
          }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#04140E]/65 via-transparent to-[#04140E]/25"
          aria-hidden="true"
        />
      </div>

      {/* Left-Edge Islamic Girih Interlaced Star Lattice (matching As-Sunnah Hero motif) */}
      <svg
        className="pointer-events-none absolute inset-y-0 left-0 -z-10 h-full w-[380px] sm:w-[500px] opacity-[0.15] [mask-image:linear-gradient(to_right,black_0%,black_32%,transparent_100%)]"
        viewBox="0 0 280 560"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <pattern id="hero-girih-star" width="140" height="140" patternUnits="userSpaceOnUse">
            <g stroke="#8DC63F" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="70,12 85,44 120,38 98,66 124,94 88,92 70,128 52,92 16,94 42,66 20,38 55,44" />
              <rect x="42" y="42" width="56" height="56" stroke="#F0922B" strokeOpacity="0.65" />
              <rect x="42" y="42" width="56" height="56" transform="rotate(45 70 70)" stroke="#F0922B" strokeOpacity="0.65" />
              <circle cx="70" cy="70" r="14" />
              <path d="M0 0 L42 42 M140 0 L98 42 M0 140 L42 98 M140 140 L98 98 M70 0 L70 12 M70 128 L70 140 M0 70 L16 70 M124 70 L140 70" strokeOpacity="0.6" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#hero-girih-star)" />
      </svg>

      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* Left / Mobile-Top: Title, Upcoming Countdown & Actions */}
          <div className="lg:col-span-6 max-w-xl">
          <h1
            className="text-4xl font-extrabold leading-[1.32] tracking-tight text-ivory sm:text-5xl lg:text-[54px] drop-shadow-sm py-1"
          >
            {isEn ? (
              <>
                As-Sunnah Events{" "}
                <span className="accent-foil">Training &amp; Da&apos;wah Portal</span>
              </>
            ) : isAr ? (
              <>
                فعاليات السنة{" "}
                <span className="accent-foil">منصة التدريب والدعوة</span>
              </>
            ) : (
              <>
                আস-সুন্নাহ ইভেন্ট{" "}
                <span className="accent-foil">প্রশিক্ষণ ও দাওয়াহ প্ল্যাটফর্ম</span>
              </>
            )}
          </h1>

          <p
            className="mt-5 max-w-xl text-base leading-relaxed text-ivory/90 sm:text-[19px]"
          >
            {isEn
              ? "Official integrated digital platform for Imam training, Madrasa leadership workshops, Da'wah seminars, and automated post-training follow-up at As-Sunnah Auditorium."
              : isAr
                ? "المنصة الرقمية الرسمية المتكاملة لبرامج تدريب الأئمة وورش إدارة المدارس والندوات الدعوية والمتابعة الآلية في قاعة السنة."
                : "আস-সুন্নাহ অডিটোরিয়ামে আয়োজিত ইমাম প্রশিক্ষণ, মাদরাসা পরিচালনা কর্মশালা, দাওয়াহ সেমিনার এবং প্রশিক্ষণ-পরবর্তী স্বয়ংক্রিয় ফলো-আপের সমন্বিত ডিজিটাল প্ল্যাটফর্ম।"}
          </p>

          {/* High-Contrast Translucent Frosted Crystal Glassmorphic Countdown Card */}
          <div
            data-testid="hero-countdown"
            className="mt-8 rounded-3xl border border-accent-400/55 ring-1 ring-accent-300/25 bg-gradient-to-br from-[#072B20]/40 via-[#041F17]/32 to-[#072E22]/42 p-5 shadow-[0_20px_50px_rgba(0,18,13,0.42),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-[7px] sm:p-7"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
              <span className="flex items-center gap-2 text-lime-300 drop-shadow-xs">
                <svg
                  className="size-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <path d="M16 2v4M8 2v4M3 10h18" />
                </svg>
                {hasEvent
                  ? isEn
                    ? "Upcoming Major Event"
                    : isAr
                      ? "الفعالية الرئيسية القادمة"
                      : "আসন্ন প্রধান ইভেন্ট"
                  : isEn
                    ? "Event Update"
                    : isAr
                      ? "تحديث الفعالية"
                      : "ইভেন্ট আপডেট"}
              </span>
              <span className="text-ivory/90 drop-shadow-xs">
                {event?.venue ||
                  (isEn
                    ? "As-Sunnah Auditorium, Dhaka"
                    : isAr
                      ? "قاعة السنة، دكا"
                      : "আস-সুন্নাহ অডিটোরিয়াম, ঢাকা")}
              </span>
            </div>

            <p className="mb-5 text-xl font-bold text-ivory drop-shadow-sm sm:text-2xl">
              {event?.title ||
                (isEn
                  ? "New training and workshop announcements coming soon"
                  : isAr
                    ? "سيتم الإعلان عن برامج التدريب وورش العمل الجديدة قريباً"
                    : "নতুন প্রশিক্ষণ ও কর্মশালার ঘোষণা শীঘ্রই আসছে")}
            </p>

            {hasEvent && isClient && !timeLeft.isPast ? (
              <div
                className="grid grid-cols-4 gap-2 sm:gap-3"
                role="timer"
                aria-label={isEn ? "Event Countdown" : isAr ? "العد التنازلي للفعالية" : "ইভেন্ট কাউন্টডাউন"}
              >
                {[
                  { label: isEn ? "Days" : isAr ? "يوم" : "দিন", val: timeLeft.days },
                  { label: isEn ? "Hours" : isAr ? "ساعة" : "ঘণ্টা", val: timeLeft.hours },
                  { label: isEn ? "Min" : isAr ? "دقيقة" : "মিনিট", val: timeLeft.minutes },
                  { label: isEn ? "Sec" : isAr ? "ثانية" : "সেকেন্ড", val: timeLeft.seconds },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-accent-400/45 bg-[#041C14]/34 backdrop-blur-[4px] px-2 py-2.5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                  >
                    <div className="text-xl font-bold tabular-nums text-accent-400 drop-shadow-xs sm:text-2xl">
                      {fmtDigit(item.val)}
                    </div>
                    <div className="text-xs text-ivory/85">{item.label}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-1 text-sm text-lime-300/90">
                {hasEvent
                  ? isEn
                    ? "This event is currently active or accepting applications."
                    : isAr
                      ? "هذه الفعالية نشطة حالياً أو التقديم متاح."
                      : "ইভেন্টটি চলমান অথবা আবেদন কার্যক্রম চালু রয়েছে।"
                  : isEn
                    ? "Visit the Events section to explore upcoming programs."
                    : isAr
                      ? "تفضل بزيارة قسم الفعاليات لاستعراض البرامج القادمة."
                      : "আসন্ন সকল ইভেন্টের তালিকা দেখতে ইভেন্ট সেকশনে প্রবেশ করুন।"}
              </p>
            )}
          </div>

          <div
            className="mt-8 flex flex-wrap items-center gap-3.5"
          >
            {hasEvent && event?.id ? (
              <Link
                href={`${prefix}/events/${event.id}#apply-section`}
                className="btn-hero-ripple btn-hero-ripple-gold inline-flex items-center justify-center rounded-full bg-accent-500 px-7 py-3.5 text-base font-bold text-brand-950 shadow-xl shadow-accent-700/30 transition-colors hover:text-white"
              >
                {isEn ? "Apply Now" : isAr ? "قدّم الآن" : "এখনই আবেদন করুন"}
              </Link>
            ) : (
              <Link
                href={`${prefix}/events`}
                className="btn-hero-ripple btn-hero-ripple-gold inline-flex items-center justify-center rounded-full bg-accent-500 px-7 py-3.5 text-base font-bold text-brand-950 shadow-xl shadow-accent-700/30 transition-colors hover:text-white"
              >
                {isEn ? "View All Events" : isAr ? "عرض جميع الفعاليات" : "সকল ইভেন্ট দেখুন"}
              </Link>
            )}
            <Link
              href={`${prefix}/events/calendar`}
              className="btn-hero-ripple btn-hero-ripple-emerald inline-flex items-center justify-center rounded-full border border-ivory/35 bg-brand-950/55 px-7 py-3.5 text-base font-bold text-ivory backdrop-blur-xs transition-colors hover:border-emerald-400/70 hover:text-white"
            >
              {isEn ? "Event Calendar" : isAr ? "تقويم الفعاليات" : "ইভেন্ট ক্যালেন্ডার"}
            </Link>
            <Link
              href={`${prefix}/trainee/login`}
              className="btn-hero-ripple btn-hero-ripple-lime inline-flex items-center justify-center rounded-full border border-lime-500/50 bg-lime-500/15 px-6 py-3.5 text-base font-semibold text-lime-300 backdrop-blur-xs transition-colors hover:border-lime-400 hover:text-white"
            >
              {isEn ? "Trainee Portal" : isAr ? "بوابة المتدرب" : "প্রশিক্ষণার্থী পোর্টাল"}
            </Link>
          </div>
        </div>

        {/* Center-Right: Pointed-Arch Mihrab Doorway Card (balanced gap on laptop & ~1.5in right on wide monitors, keeping Shaykh clear) */}
        <div className="lg:col-span-5 flex justify-center lg:justify-center 2xl:justify-end 2xl:pr-2 2xl:translate-x-4">
          <div
            data-testid="hero-mihrab-door"
            className="relative mx-auto lg:mx-0 w-full max-w-[300px] sm:max-w-[320px] lg:max-w-[335px] min-h-[430px] sm:min-h-[455px] overflow-hidden rounded-t-[999px] rounded-b-3xl border-2 border-accent-400/75 bg-gradient-to-b from-[#072E22]/28 via-[#041E16]/38 to-[#031811]/55 backdrop-blur-[5px] px-6 py-6 sm:px-7 sm:py-7 shadow-[0_28px_70px_rgba(0,15,10,0.5),inset_0_1px_1px_rgba(255,245,210,0.28)] flex flex-col justify-between items-center text-center ring-1 ring-amber-200/35"
          >
            {/* Warm subtle radial glow inside Mihrab door */}
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(240,146,43,0.16),transparent_65%)]"
              aria-hidden="true"
            />
            {/* Double inner pointed arch guides */}
            <div
              className="pointer-events-none absolute inset-3 rounded-t-[999px] rounded-b-2xl border border-amber-200/25"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-5 rounded-t-[999px] rounded-b-xl border border-lime-300/20"
              aria-hidden="true"
            />

            {/* Unboxed Engraved As-Sunnah Crest inside Upper Arch */}
            <div className="pt-4 sm:pt-5 z-10 flex flex-col items-center">
              <img
                src="/as-sunnah-logo-light.svg"
                alt={isEn ? "As-Sunnah Foundation" : "আস-সুন্নাহ ফাউন্ডেশন"}
                className="w-18 sm:w-20 h-auto object-contain opacity-95 drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)] select-none"
              />
              <span
                aria-hidden="true"
                className="mt-2.5 h-px w-16 bg-gradient-to-r from-transparent via-accent-300/55 to-transparent"
              />
            </div>

            {/* Mihrab Center Writing */}
            <div className="z-10 py-2 sm:py-3 flex flex-col items-center">
              <img
                src="/images/bismillah-calligraphy.png"
                alt="بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"
                className="h-14 sm:h-16 w-auto object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] select-none pb-1"
              />
              <h2 className="mt-1 sm:mt-2 text-xl sm:text-2xl font-extrabold !text-white tracking-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] leading-snug">
                {isEn ? "Nationwide Service & Taqwa" : isAr ? "الخدمة والتقوى في أنحاء البلاد" : "দেশজুড়ে খিদমত ও তাকওয়া"}
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-ivory/90 max-w-[260px] leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
                {isEn
                  ? "A unified platform for Imams, Madrasa teachers, and social workers across the country"
                  : isAr
                    ? "منصة موحدة للأئمة ومعلمي المدارس والعاملين الاجتماعيين في جميع أنحاء البلاد"
                    : "সারাদেশের ইমাম, মাদরাসা শিক্ষক ও সমাজকর্মীদের ঐক্যবদ্ধ প্ল্যাটফর্ম"}
              </p>
            </div>

            {/* Mihrab Bottom Pill Tag */}
            <div className="w-full pb-1 z-10">
              <div className="rounded-2xl border border-accent-300/60 bg-[#031A12]/55 backdrop-blur-sm py-2 px-4 sm:px-5 inline-block max-w-full shadow-lg shadow-brand-950/50">
                <span className="text-xs sm:text-sm font-bold text-accent-300 tracking-wide whitespace-nowrap block truncate drop-shadow-xs">
                  {isEn ? "As-Sunnah Training Platform" : isAr ? "منصة السنة للتدريب" : "আস-সুন্নাহ প্রশিক্ষণ প্ল্যাটফর্ম"}
                </span>
              </div>
            </div>
          </div>
        </div>
        {/* Open Right Showcase Column so Shaykh Ahmadullah stays clear on the right */}
        <div className="hidden lg:block lg:col-span-1" aria-hidden="true" />
        </div>

        {/* Bottom Slide Caption & Indicator Dots */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5 lg:mt-10">
          <p className="text-xs sm:text-sm font-medium text-ivory/85">
            <span className="text-lime-300 font-bold">
              {isEn ? "Program: " : isAr ? "البرنامج: " : "কার্যক্রম: "}
            </span>
            {isEn
              ? currentSlide.altEn
              : isAr
                ? "الشيخ أحمد الله — برنامج التشجير والدعوة بمؤسسة السنة"
                : currentSlide.alt}
          </p>
          <div className="flex items-center gap-2" role="tablist" aria-label={isEn ? "Hero slides" : isAr ? "شرائح العرض" : "হিরো স্লাইডসমূহ"}>
            {HERO_SLIDES.map((s, idx) => (
              <button
                key={s.src}
                type="button"
                role="tab"
                aria-selected={idx === slideIndex}
                aria-label={isEn ? s.altEn : s.alt}
                onClick={() => setSlideIndex(idx)}
                className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === slideIndex
                    ? "w-8 bg-lime-300"
                    : "w-2.5 bg-white/35 hover:bg-white/65"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
