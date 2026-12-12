// Module: Online Sessions & Automated Attendance Unit and Integration Test Suite
// Purpose: Verify session lifecycle, unique tracked join links, friction-free auto-attendance, repeat click handling, reconciliation, and Zoom cross-checks
// Key Features: 100% pure Vitest assertions, Asia/Dhaka schedule verification, repeat click idempotency

import { describe, it, expect, beforeEach, vi } from "vitest";
import { OnlineSessionService } from "../online-session.service";
import { OnlineSessionController } from "../online-session.controller";

describe("Online Sessions & Automated Attendance Suite (Phase 5.4)", () => {
  let sessionService: OnlineSessionService;
  let controller: OnlineSessionController;
  let mockPrisma: any;
  let mockAudienceBuilder: any;
  let mockMagicLinkService: any;
  let mockNotificationService: any;
  let mockPointsService: any;

  const mockSession = {
    id: "session-test-01",
    title: "অনলাইন দক্ষতা উন্নয়ন কর্মশালা - সময় ব্যবস্থাপনা",
    type: "ONLINE",
    platform: "ZOOM",
    meetingUrl: "https://zoom.us/j/9876543210",
    venue: "জুম অনলাইন",
    startTime: new Date("2026-11-25T14:00:00.000Z"),
    endTime: new Date("2026-11-25T15:30:00.000Z"),
    duration: "১ ঘণ্টা ৩০ মিনিট",
    sessionCategory: "SKILL_SESSION",
    status: "SCHEDULED",
    minimumDurationMinutes: 30,
    audienceFilter: { category: ["IMAM"] },
    t1DaySent: false,
    t1HourSent: false,
    reconciledAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockProfiles = [
    {
      id: "prof-imam-01",
      name: "মাওলানা আব্দুল করিম",
      mobile: "+8801711111111",
      email: "karim@example.com",
      category: "IMAM",
      district: { name: "ঢাকা" },
    },
    {
      id: "prof-imam-02",
      name: "হাফেজ মাহমুদুর রহমান",
      mobile: "+8801722222222",
      email: "mahmud@example.com",
      category: "IMAM",
      district: { name: "চট্টগ্রাম" },
    },
    {
      id: "prof-imam-03",
      name: "মুফতি সাদিকুল ইসলাম",
      mobile: "+8801733333333",
      email: "sadiq@example.com",
      category: "IMAM",
      district: { name: "সিলেট" },
    },
  ];

  beforeEach(() => {
    mockPrisma = {
      classSession: {
        create: vi.fn().mockImplementation(({ data }: any) =>
          Promise.resolve({
            id: "session-test-01",
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        ),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      attendance: {
        create: vi.fn().mockImplementation(({ data }: any) =>
          Promise.resolve({
            id: `att-${Date.now()}-${Math.random()}`,
            joinCount: data.joinCount || 1,
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        ),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      profile: {
        findMany: vi.fn().mockResolvedValue(mockProfiles),
        findUnique: vi.fn(),
      },
    };

    mockAudienceBuilder = {
      buildWhereClause: vi.fn().mockReturnValue({ category: "IMAM" }),
    };

    mockMagicLinkService = {
      createMagicLink: vi.fn().mockImplementation(({ profileId }: any) =>
        Promise.resolve({
          rawToken: `mock-token-${profileId}`,
          magicUrl: `http://localhost:3000/l/mock-token-${profileId}`,
        }),
      ),
      inspectMagicLink: vi.fn(),
    };

    mockNotificationService = {
      send: vi
        .fn()
        .mockResolvedValue({ messageId: "msg-123", status: "QUEUED" }),
    };

    mockPointsService = {
      awardOnlineClassAttendance: vi
        .fn()
        .mockResolvedValue({ id: "ledger-att-1", points: 20 }),
    };

    sessionService = new OnlineSessionService(
      mockPrisma,
      mockAudienceBuilder,
      mockMagicLinkService,
      mockNotificationService,
      mockPointsService,
    );

    controller = new OnlineSessionController(sessionService);
  });

  describe("1. Session Scheduling & Creation", () => {
    it("should create an online session with formatted natural Bangla duration and scheduled status", async () => {
      const result = await sessionService.createSession({
        title: "অনলাইন দক্ষতা উন্নয়ন কর্মশালা - সময় ব্যবস্থাপনা",
        startTime: "2026-11-25T14:00:00.000Z",
        endTime: "2026-11-25T15:30:00.000Z",
        platform: "ZOOM",
        meetingUrl: "https://zoom.us/j/9876543210",
        sessionCategory: "SKILL_SESSION",
        minimumDurationMinutes: 30,
        audienceFilter: { category: ["IMAM"] },
      });

      expect(result).toBeDefined();
      expect(result.title).toBe("অনলাইন দক্ষতা উন্নয়ন কর্মশালা - সময় ব্যবস্থাপনা");
      expect(result.duration).toBe("১ ঘণ্টা ৩০ মিনিট");
      expect(result.status).toBe("SCHEDULED");
      expect(result.platform).toBe("ZOOM");
      expect(mockPrisma.classSession.create).toHaveBeenCalledOnce();
    });

    it("should reject creation if endTime is prior to or equal to startTime", async () => {
      await expect(
        sessionService.createSession({
          title: "ভুল সময় সূচি",
          startTime: "2026-11-25T15:30:00.000Z",
          endTime: "2026-11-25T14:00:00.000Z",
          platform: "GOOGLE_MEET",
          meetingUrl: "https://meet.google.com/xyz",
        }),
      ).rejects.toThrow("endTime must be strictly after startTime");
    });

    it("should reject creation if minimumDurationMinutes is negative", async () => {
      await expect(
        sessionService.createSession({
          title: "ভুল সময় সূচি",
          startTime: "2026-11-25T14:00:00.000Z",
          endTime: "2026-11-25T15:30:00.000Z",
          platform: "GOOGLE_MEET",
          meetingUrl: "https://meet.google.com/xyz",
          minimumDurationMinutes: -10,
        }),
      ).rejects.toThrow("minimumDurationMinutes cannot be negative");
    });
  });

  describe("2. Audience Link Dispatch", () => {
    it("should mint unique Magic Links for each audience member and dispatch personalized reminders", async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(mockSession);

      const dispatchResult =
        await sessionService.dispatchSessionLinks("session-test-01");

      expect(dispatchResult.success).toBe(true);
      expect(dispatchResult.dispatchedCount).toBe(3);
      expect(mockMagicLinkService.createMagicLink).toHaveBeenCalledTimes(3);
      expect(mockNotificationService.send).toHaveBeenCalledTimes(3);

      // Verify that the join link routes through /api/sessions/:id/join
      const firstCall = mockNotificationService.send.mock.calls[0][0];
      expect(firstCall.variables["লিংক"]).toContain(
        "/api/sessions/session-test-01/join?token=mock-token-prof-imam-01",
      );
      expect(firstCall.variables["ইভেন্ট"]).toBe(mockSession.title);
    });
  });

  describe("3. Trainee One-Click Join & Auto-Attendance", () => {
    it("should record PRESENT for the trainee on first click and return the real meeting URL", async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(mockSession);
      mockMagicLinkService.inspectMagicLink.mockResolvedValue({
        valid: true,
        scope: "CLASS_JOIN",
        profileId: "prof-imam-01",
      });
      // No existing attendance record
      mockPrisma.attendance.findUnique.mockResolvedValue(null);

      const res = await sessionService.recordAttendanceAndGetRedirectUrl(
        "session-test-01",
        "mock-token-prof-imam-01",
      );

      expect(res.meetingUrl).toBe("https://zoom.us/j/9876543210");
      expect(res.profileId).toBe("prof-imam-01");
      expect(res.joinCount).toBe(1);

      expect(mockPrisma.attendance.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          classSessionId: "session-test-01",
          profileId: "prof-imam-01",
          status: "PRESENT",
          joinCount: 1,
          source: "MAGIC_LINK",
        }),
      });
    });

    it("Phase 6 Integration: should award +20 online class points on first join click and NOT award on repeat clicks", async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(mockSession);
      mockMagicLinkService.inspectMagicLink.mockResolvedValue({
        valid: true,
        scope: "CLASS_JOIN",
        profileId: "prof-imam-01",
      });
      mockPrisma.attendance.findUnique.mockResolvedValue(null);

      // First click: should award points
      await sessionService.recordAttendanceAndGetRedirectUrl(
        "session-test-01",
        "mock-token-prof-imam-01",
      );

      expect(
        mockPointsService.awardOnlineClassAttendance,
      ).toHaveBeenCalledTimes(1);
      expect(mockPointsService.awardOnlineClassAttendance).toHaveBeenCalledWith(
        "prof-imam-01",
        expect.objectContaining({ id: "session-test-01" }),
      );

      // Subsequent click: attendance already exists
      mockPrisma.attendance.findUnique.mockResolvedValue({
        id: "att-existing-01",
        classSessionId: "session-test-01",
        profileId: "prof-imam-01",
        status: "PRESENT",
        joinCount: 1,
      });

      await sessionService.recordAttendanceAndGetRedirectUrl(
        "session-test-01",
        "mock-token-prof-imam-01",
      );

      // Should still be called only once
      expect(
        mockPointsService.awardOnlineClassAttendance,
      ).toHaveBeenCalledTimes(1);
    });

    it("should handle repeated link clicks idempotently by incrementing joinCount without duplicates", async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(mockSession);
      mockMagicLinkService.inspectMagicLink.mockResolvedValue({
        valid: true,
        scope: "CLASS_JOIN",
        profileId: "prof-imam-01",
      });

      // Existing attendance record from previous click
      const existingAttendance = {
        id: "att-existing-01",
        classSessionId: "session-test-01",
        profileId: "prof-imam-01",
        status: "PRESENT",
        joinCount: 1,
        attendedAt: new Date(),
        lastJoinedAt: new Date(),
      };
      mockPrisma.attendance.findUnique.mockResolvedValue(existingAttendance);

      // Trainee clicks link a 2nd time
      const res = await sessionService.recordAttendanceAndGetRedirectUrl(
        "session-test-01",
        "mock-token-prof-imam-01",
      );

      expect(res.meetingUrl).toBe("https://zoom.us/j/9876543210");
      expect(res.joinCount).toBe(2);

      // Verify create was NOT called again (no duplicates)
      expect(mockPrisma.attendance.create).not.toHaveBeenCalled();

      // Verify update was called to increment joinCount and update lastJoinedAt
      expect(mockPrisma.attendance.update).toHaveBeenCalledWith({
        where: { id: "att-existing-01" },
        data: expect.objectContaining({
          joinCount: 2,
          status: "PRESENT",
        }),
      });
    });

    it("should direct HTTP 302 redirect from controller when trainee navigates to join URL", async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(mockSession);
      mockMagicLinkService.inspectMagicLink.mockResolvedValue({
        valid: true,
        scope: "CLASS_JOIN",
        profileId: "prof-imam-01",
      });
      mockPrisma.attendance.findUnique.mockResolvedValue(null);

      const mockRes: any = {
        redirect: vi.fn(),
      };

      await controller.joinSession(
        "session-test-01",
        "mock-token-prof-imam-01",
        mockRes,
      );

      expect(mockRes.redirect).toHaveBeenCalledWith(
        "https://zoom.us/j/9876543210",
      );
    });

    it("CRITICAL RACE CONDITION: should gracefully handle unique constraint violation on concurrent initial clicks", async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(mockSession);
      mockMagicLinkService.inspectMagicLink.mockResolvedValue({
        valid: true,
        scope: "CLASS_JOIN",
        profileId: "prof-imam-concurrent",
      });

      // Initially findUnique returns null (race window)
      mockPrisma.attendance.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: "att-created-by-peer",
          profileId: "prof-imam-concurrent",
          classSessionId: "session-test-01",
          joinCount: 1,
          status: "PRESENT",
        });

      // create throws P2002 Unique constraint failed
      const p2002Err: any = new Error(
        "Unique constraint failed on the fields: (`profileId`,`classSessionId`)",
      );
      p2002Err.code = "P2002";
      mockPrisma.attendance.create.mockRejectedValueOnce(p2002Err);
      mockPrisma.attendance.update.mockResolvedValueOnce({
        id: "att-created-by-peer",
        joinCount: 2,
        status: "PRESENT",
      });

      const res = await sessionService.recordAttendanceAndGetRedirectUrl(
        "session-test-01",
        "mock-token-concurrent",
      );

      expect(res.meetingUrl).toBe("https://zoom.us/j/9876543210");
      expect(res.joinCount).toBe(2);
      expect(mockPrisma.attendance.update).toHaveBeenCalled();
    });
  });

  describe("4. Post-Session Reconciliation (Present / Absent List)", () => {
    it("should generate the full Present/Absent list marking non-attendees as ABSENT", async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(mockSession);
      mockPrisma.profile.findMany.mockResolvedValue(mockProfiles);

      // prof-imam-01 attended; prof-imam-02 and prof-imam-03 did not click
      const existingAttendanceList = [
        {
          id: "att-01",
          classSessionId: "session-test-01",
          profileId: "prof-imam-01",
          status: "PRESENT",
          joinCount: 2,
          durationMinutes: 45,
          source: "MAGIC_LINK",
          attendedAt: new Date(),
          profile: mockProfiles[0],
        },
      ];

      mockPrisma.attendance.findMany.mockResolvedValue(existingAttendanceList);

      // When reconcileSession runs, it will create ABSENT records for prof-imam-02 and prof-imam-03
      mockPrisma.attendance.create.mockImplementation(({ data }: any) => {
        const prof = mockProfiles.find((p) => p.id === data.profileId);
        return Promise.resolve({
          id: `att-absent-${data.profileId}`,
          ...data,
          profile: prof,
        });
      });

      // Prepare summary response with 1 PRESENT and 2 ABSENT
      mockPrisma.classSession.findUnique.mockImplementation(
        ({ where: _where }: any) => {
          return Promise.resolve({
            ...mockSession,
            attendance: [
              ...existingAttendanceList,
              {
                id: "att-absent-02",
                classSessionId: "session-test-01",
                profileId: "prof-imam-02",
                status: "ABSENT",
                joinCount: 0,
                durationMinutes: 0,
                source: "RECONCILIATION",
                profile: mockProfiles[1],
              },
              {
                id: "att-absent-03",
                classSessionId: "session-test-01",
                profileId: "prof-imam-03",
                status: "ABSENT",
                joinCount: 0,
                durationMinutes: 0,
                source: "RECONCILIATION",
                profile: mockProfiles[2],
              },
            ],
          });
        },
      );

      const summary = await sessionService.reconcileSession("session-test-01");

      expect(summary.totalInvited).toBe(3);
      expect(summary.presentCount).toBe(1);
      expect(summary.absentCount).toBe(2);
      expect(summary.attendanceRate).toBe(33); // 1 out of 3 = 33%

      // Verify roster details
      const presentItem = summary.roster.find(
        (r) => r.profileId === "prof-imam-01",
      );
      expect(presentItem?.status).toBe("PRESENT");
      expect(presentItem?.joinCount).toBe(2);
      expect(presentItem?.meetsMinimumDuration).toBe(true); // 45 mins >= 30 min threshold

      const absentItem = summary.roster.find(
        (r) => r.profileId === "prof-imam-02",
      );
      expect(absentItem?.status).toBe("ABSENT");
      expect(absentItem?.joinCount).toBe(0);
    });
  });

  describe("5. Zoom Attendance Import & Cross-Check", () => {
    it("should cross-reference Zoom participant records by mobile and update duration", async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(mockSession);
      mockPrisma.profile.findMany.mockResolvedValue(mockProfiles);

      const existingRecord = {
        id: "att-01",
        classSessionId: "session-test-01",
        profileId: "prof-imam-01",
        status: "PRESENT",
        durationMinutes: 10,
        source: "MAGIC_LINK",
      };
      mockPrisma.attendance.findUnique.mockResolvedValue(existingRecord);

      const zoomExport = {
        records: [
          {
            mobile: "01711111111", // matches prof-imam-01
            duration_minutes: 55,
          },
          {
            user_email: "mahmud@example.com", // matches prof-imam-02
            duration_minutes: 40,
          },
          {
            user_name: "Unknown Guest",
            duration_minutes: 20,
          },
        ],
      };

      const result = await sessionService.importZoomAttendance(
        "session-test-01",
        zoomExport,
      );

      expect(result.success).toBe(true);
      expect(result.totalImported).toBe(3);
      expect(result.matchedCount).toBe(2);
      expect(result.unmatchedCount).toBe(1);

      // Verify duration updated to 55 minutes for prof-imam-01
      expect(mockPrisma.attendance.update).toHaveBeenCalledWith({
        where: { id: "att-01" },
        data: expect.objectContaining({
          durationMinutes: 55,
          source: "MAGIC_LINK+ZOOM",
        }),
      });
    });
  });

  describe("6. Automated Reminders (T-1 Day and T-1 Hour)", () => {
    it("should trigger T-1 day reminder when session is within 24 hours", async () => {
      const scheduledTomorrow = {
        ...mockSession,
        startTime: new Date(Date.now() + 22 * 60 * 60 * 1000), // 22 hours from now
        t1DaySent: false,
        t1HourSent: false,
      };

      mockPrisma.classSession.findMany.mockResolvedValue([scheduledTomorrow]);
      mockPrisma.profile.findMany.mockResolvedValue(mockProfiles);

      const res = await sessionService.processUpcomingSessionReminders();

      expect(res.t1DayDispatched).toBe(1);
      expect(mockPrisma.classSession.update).toHaveBeenCalledWith({
        where: { id: scheduledTomorrow.id },
        data: { t1DaySent: true },
      });
    });

    it("should trigger T-1 hour reminder when session is within 1 hour", async () => {
      const scheduledSoon = {
        ...mockSession,
        startTime: new Date(Date.now() + 45 * 60 * 1000), // 45 minutes from now
        t1DaySent: true,
        t1HourSent: false,
      };

      mockPrisma.classSession.findMany.mockResolvedValue([scheduledSoon]);
      mockPrisma.profile.findMany.mockResolvedValue(mockProfiles);

      const res = await sessionService.processUpcomingSessionReminders();

      expect(res.t1HourDispatched).toBe(1);
      expect(mockPrisma.classSession.update).toHaveBeenCalledWith({
        where: { id: scheduledSoon.id },
        data: { t1HourSent: true },
      });
    });
  });
});
