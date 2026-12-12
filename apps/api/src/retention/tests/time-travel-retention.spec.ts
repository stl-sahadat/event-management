import { describe, it, expect, beforeEach, vi } from "vitest";
import { RetentionService } from "../retention.service";
import { ProfileCategory, ProfileStatus } from "@prisma/client";

describe("Time-Travel Test Harness - Inactivity Flagging & Autonomous Clearance Across 70 Days", () => {
  let service: RetentionService;
  let mockPrisma: any;
  let mockAudit: any;

  let testImam: any;
  let callHistory: any[] = [];

  beforeEach(() => {
    // Day 0: Jan 1, 2026
    const dayZero = new Date("2026-01-01T00:00:00Z");

    testImam = {
      id: "prof-timetravel-imam",
      name: "মাওলানা আব্দুল কাদির (Time-Travel)",
      mobile: "+8801799999999",
      category: ProfileCategory.USER,
      status: ProfileStatus.ACTIVE,
      red_flag: false,
      last_activity_at: dayZero,
      districtId: "dist-cumilla",
      district: { id: "dist-cumilla", name: "Cumilla", nameBn: "কুমিল্লা" },
    };

    callHistory = [];

    mockPrisma = {
      profile: {
        findMany: vi.fn(() => Promise.resolve([testImam])),
        findUnique: vi.fn(({ where }: any) => {
          if (where.id === testImam.id) return Promise.resolve({ ...testImam });
          return Promise.resolve(null);
        }),
        update: vi.fn(({ where, data }: any) => {
          if (where.id === testImam.id) {
            Object.assign(testImam, data);
          }
          return Promise.resolve(testImam);
        }),
      },
      callLog: {
        create: vi.fn(({ data }: any) => {
          const log = {
            id: `call-${Date.now()}`,
            ...data,
            createdAt: new Date(),
          };
          callHistory.push(log);
          return Promise.resolve(log);
        }),
        findMany: vi.fn(({ where }: any) => {
          if (where?.profileId === testImam.id)
            return Promise.resolve(callHistory);
          return Promise.resolve([]);
        }),
      },
      retentionSetting: {
        findFirst: vi.fn(() =>
          Promise.resolve({ inactivityDays: 60, responseCriteria: "ANY" }),
        ),
      },
      magicLink: { findFirst: vi.fn(() => Promise.resolve(null)) },
      deviceSession: { findFirst: vi.fn(() => Promise.resolve(null)) },
      activitySubmission: { findFirst: vi.fn(() => Promise.resolve(null)) },
      $transaction: vi.fn(async (cb: any) => {
        if (typeof cb === "function") return cb(mockPrisma);
        return cb;
      }),
    };

    mockAudit = { logAction: vi.fn(() => Promise.resolve()) };

    service = new RetentionService(mockPrisma as any, mockAudit as any);
  });

  it("T009: should advance clock day-by-day: flag on Day 60, log call on Day 62, auto-clear on Day 65, and verify call history permanence", async () => {
    const baseTime = new Date("2026-01-01T00:00:00Z").getTime();

    // 1. Fast-forward Days 1 through 59: should NOT flag
    for (let day = 1; day < 60; day++) {
      const simulatedDate = new Date(baseTime + day * 24 * 3600 * 1000);
      const sweep = await service.runDailyInactivitySweep(simulatedDate);
      expect(sweep.flaggedCount).toBe(0);
      expect(testImam.red_flag).toBe(false);
    }

    // 2. Day 60: 60 consecutive days without response -> triggers Red Flag!
    const day60 = new Date(baseTime + 60 * 24 * 3600 * 1000);
    const sweepDay60 = await service.runDailyInactivitySweep(day60);
    expect(sweepDay60.flaggedCount).toBe(1);
    expect(testImam.red_flag).toBe(true);

    // 3. Day 62: Call officer reaches imam and logs outreach
    await service.recordCallLog("admin-officer-1", testImam.id, {
      resultCode: "reached-will resume",
      notes:
        "ইমাম সাহেব ওয়াজ মাহফিলের সফরে ছিলেন, আগামী বৃহস্পতিবার থেকে নিয়মিত থাকবেন।",
      nextAction: "বৃহস্পতিবার মেসেজ পাঠানো",
      callbackDate: new Date(baseTime + 65 * 24 * 3600 * 1000).toISOString(),
      clearedRedFlag: false, // Officer keeps flag pending actual response
    });

    expect(callHistory.length).toBe(1);
    expect(testImam.red_flag).toBe(true); // Flag remains active until verified response

    // 4. Day 65: Imam taps Magic Link from J-7 monthly reminder!
    const day65 = new Date(baseTime + 65 * 24 * 3600 * 1000);
    const clearance = await service.recordProfileResponse(
      testImam.id,
      "LINK_CLICK",
      day65,
    );

    expect(clearance.clearedRedFlag).toBe(true);
    expect(testImam.red_flag).toBe(false);
    expect(testImam.last_activity_at).toEqual(day65);

    // 5. Day 66: Daily sweep runs again -> imam remains unflagged (inactive for only 1 day)
    const day66 = new Date(baseTime + 66 * 24 * 3600 * 1000);
    const sweepDay66 = await service.runDailyInactivitySweep(day66);
    expect(sweepDay66.flaggedCount).toBe(0);
    expect(testImam.red_flag).toBe(false);

    // 6. Verify Call History permanence
    const finalHistory = await service.getCallHistory(testImam.id);
    expect(finalHistory.length).toBe(1);
    expect(finalHistory[0].resultCode).toBe("reached-will resume");
    expect(finalHistory[0].notes).toContain("ওয়াজ মাহফিলের সফরে ছিলেন");
  });
});
