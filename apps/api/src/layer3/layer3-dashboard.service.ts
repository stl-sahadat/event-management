// Layer 3 Foundation Dashboard Service
// Multi-horizon Leaderboards with Permission-gated Stars, Strategic KPI Widgets, and District Activity

import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PointsService } from "../points/points.service";
import {
  LeaderboardQueryDto,
  LeaderboardHorizon,
  LeaderboardResponseDto,
  LeaderboardItemDto,
  Layer3WidgetsDto,
  DistrictActivityDto,
  UpcomingJobDto,
} from "./dto/layer3.dto";

@Injectable()
export class Layer3DashboardService {
  private readonly logger = new Logger(Layer3DashboardService.name);

  // In-memory cache for widgets and district activity to ensure sub-50ms responses
  private widgetsCache: { data: Layer3WidgetsDto; expiresAt: number } | null =
    null;
  private districtCache: {
    data: DistrictActivityDto[];
    expiresAt: number;
  } | null = null;
  private readonly CACHE_TTL_MS = 15_000; // 15 seconds

  constructor(
    private readonly prisma: PrismaService,
    private readonly pointsService: PointsService,
  ) {}

  /**
   * Determine whether the requesting user has permission to view star ratings
   */
  hasRatingPermission(user?: any): boolean {
    if (!user) return false;
    const userRole =
      typeof user.role === "string" ? user.role.toLowerCase() : "";
    const roles: string[] = Array.isArray(user.roles)
      ? user.roles.map((r: any) => String(r).toLowerCase())
      : userRole
        ? [userRole]
        : [];
    const permissions: string[] = Array.isArray(user.permissions)
      ? user.permissions
      : typeof user.permission === "string"
        ? [user.permission]
        : [];

    return (
      userRole === "super_admin" ||
      roles.includes("super_admin") ||
      roles.includes("admin_super") ||
      roles.includes("superadmin") ||
      permissions.includes("rating.view") ||
      permissions.includes("ratings:read") ||
      permissions.includes("*")
    );
  }

  /**
   * 1. Multi-Horizon Leaderboards
   * Computes ranks and totals dynamically from the points ledger.
   * Gated: `stars` column is completely omitted if caller lacks `rating.view` permission.
   */
  async getLeaderboard(
    query: LeaderboardQueryDto,
    user?: any,
  ): Promise<LeaderboardResponseDto> {
    const horizon = query.horizon || LeaderboardHorizon.MONTH;
    const canViewStars = this.hasRatingPermission(user);

    // Compute period filter key based on horizon
    const now = new Date();
    const { monthKey, termesterKey, yearKey } =
      this.pointsService.getPeriodicKeys(now);

    const whereLedger: any = {};
    if (horizon === LeaderboardHorizon.MONTH) {
      whereLedger.monthKey = monthKey;
    } else if (horizon === LeaderboardHorizon.FOUR_MONTHS) {
      whereLedger.termesterKey = termesterKey;
    } else if (horizon === LeaderboardHorizon.YEAR) {
      whereLedger.yearKey = yearKey;
    }

    // High performance SQL GroupBy aggregation
    const aggregates = await this.prisma.pointLedger.groupBy({
      by: ["profileId"],
      where: whereLedger,
      _sum: {
        points: true,
      },
      _count: {
        id: true,
      },
      orderBy: {
        _sum: {
          points: "desc",
        },
      },
      take: 500, // Top cohort for ranking
    });

    if (!aggregates || aggregates.length === 0) {
      return {
        horizon,
        totalCount: 0,
        items: [],
      };
    }

    const profileIds = aggregates.map((a: any) => a.profileId);

    // Query profiles in batch with optional division/district/category filters
    const whereProfile: any = {
      id: { in: profileIds },
    };
    if (query.division) {
      whereProfile.division = { name: query.division };
    }
    if (query.district) {
      whereProfile.district = { name: query.district };
    }
    if (query.category) {
      whereProfile.category = query.category;
    }
    // Only apply minStars filter if user has rating permission
    if (canViewStars && query.minStars) {
      whereProfile.stars = { gte: Number(query.minStars) };
    }

    const profiles = await this.prisma.profile.findMany({
      where: whereProfile,
      select: {
        id: true,
        name: true,
        stars: true,
        category: true,
        district: { select: { name: true, nameBn: true } },
        division: { select: { name: true, nameBn: true } },
      },
    });

    const profileMap = new Map(profiles.map((p: any) => [p.id, p]));

    // Match aggregates with profiles and compute sequential ranks
    const rankedItems: LeaderboardItemDto[] = [];
    let currentRank = 1;

    for (const agg of aggregates) {
      const prof = profileMap.get(agg.profileId);
      if (!prof) continue;

      const item: LeaderboardItemDto = {
        rank: currentRank++,
        profileId: prof.id,
        fullName: prof.name || "অজ্ঞাত সদস্য",
        district: prof.district?.nameBn || prof.district?.name || "বাংলাদেশ",
        division: prof.division?.nameBn || prof.division?.name || "সাধারণ",
        category: prof.category || "USER",
        periodPoints: agg._sum?.points || 0,
        submissionCount: agg._count?.id || 0,
      };

      // STRICT PRIVACY RULE: Only attach `stars` if user is permitted
      if (canViewStars) {
        item.stars = prof.stars ?? 0;
      }

      rankedItems.push(item);
    }

    // Apply pagination
    const offset = query.offset || 0;
    const limit = query.limit || 50;
    const paginatedItems = rankedItems.slice(offset, offset + limit);

    return {
      horizon,
      totalCount: rankedItems.length,
      items: paginatedItems,
    };
  }

