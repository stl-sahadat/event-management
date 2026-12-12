// Module: District Comparison Service
// Purpose: Cross-district performance benchmarks, ranking all 64 districts on participation, points, and activity completion
// Key Features: Division-level rollups, top/bottom tier segmentation, engagement indices, and Bangla localization

import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface DistrictMetricItem {
  rank: number;
  districtId: string;
  districtName: string;
  divisionName: string;
  totalTrainees: number;
  activeTrainees: number;
  participationRatePercentage: number;
  totalPoints: number;
  averagePointsPerActiveTrainee: number;
  khutbaCount: number;
  performanceTier: "TOP_TIER" | "SATISFACTORY" | "PRIORITY_ATTENTION";
}

export interface DivisionSummaryItem {
  divisionName: string;
  districtCount: number;
  totalTrainees: number;
  activeTrainees: number;
  participationRatePercentage: number;
  totalPoints: number;
}

export interface DistrictComparisonReport {
  totalDistrictsReported: number;
  averageDistrictParticipationRate: number;
  topPerformingDistricts: DistrictMetricItem[];
  priorityDistricts: DistrictMetricItem[];
  allDistricts: DistrictMetricItem[];
  divisionSummaries: DivisionSummaryItem[];
}

@Injectable()
export class DistrictComparisonService {
  private readonly logger = new Logger(DistrictComparisonService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Generates comprehensive comparative analysis across all districts and divisions
   */
  async getDistrictComparison(): Promise<DistrictComparisonReport> {
    const districts = await this.prisma.geoUnit.findMany({
      where: { type: "district" },
      select: {
        id: true,
        name: true,
        nameBn: true,
        parent: {
          select: {
            id: true,
            name: true,
            nameBn: true,
          },
        },
        districtProfiles: {
          select: {
            id: true,
            total_points: true,
            last_activity_at: true,
            activitySubmissions: {
              where: { activityCode: "KHUTBA" },
              select: { id: true },
            },
          },
        },
      },
    });

    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    const districtItems: DistrictMetricItem[] = [];
    const divisionMap = new Map<
      string,
      {
        districtCount: number;
        totalTrainees: number;
        activeTrainees: number;
        totalPoints: number;
      }
    >();

    for (const d of districts) {
      const profiles = d.districtProfiles || [];
      const totalTrainees = profiles.length;
      let activeTrainees = 0;
      let totalPoints = 0;
      let khutbaCount = 0;

      for (const p of profiles) {
        totalPoints += p.total_points || 0;
        if (
          p.last_activity_at &&
          new Date(p.last_activity_at) >= sixtyDaysAgo
        ) {
          activeTrainees++;
        }
        khutbaCount += p.activitySubmissions?.length || 0;
      }

      const participationRate =
        totalTrainees > 0
          ? Math.round((activeTrainees / totalTrainees) * 1000) / 10
          : 0;

      const avgPoints =
        activeTrainees > 0
          ? Math.round(totalPoints / activeTrainees)
          : totalTrainees > 0
            ? Math.round(totalPoints / totalTrainees)
            : 0;

      let performanceTier: "TOP_TIER" | "SATISFACTORY" | "PRIORITY_ATTENTION" =
        "SATISFACTORY";
      if (participationRate >= 70 || totalPoints >= 5000) {
        performanceTier = "TOP_TIER";
      } else if (participationRate < 40 && totalTrainees > 0) {
        performanceTier = "PRIORITY_ATTENTION";
      }

      const divisionName = d.parent?.nameBn || d.parent?.name || "জাতীয়";

      districtItems.push({
        rank: 0, // Assigned below after sorting
        districtId: d.id,
        districtName: d.nameBn || d.name,
        divisionName,
        totalTrainees,
        activeTrainees,
        participationRatePercentage: participationRate,
        totalPoints,
        averagePointsPerActiveTrainee: avgPoints,
        khutbaCount,
        performanceTier,
      });

      // Roll up to division
      if (!divisionMap.has(divisionName)) {
        divisionMap.set(divisionName, {
          districtCount: 0,
          totalTrainees: 0,
          activeTrainees: 0,
          totalPoints: 0,
        });
      }
      const div = divisionMap.get(divisionName)!;
      div.districtCount++;
      div.totalTrainees += totalTrainees;
      div.activeTrainees += activeTrainees;
      div.totalPoints += totalPoints;
    }

    // Sort by total points (descending), then active trainees
    districtItems.sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) {
        return b.totalPoints - a.totalPoints;
      }
      return b.activeTrainees - a.activeTrainees;
    });

    // Assign sequential ranks
    districtItems.forEach((item, index) => {
      item.rank = index + 1;
    });

    // Division summaries
    const divisionSummaries: DivisionSummaryItem[] = Array.from(
      divisionMap.entries(),
    ).map(([divName, stats]) => ({
      divisionName: divName,
      districtCount: stats.districtCount,
      totalTrainees: stats.totalTrainees,
      activeTrainees: stats.activeTrainees,
      participationRatePercentage:
        stats.totalTrainees > 0
          ? Math.round((stats.activeTrainees / stats.totalTrainees) * 1000) / 10
          : 0,
      totalPoints: stats.totalPoints,
    }));

    divisionSummaries.sort((a, b) => b.totalPoints - a.totalPoints);

    const topPerformingDistricts = districtItems.slice(0, 5);
    const priorityDistricts = districtItems
      .filter((d) => d.totalTrainees > 0)
      .slice(-5)
      .reverse();

    const totalActiveAll = districtItems.reduce(
      (acc, d) => acc + d.activeTrainees,
      0,
    );
    const totalTraineesAll = districtItems.reduce(
      (acc, d) => acc + d.totalTrainees,
      0,
    );
    const avgParticipation =
      totalTraineesAll > 0
        ? Math.round((totalActiveAll / totalTraineesAll) * 1000) / 10
        : 0;

    return {
      totalDistrictsReported: districtItems.length,
      averageDistrictParticipationRate: avgParticipation,
      topPerformingDistricts,
      priorityDistricts,
      allDistricts: districtItems,
      divisionSummaries,
    };
  }
}
