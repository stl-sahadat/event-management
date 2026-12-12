// Test: Online Event Type Test Suite
// Purpose: Test automated virtual meeting provisioning, online registration, tracked join attendance, recording access, and digital certificate issuance
// Key Features: Multi-platform room generation (Zoom/Meet/Jitsi), ClassSession linkage, zero-friction attendance logging, and Certificate module integration

import { describe, it, expect, vi, beforeEach } from "vitest";
import { EventsService } from "../events.service";
import { MeetingProvisionerService } from "../meeting-provisioner.service";
import { CertificateService } from "../../certificate/certificate.service";

describe("Online Event Lifecycle & Virtual Session Test Suite", () => {
  let eventsService: EventsService;
  let meetingProvisioner: MeetingProvisionerService;
  let certificateService: CertificateService;
  let fakePrisma: any;

  beforeEach(() => {
    fakePrisma = {
      event: {
        create: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
      },
      classSession: {
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      attendance: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        upsert: vi.fn(),
      },
      certificate: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        createMany: vi.fn(),
        count: vi.fn().mockResolvedValue(10),
      },
      certificateTemplate: {
        findFirst: vi.fn().mockResolvedValue({
          id: "tpl-default-1",
          wording: "সনদপত্র",
          signatoryName: "মাওলানা আহমাদুল্লাহ",
          signatoryTitle: "চেয়ারম্যান",
        }),
      },
      checkIn: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
      },
      formSubmission: {
        findFirst: vi.fn().mockResolvedValue({ id: "sub-online-1" }),
      },
      eventInvitation: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: "audit-1" }),
      },
    };

    meetingProvisioner = new MeetingProvisionerService(fakePrisma as any);
    eventsService = new EventsService(
      fakePrisma as any,
      undefined,
      meetingProvisioner,
      {
        del: vi.fn().mockResolvedValue(undefined),
        get: vi.fn(),
        set: vi.fn(),
      } as any,
    );
    certificateService = new CertificateService(
      fakePrisma as any,
      {
        generateCertificatePdf: vi.fn().mockResolvedValue(Buffer.from("pdf")),
      } as any,
    );
  });

  describe("1. Meeting Provisioner & Multi-Platform Room Creation", () => {
    it("should provision a Zoom meeting room with meeting ID and passcode and link ClassSession", async () => {
      fakePrisma.classSession.findFirst.mockResolvedValue(null);
      fakePrisma.classSession.create.mockResolvedValue({
        id: "sess-zoom-1",
        eventId: "evt-online-1",
        title: "অনলাইন দাওয়াহ কর্মশালা",
      });

      const result = await meetingProvisioner.provisionMeeting({
        eventId: "evt-online-1",
        title: "অনলাইন দাওয়াহ কর্মশালা",
        platform: "ZOOM",
      });

      expect(result.meetingPlatform).toBe("ZOOM");
      expect(result.meetingUrl).toMatch(
        /^https:\/\/zoom\.us\/j\/\d+\?pwd=[A-Z0-9]+$/,
      );
      expect(result.meetingPassword).toBeTruthy();
      expect(result.classSessionId).toBe("sess-zoom-1");

      expect(fakePrisma.classSession.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            eventId: "evt-online-1",
            type: "ONLINE",
            platform: "ZOOM",
          }),
        }),
      );
    });

    it("should provision a Jitsi meeting room with clean slug and numeric PIN", async () => {
      fakePrisma.classSession.findFirst.mockResolvedValue(null);
      fakePrisma.classSession.create.mockResolvedValue({
        id: "sess-jitsi-1",
        eventId: "evt-online-2",
        title: "Quarterly Review",
      });

      const result = await meetingProvisioner.provisionMeeting({
        eventId: "evt-online-2",
        title: "Quarterly Review",
        platform: "JITSI",
      });

      expect(result.meetingPlatform).toBe("JITSI");
      expect(result.meetingUrl).toContain(
        "https://meet.jit.si/as-sunnah-quarterly-review-",
      );
      expect(result.meetingPassword).toMatch(/^\d{6}$/);
    });

    it("should provision a Google Meet room with standard dash pattern", async () => {
      fakePrisma.classSession.findFirst.mockResolvedValue(null);
      fakePrisma.classSession.create.mockResolvedValue({
        id: "sess-meet-1",
        eventId: "evt-online-3",
        title: "Skill Session",
      });

      const result = await meetingProvisioner.provisionMeeting({
        eventId: "evt-online-3",
        title: "Skill Session",
        platform: "GOOGLE_MEET",
      });

      expect(result.meetingPlatform).toBe("GOOGLE_MEET");
      expect(result.meetingUrl).toMatch(
        /^https:\/\/meet\.google\.com\/[a-z0-9]+-[a-z0-9]+-[a-z0-9]+$/,
      );
    });
  });

  describe("2. Event Creation Hook for Online Events", () => {
    it("should automatically provision meeting URL and credentials when creating an online event", async () => {
      const initialCreatedEvent = {
        id: "evt-auto-1",
        title: "ভার্চুয়াল সিরাত সম্মেলন",
        isOnline: true,
        meetingUrl: null,
        scheduleStart: new Date("2026-12-01T10:00:00Z"),
        scheduleEnd: new Date("2026-12-01T12:00:00Z"),
        state: "DRAFT",
      };

      fakePrisma.event.create.mockResolvedValue(initialCreatedEvent);
      fakePrisma.classSession.findFirst.mockResolvedValue(null);
      fakePrisma.classSession.create.mockResolvedValue({ id: "sess-auto-1" });

      fakePrisma.event.update.mockImplementation((args: any) =>
        Promise.resolve({ ...initialCreatedEvent, ...args.data }),
      );

      const created = await eventsService.create({
        title: "ভার্চুয়াল সিরাত সম্মেলন",
        type: "ONLINE",
        isOnline: true,
        autoCreateMeeting: true,
        scheduleStart: new Date("2026-12-01T10:00:00Z"),
        scheduleEnd: new Date("2026-12-01T12:00:00Z"),
      } as any);

      expect(created.isOnline).toBe(true);
      expect(created.meetingUrl).toBeTruthy();
      expect(created.meetingPassword).toBeTruthy();
      expect(fakePrisma.event.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "evt-auto-1" },
          data: expect.objectContaining({
            meetingUrl: expect.stringContaining("https://"),
            meetingPlatform: "ZOOM",
          }),
        }),
      );
    });

    it("should NOT generate virtual meeting credentials for standard offline events", async () => {
      const offlineEvent = {
        id: "evt-offline-1",
        title: "ইন-পার্সন কর্মশালা",
        isOnline: false,
        meetingUrl: null,
        venue: "আস্-সুন্নাহ মিলনায়তন",
        state: "DRAFT",
      };

      fakePrisma.event.create.mockResolvedValue(offlineEvent);

      const created = await eventsService.create({
        title: "ইন-পার্সন কর্মশালা",
        type: "WORKSHOP",
        isOnline: false,
      } as any);

      expect(created.isOnline).toBe(false);
      expect(fakePrisma.event.update).not.toHaveBeenCalled();
    });
  });

  describe("3. Tracked Join & Automated Attendance Logging", () => {
    it("should record attendance with PRESENT status, timestamps, and increment join count", async () => {
      fakePrisma.event.findUnique.mockResolvedValue({
        id: "evt-live-1",
        title: "অনলাইন ক্লাস",
        isOnline: true,
        meetingUrl: "https://zoom.us/j/8123456789?pwd=SECRET",
        meetingPassword: "SECRET",
        meetingPlatform: "ZOOM",
        scheduleStart: new Date(),
        scheduleEnd: new Date(),
        classSessions: [{ id: "sess-live-1" }],
      });

      fakePrisma.attendance.findFirst = vi.fn().mockResolvedValue(null);
      fakePrisma.attendance.upsert.mockResolvedValue({
        id: "att-1",
        profileId: "prof-trainee-1",
        classSessionId: "sess-live-1",
        status: "PRESENT",
      });

      const joinResult = await eventsService.recordOnlineAttendanceAndJoin(
        "evt-live-1",
        "prof-trainee-1",
      );

      expect(joinResult.attended).toBe(true);
      expect(joinResult.meetingUrl).toBe(
        "https://zoom.us/j/8123456789?pwd=SECRET",
      );
      expect(fakePrisma.attendance.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            profileId_classSessionId: {
              profileId: "prof-trainee-1",
              classSessionId: "sess-live-1",
            },
          },
          create: expect.objectContaining({
            profileId: "prof-trainee-1",
            classSessionId: "sess-live-1",
            status: "PRESENT",
          }),
          update: expect.objectContaining({
            status: "PRESENT",
            joinCount: { increment: 1 },
          }),
        }),
      );
    });
  });

  describe("4. Session Recording Link Management", () => {
    it("should update session recording link and notes for portal consumption", async () => {
      fakePrisma.event.findUnique.mockResolvedValue({
        id: "evt-rec-1",
        title: "লাইভ ওয়েবিনার",
        recordingUrl: null,
      });

      fakePrisma.event.update.mockResolvedValue({
        id: "evt-rec-1",
        title: "লাইভ ওয়েবিনার",
        recordingUrl: "https://youtube.com/watch?v=unlisted-rec-123",
        recordingNotes: "পাসকোড: as-sunnah-2026",
      });

      const updated = await eventsService.updateRecording(
        "evt-rec-1",
        "https://youtube.com/watch?v=unlisted-rec-123",
        "পাসকোড: as-sunnah-2026",
      );

      expect(updated.recordingUrl).toBe(
        "https://youtube.com/watch?v=unlisted-rec-123",
      );
      expect(updated.recordingNotes).toBe("পাসকোড: as-sunnah-2026");
      expect(fakePrisma.event.update).toHaveBeenCalledWith({
        where: { id: "evt-rec-1" },
        data: {
          recordingUrl: "https://youtube.com/watch?v=unlisted-rec-123",
          recordingNotes: "পাসকোড: as-sunnah-2026",
        },
      });
    });
  });

  describe("5. Digital Certificate Issuance for Online Attendees", () => {
    it("should issue certificates to all participants with verified online attendance", async () => {
      const eventId = "evt-online-cert-1";

      fakePrisma.event.findUnique.mockResolvedValue({
        id: eventId,
        title: "অনলাইন দাওয়াহ মাস্টারক্লাস",
      });

      fakePrisma.attendance.findMany.mockResolvedValue([
        {
          id: "att-1",
          profileId: "prof-att-1",
          status: "PRESENT",
          profile: { id: "prof-att-1", name: "মুহাম্মদ আব্দুল্লাহ" },
        },
        {
          id: "att-2",
          profileId: "prof-att-2",
          status: "PRESENT",
          profile: { id: "prof-att-2", name: "ইমাম হোসাইন" },
        },
      ]);

      fakePrisma.certificate.findMany.mockResolvedValue([]);
      fakePrisma.certificate.createMany.mockResolvedValue({ count: 2 });

      const issueResult =
        await certificateService.issueCertificatesForOnlineAttendees(
          eventId,
          "admin-user-1",
        );

      expect(issueResult.eventId).toBe(eventId);
      expect(issueResult.totalAttendees).toBe(2);
      expect(issueResult.newlyIssuedCount).toBe(2);
      expect(fakePrisma.certificate.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({
              eventId,
              profileId: "prof-att-1",
              traineeName: "মুহাম্মদ আব্দুল্লাহ",
              status: "VALID",
            }),
            expect.objectContaining({
              eventId,
              profileId: "prof-att-2",
              traineeName: "ইমাম হোসাইন",
              status: "VALID",
            }),
          ]),
        }),
      );
      expect(fakePrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            adminId: "admin-user-1",
            action: "ONLINE_EVENT_CERTIFICATES_ISSUED",
          }),
        }),
      );
    });
  });
});
