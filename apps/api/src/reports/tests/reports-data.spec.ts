import { describe, it, expect, beforeEach, vi } from "vitest";
import { ReportsDataService } from "../reports-data.service";
import { ReportsCsvService } from "../reports-csv.service";

describe("Reports Data & CSV Service", () => {
  let dataService: ReportsDataService;
  let csvService: ReportsCsvService;
  let mockPrisma: any;
  let mockAudit: any;

  beforeEach(() => {
    mockPrisma = {
      profile: {
        count: vi.fn().mockImplementation((args?: any) => {
          if (args?.where?.last_activity_at) return Promise.resolve(750);
          if (args?.where?.category) return Promise.resolve(500);
          if (args?.where?.red_flag) return Promise.resolve(45);
          return Promise.resolve(1000);
        }),
        findMany: vi.fn().mockResolvedValue([
          {
            id: "prof-1",
            name: "মাওলানা আব্দুর রহমান",
            category: "IMAM",
            district: { name: "Cumilla", nameBn: "কুমিল্লা" },
            division: { name: "Chittagong", nameBn: "চট্টগ্রাম" },
          },
        ]),
      },
      activitySubmission: {
        count: vi.fn().mockResolvedValue(280),
        groupBy: vi.fn().mockResolvedValue([
          {
            activityCode: "KHUTBA",
            _count: { id: 140 },
            _sum: { pointsAwarded: 700 },
          },
          {
            activityCode: "CLEANUP_CAMPAIGN",
            _count: { id: 80 },
            _sum: { pointsAwarded: 1600 },
          },
        ]),
      },
      pointLedger: {
        groupBy: vi
          .fn()
          .mockResolvedValue([
            { profileId: "prof-1", _sum: { points: 650 }, _count: { id: 24 } },
          ]),
      },
      geoUnit: {
        findMany: vi.fn().mockResolvedValue([
          {
            name: "Cumilla",
            nameBn: "কুমিল্লা",
            parent: { name: "Chittagong", nameBn: "চট্টগ্রাম" },
            districtProfiles: [
              {
                id: "prof-1",
                total_points: 650,
                last_activity_at: new Date(),
                activitySubmissions: [{ id: "sub-1", pointsAwarded: 20 }],
              },
            ],
          },
        ]),
      },
      callLog: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { resultCode: "reached-will resume" },
            { resultCode: "reached-will resume" },
            { resultCode: "relocated" },
          ]),
      },
    };

    mockAudit = {
      log: vi.fn(),
      logAction: vi.fn(),
    };

    dataService = new ReportsDataService(mockPrisma);
    csvService = new ReportsCsvService(mockAudit);
  });

  it("should parse monthly and annual periods and aggregate KPI metrics", async () => {
    const monthlyData = await dataService.getReportData("MONTHLY", "2026-11");

    expect(monthlyData.metadata.type).toBe("MONTHLY");
    expect(monthlyData.metadata.periodLabelBn).toContain("নভেম্বর");
    expect(monthlyData.metadata.periodLabelBn).toContain("২০২৬");
    expect(monthlyData.kpiSummary.activePercentage).toBe(75.0);
    expect(monthlyData.activityCounts.length).toBeGreaterThan(0);
    expect(monthlyData.topPerformers.length).toBeGreaterThan(0);
    expect(monthlyData.districtBreakdown.length).toBeGreaterThan(0);
    expect(monthlyData.redFlagOutcomes.outcomes["reached-will resume"]).toBe(2);
    expect(monthlyData.redFlagOutcomes.outcomes["relocated"]).toBe(1);
  });

  it("should generate CSV with UTF-8 BOM, Bangla labels, and audit logging", async () => {
    const data = await dataService.getReportData("MONTHLY", "2026-11");
    const user = {
      id: "admin-1",
      roles: ["admin"],
      permissions: ["reports.export"],
    };

    const csv = await csvService.generateCsv(data, user, "127.0.0.1");

    // Must start with UTF-8 BOM (\uFEFF)
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("আস্-সুন্নাহ ফাউন্ডেশন");
    expect(csv).toContain("সক্রিয়তার হার");
    expect(csv).toContain("মাওলানা আব্দুর রহমান");
    expect(csv).toContain("কুমিল্লা");

    // Audit log verification
    expect(mockAudit.logAction).toHaveBeenCalledWith(
      "admin-1",
      "REPORT_CSV_EXPORTED",
      expect.objectContaining({
        type: "MONTHLY",
        period: "2026-11",
      }),
    );
  });

  it("should neutralize formula injection characters in CSV cells", async () => {
    const data = await dataService.getReportData("MONTHLY", "2026-11");
    // Inject malicious formula values into profile name and organization
    data.metadata.organizationName = "=cmd|'/C calc'!A0";
    if (data.topPerformers && data.topPerformers.length > 0) {
      data.topPerformers[0].name = "+Chittagong";
    }
    const user = {
      id: "admin-1",
      roles: ["admin"],
      permissions: ["reports.export"],
    };

    const csv = await csvService.generateCsv(data, user, "127.0.0.1");
    expect(csv).toContain("\"'=cmd|'/C calc'!A0\"");
    if (data.topPerformers && data.topPerformers.length > 0) {
      expect(csv).toContain('"\'+Chittagong"');
    }
  });

  it("should reject CSV export when user lacks reports.export permission", async () => {
    const data = await dataService.getReportData("MONTHLY", "2026-11");
    const unauthorizedUser = {
      id: "guest-1",
      roles: ["viewer"],
      permissions: ["profile.view"],
    };

    await expect(
      csvService.generateCsv(data, unauthorizedUser),
    ).rejects.toThrow(/permission/);
  });
});
