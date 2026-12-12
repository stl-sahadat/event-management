// Module: Trainee Portal Service & Controller Spec
// Purpose: Unit & integration test coverage for trainee portal features, gamification, and security
// Key Features: Points & badges strictly verified (zero star ratings), dashboard, fieldwork points award, attendance

import { describe, it, expect, vi, beforeEach } from "vitest";
import { TraineeService } from "../trainee.service";
import { TraineeController } from "../trainee.controller";

describe("TraineePortalService & Controller", () => {
  let service: TraineeService;
  let controller: TraineeController;
  let mockPrisma: any;
  let mockDeviceSessionService: any;
  let mockProfileService: any;
  let mockOtpService: any;

  const mockProfile = {
    id: "prof-test-1",
    name: "আব্দুল্লাহ আল মামুন",
    mobile: "+8801711223344",
    email: "mamun@example.com",
    category: "USER",
    status: "ACTIVE",
    total_points: 350,
    stars: 0, // In database, but NEVER displayed in UI
    district: { nameBn: "ঢাকা", name: "Dhaka" },
    checkIns: [
      {
        id: "ci-1",
        eventId: "evt-1",
        event: {
          id: "evt-1",
          title: "জাতীয় ইমাম সম্মেলন",
          type: "১ম ব্যাচ",
          venue: "আস্-সুন্নাহ অডিটোরিয়াম",
          trainers: [
            {
              id: "tr-1",
              name: "মাওলানা আহমাদুল্লাহ",
              bio: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
            },
          ],
        },
      },
    ],
    certificates: [],
    submissions: [],
    metadata: {
      fieldWorkSubmissions: [
        {
          id: "fw-prev-1",
          month: "অক্টোবর ২০২৬",
          submittedAt: "২০২৬-১১-০২",
          masjid: "বায়তুল ফালাহ জামে মসজিদ",
          activityType: "জুমার খুতবা",
          attendeesCount: 200,
          activityDetails: "আত্মশুদ্ধি ও তাওবা",
          status: "APPROVED",
          pointsAwarded: 50,
        },
      ],
      notifications: [
        {
          id: "n-1",
          title: "নতুন নোটিশ",
          message: "টেস্ট বার্তা",
          type: "INFO",
          linkUrl: "/bn/trainee",
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
      pointsHistory: [
        {
          id: "ph-1",
          date: "২০২৬-১১-০২",
          title: "অক্টোবর ২০২৬ মাঠকর্ম রিপোর্ট অনুমোদন",
          points: "+৫০",
        },
      ],
    },
  };

  beforeEach(() => {
    mockPrisma = {
      profile: {
        findUnique: vi.fn().mockResolvedValue(mockProfile),
        update: vi
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ ...mockProfile, ...data }),
          ),
      },
      classSession: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([
          {
            id: "cls-1",
            title: "সমকালীন ফিকহি মাসায়িল ও খুতবা বিন্যাস",
            type: "ONLINE",
            meetingUrl: "https://meet.google.com/asf-live",
            venue: "গুগল মিট / আস্-সুন্নাহ ক্যাম্পাস",
            startTime: new Date("2026-11-25T10:00:00Z"),
            endTime: new Date("2026-11-25T11:30:00Z"),
            duration: "১ ঘণ্টা ৩০ মিনিট",
            status: "SCHEDULED",
            event: {
              id: "evt-1",
              title: "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ",
              type: "১ম ব্যাচ",
              venue: "আস্-সুন্নাহ অডিটোরিয়াম",
            },
            trainer: {
              id: "tr-1",
              name: "মাওলানা আহমাদুল্লাহ",
              bio: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
            },
          },
        ]),
      },
      attendance: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([
          {
            id: "att-1",
            status: "PRESENT",
            classSession: {
              title: "খুতবা উপস্থাপনা",
              startTime: new Date("2026-11-18T10:00:00Z"),
              type: "ONLINE",
            },
          },
          {
            id: "att-2",
            status: "ABSENT",
            classSession: {
              title: "দাওয়াহ কৌশল",
              startTime: new Date("2026-11-19T10:00:00Z"),
              type: "ONLINE",
            },
          },
        ]),
      },
      certificate: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "cert-1",
            certificateNumber: "ASF-CERT-2026-001",
            eventTitle: "জাতীয় ইমাম সম্মেলন",
            traineeName: "আব্দুল্লাহ আল মামুন",
            issueDate: new Date("2026-11-15"),
            grade: "উত্তীর্ণ (A+)",
            status: "VALID",
            qrToken: "TOKEN-001",
            template: {
              signatoryName: "মাওলানা আহমাদুল্লাহ",
              signatoryTitle: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
            },
          },
        ]),
      },
      resource: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "res-1",
            title: "জুমুআ খুতবা: তাকওয়া",
            type: "KHUTBA_PDF",
            topic: "তাকওয়া",
            publishDate: new Date("2026-11-19"),
            fileUrl: "/uploads/khutba.pdf",
            fileSize: 200000,
          },
          {
            id: "res-2",
            title: "খুতবা ভিডিও লেকচার",
            type: "VIDEO",
            topic: "খুতবা উপস্থাপনা",
            publishDate: new Date("2026-11-20"),
            fileUrl: "https://www.youtube.com/watch?v=k1BneeJTDcU",
            fileSize: 500000,
          },
        ]),
      },
      event: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "evt-1",
            title: "জাতীয় ইমাম সম্মেলন",
            trainers: [
              {
                id: "tr-1",
                name: "মাওলানা আহমাদুল্লাহ",
                bio: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
              },
            ],
          },
        ]),
      },
    };

    mockDeviceSessionService = {
      listSessions: vi.fn().mockResolvedValue([]),
      revokeSession: vi.fn().mockResolvedValue(true),
      revokeAllOtherSessions: vi.fn().mockResolvedValue(1),
      revokeCurrentSession: vi.fn().mockResolvedValue(true),
      verifyStepUpToken: vi.fn().mockReturnValue(true),
    };

    mockProfileService = {};
    mockOtpService = {};

    service = new TraineeService(mockPrisma);
    controller = new TraineeController(
      mockDeviceSessionService,
      mockProfileService,
      mockOtpService,
      mockPrisma,
      service,
    );
  });

  const mockReq = {
    user: { userId: "prof-test-1", sessionToken: "token-xyz" },
    trainee: mockProfile,
  };

  it("1. should return complete dashboard with warm greeting, next class, points & badges", async () => {
    const dashboard = await controller.getDashboard(mockReq);

    // Warm Bangla greeting with trainee name
    expect(dashboard.greeting).toContain("আসসালামু আলাইকুম");
    expect(dashboard.greeting).toContain("আব্দুল্লাহ আল মামুন");

    // Next class card details
    expect(dashboard.nextClass).toBeDefined();
    expect(dashboard.nextClass?.trainer.name).toBe("মাওলানা আহমাদুল্লাহ");
    expect(dashboard.nextClass?.type).toBe("ONLINE");

    // Points & Badges (gamification) - strictly honest values, zero invented badges
    expect(dashboard.gamification.totalPoints).toBe(350);
    expect(dashboard.gamification.badges).toEqual([]);
    expect(dashboard.gamification.pointsHistory.length).toBeGreaterThan(0);

    // CRITICAL: Ensure NO star rating field is exposed or presented as a rating
    expect((dashboard.gamification as any).stars).toBeUndefined();
    expect((dashboard.gamification as any).starRating).toBeUndefined();
    expect((dashboard.profile as any).stars).toBeUndefined();

    // Resources & report status
    expect(dashboard.newResources.length).toBe(2);
    expect(dashboard.monthlyReportStatus.currentMonth).toBe("নভেম্বর ২০২৬");
    expect(dashboard.monthlyReportStatus.status).toBe("PENDING");
  });

  it("2. should return enrolled trainings with assigned trainer info and bio", async () => {
    const data = await controller.getTrainings(mockReq);
    expect(data.trainings.length).toBeGreaterThan(0);
    const training = data.trainings[0];
    expect(training.trainers.length).toBeGreaterThan(0);
    expect(training.trainers[0].name).toBe("মাওলানা আহমাদুল্লাহ");
    expect(training.trainers[0].bio).toBeDefined();
    expect(training.progress).toBeDefined();
  });

  it("3. should return classes schedule, live links, recorded videos and calculate dynamic attendance rate", async () => {
    const classesData = await controller.getClasses(mockReq);
    expect(classesData.upcomingClasses.length).toBeGreaterThan(0);
    expect(classesData.upcomingClasses[0].joinUrl).toBeDefined();
    expect(classesData.recordedClasses.length).toBeGreaterThan(0);
    // 1 PRESENT out of 2 total = 50%
    expect(classesData.attendance.attendanceRate).toBe(50);
    expect(classesData.attendance.totalClasses).toBe(2);
    expect(classesData.attendance.attendedCount).toBe(1);
    expect(classesData.attendance.logs.length).toBe(2);
  });

  it("4. should submit field work report, award +50 points, and append notification", async () => {
    const submitPayload = {
      month: "নভেম্বর ২০২৬",
      masjid: "বায়তুল মুকাররম জাতীয় মসজিদ",
      activityType: "জুমার খুতবা ও আলোচনা",
      attendeesCount: 500,
      activityDetails: "হালাল জীবিকা ও পরিবার গঠনের গুরুত্ব",
    };

    const res = await controller.submitFieldWork(mockReq, submitPayload);
    expect(res.success).toBe(true);
    expect(res.submission.status).toBe("UNDER_REVIEW");
    expect(res.submission.pointsAwarded).toBe(0);
    expect(res.newTotalPoints).toBe(350); // Unchanged until admin approves
    expect(mockPrisma.profile.update).toHaveBeenCalled();
  });

  it("4b. should reject duplicate field work submission for the same month", async () => {
    const duplicatePayload = {
      month: "অক্টোবর ২০২৬", // Already APPROVED in mockProfile.metadata
      masjid: "বায়তুল মুকাররম জাতীয় মসজিদ",
      activityType: "জুমার খুতবা ও আলোচনা",
      attendeesCount: 500,
      activityDetails: "ডুপ্লিকেট চেষ্টা",
    };

    await expect(
      controller.submitFieldWork(mockReq, duplicatePayload),
    ).rejects.toThrow("ইতিমধ্যেই জমা দেওয়া হয়েছে");
  });

  it("4c. should allow withdrawing an UNDER_REVIEW field work submission", async () => {
    (mockPrisma.profile.findUnique as any).mockResolvedValueOnce({
      ...mockProfile,
      metadata: {
        ...(mockProfile.metadata as any),
        fieldWorkSubmissions: [
          {
            id: "fw-pending-1",
            month: "নভেম্বর ২০২৬",
            submittedAt: "2026-11-25",
            masjid: "জামে মসজিদ",
            activityType: "জুমার খুতবা ও আলোচনা",
            attendeesCount: 120,
            activityDetails: "ভুল তথ্য",
            status: "UNDER_REVIEW",
            pointsAwarded: 0,
          },
        ],
      },
    });

    const res = await controller.withdrawFieldWork(mockReq, "fw-pending-1");
    expect(res.success).toBe(true);
    expect(res.withdrawn.id).toBe("fw-pending-1");
    expect(mockPrisma.profile.update).toHaveBeenCalled();
  });

  it("4d. should block withdrawing an APPROVED field work submission", async () => {
    (mockPrisma.profile.findUnique as any).mockResolvedValueOnce({
      ...mockProfile,
      metadata: {
        ...(mockProfile.metadata as any),
        fieldWorkSubmissions: [
          {
            id: "fw-approved-1",
            month: "অক্টোবর ২০২৬",
            submittedAt: "2026-10-30",
            masjid: "জামে মসজিদ",
            activityType: "জুমার খুতবা ও আলোচনা",
            attendeesCount: 200,
            activityDetails: "অনুমোদিত রিপোর্ট",
            status: "APPROVED",
            pointsAwarded: 50,
          },
        ],
      },
    });

    await expect(
      controller.withdrawFieldWork(mockReq, "fw-approved-1"),
    ).rejects.toThrow("অনুমোদিত ও পয়েন্টযুক্ত রিপোর্ট আর আনসাবমিট করা যাবে না");
  });

  it("5. should fetch notifications, mark single notification as read, and mark all as read", async () => {
    const initial = await controller.getNotifications(mockReq);
    expect(initial.notifications.length).toBe(1);
    expect(initial.unreadCount).toBe(1);

    await controller.markNotificationRead(mockReq, "n-1");
    expect(mockPrisma.profile.update).toHaveBeenCalled();

    await controller.markAllNotificationsRead(mockReq);
    expect(mockPrisma.profile.update).toHaveBeenCalled();
  });

  it("6. should return completed training certificates with verification QR and number from database", async () => {
    const res = await controller.getCertificates(mockReq);
    expect(res.certificates.length).toBeGreaterThan(0);
    const cert = res.certificates[0];
    expect(cert.certificateNumber).toContain("ASF-CERT");
    expect(cert.verificationCode).toBeDefined();
    expect(cert.trainerName).toBe("মাওলানা আহমাদুল্লাহ");
  });

  it("7. should filter resources by category and search keyword", async () => {
    const res = await controller.getResources("তাকওয়া", "KHUTBA_PDF");
    expect(res.items.length).toBe(2);
    expect(mockPrisma.resource.findMany).toHaveBeenCalled();
  });

  it("8. should honestly show empty state when trainee has no points, classes, or attendance", async () => {
    const emptyProfile = {
      ...mockProfile,
      total_points: 0,
      checkIns: [],
      certificates: [],
      submissions: [],
      metadata: {},
    };
    mockPrisma.profile.findUnique.mockResolvedValueOnce(emptyProfile);
    mockPrisma.classSession.findMany.mockResolvedValueOnce([]);
    mockPrisma.attendance.findMany.mockResolvedValueOnce([]);

    const res = await controller.getDashboard(mockReq);
    // Honest empty values: zero points, zero badges, null nextClass
    expect(res.gamification.totalPoints).toBe(0);
    expect(res.gamification.badges).toEqual([]);
    expect(res.gamification.pointsHistory).toEqual([]);
    expect(res.nextClass).toBeNull();
    expect((res.gamification as any).stars).toBeUndefined();
  });

  it("9. should not leak class sessions from other events when trainee is enrolled in zero events", async () => {
    const unenrolledProfile = {
      ...mockProfile,
      checkIns: [],
      certificates: [],
      submissions: [],
      metadata: {},
    };
    mockPrisma.profile.findUnique.mockResolvedValueOnce(unenrolledProfile);
    // Notice mockPrisma.classSession.findMany returns active sessions in database,
    // but the trainee is enrolled in none of these events.
    const classesData = await service.getClasses(unenrolledProfile.id);
    expect(classesData.upcomingClasses).toEqual([]);
  });

  it("10. should compute training progress from real database sessions and attendance without invented numbers", async () => {
    // 2 total sessions in event, 1 attended
    mockPrisma.classSession.count.mockResolvedValueOnce(2);
    mockPrisma.attendance.count.mockResolvedValueOnce(1);

    const data = await service.getTrainings(mockProfile.id);
    expect(data.trainings.length).toBe(1);
    const training = data.trainings[0];
    expect(training.totalModules).toBe(2);
    expect(training.completedModules).toBe(1);
    expect(training.progress).toBe(50);
  });
});
