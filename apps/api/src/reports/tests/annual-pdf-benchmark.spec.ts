import { describe, it, expect, vi } from "vitest";
import { ReportsDataService } from "../reports-data.service";
import { ReportsPdfService } from "../reports-pdf.service";

describe("Annual PDF Benchmark & Bangla Rendering SLA", () => {
  it("should generate annual PDF for 12 months of simulated data under 60 seconds", async () => {
    // 1. Setup simulated 12-month annual database dataset
    const simulatedTopPerformers: any[] = [];
    for (let i = 1; i <= 10; i++) {
      simulatedTopPerformers.push({
        profileId: `prof-annual-${i}`,
        _sum: { points: 2500 - i * 150 },
        _count: { id: 60 + i },
      });
    }

    const mockPrisma: any = {
      profile: {
        count: vi.fn().mockImplementation((args?: any) => {
          if (args?.where?.last_activity_at) return Promise.resolve(8200);
          if (args?.where?.category) return Promise.resolve(4500);
          if (args?.where?.red_flag) return Promise.resolve(310);
          return Promise.resolve(10_000);
        }),
        findMany: vi.fn().mockImplementation((args: any) => {
          return args.where.id.in.map((id: string, idx: number) => ({
            id,
            name: `মাওলানা মোহাম্মদুল্লাহ #${idx + 1}`,
            category: idx % 2 === 0 ? "IMAM" : "KHATIB",
            district: { name: "Cumilla", nameBn: "কুমিল্লা" },
            division: { name: "Chittagong", nameBn: "চট্টগ্রাম" },
          }));
        }),
      },
      activitySubmission: {
        count: vi.fn().mockResolvedValue(54_200),
        groupBy: vi.fn().mockResolvedValue([
          {
            activityCode: "KHUTBA",
            _count: { id: 24_000 },
            _sum: { pointsAwarded: 120_000 },
          },
          {
            activityCode: "CLEANUP_CAMPAIGN",
            _count: { id: 12_500 },
            _sum: { pointsAwarded: 250_000 },
          },
          {
            activityCode: "TREE_PLANTING",
            _count: { id: 9_200 },
            _sum: { pointsAwarded: 184_000 },
          },
          {
            activityCode: "ONLINE_CLASS",
            _count: { id: 6_800 },
            _sum: { pointsAwarded: 136_000 },
          },
          {
            activityCode: "HALAQA",
            _count: { id: 1_700 },
            _sum: { pointsAwarded: 25_500 },
          },
        ]),
      },
      pointLedger: {
        groupBy: vi.fn().mockResolvedValue(simulatedTopPerformers),
      },
      geoUnit: {
        findMany: vi.fn().mockResolvedValue([
          {
            name: "Dhaka",
            nameBn: "ঢাকা",
            parent: { name: "Dhaka", nameBn: "ঢাকা" },
            districtProfiles: [
              {
                id: "p1",
                total_points: 12000,
                last_activity_at: new Date(),
                activitySubmissions: [{ id: "s1", pointsAwarded: 20 }],
              },
            ],
          },
          {
            name: "Cumilla",
            nameBn: "কুমিল্লা",
            parent: { name: "Chittagong", nameBn: "চট্টগ্রাম" },
            districtProfiles: [
              {
                id: "p2",
                total_points: 9500,
                last_activity_at: new Date(),
                activitySubmissions: [{ id: "s2", pointsAwarded: 20 }],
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
            { resultCode: "unwell" },
          ]),
      },
    };

    const dataService = new ReportsDataService(mockPrisma);
    const pdfService = new ReportsPdfService();

    // 2. Aggregate complete annual dataset
    const annualData = await dataService.getReportData("ANNUAL", "2026");
    expect(annualData.metadata.type).toBe("ANNUAL");
    expect(annualData.metadata.periodLabelBn).toContain("২০২৬");

    // 3. Measure PDF generation latency (SLA: < 60s)
    const startTime = performance.now();
    const pdfBuffer = await pdfService.generateReportPdf(annualData);
    const endTime = performance.now();

    const durationSeconds = (endTime - startTime) / 1000;
    console.log(
      `Annual PDF Generated in: ${durationSeconds.toFixed(2)}s (${pdfBuffer.length} bytes)`,
    );

    // SLA Assertions
    expect(durationSeconds).toBeLessThan(60); // Must be under 60 seconds
    expect(pdfBuffer).toBeDefined();
    expect(pdfBuffer.length).toBeGreaterThan(10_000); // Valid PDF document size

    // Assert PDF header magic bytes "%PDF-"
    const pdfHeader = pdfBuffer.subarray(0, 5).toString("ascii");
    expect(pdfHeader).toBe("%PDF-");

    // Assert HTML layout contains correct Bangla typography and structure
    const html = pdfService.buildReportHtml(annualData);
    expect(html).toContain("বার্ষিক কার্যক্রম ও অগ্রগতি প্রতিবেদন");
    expect(html).toContain("আস্-সুন্নাহ ফাউন্ডেশন");
    expect(html).toContain("Noto Sans Bengali");
    expect(html).toContain("কুমিল্লা");
  }, 70_000); // 70s timeout for test runner
});
