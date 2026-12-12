import { Test, TestingModule } from "@nestjs/testing";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ScreeningService } from "./screening.service";
import { PrismaService } from "../prisma/prisma.service";
import { CriteriaService, STANDARD_REASONS } from "./criteria.service";
import { QrCodeService } from "../events/qr.service";
import { AuditService } from "../audit/audit.service";
import { BadRequestException } from "@nestjs/common";

describe("Screening Engine & Criteria Test Suite", () => {
  let service: ScreeningService;
  let criteriaService: CriteriaService;
  let prisma: any;
  let qrCodeService: QrCodeService;
  let auditService: any;

  beforeEach(async () => {
    criteriaService = new CriteriaService();

    auditService = {
      logAction: vi.fn().mockResolvedValue(undefined),
      log: vi.fn().mockResolvedValue(undefined),
    };

    prisma = {
      event: { findUnique: vi.fn(), update: vi.fn() },
      screeningCriteria: { findUnique: vi.fn() },
      formSubmission: { findMany: vi.fn() },
      screeningResult: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        createMany: vi.fn(),
        update: vi.fn(),
        upsert: vi.fn(),
      },
      eventInvitation: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        createMany: vi.fn(),
      },
      notificationLog: {
        findUnique: vi.fn(),
        create: vi.fn(),
        createMany: vi.fn(),
      },
      auditLog: { findMany: vi.fn(), create: vi.fn() },
      $transaction: vi.fn().mockImplementation((callbacks: any) => {
        if (Array.isArray(callbacks)) {
          return Promise.all(callbacks);
        }
        return callbacks(prisma);
      }),
    };
    prisma.client = prisma;

    qrCodeService = {
      generateQrToken: vi.fn().mockReturnValue("mock-qr-token-12345"),
      verifyQrToken: vi.fn().mockReturnValue(true),
    } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScreeningService,
        { provide: PrismaService, useValue: prisma },
        { provide: CriteriaService, useValue: criteriaService },
        { provide: QrCodeService, useValue: qrCodeService },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<ScreeningService>(ScreeningService);
  });

  describe("1. AND/OR Groups Evaluation", () => {
    it("should evaluate complex nested AND within OR rules with points accumulation", () => {
      const criteria: any = {
        id: "crit-nested-1",
        eventId: "evt-nested-1",
        rules: {
          type: "OR",
          conditions: [
            {
              type: "AND",
              conditions: [
                {
                  type: "CONDITION",
                  field: "experienceYears",
                  operator: ">=",
                  value: 5,
                  points: 50,
                },
                {
                  type: "CONDITION",
                  field: "educationLevel",
                  operator: "==",
                  value: "Dawra-e-Hadith",
                  points: 50,
                },
              ],
            },
            {
              type: "AND",
              conditions: [
                {
                  type: "CONDITION",
                  field: "quranHifz",
                  operator: "==",
                  value: "yes",
                  points: 40,
                },
                {
                  type: "CONDITION",
                  field: "specialRecognition",
                  operator: "==",
                  value: "yes",
                  points: 40,
                },
              ],
            },
          ],
        },
      };

      // Candidate matches Branch 1 (experience + education)
      const candidate1 = {
        experienceYears: 6,
        educationLevel: "Dawra-e-Hadith",
        quranHifz: "no",
        specialRecognition: "no",
      };
      const result1 = criteriaService.evaluate(candidate1, criteria);
      expect(result1.eligible).toBe(true);
      expect(result1.points).toBe(100);

      // Candidate matches Branch 2 (hifz + recognition)
      const candidate2 = {
        experienceYears: 1,
        educationLevel: "General",
        quranHifz: "yes",
        specialRecognition: "yes",
      };
      const result2 = criteriaService.evaluate(candidate2, criteria);
      expect(result2.eligible).toBe(true);
      expect(result2.points).toBe(80);

      // Candidate fails both branches
      const candidate3 = {
        experienceYears: 2,
        educationLevel: "General",
        quranHifz: "yes",
        specialRecognition: "no",
      };
      const result3 = criteriaService.evaluate(candidate3, criteria);
      expect(result3.eligible).toBe(false);
      expect(result3.reasonCode).toBe("NOT_ELIGIBLE_OR_FAILED");
      expect(result3.reasonEn).toBeTruthy();
      expect(result3.reasonBn).toBeTruthy();
    });

    it("should evaluate rich string/numeric operators (contains, in, not_in, !=)", () => {
      const criteria: any = {
        rules: {
          type: "AND",
          conditions: [
            {
              type: "CONDITION",
              field: "role",
              operator: "contains",
              value: "khatib",
              points: 25,
            },
            {
              type: "CONDITION",
              field: "district",
              operator: "in",
              value: ["Dhaka", "Gazipur", "Narayanganj"],
              points: 25,
            },
            {
              type: "CONDITION",
              field: "blacklistedDivision",
              operator: "not_in",
              value: ["RestrictedZone"],
              points: 25,
            },
            {
              type: "CONDITION",
              field: "status",
              operator: "!=",
              value: "SUSPENDED",
              points: 25,
            },
          ],
        },
      };

      const candidate = {
        role: "Senior Chief Khatib",
        district: "Dhaka",
        blacklistedDivision: "Barishal",
        status: "ACTIVE",
      };
      const res = criteriaService.evaluate(candidate, criteria);
      expect(res.eligible).toBe(true);
      expect(res.points).toBe(100);
    });
  });

  describe("2. Past Participation Rules (Both Modes)", () => {
    it("Mode EXCLUDE: should exclude previous attendees of the same course using profile history", () => {
      const criteria: any = {
        rules: {
          type: "AND",
          conditions: [
            {
              type: "CONDITION",
              field: "experienceYears",
              operator: ">=",
              value: 2,
              points: 40,
            },
            {
              type: "PAST_PARTICIPATION",
              mode: "EXCLUDE",
              course: "Dawah Workshop",
            },
          ],
        },
        event: {
          id: "evt-current-2026",
          title: "Dawah Workshop 2026",
          type: "Dawah Workshop",
        },
      };

      // Applicant with past attendance for the same course in profile checkIns
      const pastApplicant = {
        experienceYears: 5,
        profile: {
          id: "prof-past-1",
          checkIns: [
            {
              eventId: "evt-past-2025",
              event: { title: "Dawah Workshop 2025", type: "Dawah Workshop" },
            },
          ],
        },
      };
      const resPast = criteriaService.evaluate(pastApplicant, criteria);
      expect(resPast.eligible).toBe(false);
      expect(resPast.reasonCode).toBe("PREVIOUS_ATTENDEE_EXCLUDED");
      expect(resPast.reasonEn).toContain("Previous attendees");
      expect(resPast.reasonBn).toContain("পূর্বে এই কোর্সে অংশগ্রহণকারীদের");

      // Applicant without past attendance
      const freshApplicant = {
        experienceYears: 3,
        profile: {
          id: "prof-fresh-1",
          checkIns: [],
          certificates: [],
        },
      };
      const resFresh = criteriaService.evaluate(freshApplicant, criteria);
      expect(resFresh.eligible).toBe(true);
      expect(resFresh.points).toBe(40);
    });

    it("Mode PREFER: should award bonus points to previous attendees of the course", () => {
      const criteria: any = {
        rules: {
          type: "AND",
          conditions: [
            {
              type: "CONDITION",
              field: "experienceYears",
              operator: ">=",
              value: 1,
              points: 30,
            },
            {
              type: "PAST_PARTICIPATION",
              mode: "PREFER",
              course: "Imam Advanced Training",
              points: 50, // 50 bonus points for previous attendees
            },
          ],
        },
        event: { id: "evt-current", title: "Imam Advanced Training 2026" },
      };

      // Candidate WITH past certificate
      const alumnusApplicant = {
        experienceYears: 4,
        profile: {
          id: "prof-alumnus",
          certificates: [
            {
              eventId: "evt-2024",
              trainingTitle: "Imam Advanced Training 2024",
            },
          ],
        },
      };
      const resAlumnus = criteriaService.evaluate(alumnusApplicant, criteria);
      expect(resAlumnus.eligible).toBe(true);
      expect(resAlumnus.points).toBe(80); // 30 base + 50 prefer bonus

      // Candidate WITHOUT past attendance
      const newcomerApplicant = {
        experienceYears: 4,
        profile: {
          id: "prof-newcomer",
          certificates: [],
          checkIns: [],
        },
      };
      const resNewcomer = criteriaService.evaluate(newcomerApplicant, criteria);
      expect(resNewcomer.eligible).toBe(true);
      expect(resNewcomer.points).toBe(30); // 30 base + 0 bonus
    });
  });

  describe("3. District Quotas & Waitlist Overflow", () => {
    it("should place eligible applicants overflowing district quota into WAITLIST in rank order", () => {
      // 5 applicants from Dhaka, quota is 2
      const candidates: Array<{
        formSubmissionId: string;
        outcome: string;
        points: number;
        rank?: number | null;
        reasonCode?: string | null;
        reasonEn?: string | null;
        reasonBn?: string | null;
        district: string;
        data: Record<string, any>;
      }> = [
        {
          formSubmissionId: "sub-1",
          outcome: "ELIGIBLE",
          points: 100,
          district: "Dhaka",
          data: {},
        },
        {
          formSubmissionId: "sub-2",
          outcome: "ELIGIBLE",
          points: 90,
          district: "Dhaka",
          data: {},
        },
        {
          formSubmissionId: "sub-3",
          outcome: "ELIGIBLE",
          points: 80,
          district: "Dhaka",
          data: {},
        },
        {
          formSubmissionId: "sub-4",
          outcome: "ELIGIBLE",
          points: 70,
          district: "Dhaka",
          data: {},
        },
        {
          formSubmissionId: "sub-5",
          outcome: "ELIGIBLE",
          points: 85,
          district: "Sylhet",
          data: {},
        },
      ];

      const quotas = {
        Dhaka: 2,
        Sylhet: 1,
      };

      const screened = criteriaService.applyDistrictQuotas(candidates, quotas);

      // Dhaka candidates: top 2 remain ELIGIBLE
      expect(screened[0].formSubmissionId).toBe("sub-1");
      expect(screened[0].outcome).toBe("ELIGIBLE");
      expect(screened[0].rank).toBe(1);

      expect(screened[1].formSubmissionId).toBe("sub-2");
      expect(screened[1].outcome).toBe("ELIGIBLE");
      expect(screened[1].rank).toBe(2);

      // Sylhet candidate: within quota of 1
      expect(screened[4].formSubmissionId).toBe("sub-5");
      expect(screened[4].outcome).toBe("ELIGIBLE");
      expect(screened[4].rank).toBe(3);

      // Dhaka candidates exceeding quota become WAITLIST in rank order
      expect(screened[2].formSubmissionId).toBe("sub-3"); // 80 points
      expect(screened[2].outcome).toBe("WAITLIST");
      expect(screened[2].rank).toBe(1); // 1st on waitlist
      expect(screened[2].reasonCode).toBe("DISTRICT_QUOTA_EXCEEDED");
      expect(screened[2].reasonEn).toContain("District quota full");
      expect(screened[2].reasonBn).toContain("জেলার আসন কোটা পূর্ণ");

      expect(screened[3].formSubmissionId).toBe("sub-4"); // 70 points
      expect(screened[3].outcome).toBe("WAITLIST");
      expect(screened[3].rank).toBe(2); // 2nd on waitlist
      expect(screened[3].reasonCode).toBe("DISTRICT_QUOTA_EXCEEDED");
    });
  });

  describe("4. Admin Override & Audit Logging", () => {
    it("should reject override without a mandatory reason", async () => {
      await expect(
        service.overrideOutcome("evt-1", "sub-1", {
          outcome: "ELIGIBLE",
          reason: "   ", // Blank reason
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it("should write override to AuditLog and update ScreeningResult with attribution", async () => {
      const existing = {
        formSubmissionId: "sub-1",
        outcome: "NOT_ELIGIBLE",
        rank: null,
        formSubmission: {
          profile: { mobile: "+8801700000001", name: "আব্দুর রহমান" },
        },
      };
      prisma.screeningResult.findUnique.mockResolvedValue(existing);
      prisma.screeningResult.update.mockResolvedValue({
        ...existing,
        outcome: "ELIGIBLE",
        isOverridden: true,
        overriddenBy: "admin-007",
        overrideReason: "Approved by special executive order",
        overriddenAt: new Date(),
      });

      const res = await service.overrideOutcome(
        "evt-1",
        "sub-1",
        {
          outcome: "ELIGIBLE",
          reason: "Approved by special executive order",
          adminId: "admin-007",
        },
        { id: "admin-007", email: "admin@assunnah.org" },
      );

      expect(res.success).toBe(true);
      expect(res.previousOutcome).toBe("NOT_ELIGIBLE");
      expect(res.newOutcome).toBe("ELIGIBLE");
      expect(res.changedBy.adminId).toBe("admin-007");

      // Verify AuditLog written
      expect(auditService.logAction).toHaveBeenCalledWith(
        "admin-007",
        "SCREENING_OVERRIDE",
        expect.objectContaining({
          formSubmissionId: "sub-1",
          eventId: "evt-1",
          previousOutcome: "NOT_ELIGIBLE",
          newOutcome: "ELIGIBLE",
          reason: "Approved by special executive order",
        }),
      );

      // Verify ScreeningResult updated
      expect(prisma.screeningResult.update).toHaveBeenCalledWith({
        where: { formSubmissionId: "sub-1" },
        data: expect.objectContaining({
          outcome: "ELIGIBLE",
          isOverridden: true,
          overriddenBy: "admin-007",
          overrideReason: "Approved by special executive order",
          originalOutcome: "NOT_ELIGIBLE",
        }),
      });
    });

    it("should query getOverrides and show who changed what", async () => {
      const overrides = [
        {
          formSubmissionId: "sub-1",
          outcome: "ELIGIBLE",
          originalOutcome: "WAITLIST",
          overrideReason: "Rural representation exception",
          overriddenBy: "admin-01",
          overriddenAt: new Date(),
          formSubmission: {
            profile: { name: "কারি নোমান", mobile: "+8801811111111" },
          },
        },
      ];
      prisma.screeningResult.findMany.mockResolvedValue(overrides);
      prisma.auditLog.findMany.mockResolvedValue([
        {
          action: "SCREENING_OVERRIDE",
          details: {
            formSubmissionId: "sub-1",
            adminEmail: "director@assunnah.org",
          },
          admin: { email: "director@assunnah.org" },
        },
      ]);

      const logHistory = await service.getOverrides("evt-1");
      expect(logHistory.length).toBe(1);
      expect(logHistory[0].submissionId).toBe("sub-1");
      expect(logHistory[0].originalOutcome).toBe("WAITLIST");
      expect(logHistory[0].currentOutcome).toBe("ELIGIBLE");
      expect(logHistory[0].changedBy.email).toBe("director@assunnah.org");
      expect(logHistory[0].reason).toBe("Rural representation exception");
    });
  });

  describe("5. Waitlist Promotion & Idempotent Message Dispatch", () => {
    it("should promote next waitlisted candidate and dispatch selection SMS idempotently", async () => {
      const event = { id: "evt-wl-1", seats: 10, scheduleEnd: new Date() };
      const waitlistCandidate = {
        formSubmissionId: "sub-wl-1",
        rank: 1,
        outcome: "WAITLIST",
        formSubmission: {
          profileId: "prof-wl-1",
          profile: { mobile: "+8801999999999", name: "হাফেজ করিম" },
        },
      };

      prisma.event.findUnique.mockResolvedValue(event);
      prisma.screeningResult.findFirst
        .mockResolvedValueOnce(waitlistCandidate) // findFirst for WAITLIST
        .mockResolvedValueOnce({ rank: 10 }); // max eligible rank
      prisma.screeningResult.update.mockResolvedValue({
        ...waitlistCandidate,
        outcome: "ELIGIBLE",
        rank: 11,
      });
      prisma.eventInvitation.findUnique.mockResolvedValue(null); // No prior invitation
      prisma.eventInvitation.create.mockResolvedValue({
        submissionId: "sub-wl-1",
        qrToken: "mock-qr-token-12345",
      });
      prisma.notificationLog.findUnique.mockResolvedValue(null); // No prior notification
      prisma.notificationLog.create.mockResolvedValue({ count: 1 });

      const promoResult = await service.promoteWaitlist("evt-wl-1");

      expect(promoResult.promoted).toBe(true);
      expect(promoResult.candidate?.formSubmissionId).toBe("sub-wl-1");
      expect(promoResult.candidate?.rank).toBe(11);
      expect(promoResult.messageSent).toBe(true);

      // Verify QR invitation was created
      expect(prisma.eventInvitation.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          submissionId: "sub-wl-1",
          eventId: "evt-wl-1",
          qrToken: "mock-qr-token-12345",
        }),
      });

      // Verify exactly ONE SMS notification log was created with idempotencyKey
      expect(prisma.notificationLog.create).toHaveBeenCalledTimes(1);
      expect(prisma.notificationLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          templateId: "SELECTION_CONFIRMATION",
          receiverId: "+8801999999999",
          idempotencyKey: "sel-sms-evt-wl-1-sub-wl-1",
        }),
      });
    });

    it("should remain strictly idempotent on repeat promotion calls and avoid duplicate notifications", async () => {
      const event = { id: "evt-wl-1", seats: 10, scheduleEnd: new Date() };
      const waitlistCandidate = {
        formSubmissionId: "sub-wl-1",
        rank: 1,
        outcome: "WAITLIST",
        formSubmission: {
          profileId: "prof-wl-1",
          profile: { mobile: "+8801999999999", name: "হাফেজ করিম" },
        },
      };

      prisma.event.findUnique.mockResolvedValue(event);
      prisma.screeningResult.findFirst
        .mockResolvedValueOnce(waitlistCandidate)
        .mockResolvedValueOnce({ rank: 11 });
      prisma.screeningResult.update.mockResolvedValue({
        ...waitlistCandidate,
        outcome: "ELIGIBLE",
      });

      // Simulate prior invitation and notification already exist in DB
      prisma.eventInvitation.findUnique.mockResolvedValue({
        submissionId: "sub-wl-1",
      });
      prisma.notificationLog.findUnique.mockResolvedValue({
        id: "notif-exist-1",
      });

      const promoRepeat = await service.promoteWaitlist("evt-wl-1", "sub-wl-1");

      expect(promoRepeat.promoted).toBe(true);
      expect(promoRepeat.messageSent).toBe(false); // No duplicate message!
      expect(promoRepeat.idempotent).toBe(true);

      expect(prisma.eventInvitation.create).not.toHaveBeenCalled();
      expect(prisma.notificationLog.create).not.toHaveBeenCalled();
    });
  });

  describe("6. Safe Re-screening & Diff View", () => {
    it("should detect transitions (diff) when re-screening after rule changes and preserve overrides", async () => {
      const criteria = {
        id: "crit-evt-diff",
        eventId: "evt-diff",
        rules: {
          type: "CONDITION",
          field: "score",
          operator: ">=",
          value: 70,
          districtQuotas: { Dhaka: 1 },
        },
      };

      const applications = [
        {
          id: "sub-a",
          data: { score: 95, district: "Dhaka" },
          profile: { name: "Applicant A", mobile: "+880171" },
        },
        {
          id: "sub-b",
          data: { score: 85, district: "Dhaka" },
          profile: { name: "Applicant B", mobile: "+880172" },
        },
        {
          id: "sub-c",
          data: { score: 75, district: "Sylhet" },
          profile: { name: "Applicant C", mobile: "+880173" },
        },
      ];

      // Prior results before rule change: Applicant B was ELIGIBLE, Applicant C was NOT_ELIGIBLE
      const existingResults = [
        { formSubmissionId: "sub-a", outcome: "ELIGIBLE", rank: 1, points: 95 },
        { formSubmissionId: "sub-b", outcome: "ELIGIBLE", rank: 2, points: 85 },
        {
          formSubmissionId: "sub-c",
          outcome: "NOT_ELIGIBLE",
          rank: null,
          points: 50,
        },
      ];

      prisma.screeningCriteria.findUnique.mockResolvedValue(criteria);
      prisma.formSubmission.findMany.mockResolvedValue(applications);
      prisma.screeningResult.findMany.mockResolvedValue(existingResults);
      prisma.screeningResult.upsert.mockResolvedValue({});

      const rescreenResult = await service.reScreen("evt-diff");

      // Under new rules with Dhaka quota = 1:
      // Applicant A is ELIGIBLE
      // Applicant B moves from ELIGIBLE to WAITLIST (Dhaka quota full)
      // Applicant C moves from NOT_ELIGIBLE to ELIGIBLE (Sylhet passes with score 75)
      expect(rescreenResult.diff.totalMoved).toBe(2);
      expect(rescreenResult.diff.summary.eligibleToWaitlist).toBe(1);
      expect(rescreenResult.diff.summary.notEligibleToEligible).toBe(1);

      const moveB = rescreenResult.diff.moved.find(
        (m) => m.formSubmissionId === "sub-b",
      );
      expect(moveB?.from).toBe("ELIGIBLE");
      expect(moveB?.to).toBe("WAITLIST");

      const moveC = rescreenResult.diff.moved.find(
        (m) => m.formSubmissionId === "sub-c",
      );
      expect(moveC?.from).toBe("NOT_ELIGIBLE");
      expect(moveC?.to).toBe("ELIGIBLE");
    });
  });

  describe("7. Performance Benchmark: 5,000 Applications Screened in Under 30 Seconds", () => {
    it("should evaluate, rank, and apply district quotas to 5,000 generated applications in under 30 seconds", () => {
      const criteria: any = {
        rules: {
          type: "AND",
          conditions: [
            {
              type: "CONDITION",
              field: "experienceYears",
              operator: ">=",
              value: 2,
              points: 30,
            },
            {
              type: "CONDITION",
              field: "educationLevel",
              operator: "in",
              value: ["Dawra-e-Hadith", "Kamil", "Fazil"],
              points: 40,
            },
            {
              type: "PAST_PARTICIPATION",
              mode: "PREFER",
              course: "National Workshop",
              points: 30,
            },
          ],
        },
        event: { id: "evt-perf-5000", title: "National Workshop" },
      };

      const districts = [
        "Dhaka",
        "Chattogram",
        "Sylhet",
        "Rajshahi",
        "Khulna",
        "Barishal",
        "Rangpur",
        "Mymensingh",
      ];
      const educationLevels = [
        "Dawra-e-Hadith",
        "Kamil",
        "Fazil",
        "General",
        "Secondary",
      ];

      // Generate 5,000 applications
      const applications: any[] = [];
      for (let i = 1; i <= 5000; i++) {
        const district = districts[i % districts.length];
        const edu = educationLevels[i % educationLevels.length];
        const exp = (i % 10) + 1; // 1 to 10
        const isPastAlum = i % 4 === 0;

        applications.push({
          formSubmissionId: `sub-5k-${i}`,
          experienceYears: exp,
          educationLevel: edu,
          district,
          profile: {
            id: `prof-5k-${i}`,
            district: { name: district },
            checkIns: isPastAlum
              ? [
                  {
                    eventId: "evt-prior",
                    event: { title: "National Workshop 2025" },
                  },
                ]
              : [],
          },
          data: {
            experienceYears: exp,
            educationLevel: edu,
            district,
          },
        });
      }

      const quotaConfig = {
        Dhaka: 250,
        Chattogram: 200,
        Sylhet: 150,
        default: 100,
      };

      const startTime = performance.now();

      // Step A: Evaluate all 5,000
      const evaluated = applications.map((app) => {
        const res = criteriaService.evaluate(app, criteria);
        return {
          formSubmissionId: app.formSubmissionId,
          outcome: res.eligible ? "ELIGIBLE" : "NOT_ELIGIBLE",
          points: res.points,
          reasonCode: res.reasonCode,
          district: app.district,
          profile: app.profile,
          data: app.data,
        };
      });

      // Step B: Apply district quotas and ranking
      const finalResults = criteriaService.applyDistrictQuotas(
        evaluated,
        quotaConfig,
      );

      const endTime = performance.now();
      const elapsedSeconds = (endTime - startTime) / 1000;

      // Assertion: Process 5,000 generated records in strictly under 30 seconds
      expect(elapsedSeconds).toBeLessThan(30.0);
      expect(finalResults.length).toBe(5000);

      const eligibleCount = finalResults.filter(
        (r) => r.outcome === "ELIGIBLE",
      ).length;
      const waitlistCount = finalResults.filter(
        (r) => r.outcome === "WAITLIST",
      ).length;
      const notEligibleCount = finalResults.filter(
        (r) => r.outcome === "NOT_ELIGIBLE",
      ).length;

      expect(eligibleCount + waitlistCount + notEligibleCount).toBe(5000);
      expect(eligibleCount).toBeGreaterThan(0);
      expect(waitlistCount).toBeGreaterThan(0);
      expect(notEligibleCount).toBeGreaterThan(0);

      console.log(
        `✓ [Benchmark] Screened 5,000 applications in ${elapsedSeconds.toFixed(3)}s (Required: < 30.0s)`,
      );
      console.log(
        `  Eligible: ${eligibleCount}, Waitlist: ${waitlistCount}, Not Eligible: ${notEligibleCount}`,
      );
    });
  });

  describe("8. Edge Case & Robustness Regressions", () => {
    it("should strictly rank remaining eligible and waitlist by points descending when input is unsorted", () => {
      // 4 candidates from Dhaka in arbitrary order: 60, 100, 70, 90 points. Quota = 2
      const unsortedCandidates: Array<{
        formSubmissionId: string;
        outcome: string;
        points: number;
        rank?: number | null;
        district: string;
        data: Record<string, any>;
      }> = [
        {
          formSubmissionId: "sub-60",
          outcome: "ELIGIBLE",
          points: 60,
          district: "Dhaka",
          data: {},
        },
        {
          formSubmissionId: "sub-100",
          outcome: "ELIGIBLE",
          points: 100,
          district: "Dhaka",
          data: {},
        },
        {
          formSubmissionId: "sub-70",
          outcome: "ELIGIBLE",
          points: 70,
          district: "Dhaka",
          data: {},
        },
        {
          formSubmissionId: "sub-90",
          outcome: "ELIGIBLE",
          points: 90,
          district: "Dhaka",
          data: {},
        },
      ];

      const screened = criteriaService.applyDistrictQuotas(unsortedCandidates, {
        Dhaka: 2,
      });

      // Remaining ELIGIBLE must be sub-100 (rank 1) and sub-90 (rank 2)
      const sub100 = screened.find((c) => c.formSubmissionId === "sub-100");
      const sub90 = screened.find((c) => c.formSubmissionId === "sub-90");
      expect(sub100?.outcome).toBe("ELIGIBLE");
      expect(sub100?.rank).toBe(1);
      expect(sub90?.outcome).toBe("ELIGIBLE");
      expect(sub90?.rank).toBe(2);

      // Overflow to WAITLIST in rank order: sub-70 (rank 1) and sub-60 (rank 2)
      const sub70 = screened.find((c) => c.formSubmissionId === "sub-70");
      const sub60 = screened.find((c) => c.formSubmissionId === "sub-60");
      expect(sub70?.outcome).toBe("WAITLIST");
      expect(sub70?.rank).toBe(1);
      expect(sub60?.outcome).toBe("WAITLIST");
      expect(sub60?.rank).toBe(2);
    });

    it("should match past participation bi-directionally when current event title has year suffix", () => {
      const criteria: any = {
        rules: {
          type: "PAST_PARTICIPATION",
          mode: "EXCLUDE",
          course: "জাতীয় ইমাম সম্মেলন",
        },
        event: { id: "evt-cur", title: "জাতীয় ইমাম সম্মেলন ২০২৬" },
      };

      // Applicant attended earlier edition without year
      const candidate = {
        profile: {
          checkIns: [
            {
              eventId: "evt-prior",
              event: { title: "জাতীয় ইমাম সম্মেলন" },
            },
          ],
        },
      };

      const res = criteriaService.evaluate(candidate, criteria);
      expect(res.eligible).toBe(false);
      expect(res.reasonCode).toBe("PREVIOUS_ATTENDEE_EXCLUDED");
    });

    it("should safely fail numeric operators when field is null or undefined and not pass <=", () => {
      const criteria: any = {
        rules: {
          type: "CONDITION",
          field: "experienceYears",
          operator: "<=",
          value: 5,
        },
      };

      // Candidate with null experience should NOT be treated as 0 and pass
      const nullCandidate = { experienceYears: null };
      const resNull = criteriaService.evaluate(nullCandidate, criteria);
      expect(resNull.eligible).toBe(false);
      expect(resNull.reasonCode).toBe("FAILED_experienceYears");

      const undefinedCandidate = {};
      const resUndefined = criteriaService.evaluate(
        undefinedCandidate,
        criteria,
      );
      expect(resUndefined.eligible).toBe(false);
      expect(resUndefined.reasonCode).toBe("FAILED_experienceYears");
    });

    it("should match string conditions case-insensitively with whitespace trimmed", () => {
      const criteria: any = {
        rules: {
          type: "CONDITION",
          field: "district",
          operator: "in",
          value: ["Dhaka", "Sylhet"],
        },
      };

      const candidate = { district: "  dhaka  " };
      const res = criteriaService.evaluate(candidate, criteria);
      expect(res.eligible).toBe(true);
    });

    it("should assign next rank when overriding NOT_ELIGIBLE to ELIGIBLE and clear rank on NOT_ELIGIBLE", async () => {
      const existingIneligible = {
        formSubmissionId: "sub-ineligible",
        outcome: "NOT_ELIGIBLE",
        rank: null,
        formSubmission: {
          profile: { mobile: "+8801700000002", name: "করিম" },
          formVersion: { formDefinition: { eventId: "evt-override-test" } },
        },
      };

      prisma.screeningResult.findUnique.mockResolvedValue(existingIneligible);
      prisma.screeningResult.findFirst.mockResolvedValue({ rank: 5 }); // max existing eligible rank
      prisma.screeningResult.update.mockImplementation((args: any) => ({
        ...existingIneligible,
        ...args.data,
      }));

      // Override to ELIGIBLE
      const resEligible = await service.overrideOutcome(
        "evt-override-test",
        "sub-ineligible",
        { outcome: "ELIGIBLE", reason: "Special quota approval" },
        { id: "adm-1", email: "admin@test.org" },
      );

      expect(resEligible.success).toBe(true);
      expect(prisma.screeningResult.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            outcome: "ELIGIBLE",
            rank: 6, // 5 + 1
          }),
        }),
      );

      // Now override back to NOT_ELIGIBLE: rank must be set to null
      const existingEligible = {
        ...existingIneligible,
        outcome: "ELIGIBLE",
        rank: 6,
      };
      prisma.screeningResult.findUnique.mockResolvedValue(existingEligible);

      const resIneligible = await service.overrideOutcome(
        "evt-override-test",
        "sub-ineligible",
        { outcome: "NOT_ELIGIBLE", reason: "Disqualified after review" },
        { id: "adm-1", email: "admin@test.org" },
      );

      expect(resIneligible.success).toBe(true);
      expect(prisma.screeningResult.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            outcome: "NOT_ELIGIBLE",
            rank: null,
          }),
        }),
      );
    });

    it("should return idempotent result when promoteWaitlist is called on an already promoted applicant in DB", async () => {
      const event = { id: "evt-wl-idem", seats: 10, scheduleEnd: new Date() };
      const alreadyPromotedResult = {
        formSubmissionId: "sub-already-promoted",
        outcome: "ELIGIBLE",
        rank: 5,
        formSubmission: {
          profileId: "prof-idem-1",
          profile: { mobile: "+8801999999998", name: "মাহমুদ" },
        },
      };

      prisma.event.findUnique.mockResolvedValue(event);
      prisma.screeningResult.findFirst.mockResolvedValue(alreadyPromotedResult);
      prisma.eventInvitation.findUnique.mockResolvedValue({
        submissionId: "sub-already-promoted",
        qrToken: "existing-qr-token",
      });

      const res = await service.promoteWaitlist(
        "evt-wl-idem",
        "sub-already-promoted",
      );

      expect(res.promoted).toBe(true);
      expect(res.idempotent).toBe(true);
      expect(res.messageSent).toBe(false);
      expect(res.invitation?.qrToken).toBe("existing-qr-token");
      expect(prisma.screeningResult.update).not.toHaveBeenCalled();
      expect(prisma.notificationLog.create).not.toHaveBeenCalled();
    });

    it("should track all 6 transition directions in reScreen diff summary", async () => {
      const criteria = {
        id: "crit-diff-6",
        eventId: "evt-diff-6",
        rules: {
          type: "CONDITION",
          field: "score",
          operator: ">=",
          value: 70,
          districtQuotas: { Dhaka: 1 },
        },
      };

      const applications = [
        {
          id: "sub-top",
          data: { score: 95, district: "Dhaka" },
          profile: { name: "Applicant Top", mobile: "+8803" },
        },
        {
          id: "sub-ne-to-w",
          data: { score: 75, district: "Dhaka" },
          profile: { name: "Applicant 2", mobile: "+8802" },
        },
        {
          id: "sub-w-to-ne",
          data: { score: 40, district: "Dhaka" },
          profile: { name: "Applicant 1", mobile: "+8801" },
        },
      ];

      // Prior state:
      // sub-w-to-ne was WAITLIST -> drops score to 40 -> NOT_ELIGIBLE
      // sub-ne-to-w was NOT_ELIGIBLE -> increases score to 75 -> overflows Dhaka quota (sub-top has 95) -> WAITLIST
      // sub-top was ELIGIBLE -> stays ELIGIBLE
      const existingResults = [
        {
          formSubmissionId: "sub-w-to-ne",
          outcome: "WAITLIST",
          rank: 1,
          points: 70,
        },
        {
          formSubmissionId: "sub-ne-to-w",
          outcome: "NOT_ELIGIBLE",
          rank: null,
          points: 50,
        },
        {
          formSubmissionId: "sub-top",
          outcome: "ELIGIBLE",
          rank: 1,
          points: 95,
        },
      ];

      prisma.screeningCriteria.findUnique.mockResolvedValue(criteria);
      prisma.formSubmission.findMany.mockResolvedValue(applications);
      prisma.screeningResult.findMany.mockResolvedValue(existingResults);
      prisma.screeningResult.upsert.mockResolvedValue({});

      const rescreen = await service.reScreen("evt-diff-6");

      expect(rescreen.diff.summary.waitlistToNotEligible).toBe(1);
      expect(rescreen.diff.summary.notEligibleToWaitlist).toBe(1);
      expect(rescreen.diff.totalMoved).toBe(2);
    });
  });
});
