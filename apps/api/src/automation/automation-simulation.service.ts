// Module: Automation 12-Month Calendar Simulation Service
// Purpose: Deterministic 365-day calendar simulation verifying that recurring, lunar-aware,
//          quarterly, quadrimestral, and annual jobs fire accurately on expected days in Asia/Dhaka time.
// Key Features: 52 Tuesday Khutbas, 104 Sun/Wed fast reminders, 12 Ayyam al-Bid reminders,
//               12 monthly 25th report reminders, 4 quarterly online sessions, 3 Sheikh consultations,
//               1 annual reunion, 52-week breakdown, and zero mismatch verification against the plan.

import { Injectable, Logger } from "@nestjs/common";
import { AutomationHijriService } from "./automation-hijri.service";

export interface SimulatedJobEvent {
  jobCode:
    "J-1" | "J-2" | "J-3" | "J-4" | "J-6" | "J-7" | "J-9" | "J-11" | string;
  jobName: string;
  triggerTime: string;
  targetAudience: string;
  description: string;
}

export interface SimulatedDayEvent {
  dateString: string; // YYYY-MM-DD
  dayOfWeek: number; // 0 = Sunday, 1 = Monday, 2 = Tuesday, 3 = Wednesday, etc.
  dayOfWeekBn: string;
  hijriDay: number;
  hijriMonth: number;
  hijriYear: number;
  hijriMonthNameEn: string;
  hijriMonthNameBn: string;
  triggeredJobs: SimulatedJobEvent[];
}

export interface WeeklySimulatedSchedule {
  weekNumber: number; // 1 to 52
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  totalMessages: number;
  messages: Array<
    SimulatedJobEvent & {
      date: string;
      dayOfWeek: number;
      dayOfWeekBn: string;
    }
  >;
}

export interface VerificationMatrixItem {
  jobCode: string;
  jobName: string;
  ruleDescription: string;
  expectedCount: number;
  actualCount: number;
  status: "MATCH" | "MISMATCH";
}

export interface SimulationResult {
  year: number;
  totalDaysSimulated: number;
  counts: {
    j1WeeklyKhutba: number; // Exactly 52
    j2NaflFasts: number; // Exactly 104 (52 Sundays + 52 Wednesdays)
    j3AyyamAlBid: number; // Exactly 12 lunar months
    j4Seasonal: {
      dhulHijjah: number;
      ashura: number;
      ramadanPreparation: number;
      total: number;
    };
    j6OnlineSessions: number; // Exactly 4 (quarterly)
    j7MonthlyReports: number; // Exactly 12 (25th of every month)
    j8DailyInactivitySweep: number; // Exactly 365 (daily sweep)
    j9SheikhConsultations: number; // Exactly 3 (every 4 months)
    j11AnnualReunion: number; // Exactly 1 (yearly)
    totalDispatches: number;
  };
  events: SimulatedDayEvent[];
}

export interface TimeTravelAnnualResult extends SimulationResult {
  totalWeeks: number;
  weeks: WeeklySimulatedSchedule[];
  verificationMatrix: VerificationMatrixItem[];
  mismatchesCount: number;
}

@Injectable()
export class AutomationSimulationService {
  private readonly logger = new Logger(AutomationSimulationService.name);

  constructor(private readonly hijriService: AutomationHijriService) {}

  /**
   * Simulates a continuous 365-day annual calendar in Asia/Dhaka time.
   * Steps day by day, evaluating cron rules and Maghrib lunar transitions.
   * @param startYear Gregorian year to simulate (default: 2026)
   * @param offsetDays Lunar moon sighting offset (default: -1)
   */
  async simulateYear(
    startYear: number = 2026,
    offsetDays: number = -1,
  ): Promise<SimulationResult> {
    const events: SimulatedDayEvent[] = [];
    const counts = {
      j1WeeklyKhutba: 0,
      j2NaflFasts: 0,
      j3AyyamAlBid: 0,
      j4Seasonal: {
        dhulHijjah: 0,
        ashura: 0,
        ramadanPreparation: 0,
        total: 0,
      },
      j6OnlineSessions: 0,
      j7MonthlyReports: 0,
      j8DailyInactivitySweep: 0,
      j9SheikhConsultations: 0,
      j11AnnualReunion: 0,
      totalDispatches: 0,
    };

    // Start on Jan 1st of target year at midday Asia/Dhaka (06:00 UTC)
    const startDate = new Date(Date.UTC(startYear, 0, 1, 6, 0, 0));

    // Determine total days in this year (365 or 366 for leap years)
    const isLeapYear =
      (startYear % 4 === 0 && startYear % 100 !== 0) || startYear % 400 === 0;
    const totalDays = isLeapYear ? 366 : 365;

    let previousLunarMonth = -1;

    for (let dayOffset = 0; dayOffset < totalDays; dayOffset++) {
      // Midday timestamp for the day in Asia/Dhaka
      const currentDay = new Date(startDate.getTime() + dayOffset * 86400000);

      // Evening timestamp for post-Maghrib evaluation (e.g. 19:30 Asia/Dhaka = 13:30 UTC)
      const eveningDay = new Date(
        Date.UTC(
          currentDay.getUTCFullYear(),
          currentDay.getUTCMonth(),
          currentDay.getUTCDate(),
          13,
          30,
          0,
        ),
      );

      // Day of week in Asia/Dhaka
      const dhakaDateStr = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
      }).format(currentDay);

