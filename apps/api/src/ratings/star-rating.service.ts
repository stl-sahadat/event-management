import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { retryAsync } from "../common/utils/retry.util";
import {
  RecomputeRatingsDto,
  ShortlistFilterDto,
  StarRatingBandingRules,
  ShortlistCandidate,
} from "./dto/rating.dto";
import { randomUUID } from "crypto";

export const DEFAULT_BANDING_RULES: StarRatingBandingRules = {
  weights: {
    pointsPercentile: 0.5,
    activityBreadth: 0.25,
    monthlyConsistency: 0.25,
  },
  starThresholds: {
    star5: { minPercentile: 85, minBreadth: 3, minMonths: 6, minPoints: 150 },
    star4: { minPercentile: 65, minBreadth: 2, minMonths: 4, minPoints: 100 },
    star3: { minPercentile: 40, minBreadth: 1, minMonths: 2, minPoints: 50 },
    star2: { minPercentile: 15, minBreadth: 1, minMonths: 1, minPoints: 20 },
    star1: { minPercentile: 0, minBreadth: 0, minMonths: 0, minPoints: 1 },
  },
};

@Injectable()
export class StarRatingService {
  private readonly logger = new Logger(StarRatingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Retrieves active banding configuration rules. Falls back to DEFAULT_BANDING_RULES.
   */
  async getBandingRules(): Promise<StarRatingBandingRules> {
    if (typeof this.prisma?.ratingBandingConfig?.findFirst !== "function") {
      return DEFAULT_BANDING_RULES;
    }
    const cfg = await retryAsync(
      () =>
        this.prisma.ratingBandingConfig.findFirst({
          where: { name: "default", isActive: true },
        }),
      {
        retries: 3,
        logger: this.logger,
        context: "StarRatingService.getBandingRules",
      },
    );
    if (cfg && cfg.rules) {
      return cfg.rules as unknown as StarRatingBandingRules;
    }
    return DEFAULT_BANDING_RULES;
  }

  /**
   * Updates or customizes banding configuration rules.
   */
  async updateBandingRules(
    adminId: string,
    rules: StarRatingBandingRules,
  ): Promise<{ success: boolean; rules: StarRatingBandingRules }> {
    const saved = await this.prisma.ratingBandingConfig.upsert({
      where: { name: "default" },
      create: {
        name: "default",
        rules: rules as any,
        isActive: true,
        updatedBy: adminId,
      },
      update: {
        rules: rules as any,
        updatedBy: adminId,
      },
    });

    await this.audit.logAction(adminId, "STAR_RATING_RULES_UPDATED", {
      rules,
    });

    return {
      success: true,
      rules: saved.rules as unknown as StarRatingBandingRules,
    };
  }

  /**
   * Calculates rolling 12-month metrics for an individual profile.
   * Evaluates PointLedger entries within [referenceDate - 365 days, referenceDate].
   */
  async calculateProfileMetrics(
    profileId: string,
    referenceDate = new Date(),
  ): Promise<{
    pointsRolling12M: number;
    activityBreadth: number;
    monthlyConsistency: number;
  }> {
    const cutoff = new Date(referenceDate.getTime() - 365 * 24 * 3600 * 1000);

    const ledgers = await this.prisma.pointLedger.findMany({
      where: {
        profileId,
        createdAt: { gte: cutoff },
      },
    });

    if (!ledgers || ledgers.length === 0) {
      return {
        pointsRolling12M: 0,
        activityBreadth: 0,
        monthlyConsistency: 0,
      };
    }

    // 1. Net rolling points (accounting for negative reversals)
    const netPoints = ledgers.reduce(
      (acc, entry) => acc + (entry.points || 0),
      0,
    );
    const pointsRolling12M = Math.max(0, netPoints);

    // 2. Activity breadth: distinct activity types with net positive points
    const pointsByType = new Map<string, number>();
    for (const l of ledgers) {
      const type = l.activityType || "OTHER";
      pointsByType.set(type, (pointsByType.get(type) || 0) + (l.points || 0));
    }
    let activityBreadth = 0;
    for (const [, pts] of pointsByType.entries()) {
      if (pts > 0) activityBreadth++;
    }

    // 3. Monthly consistency: count of distinct months with net positive activity
    const pointsByMonth = new Map<string, number>();
    for (const l of ledgers) {
      const mKey = l.monthKey || l.createdAt.toISOString().slice(0, 7);
      pointsByMonth.set(mKey, (pointsByMonth.get(mKey) || 0) + (l.points || 0));
    }
    let monthlyConsistency = 0;
    for (const [, pts] of pointsByMonth.entries()) {
      if (pts > 0) monthlyConsistency++;
    }

    return {
      pointsRolling12M,
      activityBreadth,
      monthlyConsistency,
    };
  }

  /**
   * Recomputes star ratings across all profiles (or a specified subset) and stores snapshots.
   */
  async recomputeAllRatings(
    adminId?: string,
    options?: RecomputeRatingsDto,
  ): Promise<{
    success: boolean;
    batchId: string;
    period: string;
    processedCount: number;
    snapshotsCreated: number;
  }> {
    const period = options?.period || new Date().toISOString().slice(0, 7);
    const batchId = randomUUID();
    const rules = await this.getBandingRules();

    const whereClause: any = {};
    if (options?.profileIds && options.profileIds.length > 0) {
      whereClause.id = { in: options.profileIds };
    } else {
      whereClause.status = "ACTIVE";
    }

    const profiles = await this.prisma.profile.findMany({
      where: whereClause,
      include: { district: true },
    });

    if (profiles.length === 0) {
      return {
        success: true,
        batchId,
        period,
        processedCount: 0,
        snapshotsCreated: 0,
      };
    }

    // Compute metrics for all profiles in the batch
    const metricsMap = new Map<
      string,
      {
        pointsRolling12M: number;
        activityBreadth: number;
        monthlyConsistency: number;
      }
    >();

    for (const p of profiles) {
      const m = await this.calculateProfileMetrics(p.id);
      metricsMap.set(p.id, m);
    }

    // Compute percentile ranks based on rolling points
    const sortedProfiles = [...profiles].sort((a, b) => {
      const ptsA = metricsMap.get(a.id)?.pointsRolling12M || 0;
      const ptsB = metricsMap.get(b.id)?.pointsRolling12M || 0;
      return ptsA - ptsB;
    });

    const percentiles = new Map<string, number>();
    const n = sortedProfiles.length;
    for (let i = 0; i < n; i++) {
      const p = sortedProfiles[i];
      const pts = metricsMap.get(p.id)?.pointsRolling12M || 0;
      if (pts === 0) {
        percentiles.set(p.id, 0);
      } else if (n === 1) {
        percentiles.set(p.id, 100);
      } else {
        const pct = Math.round((i / (n - 1)) * 100);
        percentiles.set(p.id, pct);
      }
    }

    // Derive star rating for each profile
    const results: Array<{
      profileId: string;
      stars: number;
      pointsRolling12M: number;
      activityBreadth: number;
      monthlyConsistency: number;
      percentile: number;
    }> = [];

    for (const p of profiles) {
      const m = metricsMap.get(p.id)!;
      const pct = percentiles.get(p.id) || 0;
      let stars = 0;

      if (m.pointsRolling12M > 0) {
        const t5 = rules.starThresholds.star5;
        const t4 = rules.starThresholds.star4;
        const t3 = rules.starThresholds.star3;
        const t2 = rules.starThresholds.star2;
        const t1 = rules.starThresholds.star1;

        if (
          (pct >= (t5.minPercentile ?? 85) ||
            m.pointsRolling12M >= (t5.minPoints ?? 150)) &&
          m.activityBreadth >= (t5.minBreadth ?? 3) &&
          m.monthlyConsistency >= (t5.minMonths ?? 6)
        ) {
          stars = 5;
        } else if (
          (pct >= (t4.minPercentile ?? 65) ||
            m.pointsRolling12M >= (t4.minPoints ?? 100)) &&
          m.activityBreadth >= (t4.minBreadth ?? 2) &&
          m.monthlyConsistency >= (t4.minMonths ?? 4)
        ) {
          stars = 4;
        } else if (
          (pct >= (t3.minPercentile ?? 40) ||
            m.pointsRolling12M >= (t3.minPoints ?? 50)) &&
          m.activityBreadth >= (t3.minBreadth ?? 1) &&
          m.monthlyConsistency >= (t3.minMonths ?? 2)
        ) {
          stars = 3;
        } else if (
          pct >= (t2.minPercentile ?? 15) ||
          m.pointsRolling12M >= (t2.minPoints ?? 20)
        ) {
          stars = 2;
        } else if (m.pointsRolling12M >= (t1.minPoints ?? 1)) {
          stars = 1;
        }
      }

      results.push({
        profileId: p.id,
        stars,
        pointsRolling12M: m.pointsRolling12M,
        activityBreadth: m.activityBreadth,
        monthlyConsistency: m.monthlyConsistency,
        percentile: pct,
      });
    }

    // Persist snapshots and update Profile.stars in a transaction
    await this.prisma.$transaction(async (tx: any) => {
      for (const res of results) {
        await tx.profile.update({
          where: { id: res.profileId },
          data: { stars: res.stars },
        });

        await tx.ratingSnapshot.create({
          data: {
            profileId: res.profileId,
            stars: res.stars,
            pointsRolling12M: res.pointsRolling12M,
            activityBreadth: res.activityBreadth,
            monthlyConsistency: res.monthlyConsistency,
            percentile: res.percentile,
            period,
            batchId,
            metadata: {
              recomputedAt: new Date().toISOString(),
              adminId: adminId || "SYSTEM",
            },
          },
        });
      }
    });

    if (adminId) {
      await this.audit.logAction(adminId, "STAR_RATINGS_RECOMPUTED", {
        batchId,
        period,
        processedCount: results.length,
      });
    }

    this.logger.log(
      `Recomputed star ratings for ${results.length} profiles (batch ${batchId}, period ${period}).`,
    );

    return {
      success: true,
      batchId,
      period,
      processedCount: results.length,
      snapshotsCreated: results.length,
    };
  }

  /**
   * Admin filter for candidate shortlisting (e.g. district = Cumilla, stars >= 4, category = USER).
   * Strict access control: Requires rating.view permission at controller level.
   */
  async getShortlist(query: ShortlistFilterDto): Promise<{
    data: ShortlistCandidate[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
    const skip = (page - 1) * limit;

    const where: any = {
      status: query.status || "ACTIVE",
    };

    if (query.category) {
      where.category = query.category;
    }

    if (
      query.minStars !== undefined &&
      query.minStars !== null &&
      String(query.minStars) !== ""
    ) {
      const minStars = Number(query.minStars);
      if (Number.isFinite(minStars)) {
        where.stars = { ...(where.stars || {}), gte: minStars };
      }
    }
    if (
      query.maxStars !== undefined &&
      query.maxStars !== null &&
      String(query.maxStars) !== ""
    ) {
      const maxStars = Number(query.maxStars);
      if (Number.isFinite(maxStars)) {
        where.stars = { ...(where.stars || {}), lte: maxStars };
      }
    }

    if (query.district) {
      // Find matching district GeoUnit
      const d = query.district.trim();
      const geo = await this.prisma.geoUnit.findFirst({
        where: {
          OR: [
            { id: d },
            { name: { contains: d, mode: "insensitive" } },
            { nameBn: { contains: d } },
          ],
        },
      });

      if (geo) {
        where.districtId = geo.id;
      } else {
        where.district = {
          OR: [
            { name: { contains: d, mode: "insensitive" } },
            { nameBn: { contains: d } },
          ],
        };
      }
    }

    if (query.search) {
      const s = query.search.trim();
      where.OR = [
        { name: { contains: s, mode: "insensitive" } },
        { mobile: { contains: s } },
        { email: { contains: s, mode: "insensitive" } },
      ];
    }

    const [profiles, total] = await Promise.all([
      this.prisma.profile.findMany({
        where,
        include: {
          district: true,
        },
        skip,
        take: limit,
        orderBy: [{ stars: "desc" }, { total_points: "desc" }],
      }),
      this.prisma.profile.count({ where }),
    ]);

    // Attach latest snapshot metrics
    const candidates: ShortlistCandidate[] = [];
    for (const p of profiles) {
      const latestSnapshot = await this.prisma.ratingSnapshot.findMany({
        where: { profileId: p.id },
        orderBy: { computedAt: "desc" },
        take: 1,
      });

      const snap = latestSnapshot[0];

      candidates.push({
        id: p.id,
        name: p.name,
        mobile: p.mobile,
        email: p.email,
        category: p.category,
        status: p.status,
        districtId: p.districtId,
        districtName: p.district?.nameBn || p.district?.name || null,
        stars: p.stars,
        total_points: p.total_points,
        rolling12MPoints: snap?.pointsRolling12M ?? p.total_points,
        activityBreadth: snap?.activityBreadth ?? 0,
        monthlyConsistency: snap?.monthlyConsistency ?? 0,
        percentile: snap?.percentile ?? 0,
        lastCalculatedAt: snap?.computedAt ?? null,
      });
    }

    return {
      data: candidates,
      total,
      page,
      limit,
    };
  }

  /**
   * Fetches the historical snapshots for a specific profile.
   */
  async getSnapshotHistory(profileId: string) {
    return this.prisma.ratingSnapshot.findMany({
      where: { profileId },
      orderBy: { computedAt: "desc" },
    });
  }
}
