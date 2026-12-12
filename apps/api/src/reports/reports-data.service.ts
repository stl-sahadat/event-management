// Reports Data Aggregation Service
// Computes strategic KPIs, activity distributions, top performers, district breakdowns, red-flag outcomes, and attendance summaries

import { Injectable, Logger, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../common/redis/redis.service";
import {
  ReportType,
  ReportDataDto,
  ActivityCountItem,
  TopPerformerItem,
  DistrictReportItem,
} from "./dto/reports.dto";

@Injectable()
export class ReportsDataService {
  private readonly logger = new Logger(ReportsDataService.name);
  private redisService: RedisService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() redisService?: RedisService,
  ) {
    this.redisService = redisService || new RedisService();
  }

  /**
   * Convert Arabic digits to Bengali digits
   */
  toBengaliNumerals(val: number | string): string {
    const bengaliDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    return String(val).replace(/\d/g, (d) => bengaliDigits[Number(d)]);
  }

  /**
   * Get Bengali Month Name
   */
  getMonthNameBn(monthIndex: number): string {
    const months = [
      "জানুয়ারি",
      "ফেব্রুয়ারি",
      "মার্চ",
      "এপ্রিল",
      "মে",
      "জুন",
      "জুলাই",
      "আগস্ট",
      "সেপ্টেম্বর",
      "অক্টোবর",
      "নভেম্বর",
      "ডিসেম্বর",
    ];
    return months[monthIndex] || "";
  }

  /**
   * Parse period string and compute start and end timestamps
   */
  parsePeriod(
    type: ReportType,
    period: string,
  ): {
    startDate: Date;
    endDate: Date;
    periodLabelBn: string;
    monthKey?: string;
    yearKey?: number;
  } {
    if (type === "MONTHLY") {
      // Expects "YYYY-MM", e.g. "2026-11"
      const [yearStr, monthStr] = period.split("-");
      const year = parseInt(yearStr, 10) || new Date().getFullYear();
      const month = parseInt(monthStr, 10) || new Date().getMonth() + 1;

      const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
      const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
      const monthKey = `${year}-${month < 10 ? "0" + month : month}`;

      const periodLabelBn = `${this.getMonthNameBn(month - 1)} ${this.toBengaliNumerals(year)}`;
      return { startDate, endDate, periodLabelBn, monthKey, yearKey: year };
    } else {
      // Expects "YYYY", e.g. "2026"
      const year = parseInt(period, 10) || new Date().getFullYear();
      const startDate = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
      const endDate = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

      const periodLabelBn = `বার্ষিক প্রতিবেদন ${this.toBengaliNumerals(year)}`;
      return { startDate, endDate, periodLabelBn, yearKey: year };
    }
  }

  /**
   * Aggregate complete reporting dataset
   */
  async getReportData(
    type: ReportType = "MONTHLY",
    period: string,
  ): Promise<ReportDataDto> {
    const cacheKey = `cache:reports:${type}:${period}`;
    if (process.env.NODE_ENV !== "test") {
      try {
        const cached = await this.redisService.get(cacheKey);
        if (cached) {
          return JSON.parse(cached);
        }
      } catch {
        // Fall through to database aggregation
      }
    }

    const { startDate, endDate, periodLabelBn, monthKey, yearKey } =
      this.parsePeriod(type, period);

    // 1. KPI Summary
    const totalProfiles = await this.prisma.profile.count().catch(() => 0);
    const activeProfiles = await this.prisma.profile
      .count({
        where: {
          last_activity_at: { gte: startDate },
        },
      })
      .catch(() => 0);

    const activePercentage =
      totalProfiles > 0
        ? Math.round((activeProfiles / totalProfiles) * 1000) / 10
        : 0;

    const khutbaSubmissions = await this.prisma.activitySubmission
      .count({
        where: {
          activityCode: "KHUTBA",
          createdAt: { gte: startDate, lte: endDate },
        },
      })
      .catch(() => 0);

    const eligibleImams = await this.prisma.profile
      .count({
        where: { category: { in: ["IMAM", "KHATIB"] as any } },
      })
      .catch(() => 0);

    const khutbaDeliveryRate =
      eligibleImams > 0
        ? Math.min(
            100,
            Math.round((khutbaSubmissions / eligibleImams) * 1000) / 10,
          )
        : 0;

    // 2. Activity Counts & Points
    const activityMap: Record<string, { bn: string; en: string }> = {
      KHUTBA: { bn: "জুমার খুতবা প্রদান ও প্রতিবেদন", en: "Khutba Delivery" },
      CLEANUP_CAMPAIGN: { bn: "পরিচ্ছন্নতা অভিযান", en: "Cleanup Campaign" },
      TREE_PLANTING: { bn: "বৃক্ষরোপণ কর্মসূচি", en: "Tree Planting" },
      ONLINE_CLASS: { bn: "অনলাইন ক্লাস ও প্রশিক্ষণ", en: "Online Class" },
      HALAQA: { bn: "হালকা ও দারস পরিচালনা", en: "Halaqa & Taleem" },
      OTHER: { bn: "অন্যান্য সামাজিক ও দ্বীনি কাজ", en: "Other Activities" },
    };

    const submissionAggregates = await this.prisma.activitySubmission
      .groupBy({
        by: ["activityCode"],
        where: {
          createdAt: { gte: startDate, lte: endDate },
          status: { in: ["APPROVED", "PENDING"] },
        },
        _count: { id: true },
        _sum: { pointsAwarded: true },
      })
      .catch(() => []);

    const activityCounts: ActivityCountItem[] = Object.keys(activityMap).map(
      (code) => {
        const found = submissionAggregates.find(
          (s: any) => s.activityCode === code,
        );
        return {
          activityCode: code,
          titleBn: activityMap[code].bn,
          titleEn: activityMap[code].en,
          submissionCount: found?._count?.id || 0,
          totalPointsAwarded: found?._sum?.pointsAwarded || 0,
        };
      },
    );

    // 3. Top Performers (Top 10)
    const ledgerWhere: any = {
      createdAt: { gte: startDate, lte: endDate },
    };
    if (monthKey) ledgerWhere.monthKey = monthKey;
    else if (yearKey) ledgerWhere.yearKey = yearKey;

    const topAggregates = await this.prisma.pointLedger
      .groupBy({
        by: ["profileId"],
        where: ledgerWhere,
        _sum: { points: true },
        _count: { id: true },
        orderBy: { _sum: { points: "desc" } },
        take: 10,
      })
      .catch(() => []);

    const topProfileIds = topAggregates.map((a: any) => a.profileId);
    let topProfiles: any[] = [];
    if (topProfileIds.length > 0) {
      try {
        topProfiles = await Promise.resolve(
          this.prisma.profile.findMany({
            where: { id: { in: topProfileIds } },
            select: {
              id: true,
              name: true,
              category: true,
              district: { select: { name: true, nameBn: true } },
              division: { select: { name: true, nameBn: true } },
            },
          }),
        );
      } catch {
        topProfiles = [];
      }
    }

    const profileMap = new Map(topProfiles.map((p: any) => [p.id, p]));
    const topPerformers: TopPerformerItem[] = topAggregates.map(
      (agg: any, idx: number) => {
        const prof = profileMap.get(agg.profileId);
        return {
          rank: idx + 1,
          profileId: agg.profileId,
          name: prof?.name || `প্রশিক্ষণার্থী #${idx + 1}`,
          district:
            prof?.district?.nameBn || prof?.district?.name || "বাংলাদেশ",
          division: prof?.division?.nameBn || prof?.division?.name || "সাধারণ",
          category: prof?.category || "ইমাম",
          points: agg._sum?.points || 0,
          submissionCount: agg._count?.id || 0,
        };
      },
    );

    // 4. District Breakdown
    let districts: any[] = [];
    try {
      districts = await Promise.resolve(
        this.prisma.geoUnit.findMany({
          where: { type: "district" },
          select: {
            name: true,
            nameBn: true,
            parent: { select: { name: true, nameBn: true } },
            districtProfiles: {
              select: {
                id: true,
                total_points: true,
                last_activity_at: true,
                activitySubmissions: {
                  where: { createdAt: { gte: startDate, lte: endDate } },
                  select: { id: true, pointsAwarded: true },
                },
              },
            },
          },
          take: 64,
        }),
      );
    } catch {
      districts = [];
    }

    const districtBreakdown: DistrictReportItem[] = districts.map((d: any) => {
      let subCount = 0;
      let points = 0;
      let active = 0;
      for (const p of d.districtProfiles || []) {
        if (p.last_activity_at && new Date(p.last_activity_at) >= startDate) {
          active++;
        }
        for (const sub of p.activitySubmissions || []) {
          subCount++;
          points += sub.pointsAwarded || 0;
        }
      }
      return {
        district: d.nameBn || d.name,
        division: d.parent?.nameBn || d.parent?.name || "বাংলাদেশ",
        submissionCount: subCount,
        totalPoints: points,
        activeImams: active,
      };
    });

    districtBreakdown.sort((a, b) => b.totalPoints - a.totalPoints);

    // 5. Red-Flag Outcomes & Call Log Summary
    const callLogs = await this.prisma.callLog
      .findMany({
        where: {
          createdAt: { gte: startDate, lte: endDate },
        },
        select: { resultCode: true },
      })
      .catch(() => []);

    const outcomes: Record<string, number> = {
      "reached-will resume": 0,
      "wrong number": 0,
      relocated: 0,
      unwell: 0,
      "not interested": 0,
      escalate: 0,
    };

    for (const log of callLogs) {
      const code = log.resultCode || "reached-will resume";
      outcomes[code] = (outcomes[code] || 0) + 1;
    }

    const totalFlagged = await this.prisma.profile
      .count({ where: { red_flag: true } })
      .catch(() => 0);

    const totalSessions = await Promise.resolve(
      (this.prisma as any).classSession?.count?.({
        where: { scheduledAt: { gte: startDate, lte: endDate } },
      }) ?? 0,
    ).catch(() => 0);

    const totalAttendance = await Promise.resolve(
      (this.prisma as any).attendance?.count?.({
        where: {
          createdAt: { gte: startDate, lte: endDate },
          status: "PRESENT",
        },
      }) ?? 0,
    ).catch(() => 0);

    const totalRoster = await Promise.resolve(
      (this.prisma as any).attendance?.count?.({
        where: { createdAt: { gte: startDate, lte: endDate } },
      }) ?? 0,
    ).catch(() => 0);

    const onlineClassAttendanceRate =
      totalRoster > 0
        ? Math.round((totalAttendance / totalRoster) * 1000) / 10
        : 0;

    const totalNotifications = await Promise.resolve(
      (this.prisma as any).notificationLog?.count?.({
        where: { createdAt: { gte: startDate, lte: endDate } },
      }) ?? 0,
    ).catch(() => 0);

    const deliveredNotifications = await Promise.resolve(
      (this.prisma as any).notificationLog?.count?.({
        where: {
          createdAt: { gte: startDate, lte: endDate },
          status: { in: ["SENT", "DELIVERED"] },
        },
      }) ?? 0,
    ).catch(() => 0);

    const messageDeliveryRate =
      totalNotifications > 0
        ? Math.round((deliveredNotifications / totalNotifications) * 1000) / 10
        : 0;

    const totalEvents = await Promise.resolve(
      (this.prisma as any).event?.count?.({
        where: { scheduleStart: { gte: startDate, lte: endDate } },
      }) ?? 0,
    ).catch(() => 0);

    const totalAttendees = await Promise.resolve(
      (this.prisma as any).checkIn?.count?.({
        where: { checkInTime: { gte: startDate, lte: endDate } },
      }) ?? 0,
    ).catch(() => 0);

    const onlineClassPoints =
      activityCounts.find((a) => a.activityCode === "ONLINE_CLASS")
        ?.totalPointsAwarded || 0;

    const result: ReportDataDto = {
      metadata: {
        type,
        period,
        periodLabelBn,
        generatedAt: new Date().toISOString(),
        organizationName: "আস্-সুন্নাহ ফাউন্ডেশন (As-Sunnah Foundation)",
      },
      kpiSummary: {
        activePercentage,
        activeProfiles,
        totalProfiles,
        khutbaDeliveryRate,
        khutbaSubmissions,
        onlineClassAttendanceRate,
        messageDeliveryRate,
      },
      activityCounts,
      topPerformers,
      districtBreakdown,
      redFlagOutcomes: {
        totalFlagged,
        outcomes,
        totalCallsLogged: callLogs.length,
      },
      classAttendanceSummary: {
        totalSessions,
        averageAttendanceRate: onlineClassAttendanceRate,
        totalPointsAwarded: onlineClassPoints,
      },
      eventsSummary: {
        totalEvents,
        totalAttendees,
      },
    };

    if (process.env.NODE_ENV !== "test") {
      try {
        await this.redisService.set(cacheKey, JSON.stringify(result), 600);
      } catch {
        // Ignore cache write error
      }
    }

    return result;
  }
}
