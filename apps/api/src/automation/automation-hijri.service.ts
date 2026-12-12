// Module: Automation Hijri Engine Service
// Purpose: Lunar calendar rule resolution, Maghrib sunset boundaries, and database-backed moon sighting offset adjustments for Bangladesh
// Key Features: Asia/Dhaka timezone, Maghrib day transitions, global hijri_offset Setting, milestone rules (12th lunar, Dhul-Hijjah 10, Ashura, Ramadan prep), audit logging

import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { HijriRuleDto } from "./dto/automation.dto";
import { PrayerTimesService } from "../common/prayer-times/prayer-times.service";

export interface HijriDateInfo {
  year: number;
  month: number; // 1 = Muharram .. 12 = Dhul-Hijjah
  day: number; // 1 .. 30
  monthNameEn: string;
  monthNameBn: string;
  dayOfWeekBn: string;
  isAfterMaghrib: boolean;
  offsetApplied: number;
  maghribTime?: string;
  formattedDhakaDate?: string;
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

@Injectable()
export class AutomationHijriService {
  private readonly logger = new Logger(AutomationHijriService.name);

  private readonly prayerTimesService: PrayerTimesService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    prayerTimesService?: PrayerTimesService,
  ) {
    this.prayerTimesService =
      prayerTimesService || new PrayerTimesService(prisma, audit);
  }

