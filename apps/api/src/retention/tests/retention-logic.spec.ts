import { describe, it, expect, beforeEach, vi } from "vitest";
import { RetentionService } from "../retention.service";
import { ProfileCategory, ProfileStatus } from "@prisma/client";

describe("RetentionService - Inactive Imams & J-8 60-Day Sweep Logic", () => {
  let service: RetentionService;
  let mockPrisma: any;
  let mockAudit: any;

  let mockProfiles: any[] = [];
  let mockCallLogs: any[] = [];
  let mockMagicLinks: any[] = [];
  let mockDeviceSessions: any[] = [];
  let mockSubmissions: any[] = [];
  let mockSettings: any = null;

  beforeEach(() => {
    const now = new Date("2026-11-22T10:00:00Z");

    mockProfiles = [
      {
        id: "prof-imam-inactive-65d",
        name: "মাওলানা ইউসুফ (Inactive 65d)",
        mobile: "+8801711111111",
        category: ProfileCategory.USER,
        status: ProfileStatus.ACTIVE,
        red_flag: false,
        last_activity_at: new Date(now.getTime() - 65 * 24 * 3600 * 1000), // 65 days ago
        districtId: "dist-1",
        district: { id: "dist-1", name: "Cumilla", nameBn: "কুমিল্লা" },
      },
      {
        id: "prof-imam-active-20d",
        name: "মাওলানা কামরুল (Active 20d)",
        mobile: "+8801722222222",
        category: ProfileCategory.USER,
        status: ProfileStatus.ACTIVE,
        red_flag: false,
        last_activity_at: new Date(now.getTime() - 20 * 24 * 3600 * 1000), // 20 days ago
        districtId: "dist-2",
        district: { id: "dist-2", name: "Dhaka", nameBn: "ঢাকা" },
      },
      {
        id: "prof-imam-already-flagged",
        name: "মাওলানা তারেক (Already Flagged 70d)",
        mobile: "+8801733333333",
        category: ProfileCategory.USER,
        status: ProfileStatus.ACTIVE,
        red_flag: true,
        last_activity_at: new Date(now.getTime() - 70 * 24 * 3600 * 1000), // 70 days ago
        districtId: "dist-1",
        district: { id: "dist-1", name: "Cumilla", nameBn: "কুমিল্লা" },
      },
    ];

    mockCallLogs = [
      {
        id: "call-existing-1",
        profileId: "prof-imam-already-flagged",
        callerAdminId: "admin-1",
        outcome: "NO_ANSWER",
        resultCode: "wrong number",
        notes: "ফোন রিং হয়েছে কিন্তু কেউ ধরেনি",
        clearedRedFlag: false,
        createdAt: new Date(now.getTime() - 5 * 24 * 3600 * 1000),
      },
    ];

    mockMagicLinks = [];
    mockDeviceSessions = [];
    mockSubmissions = [];

    mockSettings = {
      id: "sett-1",
      inactivityDays: 60,
      responseCriteria: "ANY",
      updatedAt: now,
    };

    mockPrisma = {
      profile: {
        findMany: vi.fn(({ where, include }: any) => {
          let list = [...mockProfiles];
          if (where?.status) {
            list = list.filter((p) => p.status === where.status);
          }
          if (where?.red_flag !== undefined) {
            list = list.filter((p) => p.red_flag === where.red_flag);
          }
          if (where?.districtId) {
            list = list.filter((p) => p.districtId === where.districtId);
          }
          return Promise.resolve(list);
        }),
        findUnique: vi.fn(({ where }: any) => {
          const p = mockProfiles.find((x) => x.id === where.id);
          return Promise.resolve(p ? { ...p } : null);
        }),
        update: vi.fn(({ where, data }: any) => {
          const p = mockProfiles.find((x) => x.id === where.id);
          if (p) {
            Object.assign(p, data);
          }
          return Promise.resolve(p);
        }),
        count: vi.fn(() => Promise.resolve(mockProfiles.length)),
      },
      callLog: {
        create: vi.fn(({ data }: any) => {
          const log = {
            id: `call-${Date.now()}`,
            ...data,
            createdAt: new Date(),
          };
          mockCallLogs.push(log);
          return Promise.resolve(log);
        }),
        findMany: vi.fn(({ where, orderBy }: any) => {
          let list = [...mockCallLogs];
          if (where?.profileId) {
            list = list.filter((c) => c.profileId === where.profileId);
          }
          return Promise.resolve(list);
        }),
      },
      magicLink: {
        findFirst: vi.fn(({ where }: any) => {
          const item = mockMagicLinks
            .filter((m) => m.profileId === where.profileId && m.usedAt)
            .sort((a, b) => b.usedAt.getTime() - a.usedAt.getTime())[0];
          return Promise.resolve(item || null);
        }),
      },
      deviceSession: {
        findFirst: vi.fn(({ where }: any) => {
          const item = mockDeviceSessions
            .filter((d) => d.profileId === where.profileId && d.lastActive)
            .sort((a, b) => b.lastActive.getTime() - a.lastActive.getTime())[0];
          return Promise.resolve(item || null);
        }),
      },
      activitySubmission: {
        findFirst: vi.fn(({ where }: any) => {
          const item = mockSubmissions
            .filter((s) => s.profileId === where.profileId)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
          return Promise.resolve(item || null);
        }),
      },
      retentionSetting: {
        findFirst: vi.fn(() => Promise.resolve(mockSettings)),
        upsert: vi.fn(({ update, create }: any) => {
          if (!mockSettings) {
            mockSettings = { id: "sett-1", ...create };
          } else {
            Object.assign(mockSettings, update);
          }
          return Promise.resolve(mockSettings);
        }),
      },
      $transaction: vi.fn(async (cb: any) => {
        if (typeof cb === "function") return cb(mockPrisma);
        return cb;
      }),
    };

    mockAudit = {
      logAction: vi.fn(() => Promise.resolve()),
    };

    service = new RetentionService(mockPrisma as any, mockAudit as any);
  });

  it("T004-1: J-8 daily sweep should set red_flag = true on imam with 65 consecutive days of inactivity", async () => {
    const sweepDate = new Date("2026-11-22T10:00:00Z");
    const result = await service.runDailyInactivitySweep(sweepDate);

    expect(result.flaggedCount).toBe(1); // prof-imam-inactive-65d becomes flagged
    expect(result.totalEvaluated).toBe(3);

    const inactiveImam = mockProfiles.find(
      (p) => p.id === "prof-imam-inactive-65d",
    );
    expect(inactiveImam.red_flag).toBe(true);

    const activeImam = mockProfiles.find(
      (p) => p.id === "prof-imam-active-20d",
    );
    expect(activeImam.red_flag).toBe(false);

    expect(mockAudit.logAction).toHaveBeenCalledWith(
      "SYSTEM_J8",
      "IMAM_RED_FLAG_TRIGGERED",
      expect.objectContaining({ profileId: "prof-imam-inactive-65d" }),
    );
  });

  it("T004-2: should evaluate response criteria strictly (SUBMISSION criteria ignores portal visits)", async () => {
    mockSettings.responseCriteria = "SUBMISSION";

    // Even though prof-imam-inactive-65d had a device session 5 days ago, its latest SUBMISSION was 65 days ago
    mockDeviceSessions.push({
      profileId: "prof-imam-inactive-65d",
      lastActive: new Date("2026-11-17T10:00:00Z"),
    });

    const sweepDate = new Date("2026-11-22T10:00:00Z");
    const result = await service.runDailyInactivitySweep(sweepDate);

    // Because criteria is SUBMISSION and there were no submissions in 60 days, imam is flagged
    expect(result.flaggedCount).toBe(1);
    const p = mockProfiles.find((x) => x.id === "prof-imam-inactive-65d");
    expect(p.red_flag).toBe(true);
  });

  it("T004-3: call officer should record outreach call with result code, note, next action, and callback date", async () => {
    const callDto = {
      resultCode: "reached-will resume",
      notes:
        "ইমাম সাহেব অসুস্থ ছিলেন, এখন সুস্থ। আগামী সপ্তাহ থেকে নিয়মিত খুতবা ও হালাকা রিপোর্ট দেবেন।",
      nextAction: "ফলো-আপ কল আগামী সোমবার",
      callbackDate: "2026-11-30T10:00:00Z",
      clearedRedFlag: true,
    };

    const savedLog = await service.recordCallLog(
      "admin-1",
      "prof-imam-already-flagged",
      callDto,
    );

    expect(savedLog.resultCode).toBe("reached-will resume");
    expect(savedLog.clearedRedFlag).toBe(true);
    expect(savedLog.nextAction).toContain("সোমবার");

    // Profile red_flag is cleared when clearedRedFlag === true
    const p = mockProfiles.find((x) => x.id === "prof-imam-already-flagged");
    expect(p.red_flag).toBe(false);

    // Call history is kept permanently
    expect(mockCallLogs.length).toBe(2);
  });

  it("T004-4: should fetch complete permanent call history for an imam", async () => {
    const history = await service.getCallHistory("prof-imam-already-flagged");
    expect(history.length).toBe(1);
    expect(history[0].resultCode).toBe("wrong number");
  });

  it("T004-5: should update and retrieve retention settings", async () => {
    const updated = await service.updateSetting("admin-1", {
      inactivityDays: 45,
      responseCriteria: "LINK_CLICK",
    });

    expect(updated.inactivityDays).toBe(45);
    expect(updated.responseCriteria).toBe("LINK_CLICK");
  });
});
