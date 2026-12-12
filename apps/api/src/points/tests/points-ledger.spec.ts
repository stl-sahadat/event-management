import { describe, it, expect, beforeEach, vi } from "vitest";
import { PointsService } from "../points.service";
import { ActivityTypeService } from "../activity-type.service";
import { BadRequestException, NotFoundException } from "@nestjs/common";

describe("Points Engine & Immutable Ledger Suite", () => {
  let pointsService: PointsService;
  let activityTypeService: ActivityTypeService;
  let mockPrisma: any;
  let mockAudit: any;

  // In-memory simulation of persistent database state
  let profilesTable: Map<string, any>;
  let activityTypesTable: Map<string, any>;
  let pointLedgerTable: Map<string, any>;

  beforeEach(() => {
    profilesTable = new Map();
    activityTypesTable = new Map();
    pointLedgerTable = new Map();

    // Seed test profile
    profilesTable.set("prof-trainee-1", {
      id: "prof-trainee-1",
      name: "মাওলানা আব্দুল্লাহ",
      mobile: "+8801711111111",
      total_points: 0,
      last_activity_at: new Date("2026-01-01T00:00:00Z"),
    });

    mockPrisma = {
      profile: {
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          const prof = profilesTable.get(where.id);
          return Promise.resolve(prof ? { ...prof } : null);
        }),
        update: vi.fn().mockImplementation(({ where, data }: any) => {
          const prof = profilesTable.get(where.id);
          if (!prof) throw new Error("Profile not found");

          let newTotal = prof.total_points;
          if (data.total_points?.increment)
            newTotal += data.total_points.increment;
          if (data.total_points?.decrement)
            newTotal -= data.total_points.decrement;
          if (typeof data.total_points === "number")
            newTotal = data.total_points;

          const updated = {
            ...prof,
            ...data,
            total_points: newTotal,
            last_activity_at: data.last_activity_at || prof.last_activity_at,
          };
          profilesTable.set(where.id, updated);
          return Promise.resolve(updated);
        }),
      },
      activityTypeConfig: {
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          if (where.code) {
            const found = Array.from(activityTypesTable.values()).find(
              (a) => a.code === where.code,
            );
            return Promise.resolve(found ? { ...found } : null);
          }
          const found = activityTypesTable.get(where.id);
          return Promise.resolve(found ? { ...found } : null);
        }),
        findMany: vi.fn().mockImplementation(() => {
          return Promise.resolve(Array.from(activityTypesTable.values()));
        }),
        create: vi.fn().mockImplementation(({ data }: any) => {
          const id = `act-${Date.now()}-${Math.random()}`;
          const record = { id, ...data, active: data.active !== false };
          activityTypesTable.set(id, record);
          return Promise.resolve(record);
        }),
        update: vi.fn().mockImplementation(({ where, data }: any) => {
          const item = activityTypesTable.get(where.id);
          if (!item) throw new Error("Activity type not found");
          const updated = { ...item, ...data };
          activityTypesTable.set(where.id, updated);
          return Promise.resolve(updated);
        }),
        upsert: vi.fn().mockImplementation(({ where, create, update }: any) => {
          const existing = Array.from(activityTypesTable.values()).find(
            (a) => a.code === where.code,
          );
          if (existing) {
            const updated = { ...existing, ...update };
            activityTypesTable.set(existing.id, updated);
            return Promise.resolve(updated);
          }
          const id = `act-${Date.now()}-${Math.random()}`;
          const record = { id, ...create, active: create.active !== false };
          activityTypesTable.set(id, record);
          return Promise.resolve(record);
        }),
      },
      pointLedger: {
        create: vi.fn().mockImplementation(({ data }: any) => {
          const id = `ledg-${Date.now()}-${Math.random()}`;
          const record = {
            id,
            ...data,
            isReversal: data.isReversal || false,
            createdAt: new Date(),
          };
          pointLedgerTable.set(id, record);
          return Promise.resolve(record);
        }),
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          const item = pointLedgerTable.get(where.id);
          return Promise.resolve(item ? { ...item } : null);
        }),
        findFirst: vi.fn().mockImplementation(({ where }: any) => {
          const items = Array.from(pointLedgerTable.values());
          const match = items.find((item) => {
            if (where.reversalOfId && item.reversalOfId !== where.reversalOfId)
              return false;
            if (
              where.classSessionId &&
              item.classSessionId !== where.classSessionId
            )
              return false;
            if (where.profileId && item.profileId !== where.profileId)
              return false;
            return true;
          });
          return Promise.resolve(match ? { ...match } : null);
        }),
        findMany: vi.fn().mockImplementation(({ where }: any) => {
          let items = Array.from(pointLedgerTable.values());
          if (where?.profileId)
            items = items.filter((i) => i.profileId === where.profileId);
          if (where?.activityCode)
            items = items.filter((i) => i.activityCode === where.activityCode);
          if (where?.monthKey)
            items = items.filter((i) => i.monthKey === where.monthKey);
          if (where?.yearKey)
            items = items.filter((i) => i.yearKey === where.yearKey);
          if (where?.termesterKey)
            items = items.filter((i) => i.termesterKey === where.termesterKey);
          return Promise.resolve(items);
        }),
        aggregate: vi.fn().mockImplementation(({ where }: any) => {
          let items = Array.from(pointLedgerTable.values());
          if (where?.profileId)
            items = items.filter((i) => i.profileId === where.profileId);
          if (where?.activityCode)
            items = items.filter((i) => i.activityCode === where.activityCode);
          if (where?.monthKey)
            items = items.filter((i) => i.monthKey === where.monthKey);
          const sum = items.reduce((acc, curr) => acc + curr.points, 0);
          return Promise.resolve({ _sum: { points: sum } });
        }),
      },
      $transaction: vi.fn().mockImplementation(async (callback: any) => {
        return callback(mockPrisma);
      }),
    };

    mockAudit = {
      logAction: vi.fn().mockResolvedValue({ id: "audit-1" }),
    };

    activityTypeService = new ActivityTypeService(mockPrisma);
    pointsService = new PointsService(
      mockPrisma,
      mockAudit,
      activityTypeService,
    );
  });

  describe("1. Activity Type Configuration & Defaults", () => {
    it("should seed default foundation activities with required points and caps", async () => {
      await activityTypeService.ensureDefaultActivityTypes();

      const activities = await activityTypeService.listActivityTypes();
      expect(activities.length).toBeGreaterThanOrEqual(5);

      const khutba = activities.find((a: any) => a.code === "KHUTBA");
      expect(khutba).toBeDefined();
      expect(khutba!.points).toBe(5);
      expect(khutba!.nameBn).toContain("খুতবা");

      const cleanup = activities.find(
        (a: any) => a.code === "CLEANUP_CAMPAIGN",
      );
      expect(cleanup!.points).toBe(20);

      const tree = activities.find((a: any) => a.code === "TREE_PLANTING");
      expect(tree!.points).toBe(20);

      const onlineClass = activities.find(
        (a: any) => a.code === "ONLINE_CLASS",
      );
      expect(onlineClass!.points).toBe(20);

      const halaqa = activities.find((a: any) => a.code === "HALAQA");
      expect(halaqa!.points).toBe(15);
    });

    it("should allow admin to create custom activity types", async () => {
      const custom = await activityTypeService.createActivityType({
        code: "BLOOD_DONATION",
        name: "Blood Donation Campaign",
        nameBn: "রক্তদান কর্মসূচি",
        points: 25,
        monthlyCap: 50,
        evidenceType: "PHOTO",
      });

      expect(custom.code).toBe("BLOOD_DONATION");
      expect(custom.points).toBe(25);
      expect(custom.monthlyCap).toBe(50);
    });

    it("should reject awarding points for inactive activity types", async () => {
      await activityTypeService.createActivityType({
        code: "DISCONTINUED_ACT",
        name: "Discontinued",
        nameBn: "স্থগিত কার্যক্রম",
        points: 10,
        active: false,
      });

      await expect(
        pointsService.awardPoints({
          profileId: "prof-trainee-1",
          activityCode: "DISCONTINUED_ACT",
          reason: "Testing inactive",
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("2. Immutable Ledger & Points Awarding", () => {
    beforeEach(async () => {
      await activityTypeService.ensureDefaultActivityTypes();
    });

    it("should award points, record append-only ledger entry with balanceAfter, and atomically update Profile total_points", async () => {
      const entry = await pointsService.awardPoints({
        profileId: "prof-trainee-1",
        activityCode: "KHUTBA",
        reason: "জুমু'আ খুতবা প্রদান: সুন্নাহর গুরুত্ব",
      });

      expect(entry.points).toBe(5);
      expect(entry.balanceAfter).toBe(5);
      expect(entry.activityCode).toBe("KHUTBA");
      expect(entry.isReversal).toBe(false);

      // Verify profile total_points is now 5
      const profile = profilesTable.get("prof-trainee-1");
      expect(profile.total_points).toBe(5);
      expect(profile.last_activity_at).toBeInstanceOf(Date);
    });

    it("should enforce monthly cap when configured", async () => {
      // Set cap of 15 points on KHUTBA for testing (max 3 khutbas = 15 points)
      const khutba = Array.from(activityTypesTable.values()).find(
        (a) => a.code === "KHUTBA",
      );
      khutba.monthlyCap = 15;

      // 1. First award: +5 (Total 5)
      await pointsService.awardPoints({
        profileId: "prof-trainee-1",
        activityCode: "KHUTBA",
        reason: "খুতবা ১",
      });

      // 2. Second award: +5 (Total 10)
      await pointsService.awardPoints({
        profileId: "prof-trainee-1",
        activityCode: "KHUTBA",
        reason: "খুতবা ২",
      });

      // 3. Third award: +5 (Total 15 - Reaches cap)
      await pointsService.awardPoints({
        profileId: "prof-trainee-1",
        activityCode: "KHUTBA",
        reason: "খুতবা ৩",
      });

      // 4. Fourth award: +5 (Exceeds monthly cap of 15) -> Must be rejected with BadRequestException
      await expect(
        pointsService.awardPoints({
          profileId: "prof-trainee-1",
          activityCode: "KHUTBA",
          reason: "খুতবা ৪",
        }),
      ).rejects.toThrow(BadRequestException);

      // Profile total remains 15
      const profile = profilesTable.get("prof-trainee-1");
      expect(profile.total_points).toBe(15);
    });
  });

  describe("3. Compensating Reversals", () => {
    beforeEach(async () => {
      await activityTypeService.ensureDefaultActivityTypes();
    });

    it("should reverse points by creating a compensating negative entry without altering history", async () => {
      // Award 20 points for Cleanup Campaign
      const awardEntry = await pointsService.awardPoints({
        profileId: "prof-trainee-1",
        activityCode: "CLEANUP_CAMPAIGN",
        reason: "পরিচ্ছন্নতা অভিযান পরিচালনা",
      });

      expect(profilesTable.get("prof-trainee-1").total_points).toBe(20);

      // Admin cancels / reverses the points
      const reversalEntry = await pointsService.reversePoints(
        awardEntry.id,
        "ভুল তথ্য বা প্রমাণ অসম্পূর্ণ থাকায় বাতিল",
        "admin-user-01",
      );

      // Invariant: original entry is NEVER deleted or modified
      const originalInDb = pointLedgerTable.get(awardEntry.id);
      expect(originalInDb).toBeDefined();
      expect(originalInDb.points).toBe(20);

      // Reversal entry properties
      expect(reversalEntry.points).toBe(-20);
      expect(reversalEntry.isReversal).toBe(true);
      expect(reversalEntry.reversalOfId).toBe(awardEntry.id);
      expect(reversalEntry.reversedBy).toBe("admin-user-01");
      expect(reversalEntry.balanceAfter).toBe(0);

      // Profile total_points atomically restored to 0
      expect(profilesTable.get("prof-trainee-1").total_points).toBe(0);
    });

    it("should reject double-reversal of an already reversed entry", async () => {
      const award = await pointsService.awardPoints({
        profileId: "prof-trainee-1",
        activityCode: "HALAQA",
        reason: "পাঠচক্র",
      });

      // First reversal succeeds
      await pointsService.reversePoints(award.id, "প্রথম বাতিল", "admin-01");

      // Second reversal must be rejected
      await expect(
        pointsService.reversePoints(
          award.id,
          "দ্বিতীয়বার বাতিলের চেষ্টা",
          "admin-01",
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("should reject reversing a reversal entry", async () => {
      const award = await pointsService.awardPoints({
        profileId: "prof-trainee-1",
        activityCode: "HALAQA",
        reason: "পাঠচক্র",
      });

      const reversal = await pointsService.reversePoints(
        award.id,
        "বাতিল",
        "admin-01",
      );

      // Attempting to reverse the reversal entry itself
      await expect(
        pointsService.reversePoints(
          reversal.id,
          "রিভার্সালকে আবার রিভার্স",
          "admin-01",
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("4. Periodic Aggregations (Monthly, 4-Month Termester, Yearly)", () => {
    beforeEach(async () => {
      await activityTypeService.ensureDefaultActivityTypes();
    });

    it("should aggregate points breakdown by month, termester, and year", async () => {
      await pointsService.awardPoints({
        profileId: "prof-trainee-1",
        activityCode: "KHUTBA",
        reason: "খুতবা ১",
      });
      await pointsService.awardPoints({
        profileId: "prof-trainee-1",
        activityCode: "CLEANUP_CAMPAIGN",
        reason: "অভিযান ১",
      });

      const monthlyAgg = await pointsService.getAggregatedPoints({
        profileId: "prof-trainee-1",
        type: "MONTHLY",
        year: 2026,
      });

      expect(monthlyAgg).toBeDefined();
      expect(Array.isArray(monthlyAgg)).toBe(true);
      expect(monthlyAgg.length).toBeGreaterThan(0);
      expect(monthlyAgg[0].totalPoints).toBe(25);
      expect(monthlyAgg[0].activities["KHUTBA"]).toBe(5);
      expect(monthlyAgg[0].activities["CLEANUP_CAMPAIGN"]).toBe(20);

      const termesterAgg = await pointsService.getAggregatedPoints({
        profileId: "prof-trainee-1",
        type: "TERMESTER",
        year: 2026,
      });
      expect(termesterAgg.length).toBeGreaterThan(0);

      const yearlyAgg = await pointsService.getAggregatedPoints({
        profileId: "prof-trainee-1",
        type: "YEARLY",
        year: 2026,
      });
      expect(yearlyAgg[0].totalPoints).toBe(25);
    });
  });
});
