import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  StarRatingService,
  DEFAULT_BANDING_RULES,
} from "../star-rating.service";
import { ActivityType, ProfileCategory, ProfileStatus } from "@prisma/client";

describe("StarRatingService - Secret Star Banding & Calculation Engine", () => {
  let service: StarRatingService;
  let mockPrisma: any;
  let mockAudit: any;

  // In-memory mock store
  let mockProfiles: any[] = [];
  let mockLedgers: any[] = [];
  let mockSnapshots: any[] = [];
  let mockBandingConfigs: any[] = [];

  beforeEach(() => {
    mockProfiles = [
      {
        id: "prof-cumilla-star5",
        name: "মাওলানা মাহমুদ (কুমিল্লা)",
        mobile: "+8801711111111",
        email: "cumilla1@assunnah.org",
        category: ProfileCategory.USER,
        status: ProfileStatus.ACTIVE,
        stars: 0,
        total_points: 380,
        districtId: "dist-cumilla",
        district: { id: "dist-cumilla", name: "Cumilla", nameBn: "কুমিল্লা" },
      },
      {
        id: "prof-dhaka-star4",
        name: "ইমাম হাসান (ঢাকা)",
        mobile: "+8801722222222",
        email: "dhaka1@assunnah.org",
        category: ProfileCategory.USER,
        status: ProfileStatus.ACTIVE,
        stars: 0,
        total_points: 180,
        districtId: "dist-dhaka",
        district: { id: "dist-dhaka", name: "Dhaka", nameBn: "ঢাকা" },
      },
      {
        id: "prof-cumilla-star2",
        name: "কারি ইকবাল (কুমিল্লা)",
        mobile: "+8801733333333",
        email: "cumilla2@assunnah.org",
        category: ProfileCategory.USER,
        status: ProfileStatus.ACTIVE,
        stars: 0,
        total_points: 35,
        districtId: "dist-cumilla",
        district: { id: "dist-cumilla", name: "Cumilla", nameBn: "কুমিল্লা" },
      },
      {
        id: "prof-inactive-0",
        name: "নিষ্ক্রিয় সদস্য",
        mobile: "+8801744444444",
        email: "inactive@assunnah.org",
        category: ProfileCategory.USER,
        status: ProfileStatus.ACTIVE,
        stars: 0,
        total_points: 0,
        districtId: "dist-chittagong",
        district: {
          id: "dist-chittagong",
          name: "Chittagong",
          nameBn: "চট্টগ্রাম",
        },
      },
    ];

    const now = new Date();
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
    const twoMonthsAgo = new Date(now.getTime() - 60 * 24 * 3600 * 1000);
    const threeMonthsAgo = new Date(now.getTime() - 90 * 24 * 3600 * 1000);
    const fourMonthsAgo = new Date(now.getTime() - 120 * 24 * 3600 * 1000);
    const fiveMonthsAgo = new Date(now.getTime() - 150 * 24 * 3600 * 1000);
    const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 3600 * 1000);
    const thirteenMonthsAgo = new Date(now.getTime() - 400 * 24 * 3600 * 1000); // Beyond 12-month window

    mockLedgers = [
      // prof-cumilla-star5: high points (380 in 12M, 50 expired), 4 activity types, 6 active months
      {
        id: "l-1",
        profileId: "prof-cumilla-star5",
        points: 100,
        activityType: ActivityType.KHUTBA,
        monthKey: "2026-11",
        createdAt: now,
      },
      {
        id: "l-2",
        profileId: "prof-cumilla-star5",
        points: 80,
        activityType: ActivityType.CLEANUP_CAMPAIGN,
        monthKey: "2026-10",
        createdAt: oneMonthAgo,
      },
      {
        id: "l-3",
        profileId: "prof-cumilla-star5",
        points: 80,
        activityType: ActivityType.TREE_PLANTING,
        monthKey: "2026-09",
        createdAt: twoMonthsAgo,
      },
      {
        id: "l-4",
        profileId: "prof-cumilla-star5",
        points: 60,
        activityType: ActivityType.ONLINE_CLASS,
        monthKey: "2026-08",
        createdAt: threeMonthsAgo,
      },
      {
        id: "l-5",
        profileId: "prof-cumilla-star5",
        points: 40,
        activityType: ActivityType.HALAQA,
        monthKey: "2026-07",
        createdAt: fourMonthsAgo,
      },
      {
        id: "l-6",
        profileId: "prof-cumilla-star5",
        points: 20,
        activityType: ActivityType.KHUTBA,
        monthKey: "2026-06",
        createdAt: fiveMonthsAgo,
      },
      // Expired entry (>365 days ago)
      {
        id: "l-old",
        profileId: "prof-cumilla-star5",
        points: 50,
        activityType: ActivityType.KHUTBA,
        monthKey: "2025-08",
        createdAt: thirteenMonthsAgo,
      },

      // prof-dhaka-star4: 180 points in 12M, 2 activity types, 4 active months
      {
        id: "l-7",
        profileId: "prof-dhaka-star4",
        points: 60,
        activityType: ActivityType.KHUTBA,
        monthKey: "2026-11",
        createdAt: now,
      },
      {
        id: "l-8",
        profileId: "prof-dhaka-star4",
        points: 40,
        activityType: ActivityType.ONLINE_CLASS,
        monthKey: "2026-10",
        createdAt: oneMonthAgo,
      },
      {
        id: "l-9",
        profileId: "prof-dhaka-star4",
        points: 40,
        activityType: ActivityType.KHUTBA,
        monthKey: "2026-09",
        createdAt: twoMonthsAgo,
      },
      {
        id: "l-10",
        profileId: "prof-dhaka-star4",
        points: 40,
        activityType: ActivityType.ONLINE_CLASS,
        monthKey: "2026-08",
        createdAt: threeMonthsAgo,
      },

      // prof-cumilla-star2: 35 points in 12M, 1 activity type, 1 month
      {
        id: "l-11",
        profileId: "prof-cumilla-star2",
        points: 35,
        activityType: ActivityType.KHUTBA,
        monthKey: "2026-11",
        createdAt: now,
      },
    ];

    mockSnapshots = [];
    mockBandingConfigs = [];

    mockPrisma = {
      profile: {
        findMany: vi.fn(({ where, include, skip, take }: any) => {
          let list = [...mockProfiles];
          if (where?.status) {
            list = list.filter((p) => p.status === where.status);
          }
          if (where?.category) {
            list = list.filter((p) => p.category === where.category);
          }
          if (where?.districtId) {
            list = list.filter((p) => p.districtId === where.districtId);
          }
          if (where?.stars !== undefined) {
            if (typeof where.stars === "number") {
              list = list.filter((p) => p.stars === where.stars);
            } else if (where.stars?.gte !== undefined) {
              list = list.filter((p) => p.stars >= where.stars.gte);
            }
          }
          if (where?.district) {
            const dName =
              where.district?.name?.contains ||
              where.district?.nameBn?.contains;
            if (dName) {
              list = list.filter(
                (p) =>
                  p.district?.name
                    .toLowerCase()
                    .includes(dName.toLowerCase()) ||
                  p.district?.nameBn.includes(dName),
              );
            }
          }
          if (skip !== undefined && take !== undefined) {
            return Promise.resolve(list.slice(skip, skip + take));
          }
          return Promise.resolve(list);
        }),
        count: vi.fn(({ where }: any) => {
          let list = [...mockProfiles];
          if (where?.stars?.gte !== undefined) {
            list = list.filter((p) => p.stars >= where.stars.gte);
          }
          return Promise.resolve(list.length);
        }),
        findUnique: vi.fn(({ where }: any) => {
          const profile = mockProfiles.find((p) => p.id === where.id);
          return Promise.resolve(profile || null);
        }),
        update: vi.fn(({ where, data }: any) => {
          const p = mockProfiles.find((x) => x.id === where.id);
          if (p) {
            Object.assign(p, data);
          }
          return Promise.resolve(p);
        }),
      },
      pointLedger: {
        findMany: vi.fn(({ where }: any) => {
          let list = [...mockLedgers];
          if (where?.profileId) {
            list = list.filter((l) => l.profileId === where.profileId);
          }
          if (where?.createdAt?.gte) {
            list = list.filter((l) => l.createdAt >= where.createdAt.gte);
          }
          return Promise.resolve(list);
        }),
      },
      ratingSnapshot: {
        create: vi.fn(({ data }: any) => {
          const snapshot = {
            id: `snap-${Date.now()}-${Math.random()}`,
            ...data,
            computedAt: new Date(),
          };
          mockSnapshots.push(snapshot);
          return Promise.resolve(snapshot);
        }),
        findMany: vi.fn(({ where, orderBy, take }: any) => {
          let list = [...mockSnapshots];
          if (where?.profileId) {
            list = list.filter((s) => s.profileId === where.profileId);
          }
          if (where?.period) {
            list = list.filter((s) => s.period === where.period);
          }
          if (take) {
            list = list.slice(0, take);
          }
          return Promise.resolve(list);
        }),
      },
      ratingBandingConfig: {
        findFirst: vi.fn(() => Promise.resolve(mockBandingConfigs[0] || null)),
        upsert: vi.fn(({ create, update }: any) => {
          let cfg = mockBandingConfigs[0];
          if (!cfg) {
            cfg = {
              id: "cfg-1",
              ...create,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            mockBandingConfigs.push(cfg);
          } else {
            Object.assign(cfg, update, { updatedAt: new Date() });
          }
          return Promise.resolve(cfg);
        }),
      },
      geoUnit: {
        findFirst: vi.fn(({ where }: any) => {
          if (
            where?.id === "Cumilla" ||
            where?.OR?.some(
              (cond: any) =>
                cond.name?.contains === "Cumilla" || cond.id === "Cumilla",
            )
          ) {
            return Promise.resolve({
              id: "dist-cumilla",
              name: "Cumilla",
              nameBn: "কুমিল্লা",
              level: "DISTRICT",
            });
          }
          if (
            where?.id === "Dhaka" ||
            where?.OR?.some(
              (cond: any) =>
                cond.name?.contains === "Dhaka" || cond.id === "Dhaka",
            )
          ) {
            return Promise.resolve({
              id: "dist-dhaka",
              name: "Dhaka",
              nameBn: "ঢাকা",
              level: "DISTRICT",
            });
          }
          return Promise.resolve(null);
        }),
      },
      $transaction: vi.fn(async (cb: any) => {
        if (typeof cb === "function") {
          return cb(mockPrisma);
        }
        return cb;
      }),
    };

    mockAudit = {
      logAction: vi.fn(() => Promise.resolve()),
    };

    service = new StarRatingService(mockPrisma as any, mockAudit as any);
  });

  it("T004-1: should calculate rolling 12-month metrics accurately (excluding entries > 365 days)", async () => {
    const metrics = await service.calculateProfileMetrics("prof-cumilla-star5");

    // 100+80+80+60+40+20 = 380 (50 from 400 days ago is excluded)
    expect(metrics.pointsRolling12M).toBe(380);
    // Unique activity types: KHUTBA, CLEANUP_CAMPAIGN, TREE_PLANTING, ONLINE_CLASS, HALAQA = 5
    expect(metrics.activityBreadth).toBe(5);
    // Distinct months in 12M: 6
    expect(metrics.monthlyConsistency).toBe(6);
  });

  it("T004-2: should recompute star ratings across all profiles and assign 5, 4, 2, and 0 stars", async () => {
    const result = await service.recomputeAllRatings("admin-1", {
      period: "2026-11",
    });

    expect(result.processedCount).toBe(4);
    expect(result.snapshotsCreated).toBe(4);

    // prof-cumilla-star5: Top engagement -> 5 stars
    const pStar5 = mockProfiles.find((p) => p.id === "prof-cumilla-star5");
    expect(pStar5.stars).toBe(5);

    // prof-dhaka-star4: High engagement -> 4 stars
    const pStar4 = mockProfiles.find((p) => p.id === "prof-dhaka-star4");
    expect(pStar4.stars).toBe(4);

    // prof-cumilla-star2: Moderate/low engagement -> 2 stars
    const pStar2 = mockProfiles.find((p) => p.id === "prof-cumilla-star2");
    expect(pStar2.stars).toBe(2);

    // prof-inactive-0: No points -> 0 stars
    const pInactive = mockProfiles.find((p) => p.id === "prof-inactive-0");
    expect(pInactive.stars).toBe(0);

    // Verify snapshots were created
    expect(mockSnapshots.length).toBe(4);
    const snap5 = mockSnapshots.find(
      (s) => s.profileId === "prof-cumilla-star5",
    );
    expect(snap5.stars).toBe(5);
    expect(snap5.period).toBe("2026-11");
    expect(snap5.pointsRolling12M).toBe(380);
  });

  it("T004-3: should shortlist candidates filtering by district = Cumilla, stars >= 4, category = USER", async () => {
    // Run recompute first so stars are set
    await service.recomputeAllRatings("admin-1");

    const shortlist = await service.getShortlist({
      district: "Cumilla",
      minStars: 4,
      category: ProfileCategory.USER,
    });

    // Only prof-cumilla-star5 matches (Cumilla and stars >= 4)
    // prof-cumilla-star2 is in Cumilla but stars = 2
    // prof-dhaka-star4 has stars = 4 but is in Dhaka
    expect(shortlist.data.length).toBe(1);
    expect(shortlist.data[0].id).toBe("prof-cumilla-star5");
    expect(shortlist.data[0].stars).toBe(5);
    expect(["Cumilla", "কুমিল্লা"]).toContain(shortlist.data[0].districtName);
  });

  it("T004-4: should fetch snapshot history for a candidate", async () => {
    await service.recomputeAllRatings("admin-1", { period: "2026-11" });

    const history = await service.getSnapshotHistory("prof-cumilla-star5");
    expect(history.length).toBe(1);
    expect(history[0].stars).toBe(5);
    expect(history[0].period).toBe("2026-11");
  });

  it("T004-5: should allow updating and retrieving configurable banding rules", async () => {
    const customRules = {
      ...DEFAULT_BANDING_RULES,
      starThresholds: {
        ...DEFAULT_BANDING_RULES.starThresholds,
        star5: {
          minPercentile: 95,
          minBreadth: 4,
          minMonths: 8,
          minPoints: 250,
        },
      },
    };

    const saved = await service.updateBandingRules("admin-1", customRules);
    expect(saved.rules.starThresholds.star5.minPoints).toBe(250);

    const activeRules = await service.getBandingRules();
    expect(activeRules.starThresholds.star5.minPoints).toBe(250);
  });
});
