// Module: Bangladesh Hijri Calendar & Lunar Milestones Engine (Spike)
// Purpose: Provide tentative Hijri date calculations for Bangladesh with integer offsets (-1, 0, +1),
//          sunset/Maghrib day transitions, and determination of key Islamic events:
//          - 12th of any lunar month after Maghrib
//          - First 10 days of Dhul-Hijjah & Day of Arafah
//          - Ashura (10th of Muharram) & Tasu'a fasting window
//          - Ramadan preparation window & Sha'ban milestones
// Key Features: Asia/Dhaka timezone support, Maghrib transition detection, bidirectionality,
//               and full Bangla localization.

import {
  getMaghribTime,
  getPrayerTimesForDistrict,
} from "../prayer-times/prayer-times";

export interface HijriDate {
  year: number;
  month: number; // 1 = Muharram .. 12 = Dhul-Hijjah
  day: number; // 1 .. 30
  monthNameEn: string;
  monthNameBn: string;
  dayOfWeekBn: string;
  isAfterMaghrib: boolean;
  offsetApplied: number;
}

export const ISLAMIC_MONTHS = [
  { id: 1, en: "Muharram", bn: "মুহররম" },
  { id: 2, en: "Safar", bn: "সফর" },
  { id: 3, en: "Rabi' al-Awwal", bn: "রবিউল আউয়াল" },
  { id: 4, en: "Rabi' al-Thani", bn: "রবিউস সানি" },
  { id: 5, en: "Jumada al-Awwal", bn: "জমাদিউল আউয়াল" },
  { id: 6, en: "Jumada al-Thani", bn: "জমাদিউস সানি" },
  { id: 7, en: "Rajab", bn: "রজব" },
  { id: 8, en: "Sha'ban", bn: "শাবান" },
  { id: 9, en: "Ramadan", bn: "রমজান" },
  { id: 10, en: "Shawwal", bn: "শাওয়াল" },
  { id: 11, en: "Dhul-Qi'dah", bn: "জিলকদ" },
  { id: 12, en: "Dhul-Hijjah", bn: "জিলহজ" },
] as const;

export const BANGLA_DAYS_OF_WEEK: Record<number, string> = {
  0: "রবিবার",
  1: "সোমবার",
  2: "মঙ্গলবার",
  3: "বুধবার",
  4: "বৃহস্পতিবার",
  5: "শুক্রবার",
  6: "শনিবার",
};

export interface HijriComputeOptions {
  offsetDays?: number; // Integer offset: -1, 0, +1
  maghribTime?: Date;
  district?: string;
  timeZone?: string;
  skipMaghribTransition?: boolean;
}

/**
 * Approximate Julian Day Number from Islamic Calendar date.
 * Tabular / Kuwaiti algorithm base for fast inverse mapping.
 */
function hijriToJulianDay(year: number, month: number, day: number): number {
  return (
    day +
    Math.ceil(29.5 * (month - 1)) +
    (year - 1) * 354 +
    Math.floor((3 + 11 * year) / 30) +
    1948439
  );
}

/**
 * Convert Julian Day Number to Gregorian Date (UTC 12:00:00).
 */
function julianDayToGregorian(jd: number): Date {
  const l = jd + 68569;
  const n = Math.floor((4 * l) / 146097);
  const l2 = l - Math.floor((146097 * n + 3) / 4);
  const i = Math.floor((4000 * (l2 + 1)) / 1461001);
  const l3 = l2 - Math.floor((1461 * i) / 4) + 31;
  const j = Math.floor((80 * l3) / 2447);
  const day = l3 - Math.floor((2447 * j) / 80);
  const l4 = Math.floor(j / 11);
  const month = j + 2 - 12 * l4;
  const year = 100 * (n - 49) + i + l4;
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

/**
 * Direct Gregorian to Hijri converter using Intl with islamic-umalqura and Asia/Dhaka time.
 */
function parseRawIntlHijri(
  date: Date,
  offsetDays: number = 0,
  timeZone: string = "Asia/Dhaka",
): { year: number; month: number; day: number } {
  const targetDate = new Date(date.getTime() + offsetDays * 86400000);
  const formatter = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });

  const parts = formatter.formatToParts(targetDate);
  let year = 1447;
  let month = 1;
  let day = 1;

  for (const part of parts) {
    if (part.type === "year") year = parseInt(part.value, 10);
    if (part.type === "month") month = parseInt(part.value, 10);
    if (part.type === "day") day = parseInt(part.value, 10);
  }

  return { year, month, day };
}

