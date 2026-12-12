import { describe, it, expect, beforeEach, vi } from "vitest";
import { RetentionService } from "../retention.service";
import { ProfileCategory, ProfileStatus } from "@prisma/client";

describe("RetentionService - Autonomous Red Flag Clearance on Response", () => {
  let service: RetentionService;
  let mockPrisma: any;
  let mockAudit: any;

  let testProfile: any;
  let mockCallLogs: any[];

  beforeEach(() => {
    testProfile = {
      id: "prof-flagged-imam-1",
      name: "মাওলানা আব্দুল হাই",
      mobile: "+8801755555555",
      category: ProfileCategory.USER,
      status: ProfileStatus.ACTIVE,
      red_flag: true,
      last_activity_at: new Date("2026-09-01T00:00:00Z"), // Long inactive
    };

    mockCallLogs = [
      {
        id: "call-1",
        profileId: "prof-flagged-imam-1",
        outcome: "REACHED_ACTIVE",
        resultCode: "reached-will resume",
        notes: "ফোনে কথা হয়েছে, দ্রুত কার্যক্রম জমা দেবেন",
        createdAt: new Date("2026-10-15T00:00:00Z"),
      },
    ];

    mockPrisma = {
      profile: {
        findUnique: vi.fn(({ where }: any) => {
          if (where.id === testProfile.id)
            return Promise.resolve({ ...testProfile });
          return Promise.resolve(null);
        }),
        update: vi.fn(({ where, data }: any) => {
          if (where.id === testProfile.id) {
            Object.assign(testProfile, data);
          }
          return Promise.resolve(testProfile);
        }),
      },
      callLog: {
        findMany: vi.fn(() => Promise.resolve(mockCallLogs)),
      },
      retentionSetting: {
        findFirst: vi.fn(() =>
          Promise.resolve({ inactivityDays: 60, responseCriteria: "ANY" }),
        ),
      },
      magicLink: { findFirst: vi.fn(() => Promise.resolve(null)) },
      deviceSession: { findFirst: vi.fn(() => Promise.resolve(null)) },
      activitySubmission: { findFirst: vi.fn(() => Promise.resolve(null)) },
    };

    mockAudit = {
      logAction: vi.fn(() => Promise.resolve()),
    };

    service = new RetentionService(mockPrisma as any, mockAudit as any);
  });

  it("T006-1: clicking a Magic Link should automatically clear red_flag and update last_activity_at", async () => {
    expect(testProfile.red_flag).toBe(true);

    const result = await service.recordProfileResponse(
      "prof-flagged-imam-1",
      "LINK_CLICK",
    );

    expect(result.clearedRedFlag).toBe(true);
    expect(testProfile.red_flag).toBe(false);
    expect(testProfile.last_activity_at.getTime()).toBeGreaterThan(
      new Date("2026-09-01").getTime(),
    );

    expect(mockAudit.logAction).toHaveBeenCalledWith(
      "SYSTEM",
      "RED_FLAG_AUTO_CLEARED",
      expect.objectContaining({
        profileId: "prof-flagged-imam-1",
        responseType: "LINK_CLICK",
      }),
    );

    // Call history remains intact
    const history = await service.getCallHistory("prof-flagged-imam-1");
    expect(history.length).toBe(1);
    expect(history[0].resultCode).toBe("reached-will resume");
  });

  it("T006-2: submitting a field activity photo should automatically clear red_flag", async () => {
    testProfile.red_flag = true;

    const result = await service.recordProfileResponse(
      "prof-flagged-imam-1",
      "SUBMISSION",
    );

    expect(result.clearedRedFlag).toBe(true);
    expect(testProfile.red_flag).toBe(false);
  });

  it("T006-3: visiting portal / active device session should automatically clear red_flag", async () => {
    testProfile.red_flag = true;

    const result = await service.recordProfileResponse(
      "prof-flagged-imam-1",
      "PORTAL_VISIT",
    );

    expect(result.clearedRedFlag).toBe(true);
    expect(testProfile.red_flag).toBe(false);
  });
});
