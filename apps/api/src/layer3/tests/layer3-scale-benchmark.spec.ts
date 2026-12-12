import { describe, it, expect, vi } from "vitest";
import { Layer3DashboardService } from "../layer3-dashboard.service";
import { LeaderboardHorizon } from "../dto/layer3.dto";

describe("Layer3 Scale Benchmark - 10,000 Profiles SLA", () => {
  it("should maintain sub-500ms response time on leaderboards with 10,000 simulated profiles", async () => {
    // Generate 10,000 simulated profiles in-memory
    const simulatedProfiles: any[] = [];
    const divisions = [
      "Dhaka",
      "Chittagong",
      "Rajshahi",
      "Khulna",
      "Sylhet",
      "Barisal",
      "Rangpur",
      "Mymensingh",
    ];
    const districts = [
      "Dhaka",
      "Cumilla",
      "Chittagong",
      "Bogura",
      "Sylhet",
      "Feni",
      "Rangpur",
      "Khulna",
    ];

    for (let i = 1; i <= 10_000; i++) {
      simulatedProfiles.push({
        id: `prof-${i}`,
        name: `ইমাম সাহেব #${i}`,
        stars: (i % 5) + 1,
        category: i % 2 === 0 ? "IMAM" : "KHATIB",
        district: {
          name: districts[i % districts.length],
          nameBn: districts[i % districts.length],
        },
        division: {
          name: divisions[i % divisions.length],
          nameBn: divisions[i % divisions.length],
        },
      });
    }

    // Top 500 aggregations
    const simulatedAggregates: any[] = [];
    for (let i = 1; i <= 500; i++) {
      simulatedAggregates.push({
        profileId: `prof-${i}`,
        _sum: { points: 1000 - i * 2 },
        _count: { id: 25 },
      });
    }

    const mockPrisma: any = {
      pointLedger: {
        groupBy: vi.fn().mockImplementation(async () => {
          // Simulate realistic indexed SQL GroupBy execution time
          await new Promise((r) => setTimeout(r, 15));
          return simulatedAggregates;
        }),
      },
      profile: {
        findMany: vi.fn().mockImplementation(async (args: any) => {
          const ids = new Set(args.where.id.in);
          return simulatedProfiles.filter((p) => ids.has(p.id));
        }),
        count: vi.fn().mockResolvedValue(10_000),
      },
      activitySubmission: {
        count: vi.fn().mockResolvedValue(45_000),
      },
      geoUnit: {
        findMany: vi.fn().mockImplementation(async () =>
          districts.map((distName, idx) => ({
            name: distName,
            nameBn: distName,
            parent: {
              name: divisions[idx % divisions.length],
              nameBn: divisions[idx % divisions.length],
            },
            districtProfiles: simulatedProfiles
              .filter((_, pIdx) => pIdx % districts.length === idx)
              .map((p) => ({
                id: p.id,
                total_points: 100,
                last_activity_at: new Date(),
                activitySubmissions: [{ id: `sub-${p.id}`, pointsAwarded: 20 }],
              })),
          })),
        ),
      },
    };

    const mockPointsService: any = {
      getPeriodicKeys: vi.fn().mockReturnValue({
        monthKey: "2026-11",
        termesterKey: "2026-T3",
        yearKey: 2026,
      }),
    };

    const service = new Layer3DashboardService(mockPrisma, mockPointsService);

    // Measure Leaderboard latency
    const startLeaderboard = performance.now();
    const leaderboardResult = await service.getLeaderboard(
      {
        horizon: LeaderboardHorizon.MONTH,
        limit: 50,
        offset: 0,
      },
      { roles: ["admin"], permissions: ["rating.view"] },
    );
    const endLeaderboard = performance.now();
    const leaderboardDuration = endLeaderboard - startLeaderboard;

    expect(leaderboardResult.items.length).toBe(50);
    expect(leaderboardResult.items[0].rank).toBe(1);
    expect(leaderboardResult.items[0].periodPoints).toBeGreaterThan(
      leaderboardResult.items[49].periodPoints,
    );
    expect(leaderboardDuration).toBeLessThan(500); // Target: < 500ms

    // Measure Widgets latency
    const startWidgets = performance.now();
    const widgets = await service.getWidgets();
    const endWidgets = performance.now();
    const widgetsDuration = endWidgets - startWidgets;

    expect(widgets.activePercentage).toBeDefined();
    expect(widgets.activePercentage.kpi).toBe(60.0);
    expect(widgetsDuration).toBeLessThan(500); // Target: < 500ms

    // Measure District Activity latency
    const startDistricts = performance.now();
    const districtsData = await service.getDistrictActivity();
    const endDistricts = performance.now();
    const districtsDuration = endDistricts - startDistricts;

    expect(districtsData.length).toBeGreaterThan(0);
    expect(districtsDuration).toBeLessThan(500); // Target: < 500ms
  });
});