  /**
   * 2. Strategic Executive KPI & Operations Widgets
   */
  async getWidgets(): Promise<Layer3WidgetsDto> {
    const now = Date.now();
    if (this.widgetsCache && this.widgetsCache.expiresAt > now) {
      return this.widgetsCache.data;
    }

    // A. Active Percentage vs 60% KPI
    const totalProfiles = await this.prisma.profile.count().catch(() => 0);
    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    const activeProfiles = await this.prisma.profile
      .count({
        where: {
          last_activity_at: { gte: sixtyDaysAgo },
        },
      })
      .catch(() => 0);

    const activeHasData = totalProfiles > 0;
    const activeRate: number | null = activeHasData
      ? Math.round((activeProfiles / totalProfiles) * 1000) / 10
      : null;

    // B. Khutba Delivery vs 50% KPI
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const khutbaSubmissions = await this.prisma.activitySubmission
      .count({
        where: {
          activityCode: "KHUTBA",
          createdAt: { gte: startOfMonth },
        },
      })
      .catch(() => 0);

    const totalImams = await this.prisma.profile
      .count({
        where: {
          category: { in: ["IMAM", "KHATIB"] as any },
        },
      })
      .catch(() => 0);

    const khutbaHasData = totalImams > 0;
    const khutbaRate: number | null = khutbaHasData
      ? Math.min(100, Math.round((khutbaSubmissions / totalImams) * 1000) / 10)
      : null;

    // C. Red Flag Count
    const redFlagCount = await this.prisma.profile
      .count({
        where: { red_flag: true },
      })
      .catch(() => 0);

    // D. Class Attendance & Khutba Read Metrics (derived from real DB records)
    const totalSessions =
      (await (this.prisma as any).classSession?.count().catch(() => 0)) ?? 0;
    const totalClassAttendances =
      (await (this.prisma as any).classAttendance?.count().catch(() => 0)) ?? 0;
    const classAttendanceHasData = totalSessions > 0 && totalProfiles > 0;
    const classAttendanceRate: number | null = classAttendanceHasData
      ? Math.min(
          100,
          Math.round(
            (totalClassAttendances / (totalSessions * totalProfiles)) * 1000,
          ) / 10,
        )
      : null;

    const khutbaDelivered =
      (await (this.prisma as any).resource
        ?.count({ where: { isPublished: true, type: "KHUTBA" } })
        .catch(() => 0)) ?? 0;
    const khutbaRead =
      (await (this.prisma as any).resourceEngagement?.count().catch(() => 0)) ??
      0;
    const khutbaReadHasData = khutbaDelivered > 0 && totalImams > 0;
    const khutbaReadRate: number | null = khutbaReadHasData
      ? Math.min(
          100,
          Math.round((khutbaRead / (khutbaDelivered * totalImams)) * 1000) / 10,
        )
      : null;

    // E. Upcoming Jobs Schedule (J-1 to J-8)
    const upcomingJobs: UpcomingJobDto[] = this.calculateUpcomingJobs();

    // F. Nationwide Message Delivery Health (derived from NotificationLog)
    const totalSent =
      (await (this.prisma as any).notificationLog?.count().catch(() => 0)) ?? 0;
    const delivered =
      (await (this.prisma as any).notificationLog
        ?.count({ where: { status: "DELIVERED" } })
        .catch(() => 0)) ?? 0;
    const failed =
      (await (this.prisma as any).notificationLog
        ?.count({ where: { status: "FAILED" } })
        .catch(() => 0)) ?? 0;
    const retryQueueDepth =
      (await (this.prisma as any).notificationLog
        ?.count({ where: { status: "PENDING" } })
        .catch(() => 0)) ?? 0;
    const messageHasData = totalSent > 0;
    const deliveryRate: number | null = messageHasData
      ? Math.round((delivered / totalSent) * 1000) / 10
      : null;

    const messageDeliveryHealth = {
      totalSent,
      delivered,
      deliveryRate,
      failed,
      retryQueueDepth,
      hasData: messageHasData,
    };

    const result: Layer3WidgetsDto = {
      activePercentage: {
        current: activeRate,
        hasData: activeHasData,
        kpi: 60.0,
        status:
          !activeHasData || activeRate === null
            ? "NO_DATA"
            : activeRate >= 60.0
              ? "ABOVE"
              : "BELOW",
        descriptionBn: "৬০% লক্ষ্যমাত্রার বিপরীতে সক্রিয়তার হার",
      },
      khutbaDelivery: {
        current: khutbaRate,
        hasData: khutbaHasData,
        kpi: 50.0,
        status:
          !khutbaHasData || khutbaRate === null
            ? "NO_DATA"
            : khutbaRate >= 50.0
              ? "ABOVE"
              : "BELOW",
        descriptionBn: "৫০% লক্ষ্যমাত্রার বিপরীতে জুমার খুতবা প্রদান ও প্রতিবেদন হার",
      },
      khutbaReadRate: {
        delivered: khutbaDelivered,
        read: khutbaRead,
        rate: khutbaReadRate,
        hasData: khutbaReadHasData,
      },
      classAttendance: {
        totalSessions,
        averageAttendanceRate: classAttendanceRate,
        hasData: classAttendanceHasData,
      },
      redFlagCount,
      upcomingJobs,
      messageDeliveryHealth,
    };

    this.widgetsCache = {
      data: result,
      expiresAt: now + this.CACHE_TTL_MS,
    };

    return result;
  }