/**
 * Compute the tentative Hijri date for Bangladesh.
 * Accounts for:
 * 1. Integer offset (-1, 0, +1 day) for Bangladesh moon sighting (Ruet-e-Hilal).
 * 2. Sunset/Maghrib transition: In the Islamic calendar, the new date begins at Maghrib.
 * 3. Asia/Dhaka timezone.
 */
export function computeTentativeHijriDate(
  date: Date = new Date(),
  options: HijriComputeOptions = {},
): HijriDate {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error("Invalid Date provided to computeTentativeHijriDate");
  }

  const offset = options.offsetDays ?? 0;
  if (![-1, 0, 1].includes(offset)) {
    throw new Error(
      `Invalid offsetDays: ${offset}. Must be an integer offset of -1, 0, or +1.`,
    );
  }

  const timeZone = options.timeZone || "Asia/Dhaka";
  const district = options.district || "Dhaka";

  // Determine if the current time on 'date' is after Maghrib (sunset)
  let isAfterMaghrib = false;
  if (!options.skipMaghribTransition) {
    const maghrib = options.maghribTime || getMaghribTime(district, date, 2);
    isAfterMaghrib = date.getTime() >= maghrib.getTime();
  }

  // If after Maghrib, lunar day has transitioned to the next Hijri date (+1 day)
  const effectiveDate = isAfterMaghrib
    ? new Date(date.getTime() + 86400000)
    : date;

  const { year, month, day } = parseRawIntlHijri(
    effectiveDate,
    offset,
    timeZone,
  );

  const monthInfo = ISLAMIC_MONTHS[month - 1] || {
    en: `Month ${month}`,
    bn: `মাস ${month}`,
  };

  // Safe timezone-aware weekday without string-parsing Date constructor
  const weekdayShort = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(effectiveDate);

  const BANGLA_WEEKDAY_MAP: Record<string, string> = {
    Sun: "রবিবার",
    Mon: "সোমবার",
    Tue: "মঙ্গলবার",
    Wed: "বুধবার",
    Thu: "বৃহস্পতিবার",
    Fri: "শুক্রবার",
    Sat: "শনিবার",
  };

  return {
    year,
    month,
    day,
    monthNameEn: monthInfo.en,
    monthNameBn: monthInfo.bn,
    dayOfWeekBn: BANGLA_WEEKDAY_MAP[weekdayShort] || "",
    isAfterMaghrib,
    offsetApplied: offset,
  };
}

/**
 * Find the Gregorian date corresponding to a given Hijri date.
 */
export function hijriToGregorianDate(
  hYear: number,
  hMonth: number,
  hDay: number,
  offsetDays: number = 0,
  timeZone: string = "Asia/Dhaka",
): Date {
  if (hMonth < 1 || hMonth > 12) {
    throw new Error(`Invalid hijriMonth: ${hMonth}. Must be between 1 and 12.`);
  }
  if (hDay < 1 || hDay > 30) {
    throw new Error(`Invalid hijriDay: ${hDay}. Must be between 1 and 30.`);
  }

  const approxJd = hijriToJulianDay(hYear, hMonth, hDay);
  const approxDate = julianDayToGregorian(approxJd);

  // Search window of ±5 days around approximation
  for (let d = -5; d <= 5; d++) {
    const candidate = new Date(approxDate.getTime() + d * 86400000);
    const h = parseRawIntlHijri(candidate, offsetDays, timeZone);
    if (h.year === hYear && h.month === hMonth && h.day === hDay) {
      // Normalize to 12:00 PM Asia/Dhaka (06:00 UTC)
      const yr = candidate.getUTCFullYear();
      const mo = candidate.getUTCMonth();
      const dy = candidate.getUTCDate();
      return new Date(Date.UTC(yr, mo, dy, 6, 0, 0));
    }
  }

  return approxDate;
}

/**
 * Requirement 1.3: Find the 12th of any lunar month after Maghrib.
 * In Islamic timekeeping, the 12th begins at Maghrib of the 11th Gregorian day (the eve of the 12th)
 * and continues until Maghrib of the 12th Gregorian day.
 */
