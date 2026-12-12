// Module: Trainee Onboarding & Multi-Event Scoping Unit Tests
// Purpose: Verifies event completion auto-onboarding, strict idempotency (zero duplicates),
//          single-participant completion, multi-event scoping, and admin backfill engine

import { describe, it, expect, vi, beforeEach } from "vitest";
import { TraineeOnboardingService } from "../trainee-onboarding.service";
import { CheckInService } from "../../check-in/check-in.service";
import { TraineeService } from "../trainee.service";
import { AudienceTargetingService } from "../../resource/audience-targeting.service";

describe("TraineeOnboardingService & Completion Scoping", () => {
  let onboardingService: TraineeOnboardingService;
  let checkInService: CheckInService;
  let traineeService: TraineeService;
  let audienceTargetingService: AudienceTargetingService;

  let mockPrisma: any;
  let mockCertificateService: any;
  let mockMagicLinkService: any;
  let mockNotificationService: any;

  const mockEventA = {
    id: "evt-test-a",
    title: "জাতীয় ইমাম সম্মেলন ২০২৬",
    state: "ONGOING",
    seats: 100,
    attendeeCount: 1,
    venue: "ঢাকা",
    duration: "২ দিন",
    createdAt: new Date("2026-10-01"),
    trainers: [{ id: "tr-1", name: "মাওলানা আহমাদুল্লাহ", bio: "চেয়ারম্যান" }],
  };

  const mockEventB = {
    id: "evt-test-b",
    title: "জুমুআ খুতবা কর্মশালা ২০২৬",
    state: "COMPLETED",
    seats: 50,
    attendeeCount: 1,
    venue: "চট্টগ্রাম",
    duration: "১ দিন",
    createdAt: new Date("2026-11-01"),
    trainers: [{ id: "tr-2", name: "ড. আবু বকর যাকারিয়া", bio: "গবেষক" }],
  };

  const mockProfile1 = {
    id: "prof-user-1",
    mobile: "+8801711000001",
    name: "আব্দুল আহাদ",
    email: "ahad@example.com",
    status: "ACTIVE",
    category: "USER",
    total_points: 350,
    metadata: {},
    checkIns: [],
    certificates: [],
    submissions: [],
  };

  const mockProfile2 = {
    id: "prof-user-2",
    mobile: "+8801711000002",
    name: "মুহাম্মদ বেলাল",
    email: "belal@example.com",
    status: "ACTIVE",
    category: "USER",
    total_points: 350,
    metadata: {},
    checkIns: [],
    certificates: [],
    submissions: [],
  };

  // Mock Notification logs store to track dispatched idempotency keys
  let notificationLogs: any[] = [];
  let profilesDb: Map<string, any>;
  let checkInsDb: any[];
  let certificatesDb: any[];

  beforeEach(() => {
    notificationLogs = [];
    profilesDb = new Map<string, any>([
      [mockProfile1.id, { ...mockProfile1, metadata: {} }],
      [mockProfile2.id, { ...mockProfile2, metadata: {} }],
    ]);
    checkInsDb = [
      {
        id: "ci-1",
        profileId: mockProfile1.id,
        eventId: mockEventA.id,
        status: "CHECKED_IN",
        profile: profilesDb.get(mockProfile1.id),
      },
    ];
    certificatesDb = [];

    let profSeq = 1;
    mockPrisma = {
      event: {
        findUnique: vi.fn().mockImplementation(({ where }) => {
          if (where.id === mockEventA.id) return Promise.resolve(mockEventA);
          if (where.id === mockEventB.id) return Promise.resolve(mockEventB);
          return Promise.resolve(null);
        }),
        update: vi.fn().mockImplementation(({ where, data }) => {
          if (where.id === mockEventA.id) {
            Object.assign(mockEventA, data);
            return Promise.resolve(mockEventA);
          }
          return Promise.resolve({ id: where.id, ...data });
        }),
      },
      profile: {
        findUnique: vi.fn().mockImplementation(({ where }) => {
          if (where.id)
            return Promise.resolve(profilesDb.get(where.id) || null);
          if (where.mobile) {
            for (const p of profilesDb.values()) {
              if (p.mobile === where.mobile) return Promise.resolve(p);
            }
          }
          return Promise.resolve(null);
        }),
        update: vi.fn().mockImplementation(({ where, data }) => {
          const existing = profilesDb.get(where.id) || {};
          const updated = {
            ...existing,
            ...data,
            metadata: {
              ...(existing.metadata || {}),
              ...(data.metadata || {}),
            },
          };
          profilesDb.set(where.id, updated);
          return Promise.resolve(updated);
        }),
        create: vi.fn().mockImplementation(({ data }) => {
          const newProfile = { id: `prof-new-${profSeq++}`, ...data };
          profilesDb.set(newProfile.id, newProfile);
          return Promise.resolve(newProfile);
        }),
      },
      checkIn: {
        findMany: vi.fn().mockImplementation(({ where }) => {
          return Promise.resolve(
            checkInsDb.filter((ci) => ci.eventId === where.eventId),
          );
        }),
        findUnique: vi.fn().mockImplementation(({ where }) => {
          const { profileId, eventId } = where.profileId_eventId || {};
          return Promise.resolve(
            checkInsDb.find(
              (ci) => ci.profileId === profileId && ci.eventId === eventId,
            ) || null,
          );
        }),
        create: vi.fn().mockImplementation(({ data }) => {
          const item = { id: `ci-${Date.now()}`, ...data };
          checkInsDb.push(item);
          return Promise.resolve(item);
        }),
        upsert: vi.fn().mockImplementation(({ where, update, create }) => {
          const { profileId, eventId } = where.profileId_eventId || {};
          let item = checkInsDb.find(
            (ci) => ci.profileId === profileId && ci.eventId === eventId,
          );
          if (item) {
            Object.assign(item, update);
          } else {
            item = { id: `ci-${Date.now()}`, ...create };
            checkInsDb.push(item);
          }
          return Promise.resolve(item);
        }),
        count: vi
          .fn()
          .mockImplementation(() => Promise.resolve(checkInsDb.length)),
      },
      certificate: {
        findMany: vi.fn().mockImplementation(({ where }) => {
          return Promise.resolve(
            certificatesDb.filter((c) => c.eventId === where.eventId),
          );
        }),
        findUnique: vi.fn().mockImplementation(({ where }) => {
          if (where.profileId_eventId) {
            const { profileId, eventId } = where.profileId_eventId;
            return Promise.resolve(
              certificatesDb.find(
                (c) => c.profileId === profileId && c.eventId === eventId,
              ) || null,
            );
          }
          return Promise.resolve(null);
        }),
      },
      notificationLog: {
        findFirst: vi.fn().mockImplementation(({ where }) => {
          if (where.idempotencyKey) {
            return Promise.resolve(
              notificationLogs.find(
                (n) => n.idempotencyKey === where.idempotencyKey,
              ) || null,
            );
          }
          return Promise.resolve(null);
        }),
        findUnique: vi.fn().mockImplementation(({ where }) => {
          if (where.idempotencyKey) {
            return Promise.resolve(
              notificationLogs.find(
                (n) => n.idempotencyKey === where.idempotencyKey,
              ) || null,
            );
          }
          return Promise.resolve(null);
        }),
        create: vi.fn().mockImplementation(({ data }) => {
          if (
            notificationLogs.some(
              (n) => n.idempotencyKey === data.idempotencyKey,
            )
          ) {
            const error: any = new Error("Unique constraint violation");
            error.code = "P2002";
            throw error;
          }
          notificationLogs.push(data);
          return Promise.resolve(data);
        }),
      },
      resource: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      eventInvitation: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };

    mockCertificateService = {
      bulkIssueEventCertificates: vi
        .fn()
        .mockResolvedValue({ newlyIssuedCount: 1 }),
      issueCertificate: vi.fn().mockResolvedValue({
        id: "cert-1",
        certificateNumber: "ASF-CERT-2026-001",
      }),
    };

    mockMagicLinkService = {
      createMagicLink: vi.fn().mockResolvedValue({
        rawToken: "mock-secure-raw-token-123",
        tokenHash: "mock-sha256-hash",
        shortUrl: "http://localhost:3000/magic/mock-secure-raw-token-123",
      }),
    };

    mockNotificationService = {
      send: vi.fn().mockImplementation(async (payload, options) => {
        if (options.idempotencyKey) {
          const exists = notificationLogs.some(
            (n) => n.idempotencyKey === options.idempotencyKey,
          );
          if (exists) {
            return { message: "Already sent (idempotent)", skipped: true };
          }
          notificationLogs.push({
            idempotencyKey: options.idempotencyKey,
            receiverId: payload.to,
            templateId: payload.templateId,
            status: "QUEUED",
          });
        }
        return { message: "Queued", skipped: false };
      }),
    };

    onboardingService = new TraineeOnboardingService(
      mockPrisma,
      mockCertificateService,
      mockMagicLinkService,
      mockNotificationService,
    );

    checkInService = new CheckInService(
      mockPrisma,
      mockCertificateService,
      onboardingService,
    );

    audienceTargetingService = new AudienceTargetingService(mockPrisma);
    traineeService = new TraineeService(mockPrisma, audienceTargetingService);
  });

  describe("1. Event Completion & Trainee Onboarding Trigger", () => {
    it("should transition event state to COMPLETED, issue certs, and dispatch single onboarding message", async () => {
      const result = await checkInService.completeEvent(mockEventA.id);

      expect(result.state).toBe("COMPLETED");
      expect(
        mockCertificateService.bulkIssueEventCertificates,
      ).toHaveBeenCalledWith(mockEventA.id);
      expect(mockMagicLinkService.createMagicLink).toHaveBeenCalledTimes(1);
      expect(mockNotificationService.send).toHaveBeenCalledTimes(1);

      // Verify profile metadata updated to trainee & portal_enabled (never is_verified_imam)
      const updatedProfile = profilesDb.get(mockProfile1.id);
      expect(updatedProfile.portal_enabled).toBe(true);
      expect(updatedProfile.is_verified_imam).not.toBe(true);
      expect(updatedProfile.metadata.isTrainee).toBe(true);
      expect(updatedProfile.metadata.completedEventIds).toContain(
        mockEventA.id,
      );
      expect(updatedProfile.metadata.onboardedEventIds).toContain(
        mockEventA.id,
      );
      expect(updatedProfile.metadata.onboardedAt).toBeDefined();
    });

    it("STRICT IDEMPOTENCY: should send exactly ONE message even when completeEvent is called multiple times", async () => {
      // First completion call
      await checkInService.completeEvent(mockEventA.id);
      expect(mockNotificationService.send).toHaveBeenCalledTimes(1);

      // Second completion call (e.g. admin clicks complete again)
      await checkInService.completeEvent(mockEventA.id);

      // Third completion call
      await checkInService.completeEvent(mockEventA.id);

      // MUST NOT send duplicate messages! Still exactly 1 call to send
      expect(mockNotificationService.send).toHaveBeenCalledTimes(1);
      expect(notificationLogs.length).toBe(1);
      expect(notificationLogs[0].idempotencyKey).toBe(
        `onboarding-${mockProfile1.id}-${mockEventA.id}`,
      );
    });
  });

  describe("2. Single Participant Completion", () => {
    it("should complete and onboard an individual participant without duplicate dispatch", async () => {
      const result = await checkInService.completeParticipant(
        mockEventA.id,
        mockProfile2.id,
      );

      expect(result.success).toBe(true);
      expect(mockCertificateService.issueCertificate).toHaveBeenCalledTimes(1);
      expect(mockNotificationService.send).toHaveBeenCalledTimes(1);

      // Verify profile has portal_enabled without modifying is_verified_imam
      const updated = profilesDb.get(mockProfile2.id);
      expect(updated.portal_enabled).toBe(true);
      expect(updated.is_verified_imam).not.toBe(true);
      expect(updated.metadata.isTrainee).toBe(true);
      expect(updated.metadata.completedEventIds).toContain(mockEventA.id);

      // Calling completeParticipant again for the same person & event must NOT send another message
      const secondCall: any = await checkInService.completeParticipant(
        mockEventA.id,
        mockProfile2.id,
      );
      expect(secondCall.alreadyOnboarded).toBe(true);
      expect(mockNotificationService.send).toHaveBeenCalledTimes(1);
    });
  });

  describe("3. Multi-Event Access Scoping", () => {
    it("should aggregate multiple completed events under one trainee profile in getTrainings", async () => {
      // Setup Profile 1 with check-ins for Event A and Event B
      const p1 = profilesDb.get(mockProfile1.id);
      p1.checkIns = [
        { eventId: mockEventA.id, event: mockEventA },
        { eventId: mockEventB.id, event: mockEventB },
      ];
      p1.metadata = { completedEventIds: [mockEventA.id, mockEventB.id] };

      const trainingsData = await traineeService.getTrainings(mockProfile1.id);
      expect(trainingsData.trainings.length).toBe(2);

      const eventIds = trainingsData.trainings.map((t) => t.id);
      expect(eventIds).toContain(mockEventA.id);
      expect(eventIds).toContain(mockEventB.id);

      // Event A completed state verification
      const trainA = trainingsData.trainings.find(
        (t) => t.id === mockEventA.id,
      );
      expect(trainA?.progress).toBe(100);
      expect(trainA?.status).toBe("সম্পন্ন");
    });

    it("should allow resource access only to cohort participants and reject non-participants", async () => {
      // Profile 1 participated in Event A
      const p1 = profilesDb.get(mockProfile1.id);
      p1.checkIns = [{ eventId: mockEventA.id, event: mockEventA }];
      p1.submissions = [];

      // Resource restricted to Event A
      const authResultA = await audienceTargetingService.isProfileAuthorized(
        mockProfile1.id,
        {
          eventIds: [mockEventA.id],
        },
      );
      expect(authResultA.authorized).toBe(true);

      // Resource restricted to Event B (Profile 1 did NOT attend Event B)
      const authResultB = await audienceTargetingService.isProfileAuthorized(
        mockProfile1.id,
        {
          eventIds: [mockEventB.id],
        },
      );
      expect(authResultB.authorized).toBe(false);
      expect(authResultB.reason).toContain("not registered or participated");
    });

    it("should filter out cohort-scoped resources from getResources for non-participants", async () => {
      const p1 = profilesDb.get(mockProfile1.id);
      p1.checkIns = [{ eventId: mockEventA.id, event: mockEventA }];
      p1.submissions = [];

      mockPrisma.resource.findMany.mockResolvedValue([
        {
          id: "res-general",
          title: "উন্মুক্ত খুতবা সংকলন",
          type: "KHUTBA_PDF",
          topic: "দাওয়াহ",
          publishDate: new Date(),
          fileUrl: "/uploads/res1.pdf",
          isPublished: true,
          audienceCriteria: {}, // Public to all active trainees
        },
        {
          id: "res-event-a",
          title: "ইমাম সম্মেলন ২০২৬ বিশেষ সিলেবাস",
          type: "BOOK_PDF",
          topic: "ফিকহ",
          publishDate: new Date(),
          fileUrl: "/uploads/res2.pdf",
          isPublished: true,
          audienceCriteria: { eventIds: [mockEventA.id] }, // Only Event A
        },
        {
          id: "res-event-b",
          title: "খুতবা কর্মশালা বিশেষ গাইড",
          type: "BOOK_PDF",
          topic: "খুতবা",
          publishDate: new Date(),
          fileUrl: "/uploads/res3.pdf",
          isPublished: true,
          audienceCriteria: { eventIds: [mockEventB.id] }, // Only Event B
        },
      ]);

      const resList = await traineeService.getResources(
        undefined,
        undefined,
        mockProfile1.id,
      );
      expect(resList.items.length).toBe(2);
      const returnedIds = resList.items.map((i) => i.id);
      expect(returnedIds).toContain("res-general");
      expect(returnedIds).toContain("res-event-a");
      expect(returnedIds).not.toContain("res-event-b"); // Event B resource is strictly hidden!
    });
  });

  describe("4. Admin Backfill Tool Engine", () => {
    it("should bulk import past trainees, upsert profiles, issue certs, and dispatch single onboarding", async () => {
      const backfillPayload = {
        eventId: mockEventA.id,
        trainees: [
          {
            mobile: "01799887711", // Needs normalization to +8801799887711
            name: "মাওলানা তাকী উসমানী",
            email: "taqi@example.com",
            grade: "উত্তীর্ণ (A+)",
          },
          {
            mobile: "+8801899887722",
            name: "মুফতি তারেক জামিল",
            grade: "উত্তীর্ণ (A)",
          },
        ],
      };

      const result = await onboardingService.backfillTrainees(backfillPayload);

      expect(result.total).toBe(2);
      expect(result.imported).toBe(2);
      expect(result.onboardingDispatched).toBe(2);
      expect(result.errors.length).toBe(0);

      // Verify profiles were created with normalized mobile
      const p1 = Array.from(profilesDb.values()).find(
        (p) => p.mobile === "+8801799887711",
      );
      expect(p1).toBeDefined();
      expect(p1.portal_enabled).toBe(true);
      expect(p1.portal_enabled_reason).toBe("backfill");
      expect(p1.is_verified_imam).not.toBe(true);
      expect(p1.metadata.isTrainee).toBe(true);
      expect(p1.metadata.backfilled).toBe(true);

      // STRICT IDEMPOTENCY: Re-running backfill for the same trainees must skip duplicate dispatches
      const secondBackfill =
        await onboardingService.backfillTrainees(backfillPayload);
      expect(secondBackfill.imported).toBe(2);
      expect(secondBackfill.onboardingDispatched).toBe(0); // 0 new dispatches!
      expect(secondBackfill.skippedDuplicates).toBe(2); // 2 duplicates skipped!
      expect(mockNotificationService.send).toHaveBeenCalledTimes(2); // Total remains 2, no new sends!
    });

    it("should catch invalid mobile numbers and return structured error diagnostics", async () => {
      const invalidPayload = {
        eventId: mockEventA.id,
        trainees: [
          {
            mobile: "invalid-number-123",
            name: "ভুল নম্বর টেস্ট",
          },
        ],
      };

      const result = await onboardingService.backfillTrainees(invalidPayload);
      expect(result.imported).toBe(0);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain("Mobile number invalid");
    });
  });
});