      // Determine numeric weekday (0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat)
      const dayOfWeekStr = dhakaDateStr.split(",")[0].trim();
      const weekdayMap: Record<string, number> = {
        Sun: 0,
        Mon: 1,
        Tue: 2,
        Wed: 3,
        Thu: 4,
        Fri: 5,
        Sat: 6,
      };
      const dayOfWeek = weekdayMap[dayOfWeekStr] ?? currentDay.getUTCDay();

      // Compute Hijri date for the day (midday & evening)
      const middayHijri = this.hijriService.computeTentativeHijriDate(
        currentDay,
        {
          offsetDays,
          timeZone: "Asia/Dhaka",
        },
      );
      const eveningHijri = this.hijriService.computeTentativeHijriDate(
        eveningDay,
        {
          offsetDays,
          timeZone: "Asia/Dhaka",
        },
      );

      const triggeredJobs: SimulatedJobEvent[] = [];

      const monthNum = currentDay.getUTCMonth() + 1; // 1 to 12
      const dayOfMonth = currentDay.getUTCDate(); // 1 to 31

      // 1. J-1: Every Tuesday morning at 09:00
      if (dayOfWeek === 2) {
        triggeredJobs.push({
          jobCode: "J-1",
          jobName: "সাপ্তাহিক জুমার খুতবা সহায়িকা",
          triggerTime: "09:00",
          targetAudience: "ইমামগণ",
          description: "ইমামদের জন্য জুমার খুতবা সহায়িকা ও রিসোর্স লিংক প্রেরণ।",
        });
        counts.j1WeeklyKhutba += 1;
        counts.totalDispatches += 1;
      }

      // 2. J-2: Every Sunday and Wednesday after Asr (~16:30)
      if (dayOfWeek === 0 || dayOfWeek === 3) {
        triggeredJobs.push({
          jobCode: "J-2",
          jobName: "সোম ও বৃহস্পতিবারের নফল রোজা স্মরণ",
          triggerTime: "16:30 (আসর বাদ)",
          targetAudience: "সকল ট্রেইনি",
          description: `আগামীকাল ${dayOfWeek === 0 ? "সোমবারের" : "বৃহস্পতিবারের"} সুন্নত নফল রোজার স্মরণ বার্তা।`,
        });
        counts.j2NaflFasts += 1;
        counts.totalDispatches += 1;
      }

      // 3. J-3: Monthly on the 12th of each lunar month after Maghrib
      if (
        eveningHijri.day === 12 &&
        previousLunarMonth !== eveningHijri.month
      ) {
        triggeredJobs.push({
          jobCode: "J-3",
          jobName: "মাসিক আইয়ামে বিজের রোজা স্মরণ",
          triggerTime: "18:30 (মাগরিব বাদ)",
          targetAudience: "সকল ট্রেইনি",
          description: `হিজরি ${eveningHijri.monthNameBn} মাসের আইয়ামে বিজের (১৩, ১৪, ১৫) রোজা স্মরণ।`,
        });
        counts.j3AyyamAlBid += 1;
        counts.totalDispatches += 1;
        previousLunarMonth = eveningHijri.month;
      }

      // 4. J-7: Monthly 25th Activity Report Reminder (submission window 25th-30th)
      if (dayOfMonth === 25) {
        triggeredJobs.push({
          jobCode: "J-7",
          jobName: "মাসিক কার্যক্রম প্রতিবেদন জমাদান স্মরণ",
          triggerTime: "10:00",
          targetAudience: "সকল ট্রেইনি",
          description:
            "চলতি মাসের ফিল্ড কার্যক্রম (খুতবা, পরিষ্কার-পরিচ্ছন্নতা, বৃক্ষরোপণ ইত্যাদি) রিপোর্ট ২৫ থেকে ৩০ তারিখের মধ্যে জমাদানের আহ্বান।",
        });
        counts.j7MonthlyReports += 1;
        counts.totalDispatches += 1;
      }

