// Test: Cohort Analytics, District Comparison, Message Effectiveness & Board Report
// Purpose: Unit & integration test suite verifying batch retention decay, regional benchmarks, send-time optimization, and board reporting

import { describe, it, expect, vi, beforeEach } from "vitest";
import { CohortAnalyticsService } from "../cohort-analytics.service";
import { DistrictComparisonService } from "../district-comparison.service";
import { MessageEffectivenessService } from "../message-effectiveness.service";
import { BoardReportService } from "../board-report.service";

describe("Cohort Analytics & Board Reporting Test Suite", () => {
  let fakePrisma: any;
  let cohortService: CohortAnalyticsService;
  let districtService: DistrictComparisonService;
  let messageService: MessageEffectivenessService;
  let boardReportService: BoardReportService;

  beforeEach(() => {
    fakePrisma = {
      profile: {
        findMany: vi.fn(),
        count: vi.fn(),
      },
      geoUnit: {
        findMany: vi.fn(),
      },
      automationExecutionLog: {
        findMany: vi.fn(),
      },
      pointLedger: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { points: 45000 } }),
      },
    };

    cohortService = new CohortAnalyticsService(fakePrisma as any);
    districtService = new DistrictComparisonService(fakePrisma as any);
    messageService = new MessageEffectivenessService(fakePrisma as any);
    boardReportService = new BoardReportService(
      fakePrisma as any,
      cohortService,
      districtService,
      messageService,
    );
  });

  describe("1. Cohort Retention Analytics", () => {
    it("should compute retention decay curves and active/at-risk states across intake batches", async () => {
      const now = new Date();
      const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
      const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);
      const eightyDaysAgo = new Date(now.getTime() - 80 * 24 * 60 * 60 * 1000);

      fakePrisma.profile.findMany.mockResolvedValue([
        {
          id: "p1",
          name: "ইমাম আব্দুল্লাহ",
          createdAt: new Date("2026-01-10T10:00:00Z"), // 2026-Q1
          last_activity_at: tenDaysAgo, // Active
          total_points: 300,
          pointLedger: [
            { createdAt: new Date("2026-02-15T10:00:00Z"), points: 100 }, // M1
            { createdAt: new Date("2026-04-10T10:00:00Z"), points: 200 }, // M3
          ],
        },
        {
          id: "p2",
          name: "ইমাম হোসাইন",
          createdAt: new Date("2026-01-15T10:00:00Z"), // 2026-Q1
          last_activity_at: fortyDaysAgo, // At-Risk
          total_points: 150,
          pointLedger: [
            { createdAt: new Date("2026-02-05T10:00:00Z"), points: 150 }, // M1
          ],
        },
        {
          id: "p3",
          name: "ইমাম কাসেম",
          createdAt: new Date("2026-01-20T10:00:00Z"), // 2026-Q1
          last_activity_at: eightyDaysAgo, // Lapsed
          total_points: 50,
          pointLedger: [],
        },
      ]);

      const result = await cohortService.getCohortAnalytics();

      expect(result.totalCohorts).toBe(1);
      expect(result.totalTraineesTracked).toBe(3);

      const cohort = result.cohorts[0];
      expect(cohort.cohortKey).toBe("2026-Q1");
      expect(cohort.totalEnrolled).toBe(3);
      expect(cohort.currentActive).toBe(1);
      expect(cohort.currentAtRisk).toBe(1);
      expect(cohort.currentLapsed).toBe(1);
      expect(cohort.activeRatePercentage).toBe(33.3);
      expect(cohort.retentionMonth1Percentage).toBeGreaterThanOrEqual(66.7);
      expect(cohort.totalPointsEarned).toBe(500);
      expect(cohort.averagePointsPerTrainee).toBe(166.7);
    });
  });

  describe("2. District Comparison & Regional Benchmarking", () => {
    it("should aggregate district performance, compute ranks, and categorize tiers", async () => {
      const activeDate = new Date();
      const oldDate = new Date("2025-01-01T00:00:00Z");

      fakePrisma.geoUnit.findMany.mockResolvedValue([
        {
          id: "dist-dhaka",
          name: "Dhaka",
          nameBn: "ঢাকা",
          parent: { id: "div-dhaka", name: "Dhaka", nameBn: "ঢাকা" },
          districtProfiles: [
            {
              id: "dp1",
              total_points: 3000,
              last_activity_at: activeDate,
              activitySubmissions: [{ id: "s1" }, { id: "s2" }],
            },
            {
              id: "dp2",
              total_points: 2500,
              last_activity_at: activeDate,
              activitySubmissions: [{ id: "s3" }],
            },
          ],
        },
        {
          id: "dist-cox",
          name: "Cox's Bazar",
          nameBn: "কক্সবাজার",
          parent: { id: "div-ctg", name: "Chittagong", nameBn: "চট্টগ্রাম" },
          districtProfiles: [
            {
              id: "dp3",
              total_points: 400,
              last_activity_at: oldDate,
              activitySubmissions: [],
            },
          ],
        },
      ]);

      const report = await districtService.getDistrictComparison();

      expect(report.totalDistrictsReported).toBe(2);
      expect(report.topPerformingDistricts[0].districtName).toBe("ঢাকা");
      expect(report.topPerformingDistricts[0].rank).toBe(1);
      expect(report.topPerformingDistricts[0].totalPoints).toBe(5500);
      expect(report.topPerformingDistricts[0].activeTrainees).toBe(2);
      expect(report.topPerformingDistricts[0].performanceTier).toBe("TOP_TIER");

      expect(report.priorityDistricts[0].districtName).toBe("কক্সবাজার");
      expect(report.priorityDistricts[0].performanceTier).toBe(
        "PRIORITY_ATTENTION",
      );

      expect(report.divisionSummaries).toHaveLength(2);
      expect(report.divisionSummaries[0].divisionName).toBe("ঢাকা");
    });
  });

  describe("3. Message Effectiveness & Send Timing Optimization", () => {
    it("should convert send timestamps to Asia/Dhaka time and calculate hourly and daily metrics", async () => {
      // 06:00 UTC = 12:00 PM Dhaka time (+6)
      const dateNoonDhaka = new Date("2026-11-20T06:00:00Z");
      // 00:00 UTC = 06:00 AM Dhaka time (+6)
      const dateMorningDhaka = new Date("2026-11-20T00:00:00Z");

      fakePrisma.automationExecutionLog.findMany.mockResolvedValue([
        {
          id: "log-1",
          channel: "SMS",
          status: "DELIVERED",
          sentAt: dateMorningDhaka,
          clickedAt: new Date(dateMorningDhaka.getTime() + 10 * 60 * 1000), // clicked!
          createdAt: dateMorningDhaka,
        },
        {
          id: "log-2",
          channel: "SMS",
          status: "DELIVERED",
          sentAt: dateMorningDhaka,
          clickedAt: new Date(dateMorningDhaka.getTime() + 5 * 60 * 1000), // clicked!
          createdAt: dateMorningDhaka,
        },
        {
          id: "log-3",
          channel: "WHATSAPP",
          status: "DELIVERED",
          sentAt: dateNoonDhaka,
          clickedAt: null, // delivered but not clicked
          createdAt: dateNoonDhaka,
        },
      ]);

      const report = await messageService.getMessageEffectiveness();

      expect(report.totalMessagesAnalyzed).toBe(3);
      expect(report.overallDeliveryRatePercentage).toBe(100);
      expect(report.overallClickRatePercentage).toBe(66.7);

      // Check morning hour 6 in Dhaka
      const hour6 = report.hourlyDistribution.find((h) => h.hour === 6);
      expect(hour6).toBeDefined();
      expect(hour6?.totalSent).toBe(2);
      expect(hour6?.clickRatePercentage).toBe(100);

      // Check recommendations
      expect(report.recommendedWindows).toHaveLength(3);
      expect(
        report.recommendedWindows[0].clickRatePercentage,
      ).toBeGreaterThanOrEqual(100);
    });
  });

  describe("4. Executive Board Report & CWE-1236 Formula Neutralization", () => {
    it("should compile board summary and export formula-injection-safe CSV with UTF-8 BOM", async () => {
      fakePrisma.profile.findMany.mockResolvedValue([
        {
          id: "p1",
          name: "@Dangerous Leader",
          createdAt: new Date("2026-01-10T10:00:00Z"),
          last_activity_at: new Date(),
          total_points: 1000,
          pointLedger: [],
        },
      ]);

      fakePrisma.geoUnit.findMany.mockResolvedValue([
        {
          id: "g1",
          name: "=cmd|' /C calc'!A0",
          nameBn: "=কমান্ড জেলা",
          parent: { id: "div1", name: "-Division", nameBn: "-বিভাগ" },
          districtProfiles: [
            {
              id: "p1",
              total_points: 1000,
              last_activity_at: new Date(),
              activitySubmissions: [],
            },
          ],
        },
      ]);

      fakePrisma.automationExecutionLog.findMany.mockResolvedValue([]);

      const csv = await boardReportService.exportBoardReportCsv();

      // Assert UTF-8 BOM header
      expect(csv.startsWith("\uFEFF")).toBe(true);

      // Assert CWE-1236 Neutralization: formulas starting with =, +, -, @ must be prepended with single quote
      expect(csv).toContain('"\'=কমান্ড জেলা"');
      expect(csv).toContain('"\'-বিভাগ"');
      expect(csv).toContain(
        "=== আস্-সুন্নাহ ফাউন্ডেশন পরিচালনা পর্ষদ প্রতিবেদন (EXECUTIVE SUMMARY) ===",
      );
      expect(csv).toContain(
        "=== কোহর্ট রিটেনশন বিশ্লেষণ (COHORT RETENTION BY BATCH) ===",
      );
      expect(csv).toContain(
        "=== জেলাভিত্তিক পারফরম্যান্স তুলনা (DISTRICT BENCHMARKING) ===",
      );
      expect(csv).toContain(
        "=== বার্তা কার্যকারিতা ও সেরা প্রেরণ সময় (MESSAGE TIMING EFFECTIVENESS) ===",
      );
    });

    it("should generate board report PDF buffer", async () => {
      fakePrisma.profile.findMany.mockResolvedValue([]);
      fakePrisma.geoUnit.findMany.mockResolvedValue([]);
      fakePrisma.automationExecutionLog.findMany.mockResolvedValue([]);

      const pdf = await boardReportService.generateBoardReportPdf();

      expect(pdf).toBeInstanceOf(Buffer);
      expect(pdf.length).toBeGreaterThan(0);
    });
  });
});