  /**
   * Reads active moon sighting offset (-1, 0, +1):
   * 1. Month-specific offset from IslamicCalendarSetting table (if year/month provided)
   * 2. Global admin setting `hijri_offset` from Setting table
   * 3. Environment variable `HIJRI_OFFSET`
   * 4. Default: -1 (standard Bangladesh offset relative to Saudi Arabia)
   */
  async getActiveOffset(
    hijriYear?: number,
    hijriMonth?: number,
  ): Promise<number> {
    if (hijriYear && hijriMonth) {
      const setting = await this.prisma.islamicCalendarSetting.findUnique({
        where: {
          hijriYear_hijriMonth: {
            hijriYear,
            hijriMonth,
          },
        },
      });
      if (setting && [-1, 0, 1].includes(setting.offsetDays)) {
        return setting.offsetDays;
      }
    }

    // Check global admin setting in Setting table
    try {
      const globalSetting = await this.prisma.setting.findUnique({
        where: { key: "hijri_offset" },
      });
      if (globalSetting && globalSetting.value) {
        const parsed = parseInt(globalSetting.value, 10);
        if ([-1, 0, 1].includes(parsed)) {
          return parsed;
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed to read global hijri_offset: ${err.message}`);
    }

    const envOffset = parseInt(process.env.HIJRI_OFFSET || "-1", 10);
    return isNaN(envOffset) || ![-1, 0, 1].includes(envOffset) ? -1 : envOffset;
  }

  /**
   * Sets the moon sighting offset for a specific lunar month and updates audit log.
   */
  async setMoonSightingOffset(
    hijriYear: number,
    hijriMonth: number,
    offsetDays: number,
    adminId?: string,
    reason?: string,
  ) {
    if (![-1, 0, 1].includes(offsetDays)) {
      throw new BadRequestException(
        "Moon sighting offset must be an integer offset of -1, 0, or +1 days",
      );
    }

    const setting = await this.prisma.islamicCalendarSetting.upsert({
      where: {
        hijriYear_hijriMonth: {
          hijriYear,
          hijriMonth,
        },
      },
      create: {
        hijriYear,
        hijriMonth,
        offsetDays,
        adjustedBy: adminId || "system",
        reason: reason || "জাতীয় চাঁদ দেখা কমিটির সিদ্ধান্ত অনুযায়ী সমন্বয়",
      },
      update: {
        offsetDays,
        adjustedBy: adminId || "system",
        reason: reason || "জাতীয় চাঁদ দেখা কমিটির সিদ্ধান্ত অনুযায়ী সমন্বয়",
      },
    });

    if (adminId) {
      await this.audit.logAction(adminId, "SET_MOON_SIGHTING_OFFSET", {
        hijriYear,
        hijriMonth,
        offsetDays,
        reason,
      });
    }

    this.logger.log(
      `Moon sighting offset persisted for ${hijriYear}/${hijriMonth}: ${offsetDays} days`,
    );

    return setting;
  }

  /**
   * Applies the admin setting hijri_offset globally (-1, 0, +1), updates Setting table,
   * updates current month in IslamicCalendarSetting, writes audit log, and returns result.
   */
  async adjustGlobalMoonSighting(
    offsetDays: number,
    adminId?: string,
    reason?: string,
    hijriYear?: number,
    hijriMonth?: number,
  ) {
    if (![-1, 0, 1].includes(offsetDays)) {
      throw new BadRequestException(
        `Invalid offsetDays: ${offsetDays}. Must be an integer offset of -1, 0, or +1.`,
      );
    }

    const previousOffset = await this.getActiveOffset();

    // Persist to global Setting table
    await this.prisma.setting.upsert({
      where: { key: "hijri_offset" },
      create: {
        key: "hijri_offset",
        value: String(offsetDays),
      },
      update: {
        value: String(offsetDays),
      },
    });

    // Also persist to current month in IslamicCalendarSetting (respecting Maghrib transition because moon sightings are announced after sunset)
    const currentHijri = this.computeTentativeHijriDate(new Date(), {
      offsetDays,
    });
    const targetYear = hijriYear || currentHijri.year;
    const targetMonth = hijriMonth || currentHijri.month;

    const setting = await this.prisma.islamicCalendarSetting.upsert({
      where: {
        hijriYear_hijriMonth: {
          hijriYear: targetYear,
          hijriMonth: targetMonth,
        },
      },
      create: {
        hijriYear: targetYear,
        hijriMonth: targetMonth,
        offsetDays,
        adjustedBy: adminId || "system",
        reason: reason || "জাতীয় চাঁদ দেখা কমিটির সিদ্ধান্ত অনুযায়ী তাৎক্ষণিক সমন্বয়",
      },
      update: {
        offsetDays,
        adjustedBy: adminId || "system",
        reason: reason || "জাতীয় চাঁদ দেখা কমিটির সিদ্ধান্ত অনুযায়ী তাৎক্ষণিক সমন্বয়",
      },
    });

    if (adminId) {
      await this.audit.logAction(adminId, "MOON_SIGHTING_ADJUSTMENT", {
        previousOffset,
        newOffset: offsetDays,
        hijriYear: targetYear,
        hijriMonth: targetMonth,
        reason,
      });
    }

    this.logger.log(
      `Global hijri_offset updated to ${offsetDays} by ${adminId || "system"}`,
    );

    return {
      success: true,
      offsetDays,
      previousOffset,
      todayHijri: await this.getHijriDate(new Date(), offsetDays),
      setting,
    };
  }

  /**
   * Direct Gregorian to Hijri converter using Intl with islamic-umalqura and Asia/Dhaka time.
   */
  parseRawIntlHijri(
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
   * Compute tentative Hijri date with full options, including Maghrib sunset boundary transitions.
   */
  computeTentativeHijriDate(
    date: Date = new Date(),
    options: HijriComputeOptions = {},
  ): HijriDateInfo {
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
    let maghribTimeStr: string | undefined;
    if (!options.skipMaghribTransition) {
      const maghrib =
        options.maghribTime ||
        this.prayerTimesService.getMaghribTime(district, date, 2);
      isAfterMaghrib = date.getTime() >= maghrib.getTime();
      maghribTimeStr = this.prayerTimesService.formatDhakaTime(
        maghrib,
        timeZone,
      );
    }

    // In Islamic timekeeping, after Maghrib the lunar day has transitioned to the next date (+1 day)
    const effectiveDate = isAfterMaghrib
      ? new Date(date.getTime() + 86400000)
      : date;

    const { year, month, day } = this.parseRawIntlHijri(
      effectiveDate,
      offset,
      timeZone,
    );

    const monthInfo = ISLAMIC_MONTHS[month - 1] || {
      id: month,
      en: `Month ${month}`,
      bn: `মাস ${month}`,
    };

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

    const formattedDhakaDate = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(date);

    return {
      year,
      month,
      day,
      monthNameEn: monthInfo.en,
      monthNameBn: monthInfo.bn,
      dayOfWeekBn: BANGLA_WEEKDAY_MAP[weekdayShort] || "",
      isAfterMaghrib,
      offsetApplied: offset,
      maghribTime: maghribTimeStr,
      formattedDhakaDate,
    };
  }

  /**
   * Synchronous baseline calculation for raw Hijri mapping (without Maghrib transition by default).
   */
  calculateRawHijri(date: Date, offsetDays: number = 0): HijriDateInfo {
    return this.computeTentativeHijriDate(date, {
      offsetDays,
      skipMaghribTransition: true,
    });
  }

  /**
   * Computes tentative Hijri date for any Gregorian date in Asia/Dhaka time,
   * automatically resolving the active database offset and Maghrib transition.
   */
  async getHijriDate(
    date: Date = new Date(),
    overrideOffset?: number,
    district: string = "Dhaka",
  ): Promise<HijriDateInfo> {
    let effectiveOffset = overrideOffset;
    if (effectiveOffset === undefined) {
      const globalOffset = await this.getActiveOffset();
      const probe = this.computeTentativeHijriDate(date, {
        offsetDays: globalOffset,
        district,
      });
      effectiveOffset = await this.getActiveOffset(probe.year, probe.month);
    }

    return this.computeTentativeHijriDate(date, {
      offsetDays: effectiveOffset,
      district,
    });
  }

  /**
   * Find the Gregorian date corresponding to a given Hijri date.
   */
  hijriToGregorianDate(
    hYear: number,
    hMonth: number,
    hDay: number,
    offsetDays: number = 0,
    timeZone: string = "Asia/Dhaka",
  ): Date {
    if (hMonth < 1 || hMonth > 12) {
      throw new Error(
        `Invalid hijriMonth: ${hMonth}. Must be between 1 and 12.`,
      );
    }
    if (hDay < 1 || hDay > 30) {
      throw new Error(`Invalid hijriDay: ${hDay}. Must be between 1 and 30.`);
    }

    const approxJd = hijriToJulianDay(hYear, hMonth, hDay);
    const approxDate = julianDayToGregorian(approxJd);

    // Search window of ±5 days around approximation
    for (let d = -5; d <= 5; d++) {
      const candidate = new Date(approxDate.getTime() + d * 86400000);
      const h = this.parseRawIntlHijri(candidate, offsetDays, timeZone);
      if (h.year === hYear && h.month === hMonth && h.day === hDay) {
        // Normalize to 12:00 PM Asia/Dhaka (06:00 UTC)
        const yr = candidate.getUTCFullYear();
        const mo = candidate.getUTCMonth();
        const dy = candidate.getUTCDate();
        return new Date(Date.UTC(yr, mo, dy, 6, 0, 0));
      }
    }

    // Normalize fallback to 12:00 PM Asia/Dhaka (06:00 UTC)
    const ayr = approxDate.getUTCFullYear();
    const amo = approxDate.getUTCMonth();
    const ady = approxDate.getUTCDate();
    return new Date(Date.UTC(ayr, amo, ady, 6, 0, 0));
  }

  /**
   * Rule: 12th of any lunar month after Maghrib (Reminder for fasts on 13, 14, 15 - Ayyam al-Beed).
   * In Islamic timekeeping, the 12th begins at Maghrib of the 11th Gregorian day
   * and continues until Maghrib of the 12th Gregorian day. Right after Maghrib of the 12th,
   * the eve of the 13th begins, which is the exact moment to dispatch fasting reminders!
   */
  getTwelfthOfLunarMonth(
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
    maghribStart: Date; // Maghrib when 12th begins
    maghribEnd: Date; // Maghrib when 12th ends / eve of 13th begins
    ayyamAlBeedReminderTime: Date; // Right after Maghrib of the 12th
    formattedDhakaDate: string;
  } {
    const gregorian12th = this.hijriToGregorianDate(
      hijriYear,
      hijriMonth,
      12,
      offsetDays,
    );
    const gregorianEve = new Date(gregorian12th.getTime() - 86400000);

    const maghribStart = this.prayerTimesService.getMaghribTime(
      district,
      gregorianEve,
    );
    const maghribEnd = this.prayerTimesService.getMaghribTime(
      district,
      gregorian12th,
    );

    const monthInfo = ISLAMIC_MONTHS[hijriMonth - 1] || {
      id: hijriMonth,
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
      ayyamAlBeedReminderTime: maghribEnd,
      formattedDhakaDate,
    };
  }

  /**
   * Predicate helper: Check if a given moment in Asia/Dhaka falls on the 12th of the lunar month.
   */
  isTwelfthOfLunarMonth(
    date: Date = new Date(),
    options: HijriComputeOptions = {},
  ): boolean {
    const h = this.computeTentativeHijriDate(date, options);
    return h.day === 12;
  }

  /**
   * Rule: First 10 days of Dhul-Hijjah.
   * Returns the exact 10-day window from 1st Dhul-Hijjah through 10th Dhul-Hijjah (Eid-ul-Adha),
   * including Day of Arafah (9th Dhul-Hijjah) and Yawm at-Tarwiyah (8th Dhul-Hijjah).
   */
  getFirst10DaysOfDhulHijjah(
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
      const gDate = this.hijriToGregorianDate(hijriYear, 12, day, offsetDays);
      const eveDate = new Date(gDate.getTime() - 86400000);
      const maghribStart = this.prayerTimesService.getMaghribTime(
        district,
        eveDate,
      );
      const maghribEnd = this.prayerTimesService.getMaghribTime(
        district,
        gDate,
      );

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
   * Rule: Ashura (10th of Muharram).
   * Computes Ashura and companion 9th of Muharram (Tasu'a),
   * returning the Sunnah fasting window with exact Fajr and Maghrib times.
   */
  getAshura(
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
    const ashuraDate = this.hijriToGregorianDate(hijriYear, 1, 10, offsetDays);
    const tasuaDate = this.hijriToGregorianDate(hijriYear, 1, 9, offsetDays);

    const eveDate = new Date(ashuraDate.getTime() - 86400000);
    const maghribStart = this.prayerTimesService.getMaghribTime(
      district,
      eveDate,
    );
    const maghribEnd = this.prayerTimesService.getMaghribTime(
      district,
      ashuraDate,
    );

    const tasuaEve = new Date(tasuaDate.getTime() - 86400000);
    const fastingStart = this.prayerTimesService.getMaghribTime(
      district,
      tasuaEve,
    );

    const tasuaTimes = this.prayerTimesService.getPrayerTimesForDistrict(
      district,
      tasuaDate,
    );
    const ashuraTimes = this.prayerTimesService.getPrayerTimesForDistrict(
      district,
      ashuraDate,
    );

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
   * Rule: Ramadan Preparation Window.
   * Calculates the preparation campaign window starting 15 days before 1st Ramadan (15th Sha'ban)
   * leading up to Ramadan crescent sighting eve and first Taraweeh.
   */
  getRamadanPreparationWindow(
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
    const ramadanFirstDay = this.hijriToGregorianDate(
      hijriYear,
      9,
      1,
      offsetDays,
    );
    const ramadanSightingEve = new Date(ramadanFirstDay.getTime() - 86400000);
    const taraweehFirstNight = this.prayerTimesService.getMaghribTime(
      district,
      ramadanSightingEve,
    );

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

  /**
   * Calculates the next Gregorian date and time that satisfies a given Hijri rule.
   */
  async calculateNextHijriRun(
    rule: HijriRuleDto,
    fromDate: Date = new Date(),
    overrideOffset?: number,
  ): Promise<Date> {
    const offset =
      overrideOffset !== undefined
        ? overrideOffset
        : await this.getActiveOffset();

    // Determine target Hijri day and month
    let targetDay = rule.day;
    let targetMonth = rule.month;

    if (rule.type === "PREDEFINED") {
      switch (rule.event) {
        case "ASHURA":
          targetMonth = 1;
          targetDay = 10;
          break;
        case "ARAFAH":
          targetMonth = 12;
          targetDay = 9;
          break;
        case "EID_UL_ADHA":
          targetMonth = 12;
          targetDay = 10;
          break;
        case "RAMADAN_START":
          targetMonth = 9;
          targetDay = 1;
          break;
        case "FIRST_10_DHUL_HIJJAH":
          targetMonth = 12;
          targetDay = 1;
          break;
        case "AYYAM_AL_BEED_REMINDER":
          targetDay = 12;
          rule.afterMaghrib = true;
          break;
        case "RAMADAN_PREPARATION":
          targetMonth = 8;
          targetDay = 15;
          break;
        default:
          targetDay = 1;
      }
    }

    // Special reminder: 12th of lunar month after Maghrib (reminder for fasts on 13, 14, 15)
    if (rule.type === "MONTHLY_DAY" && rule.day === 12 && rule.afterMaghrib) {
      targetDay = 12;
    }

    if (!targetDay) targetDay = 1;

    // Search forward day-by-day starting from today (max 400 days)
    let candidate = new Date(fromDate.getTime());
    for (let i = 0; i < 400; i++) {
      const h = this.calculateRawHijri(candidate, offset);

      let matches = false;
      if (rule.type === "MONTHLY_DAY") {
        matches = h.day === targetDay;
      } else {
        // Specific date or predefined
        matches =
          h.day === targetDay &&
          (targetMonth === undefined || h.month === targetMonth);
      }

      if (matches) {
        let triggerDate: Date;

        if (rule.afterMaghrib) {
          // If afterMaghrib is requested, trigger at exact Maghrib (sunset) on that day
          const maghrib = this.prayerTimesService.getMaghribTime(
            "Dhaka",
            candidate,
          );
          // Add a small 2-minute buffer so sunset has completely transpired
          triggerDate = new Date(maghrib.getTime() + 2 * 60 * 1000);
        } else {
          // Apply configured time (default 09:00 Asia/Dhaka)
          const timeStr = rule.time || "09:00";
          const [rawH, rawM] = timeStr.split(":").map((v) => parseInt(v, 10));
          const hours = !isNaN(rawH) ? rawH : 9;
          const minutes = !isNaN(rawM) ? rawM : 0;

          const [yStr, mStr, dStr] = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Dhaka",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          })
            .format(candidate)
            .split("-");

          const y = parseInt(yStr, 10);
          const m = parseInt(mStr, 10) - 1;
          const d = parseInt(dStr, 10);

          // Convert Asia/Dhaka time (UTC+6) to UTC Date: UTC hours = hours - 6
          triggerDate = new Date(Date.UTC(y, m, d, hours - 6, minutes, 0));
        }

        // Only return if trigger is strictly in the future relative to fromDate
        if (triggerDate.getTime() > fromDate.getTime()) {
          return triggerDate;
        }
      }

      candidate = new Date(candidate.getTime() + 86400000);
    }

    // Fallback: 30 days from now
    return new Date(fromDate.getTime() + 30 * 86400000);
  }
}