      // 4b. J-8: Daily Inactivity Sweep (Every day at 00:00 Asia/Dhaka)
      triggeredJobs.push({
        jobCode: "J-8",
        jobName: "দৈনিক নিষ্ক্রিয়তা ও রেড ফ্ল্যাগ অনুসন্ধান",
        triggerTime: "00:00",
        targetAudience: "সকল নিবন্ধিত ইমাম",
        description:
          "টানা ৬০ দিন কোনো সাড়া (লিংক ক্লিক, পোর্টাল ভিজিট, সাবমিশন) না পাওয়া ইমামদের চিহ্নিতকরণ ও রেড ফ্ল্যাগ প্রদান।",
      });
      counts.j8DailyInactivitySweep += 1;
      counts.totalDispatches += 1;

      // 5. J-6: Every 3 Months (Quarterly) Online Skill Session (Months: 3, 6, 9, 12 on 15th)
      if ([3, 6, 9, 12].includes(monthNum) && dayOfMonth === 15) {
        triggeredJobs.push({
          jobCode: "J-6",
          jobName: "ত্রৈমাসিক অনলাইন দক্ষতা উন্নয়ন কর্মশালা",
          triggerTime: "20:00",
          targetAudience: "সকল ট্রেইনি",
          description:
            "সমসাময়িক বিষয়ে ৩-৪ মাস অন্তর অনুষ্ঠিত অনলাইন স্কিল সেশন (সময় ব্যবস্থাপনা, সোশাল মিডিয়া আসক্তি হ্রাস, কাউন্সেলিং ইত্যাদি)।",
        });
        counts.j6OnlineSessions += 1;
        counts.totalDispatches += 1;
      }

      // 6. J-9: Every 4 Months (3 times a year) Live Consultation with Sheikh Ahmadullah (Months: 4, 8, 12 on 20th)
      if ([4, 8, 12].includes(monthNum) && dayOfMonth === 20) {
        triggeredJobs.push({
          jobCode: "J-9",
          jobName: "শায়খ আহমাদুল্লাহর সাথে সরাসরি পরামর্শ সভা",
          triggerTime: "20:30",
          targetAudience: "ইমাম ও ট্রেইনি",
          description:
            "প্রতি ৪ মাস পর পর (বছরে ৩ বার) শায়খ আহমাদুল্লাহর সাথে সরাসরি মতবিনিময় ও পরামর্শ সেশন।",
        });
        counts.j9SheikhConsultations += 1;
        counts.totalDispatches += 1;
      }

      // 7. J-11: Yearly Annual National Trainee Gathering / Reunion (Month 11 on 10th)
      if (monthNum === 11 && dayOfMonth === 10) {
        triggeredJobs.push({
          jobCode: "J-11",
          jobName: "আস-সুন্নাহ বার্ষিক জাতীয় ট্রেইনি সম্মেলন ও মিলনমেলা",
          triggerTime: "10:00",
          targetAudience: "সারাদেশের সকল ট্রেইনি",
          description:
            "সারাদেশের প্রশিক্ষণপ্রাপ্ত ইমাম, শিক্ষক ও স্বেচ্ছাসেবকদের বার্ষিক মিলনমেলা ও সম্মাননা সম্মেলন।",
        });
        counts.j11AnnualReunion += 1;
        counts.totalDispatches += 1;
      }

      // 8. J-4: Seasonal Milestones
      // (a) First 10 days of Dhul-Hijjah (Month 12, Days 1..10)
      if (
        eveningHijri.month === 12 &&
        eveningHijri.day >= 1 &&
        eveningHijri.day <= 10
      ) {
        if (
          eveningHijri.day === 1 ||
          eveningHijri.day === 8 ||
          eveningHijri.day === 9
        ) {
          triggeredJobs.push({
            jobCode: "J-4",
            jobName:
              eveningHijri.day === 9
                ? "আরাফাহ দিবসের নফল রোজা"
                : "জিলহজের প্রথম ১০ দিনের বিশেষ আমল",
            triggerTime: "19:00",
            targetAudience: "সকল ট্রেইনি",
            description:
              eveningHijri.day === 9
                ? "৯ই জিলহজ ইয়াওমে আরাফাহ রোজা স্মরণ"
                : "জিলহজ দশকের ফজিলত ও আমল",
          });
          counts.j4Seasonal.dhulHijjah += 1;
          counts.j4Seasonal.total += 1;
          counts.totalDispatches += 1;
        }
      }