  /**
   * 3. District Activity Breakdown
   */
  async getDistrictActivity(): Promise<DistrictActivityDto[]> {
    const now = Date.now();
    if (this.districtCache && this.districtCache.expiresAt > now) {
      return this.districtCache.data;
    }

    // Group submissions by profile's district
    const districts = await this.prisma.geoUnit.findMany({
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
              select: { id: true, pointsAwarded: true },
            },
          },
        },
      },
      take: 64,
    });

    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

    const summaries: DistrictActivityDto[] = districts.map((d: any) => {
      const profiles = d.districtProfiles || [];
      let totalSubmissions = 0;
      let totalPoints = 0;
      let activeImams = 0;

      for (const p of profiles) {
        if (
          p.last_activity_at &&
          new Date(p.last_activity_at) >= sixtyDaysAgo
        ) {
          activeImams++;
        }
        totalPoints += p.total_points || 0;
        totalSubmissions += p.activitySubmissions?.length || 0;
      }

      let intensity: "LOW" | "MEDIUM" | "HIGH" = "LOW";
      if (totalSubmissions > 100 || totalPoints > 2000) {
        intensity = "HIGH";
      } else if (totalSubmissions > 30 || totalPoints > 500) {
        intensity = "MEDIUM";
      }

      return {
        district: d.nameBn || d.name,
        division: d.parent?.nameBn || d.parent?.name || "বাংলাদেশ",
        totalSubmissions,
        totalPoints,
        activeImams,
        intensity,
      };
    });

    if (summaries.length === 0) {
      this.districtCache = {
        data: summaries,
        expiresAt: now + this.CACHE_TTL_MS,
      };
      return summaries;
    }

    summaries.sort((a, b) => b.totalPoints - a.totalPoints);

    this.districtCache = {
      data: summaries,
      expiresAt: now + this.CACHE_TTL_MS,
    };

    return summaries;
  }

  /**
   * Helper to compute dynamic next-run timings for automated jobs J-1 through J-8
   */
  private calculateUpcomingJobs(): UpcomingJobDto[] {
    const now = new Date();
    const day = now.getDay(); // 0 = Sun, 2 = Tue, 3 = Wed, 5 = Fri
    const date = now.getDate();

    // Next Tuesday (J-1)
    const daysUntilTuesday = (2 - day + 7) % 7 || 7;
    const nextTuesday = new Date(
      now.getTime() + daysUntilTuesday * 24 * 60 * 60 * 1000,
    );
    nextTuesday.setHours(10, 0, 0, 0);

    // Next Class (J-2): Sunday or Wednesday
    let daysUntilClass = 1;
    if (day === 0)
      daysUntilClass = 3; // Sunday to Wednesday
    else if (day < 3)
      daysUntilClass = 3 - day; // Mon/Tue to Wed
    else daysUntilClass = 7 - day; // Thu/Fri/Sat to Sun
    const nextClass = new Date(
      now.getTime() + daysUntilClass * 24 * 60 * 60 * 1000,
    );
    nextClass.setHours(19, 30, 0, 0);

    // Next 25th (J-7 Report Reminder)
    const nextReportDate = new Date(
      now.getFullYear(),
      date > 25 ? now.getMonth() + 1 : now.getMonth(),
      25,
      10,
      0,
      0,
    );

    // Tomorrow 02:00 (J-8 Inactivity Sweep)
    const tomorrowSweep = new Date(
      now.getFullYear(),
      now.getMonth(),
      date + 1,
      2,
      0,
      0,
    );

    return [
      {
        jobCode: "J-1",
        nameBn: "মঙ্গলবার জুমার খুতবা খসড়া ও নির্দেশনা",
        nextRun: nextTuesday.toISOString(),
        targetCohort: "সকল ইমাম ও খতিব",
        status: "SCHEDULED",
      },
      {
        jobCode: "J-2",
        nameBn: "অনলাইন ক্লাস লিংক ও উপস্থিতি ট্র্যাকার",
        nextRun: nextClass.toISOString(),
        targetCohort: "প্রশিক্ষণার্থী ইমাম ও শিক্ষক",
        status: "SCHEDULED",
      },
      {
        jobCode: "J-7",
        nameBn: "মাসিক প্রতিবেদন জমাদানের ম্যাজিক লিংক",
        nextRun: nextReportDate.toISOString(),
        targetCohort: "সক্রিয় ও নিষ্ক্রিয় ইমামবৃন্দ",
        status: "SCHEDULED",
      },
      {
        jobCode: "J-8",
        nameBn: "দৈনিক নিষ্ক্রিয়তা পরীক্ষা ও সুইপ",
        nextRun: tomorrowSweep.toISOString(),
        targetCohort: "সারাদেশের সকল প্রোফাইল",
        status: "SCHEDULED",
      },
    ];
  }
}