export function getTwelfthOfLunarMonth(
  hijriYear: number,
  hijriMonth: number,
  offsetDays: number = 0,
  district: string = "Dhaka",
): {
  hijriYear: number;
  hijriMonth: number;
  hijriDay: 12;
  monthNameEn: string;
  monthNameBn: string;
  gregorianDate: Date;
  maghribStart: Date; // The exact Maghrib timestamp when 12th begins
  maghribEnd: Date; // The exact Maghrib timestamp when 12th ends
  formattedDhakaDate: string;
} {
  const gregorian12th = hijriToGregorianDate(
    hijriYear,
    hijriMonth,
    12,
    offsetDays,
  );
  const gregorianEve = new Date(gregorian12th.getTime() - 86400000);

  const maghribStart = getMaghribTime(district, gregorianEve);
  const maghribEnd = getMaghribTime(district, gregorian12th);

  const monthInfo = ISLAMIC_MONTHS[hijriMonth - 1] || {
    en: `Month ${hijriMonth}`,
    bn: `মাস ${hijriMonth}`,
  };

  const formattedDhakaDate = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(gregorian12th);

  return {
    hijriYear,
    hijriMonth,
    hijriDay: 12,
    monthNameEn: monthInfo.en,
    monthNameBn: monthInfo.bn,
    gregorianDate: gregorian12th,
    maghribStart,
    maghribEnd,
    formattedDhakaDate,
  };
}

/**
 * Convenience helper: Check if a given moment in Asia/Dhaka falls on the 12th of the lunar month.
 * In Islamic timekeeping, the 12th begins at Maghrib of the 11th and ends at Maghrib of the 12th.
 */
export function isTwelfthOfLunarMonth(
  date: Date = new Date(),
  options: HijriComputeOptions = {},
): boolean {
  const h = computeTentativeHijriDate(date, options);
  return h.day === 12;
}

/**
 * Requirement 1.4: First 10 days of Dhul-Hijjah.
 * Returns the exact 10-day window from 1st Dhul-Hijjah to 10th Dhul-Hijjah (Eid-ul-Adha),
 * including Day of Arafah (9th Dhul-Hijjah).
 */
export function getFirst10DaysOfDhulHijjah(
  hijriYear: number,
  offsetDays: number = 0,
  district: string = "Dhaka",
): {
  hijriYear: number;
  startDate: Date;
  endDate: Date;
  arafahDate: Date;
  eidDate: Date;
  days: Array<{
    hijriDay: number;
    gregorianDate: Date;
    maghribStart: Date;
    maghribEnd: Date;
    isTarwiyah?: boolean;
    isArafah: boolean;
    isEid: boolean;
    titleEn: string;
    titleBn: string;
  }>;
} {
  const days: Array<{
    hijriDay: number;
    gregorianDate: Date;
    maghribStart: Date;
    maghribEnd: Date;
    isTarwiyah?: boolean;
    isArafah: boolean;
    isEid: boolean;
    titleEn: string;
    titleBn: string;
  }> = [];

  for (let day = 1; day <= 10; day++) {
    const gDate = hijriToGregorianDate(hijriYear, 12, day, offsetDays);
    const eveDate = new Date(gDate.getTime() - 86400000);
    const maghribStart = getMaghribTime(district, eveDate);
    const maghribEnd = getMaghribTime(district, gDate);

    const isTarwiyah = day === 8;
    const isArafah = day === 9;
    const isEid = day === 10;

    let titleEn = `Dhul-Hijjah Day ${day}`;
    let titleBn = `জিলহজ ${day}ম দিন`;
    if (isTarwiyah) {
      titleEn = "Yawm at-Tarwiyah (8th Dhul-Hijjah)";
      titleBn = "ইয়াউমুত তারবিয়াহ (৮ই জিলহজ)";
    } else if (isArafah) {
      titleEn = "Day of Arafah (9th Dhul-Hijjah)";
      titleBn = "পবিত্র আরাফার দিন (৯ই জিলহজ)";
    } else if (isEid) {
      titleEn = "Eid-ul-Adha (10th Dhul-Hijjah)";
      titleBn = "ঈদুল আজহা (১০ই জিলহজ)";
    }

    days.push({
      hijriDay: day,
      gregorianDate: gDate,
      maghribStart,
      maghribEnd,
      isTarwiyah,
      isArafah,
      isEid,
      titleEn,
      titleBn,
    });
  }

  return {
    hijriYear,
    startDate: days[0].maghribStart,
    endDate: days[9].maghribEnd,
    arafahDate: days[8].gregorianDate,
    eidDate: days[9].gregorianDate,
    days,
  };
}

/**
 * Requirement 1.5: Ashura (10th of Muharram).
 * Returns the exact dates for Ashura (10th Muharram) and recommended fasting
 * companion day (9th Muharram, Tasu'a).
 */