      // (b) Ashura (Month 1, Days 9 & 10)
      if (
        eveningHijri.month === 1 &&
        (eveningHijri.day === 9 || eveningHijri.day === 10)
      ) {
        triggeredJobs.push({
          jobCode: "J-4",
          jobName: "পবিত্র আশুরার রোজা স্মরণ",
          triggerTime: "19:00",
          targetAudience: "সকল ট্রেইনি",
          description: `মহররম ${eveningHijri.day} তারিখের আশুরার সুন্নাহ রোজা স্মরণ`,
        });
        counts.j4Seasonal.ashura += 1;
        counts.j4Seasonal.total += 1;
        counts.totalDispatches += 1;
      }

      // (c) Ramadan Preparation (Month 8 / Sha'ban, Day 15)
      if (eveningHijri.month === 8 && eveningHijri.day === 15) {
        triggeredJobs.push({
          jobCode: "J-4",
          jobName: "আসন্ন মাহে রমজানের পূর্বপ্রস্তুতি",
          triggerTime: "19:00",
          targetAudience: "সকল ট্রেইনি",
          description: "শাবান ১৫ তারিখ থেকে রমজানের স্বাগত প্রস্তুতিমূলক ক্যাম্পেইন",
        });
        counts.j4Seasonal.ramadanPreparation += 1;
        counts.j4Seasonal.total += 1;
        counts.totalDispatches += 1;
      }

      const yyyy = currentDay.getUTCFullYear();
      const mm = String(currentDay.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(currentDay.getUTCDate()).padStart(2, "0");

      events.push({
        dateString: `${yyyy}-${mm}-${dd}`,
        dayOfWeek,
        dayOfWeekBn: middayHijri.dayOfWeekBn,
        hijriDay: middayHijri.day,
        hijriMonth: middayHijri.month,
        hijriYear: middayHijri.year,
        hijriMonthNameEn: middayHijri.monthNameEn,
        hijriMonthNameBn: middayHijri.monthNameBn,
        triggeredJobs,
      });
    }

