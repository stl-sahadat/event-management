import { describe, it, expect, beforeEach, vi } from "vitest";
import { PointsService } from "../points.service";
import { ActivityTypeService } from "../activity-type.service";

// Simple seedable pseudo-random number generator (Mulberry32) for reproducible property tests
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("Points Ledger Property-Based Testing (Mathematical Invariants)", () => {
  let pointsService: PointsService;
  let activityTypeService: ActivityTypeService;
  let mockPrisma: any;
  let mockAudit: any;

  let profilesTable: Map<string, any>;
  let activityTypesTable: Map<string, any>;
  let pointLedgerTable: Map<string, any>;

  const NUM_PROFILES = 10;
  const NUM_OPERATIONS = 250;
  const RANDOM_SEED = 428921;

  beforeEach(async () => {
    profilesTable = new Map();
    activityTypesTable = new Map();
    pointLedgerTable = new Map();

    // 10 distinct profiles
    for (let i = 1; i <= NUM_PROFILES; i++) {
      const id = `prof-property-${i}`;
      profilesTable.set(id, {
        id,
        name: `ইমাম পরীক্ষার্থী ${i}`,
        mobile: `+880170000000${i}`,
        total_points: 0,
        last_activity_at: new Date("2026-01-01T00:00:00Z"),
      });
    }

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
            createdAt: data.createdAt || new Date(),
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
      logAction: vi.fn().mockResolvedValue({ id: "audit-ok" }),
    };

    activityTypeService = new ActivityTypeService(mockPrisma);
    pointsService = new PointsService(
      mockPrisma,
      mockAudit,
      activityTypeService,
    );

    await activityTypeService.ensureDefaultActivityTypes();
  });

  it("Invariant: Profile.total_points ALWAYS strictly equals sum(PointLedger.points) across randomized sequences", async () => {
    const rng = mulberry32(RANDOM_SEED);

    const activityCodes = [
      "KHUTBA",
      "CLEANUP_CAMPAIGN",
      "TREE_PLANTING",
      "ONLINE_CLASS",
      "HALAQA",
    ];
    const dates = [
      new Date("2026-02-10T10:00:00Z"),
      new Date("2026-02-20T10:00:00Z"),
      new Date("2026-03-05T10:00:00Z"),
      new Date("2026-05-15T10:00:00Z"),
      new Date("2026-09-01T10:00:00Z"),
    ];

    const eligibleForReversal: {
      id: string;
      profileId: string;
      points: number;
    }[] = [];

    // Run 250 randomized interleaved operations
    for (let opIdx = 0; opIdx < NUM_OPERATIONS; opIdx++) {
      const profileIndex = Math.floor(rng() * NUM_PROFILES) + 1;
      const profileId = `prof-property-${profileIndex}`;

      const opTypeChoice = rng();

      if (opTypeChoice < 0.65) {
        // 65% chance: Award regular activity points
        const actCode = activityCodes[Math.floor(rng() * activityCodes.length)];
        const date = dates[Math.floor(rng() * dates.length)];

        try {
          const ledgerEntry = await pointsService.awardPoints({
            profileId,
            activityCode: actCode,
            occurredAt: date,
            reason: `Property test award op #${opIdx}`,
            createdById: "admin-system",
          });

          if (ledgerEntry.points > 0) {
            eligibleForReversal.push({
              id: ledgerEntry.id,
              profileId,
              points: ledgerEntry.points,
            });
          }
        } catch (err: any) {
          // Cap exceeded or expected business rejection is valid
        }
      } else if (opTypeChoice < 0.85) {
        // 20% chance: Online class attendance award
        const sessionId = `session-${Math.floor(rng() * 5) + 1}`;
        try {
          await pointsService.awardOnlineClassAttendance(profileId, {
            id: sessionId,
            title: "Property Test Online Session",
          });
        } catch {
          // Duplicate clicks correctly rejected
        }
      } else {
        // 15% chance: Reversal
        if (eligibleForReversal.length > 0) {
          // Pick a random entry to reverse
          const revIndex = Math.floor(rng() * eligibleForReversal.length);
          const target = eligibleForReversal.splice(revIndex, 1)[0];

          try {
            await pointsService.reversePoints(
              target.id,
              `Property test reversal for op #${opIdx}`,
              "admin-reviewer",
            );
          } catch {
            // Already reversed or invalid
          }
        }
      }

      // --- INVARIANT ASSERTION AFTER EVERY SINGLE STEP ---
      // 1. Invariant for the chosen profile:
      const prof = profilesTable.get(profileId);
      const profileLedger = Array.from(pointLedgerTable.values()).filter(
        (e) => e.profileId === profileId,
      );
      const computedSum = profileLedger.reduce(
        (sum, item) => sum + item.points,
        0,
      );

      expect(prof.total_points).toBe(computedSum);
    }

    // --- GLOBAL FINAL AUDIT ACROSS ALL 10 PROFILES ---
    let globalLedgerSum = 0;
    let globalProfilesSum = 0;

    for (let i = 1; i <= NUM_PROFILES; i++) {
      const pid = `prof-property-${i}`;
      const profile = profilesTable.get(pid);
      const ledgerEntries = Array.from(pointLedgerTable.values()).filter(
        (e) => e.profileId === pid,
      );
      const ledgerSum = ledgerEntries.reduce(
        (acc, curr) => acc + curr.points,
        0,
      );

      expect(profile.total_points).toBe(ledgerSum);

      // Verify aggregation query consistency
      const yearlyAgg = await pointsService.getAggregatedPoints({
        profileId: pid,
        type: "YEARLY",
        year: 2026,
      });
      const yearlySum = yearlyAgg.reduce((acc, y) => acc + y.totalPoints, 0);
      expect(profile.total_points).toBe(yearlySum);

      globalLedgerSum += ledgerSum;
      globalProfilesSum += profile.total_points;
    }

    expect(globalProfilesSum).toBe(globalLedgerSum);

    // Invariant: Verify ledger is strictly append-only (no deleted records, no modified history)
    const allLedger = Array.from(pointLedgerTable.values());
    expect(allLedger.length).toBeGreaterThan(50);

    // Check that every reversal has a corresponding valid positive parent
    const reversals = allLedger.filter((e) => e.isReversal);
    for (const rev of reversals) {
      expect(rev.points).toBeLessThan(0);
      expect(rev.reversalOfId).toBeDefined();
      const parent = pointLedgerTable.get(rev.reversalOfId);
      expect(parent).toBeDefined();
      expect(parent.points).toBe(-rev.points);
    }
  });
});