export function getAshura(
  hijriYear: number,
  offsetDays: number = 0,
  district: string = "Dhaka",
): {
  hijriYear: number;
  day: 10;
  gregorianDate: Date;
  ashuraDate: Date;
  maghribStart: Date;
  maghribEnd: Date;
  tasuaDate: Date;
  recommendedFastingWindow: {
    startDate: Date;
    endDate: Date;
    tasuaFajr: Date;
    ashuraMaghrib: Date;
    descriptionBn: string;
  };
} {
  const ashuraDate = hijriToGregorianDate(hijriYear, 1, 10, offsetDays);
  const tasuaDate = hijriToGregorianDate(hijriYear, 1, 9, offsetDays);

  const eveDate = new Date(ashuraDate.getTime() - 86400000);
  const maghribStart = getMaghribTime(district, eveDate);
  const maghribEnd = getMaghribTime(district, ashuraDate);

  const tasuaEve = new Date(tasuaDate.getTime() - 86400000);
  const fastingStart = getMaghribTime(district, tasuaEve);

  const tasuaTimes = getPrayerTimesForDistrict(district, tasuaDate);
  const ashuraTimes = getPrayerTimesForDistrict(district, ashuraDate);

  return {
    hijriYear,
    day: 10,
    gregorianDate: ashuraDate,
    ashuraDate,
    maghribStart,
    maghribEnd,
    tasuaDate,
    recommendedFastingWindow: {
      startDate: fastingStart,
      endDate: maghribEnd,
      tasuaFajr: tasuaTimes.fajr,
      ashuraMaghrib: ashuraTimes.maghrib,
      descriptionBn: "৯ ও ১০ই মুহররম আশুরার সুন্নত রোজা রাখার বিশেষ ফজিলতপূর্ণ সময়",
    },
  };
}

/**
 * Requirement 1.6: Ramadan Preparation Window.
 * Calculates the window leading up to 1st Ramadan (e.g. Sha'ban 15 Shab-e-Barat through Sha'ban 29/30)
 * in Asia/Dhaka time.
 */
export function getRamadanPreparationWindow(
  hijriYear: number,
  offsetDays: number = 0,
  windowDays: number = 15,
  district: string = "Dhaka",
): {
  hijriYear: number;
  ramadanFirstDay: Date;
  ramadanSightingEve: Date;
  taraweehFirstNight: Date;
  windowStartDate: Date;
  windowEndDate: Date;
  totalWindowDays: number;
  milestones: Array<{
    dayOffsetBeforeRamadan: number;
    gregorianDate: Date;
    titleEn: string;
    titleBn: string;
    actionKey: string;
  }>;
} {
  const ramadanFirstDay = hijriToGregorianDate(hijriYear, 9, 1, offsetDays);
  const ramadanSightingEve = new Date(ramadanFirstDay.getTime() - 86400000);
  const taraweehFirstNight = getMaghribTime(district, ramadanSightingEve);

  const windowStartDate = new Date(
    ramadanFirstDay.getTime() - windowDays * 86400000,
  );
  const windowEndDate = ramadanSightingEve;

  const milestones = [
    {
      dayOffsetBeforeRamadan: 15,
      gregorianDate: new Date(ramadanFirstDay.getTime() - 15 * 86400000),
      titleEn: "15th Sha'ban - Mid-Sha'ban Preparation Launch",
      titleBn: "১৫ই শাবান - মধ্য-শাবান রমজান প্রস্তুতি ক্যাম্পেইন উদ্বোধন",
      actionKey: "CAMPAIGN_LAUNCH",
    },
    {
      dayOffsetBeforeRamadan: 10,
      gregorianDate: new Date(ramadanFirstDay.getTime() - 10 * 86400000),
      titleEn: "10 Days to Ramadan - Volunteer & Food Pack Finalization",
      titleBn: "১০ দিন বাকি - স্বেচ্ছাসেবক প্রস্তুতি ও ইফতার প্যাকেজ চূড়ান্তকরণ",
      actionKey: "VOLUNTEER_FINALIZATION",
    },
    {
      dayOffsetBeforeRamadan: 3,
      gregorianDate: new Date(ramadanFirstDay.getTime() - 3 * 86400000),
      titleEn: "3 Days to Ramadan - Mosque & Khutba Coordination",
      titleBn: "৩ দিন বাকি - তারাবীহ ও মসজিদ সমন্বয় বিজ্ঞপ্তি",
      actionKey: "KHUTBA_COORDINATION",
    },
    {
      dayOffsetBeforeRamadan: 1,
      gregorianDate: ramadanSightingEve,
      titleEn: "Ramadan Crescent Sighting Eve (1st Taraweeh)",
      titleBn: "রমজানের চাঁদ দেখা সন্ধ্যা ও প্রথম তারাবীহ",
      actionKey: "CRESCENT_SIGHTING",
    },
  ];

  return {
    hijriYear,
    ramadanFirstDay,
    ramadanSightingEve,
    taraweehFirstNight,
    windowStartDate,
    windowEndDate,
    totalWindowDays: windowDays,
    milestones,
  };
}
