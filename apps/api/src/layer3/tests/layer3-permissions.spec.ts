import { describe, it, expect, beforeEach, vi } from "vitest";
import { Layer3DashboardService } from "../layer3-dashboard.service";
import { LeaderboardHorizon } from "../dto/layer3.dto";

describe("Layer3DashboardService - Permissions & Secret Star Gating", () => {
  let service: Layer3DashboardService;
  let mockPrisma: any;
  let mockPointsService: any;

  beforeEach(() => {
    mockPrisma = {
      pointLedger: {
        groupBy: vi.fn().mockResolvedValue([
          { profileId: "prof-1", _sum: { points: 150 }, _count: { id: 5 } },
          { profileId: "prof-2", _sum: { points: 100 }, _count: { id: 3 } },
        ]),
      },
      profile: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "prof-1",
            name: "মাওলানা আব্দুর রহমান",
            stars: 5,
            category: "IMAM",
            district: { name: "Cumilla", nameBn: "কুমিল্লা" },
            division: { name: "Chittagong", nameBn: "চট্টগ্রাম" },
          },
          {
            id: "prof-2",
            name: "হাফেজ তানভীর আহমেদ",
            stars: 3,
            category: "IMAM",
            district: { name: "Dhaka", nameBn: "ঢাকা" },
            division: { name: "Dhaka", nameBn: "ঢাকা" },
          },
        ]),
        count: vi.fn().mockResolvedValue(100),
      },
      activitySubmission: {
        count: vi.fn().mockResolvedValue(40),
      },
      geoUnit: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    mockPointsService = {
      getPeriodicKeys: vi.fn().mockReturnValue({
        monthKey: "2026-11",
        termesterKey: "2026-T3",
        yearKey: 2026,
      }),
    };

    service = new Layer3DashboardService(mockPrisma, mockPointsService);
  });

  it("should INCLUDE stars in leaderboard when user has 'rating.view' permission", async () => {
    const adminUser = {
      id: "admin-1",
      roles: ["admin"],
      permissions: ["rating.view"],
    };

    const result = await service.getLeaderboard(
      { horizon: LeaderboardHorizon.MONTH, limit: 10, offset: 0 },
      adminUser,
    );

    expect(result.items.length).toBe(2);
    expect(result.items[0].stars).toBe(5);
    expect(result.items[1].stars).toBe(3);
  });

  it("should INCLUDE stars in leaderboard when user is 'ADMIN_SUPER'", async () => {
    const superAdmin = {
      id: "super-1",
      roles: ["ADMIN_SUPER"],
      permissions: [],
    };

    const result = await service.getLeaderboard(
      { horizon: LeaderboardHorizon.MONTH, limit: 10, offset: 0 },
      superAdmin,
    );

    expect(result.items.length).toBe(2);
    expect(result.items[0].stars).toBe(5);
    expect(result.items[1].stars).toBe(3);
  });

  it("should STRICTLY EXCLUDE stars from leaderboard when user lacks rating.view permission", async () => {
    const regularStaff = {
      id: "staff-1",
      roles: ["operator"],
      permissions: ["submissions.view", "trainee.view"],
    };

    const result = await service.getLeaderboard(
      { horizon: LeaderboardHorizon.MONTH, limit: 10, offset: 0 },
      regularStaff,
    );

    expect(result.items.length).toBe(2);
    // Explicitly verify the 'stars' key does NOT exist on the returned objects
    expect("stars" in result.items[0]).toBe(false);
    expect("stars" in result.items[1]).toBe(false);
    expect(result.items[0].stars).toBeUndefined();
    expect(result.items[1].stars).toBeUndefined();
  });

  it("should ignore minStars filter if user lacks rating.view permission", async () => {
    const regularStaff = {
      id: "staff-1",
      roles: ["operator"],
      permissions: [],
    };

    await service.getLeaderboard(
      {
        horizon: LeaderboardHorizon.MONTH,
        minStars: 4,
        limit: 10,
        offset: 0,
      },
      regularStaff,
    );

    // Profile query should NOT have stars: { gte: 4 } in where clause
    const findManyArg = mockPrisma.profile.findMany.mock.calls[0][0];
    expect(findManyArg.where.stars).toBeUndefined();
  });
});
