// Module: Cohort Analytics Service
// Purpose: Multi-batch cohort retention analysis, tracking engagement decay curves over 1, 3, 6, and 12 months
// Key Features: Quarter & event cohort bucketing, active/at-risk/lapsed categorization, PointsLedger aggregation, and Bangla numeral formatting

import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface CohortItem {
  cohortKey: string;
  cohortName: string;
  inductionPeriod: string;
  totalEnrolled: number;
  retentionMonth1Percentage: number;
  retentionMonth3Percentage: number;
  retentionMonth6Percentage: number;
  retentionMonth12Percentage: number;
  currentActive: number;
  currentAtRisk: number;
  currentLapsed: number;
  activeRatePercentage: number;
  totalPointsEarned: number;
  averagePointsPerTrainee: number;
}

export interface CohortAnalyticsSummary {
  totalCohorts: number;
  totalTraineesTracked: number;
  overallRetentionPercentage: number;
  averageTraineePoints: number;
  cohorts: CohortItem[];
}

@Injectable()
export class CohortAnalyticsService {
  private readonly logger = new Logger(CohortAnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper to format quarter string: YYYY-QN
   */
  private getQuarterKey(date: Date): string {
    const year = date.getFullYear();
    const quarter = Math.floor(date.getMonth() / 3) + 1;
    return `${year}-Q${quarter}`;
  }

  /**
   * Helper to format natural Bangla batch label
   */
  private formatBanglaBatchName(
    quarterKey: string,
    batchIndex: number,
  ): string {
    const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    const toBn = (n: number | string) =>
      String(n).replace(/\d/g, (d) => bnDigits[Number(d)]);

    const [year, q] = quarterKey.split("-");
    return `ব্যাচ ${toBn(batchIndex)} (${toBn(year)} - ত্রৈমাসিক ${toBn(q.replace("Q", ""))})`;
  }

  /**
   * Analyzes all trainee cohorts and calculates retention decay curves
   */
  async getCohortAnalytics(): Promise<CohortAnalyticsSummary> {
    const profiles = await this.prisma.profile.findMany({
      select: {
        id: true,
        name: true,
        createdAt: true,
        last_activity_at: true,
        total_points: true,
        pointLedger: {
          select: {
            createdAt: true,
            points: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const now = new Date();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;

    // Group profiles by Quarter Cohort
    const cohortMap = new Map<string, typeof profiles>();
    for (const profile of profiles) {
      const qKey = this.getQuarterKey(new Date(profile.createdAt));
      if (!cohortMap.has(qKey)) {
        cohortMap.set(qKey, []);
      }
      cohortMap.get(qKey)!.push(profile);
    }

    const cohortKeys = Array.from(cohortMap.keys()).sort();
    const cohorts: CohortItem[] = [];

    let overallEnrolled = 0;
    let overallActive = 0;
    let overallPoints = 0;

    cohortKeys.forEach((key, idx) => {
      const cohortProfiles = cohortMap.get(key) || [];
      const totalEnrolled = cohortProfiles.length;
      if (totalEnrolled === 0) return;

      overallEnrolled += totalEnrolled;

      let countM1 = 0;
      let countM3 = 0;
      let countM6 = 0;
      let countM12 = 0;
      let currentActive = 0;
      let currentAtRisk = 0;
      let currentLapsed = 0;
      let cohortPoints = 0;

      for (const p of cohortProfiles) {
        const joinedAt = new Date(p.createdAt).getTime();
        const lastAct = p.last_activity_at
          ? new Date(p.last_activity_at).getTime()
          : joinedAt;
        const inactivityMs = now.getTime() - lastAct;

        // Active state classification
        if (inactivityMs <= thirtyDaysMs) {
          currentActive++;
        } else if (inactivityMs <= sixtyDaysMs) {
          currentAtRisk++;
        } else {
          currentLapsed++;
        }

        // Points
        cohortPoints += p.total_points || 0;

        // Retention milestones (activity or ledger points within month windows)
        const activityTimes = [
          lastAct,
          ...(p.pointLedger?.map((l) => new Date(l.createdAt).getTime()) || []),
        ];

        const hasM1 = activityTimes.some(
          (t) => t >= joinedAt + 20 * 24 * 60 * 60 * 1000,
        );
        const hasM3 = activityTimes.some(
          (t) => t >= joinedAt + 75 * 24 * 60 * 60 * 1000,
        );
        const hasM6 = activityTimes.some(
          (t) => t >= joinedAt + 160 * 24 * 60 * 60 * 1000,
        );
        const hasM12 = activityTimes.some(
          (t) => t >= joinedAt + 330 * 24 * 60 * 60 * 1000,
        );

        if (hasM1 || lastAct >= joinedAt + 20 * 24 * 60 * 60 * 1000) countM1++;
        if (hasM3 || lastAct >= joinedAt + 75 * 24 * 60 * 60 * 1000) countM3++;
        if (hasM6 || lastAct >= joinedAt + 160 * 24 * 60 * 60 * 1000) countM6++;
        if (hasM12 || lastAct >= joinedAt + 330 * 24 * 60 * 60 * 1000)
          countM12++;
      }

      overallActive += currentActive;
      overallPoints += cohortPoints;

      const calcPct = (count: number) =>
        Math.round((count / totalEnrolled) * 1000) / 10;

      cohorts.push({
        cohortKey: key,
        cohortName: this.formatBanglaBatchName(key, idx + 1),
        inductionPeriod: key,
        totalEnrolled,
        retentionMonth1Percentage: calcPct(countM1),
        retentionMonth3Percentage: calcPct(countM3),
        retentionMonth6Percentage: calcPct(countM6),
        retentionMonth12Percentage: calcPct(countM12),
        currentActive,
        currentAtRisk,
        currentLapsed,
        activeRatePercentage: calcPct(currentActive),
        totalPointsEarned: cohortPoints,
        averagePointsPerTrainee:
          Math.round((cohortPoints / totalEnrolled) * 10) / 10,
      });
    });

    const overallRetention =
      overallEnrolled > 0
        ? Math.round((overallActive / overallEnrolled) * 1000) / 10
        : 0;

    return {
      totalCohorts: cohorts.length,
      totalTraineesTracked: overallEnrolled,
      overallRetentionPercentage: overallRetention,
      averageTraineePoints:
        overallEnrolled > 0
          ? Math.round((overallPoints / overallEnrolled) * 10) / 10
          : 0,
      cohorts,
    };
  }
}