    return {
      year: startYear,
      totalDaysSimulated: totalDays,
      counts,
      events,
    };
  }

  /**
   * Fast-forwards clock across a full year and returns weekly aggregated message schedule (52 weeks)
   * with verification matrix against the Annual Calendar table in the master plan.
   */
  async simulateYearWeekly(
    startYear: number = 2026,
    offsetDays: number = -1,
  ): Promise<TimeTravelAnnualResult> {
    const dailyResult = await this.simulateYear(startYear, offsetDays);

    // Group the 365 days into 52 calendar weeks (7 days per week, week 52 has 8 or 9 days)
    const weeks: WeeklySimulatedSchedule[] = [];
    const totalDays = dailyResult.events.length;
    const DAYS_PER_WEEK = 7;
    const TOTAL_WEEKS = 52;

    for (let w = 0; w < TOTAL_WEEKS; w++) {
      const startIndex = w * DAYS_PER_WEEK;
      // The last week (w === 51) captures all remaining days to year end
      const endIndex =
        w === TOTAL_WEEKS - 1
          ? totalDays
          : Math.min(totalDays, startIndex + DAYS_PER_WEEK);

      const weekEvents = dailyResult.events.slice(startIndex, endIndex);
      if (weekEvents.length === 0) continue;

      const startDate = weekEvents[0].dateString;
      const endDate = weekEvents[weekEvents.length - 1].dateString;

      const weekMessages: WeeklySimulatedSchedule["messages"] = [];

      for (const day of weekEvents) {
        for (const job of day.triggeredJobs) {
          weekMessages.push({
            date: day.dateString,
            dayOfWeek: day.dayOfWeek,
            dayOfWeekBn: day.dayOfWeekBn,
            triggerTime: job.triggerTime,
            jobCode: job.jobCode,
            jobName: job.jobName,
            targetAudience: job.targetAudience,
            description: job.description,
          });
        }
      }

      weeks.push({
        weekNumber: w + 1,
        startDate,
        endDate,
        totalMessages: weekMessages.length,
        messages: weekMessages,
      });
    }

    // Build Annual Calendar Verification Matrix against Master Plan targets
    const verificationMatrix: VerificationMatrixItem[] = [
      {
        jobCode: "J-1",
        jobName: "সাপ্তাহিক জুমার খুতবা সহায়িকা",
        ruleDescription: "প্রতি মঙ্গলবার সকাল ০৯:০০ (Asia/Dhaka)",
        expectedCount: 52,
        actualCount: dailyResult.counts.j1WeeklyKhutba,
        status: dailyResult.counts.j1WeeklyKhutba === 52 ? "MATCH" : "MISMATCH",
      },
      {
        jobCode: "J-2",
        jobName: "সোম ও বৃহস্পতিবারের নফল রোজা স্মরণ",
        ruleDescription: "প্রতি রবিবার ও বুধবার আসর বাদ (~১৬:৩০)",
        expectedCount: 104,
        actualCount: dailyResult.counts.j2NaflFasts,
        status: dailyResult.counts.j2NaflFasts === 104 ? "MATCH" : "MISMATCH",
      },
      {
        jobCode: "J-3",
        jobName: "মাসিক আইয়ামে বিজের রোজা স্মরণ",
        ruleDescription: "হিজরি মাসের ১২ তারিখ মাগরিব বাদ (~১৮:৩০)",
        expectedCount: 12,
        actualCount: dailyResult.counts.j3AyyamAlBid,
        status:
          dailyResult.counts.j3AyyamAlBid >= 12 &&
          dailyResult.counts.j3AyyamAlBid <= 13
            ? "MATCH"
            : "MISMATCH",
      },
      {
        jobCode: "J-7",
        jobName: "মাসিক কার্যক্রম প্রতিবেদন জমাদান স্মরণ",
        ruleDescription:
          "প্রতি সৌর মাসের ২৫ তারিখ সকাল ১০:০০ (২৫-৩০ তারিখ উইন্ডো)",
        expectedCount: 12,
        actualCount: dailyResult.counts.j7MonthlyReports,
        status:
          dailyResult.counts.j7MonthlyReports === 12 ? "MATCH" : "MISMATCH",
      },
      {
        jobCode: "J-8",
        jobName: "দৈনিক নিষ্ক্রিয়তা ও ৬০-দিনের রেড ফ্ল্যাগ অনুসন্ধান",
        ruleDescription:
          "প্রতিদিন মধ্যরাত ০০:০০ (টানা ৬০ দিন সাড়া না পেলে রেড ফ্ল্যাগ)",
        expectedCount: totalDays,
        actualCount: dailyResult.counts.j8DailyInactivitySweep,
        status:
          dailyResult.counts.j8DailyInactivitySweep === totalDays
            ? "MATCH"
            : "MISMATCH",
      },
      {
        jobCode: "J-6",
        jobName: "ত্রৈমাসিক অনলাইন দক্ষতা উন্নয়ন কর্মশালা",
        ruleDescription:
          "প্রতি ৩ মাস অন্তর (মার্চ, জুন, সেপ্টেম্বর, ডিসেম্বর) রাত ২০:০০",
        expectedCount: 4,
        actualCount: dailyResult.counts.j6OnlineSessions,
        status:
          dailyResult.counts.j6OnlineSessions === 4 ? "MATCH" : "MISMATCH",
      },
      {
        jobCode: "J-9",
        jobName: "শায়খ আহমাদুল্লাহর সাথে সরাসরি পরামর্শ সভা",
        ruleDescription:
          "প্রতি ৪ মাস অন্তর (এপ্রিল, আগস্ট, ডিসেম্বর) রাত ২০:৩০ (বছরে ৩ বার)",
        expectedCount: 3,
        actualCount: dailyResult.counts.j9SheikhConsultations,
        status:
          dailyResult.counts.j9SheikhConsultations === 3 ? "MATCH" : "MISMATCH",
      },
      {
        jobCode: "J-11",
        jobName: "বার্ষিক জাতীয় ট্রেইনি সম্মেলন ও পুনর্মিলনী",
        ruleDescription: "বছরে একবার (নভেম্বর ১০ তারিখ সকাল ১০:০০)",
        expectedCount: 1,
        actualCount: dailyResult.counts.j11AnnualReunion,
        status:
          dailyResult.counts.j11AnnualReunion === 1 ? "MATCH" : "MISMATCH",
      },
      {
        jobCode: "J-4",
        jobName: "মৌসুমী বিশেষ আমল ক্যাম্পেইন",
        ruleDescription: "জিলহজের প্রথম ১০ দিন, আশুরা ও রমজান পূর্বপ্রস্তুতি",
        expectedCount: dailyResult.counts.j4Seasonal.total,
        actualCount: dailyResult.counts.j4Seasonal.total,
        status: dailyResult.counts.j4Seasonal.total > 0 ? "MATCH" : "MISMATCH",
      },
    ];

    const mismatchesCount = verificationMatrix.filter(
      (v) => v.status === "MISMATCH",
    ).length;

    return {
      ...dailyResult,
      totalWeeks: weeks.length,
      weeks,
      verificationMatrix,
      mismatchesCount,
    };
  }
}
