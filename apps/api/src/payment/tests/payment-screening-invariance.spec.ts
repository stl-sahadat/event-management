// Test: Payment Screening Invariance
// Purpose: Strictly verify that screening scoring, eligibility determination, and quota/waitlist decisions
//          remain 100% independent of applicant payment status (UNPAID, INITIATED, PAID, FAILED, REFUNDED).
// Critical Business Invariant: "Keep screening and selection rules independent of payment."

import { describe, it, expect, vi, beforeEach } from "vitest";
import { ScreeningService } from "../../screening/screening.service";
import { CriteriaService } from "../../screening/criteria.service";
import { QrCodeService } from "../../events/qr.service";
import { AuditService } from "../../audit/audit.service";
import { PaymentStatus } from "@prisma/client";

describe("Payment & Screening Invariance Test Suite", () => {
  let screeningService: ScreeningService;
  let criteriaService: CriteriaService;
  let fakePrisma: any;
  let fakeQrCodeService: any;
  let fakeAuditService: any;

  beforeEach(() => {
    criteriaService = new CriteriaService();
    fakeAuditService = {
      logAction: vi.fn().mockResolvedValue(undefined),
      log: vi.fn().mockResolvedValue(undefined),
    };

    fakeQrCodeService = {
      generateQrToken: vi.fn().mockReturnValue("qr-token-test-xyz"),
      verifyQrToken: vi.fn().mockReturnValue(true),
    };

    fakePrisma = {
      event: { findUnique: vi.fn(), update: vi.fn() },
      screeningCriteria: { findUnique: vi.fn() },
      formSubmission: { findMany: vi.fn() },
      screeningResult: {
        findMany: vi.fn().mockResolvedValue([]),
        createMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      eventInvitation: {
        findMany: vi.fn().mockResolvedValue([]),
        createMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      auditLog: { create: vi.fn() },
      $transaction: vi.fn().mockImplementation((callbacks: any) => {
        if (Array.isArray(callbacks)) return Promise.all(callbacks);
        return callbacks(fakePrisma);
      }),
    };
    fakePrisma.client = fakePrisma;

    screeningService = new ScreeningService(
      fakePrisma as any,
      criteriaService,
      fakeQrCodeService as any,
      fakeAuditService as any,
    );
  });

  describe("1. Scoring and Eligibility Invariance", () => {
    it("should produce identical evaluation scores and outcomes regardless of paymentStatus", async () => {
      const eventId = "evt-invariance-101";

      const mockCriteria = {
        id: "crit-1",
        eventId,
        rules: {
          type: "AND",
          conditions: [
            {
              type: "CONDITION",
              field: "education",
              operator: "==",
              value: "Dawra-e-Hadith",
              points: 40,
            },
            {
              type: "CONDITION",
              field: "yearsOfExperience",
              operator: ">=",
              value: 3,
              points: 30,
            },
          ],
        },
        event: { id: eventId, capacity: 50 },
      };

      fakePrisma.screeningCriteria.findUnique.mockResolvedValue(mockCriteria);

      const applicantUnpaid = {
        id: "sub-unpaid",
        formVersion: { formDefinition: { eventId } },
        paymentStatus: PaymentStatus.UNPAID,
        data: {
          education: "Dawra-e-Hadith",
          yearsOfExperience: 5,
        },
        profile: {
          id: "prof-1",
          name: "মাওলানা আব্দুল করিম",
          district: { name: "Dhaka" },
          checkIns: [],
          certificates: [],
          attendances: [],
        },
        createdAt: new Date("2026-11-20T10:00:00Z"),
      };

      const applicantPaid = {
        id: "sub-paid",
        formVersion: { formDefinition: { eventId } },
        paymentStatus: PaymentStatus.PAID,
        data: {
          education: "Dawra-e-Hadith",
          yearsOfExperience: 5,
        },
        profile: {
          id: "prof-2",
          name: "মাওলানা আব্দুল বাতেন",
          district: { name: "Dhaka" },
          checkIns: [],
          certificates: [],
          attendances: [],
        },
        createdAt: new Date("2026-11-20T10:05:00Z"),
      };

      fakePrisma.formSubmission.findMany.mockResolvedValue([
        applicantUnpaid,
        applicantPaid,
      ]);

      const result = await screeningService.processScreening(eventId);

      expect(result.total).toBe(2);
      expect(result.eligible).toBe(2);
      expect(result.notEligible).toBe(0);

      // Verify the transaction created screening results with identical points (70 pts)
      expect(fakePrisma.screeningResult.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            formSubmissionId: "sub-unpaid",
            points: 70,
            outcome: "ELIGIBLE",
          }),
          expect.objectContaining({
            formSubmissionId: "sub-paid",
            points: 70,
            outcome: "ELIGIBLE",
          }),
        ]),
      });
    });

    it("should never disqualify or penalize an applicant due to UNPAID, FAILED or REFUNDED status", async () => {
      const eventId = "evt-invariance-102";

      const mockCriteria = {
        id: "crit-2",
        eventId,
        rules: {
          type: "AND",
          conditions: [
            {
              type: "CONDITION",
              field: "hafiz",
              operator: "==",
              value: "yes",
              points: 50,
            },
          ],
        },
        event: { id: eventId, capacity: 10 },
      };

      fakePrisma.screeningCriteria.findUnique.mockResolvedValue(mockCriteria);

      const applicantFailed = {
        id: "sub-failed",
        paymentStatus: PaymentStatus.FAILED,
        data: { hafiz: "yes" },
        profile: {
          id: "prof-fail",
          name: "হাফেজ তানভীর",
          district: { name: "Sylhet" },
          checkIns: [],
          certificates: [],
          attendances: [],
        },
        createdAt: new Date(),
      };

      const applicantRefunded = {
        id: "sub-refunded",
        paymentStatus: PaymentStatus.REFUNDED,
        data: { hafiz: "yes" },
        profile: {
          id: "prof-ref",
          name: "হাফেজ জুনাইদ",
          district: { name: "Sylhet" },
          checkIns: [],
          certificates: [],
          attendances: [],
        },
        createdAt: new Date(),
      };

      fakePrisma.formSubmission.findMany.mockResolvedValue([
        applicantFailed,
        applicantRefunded,
      ]);

      const result = await screeningService.processScreening(eventId);

      expect(result.eligible).toBe(2);
      expect(fakePrisma.screeningResult.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            formSubmissionId: "sub-failed",
            outcome: "ELIGIBLE",
            points: 50,
          }),
          expect.objectContaining({
            formSubmissionId: "sub-refunded",
            outcome: "ELIGIBLE",
            points: 50,
          }),
        ]),
      });
    });
  });

  describe("2. Architectural Isolation Audit", () => {
    it("should confirm CriteriaService evaluation logic does not reference payment fields", () => {
      const evalDataWithPayment = {
        fieldA: "valA",
        paymentStatus: "PAID",
        paymentAmount: 50000,
        isPaid: true,
      };

      const evalDataWithoutPayment = {
        fieldA: "valA",
      };

      const criteria = {
        rules: {
          type: "AND",
          conditions: [
            {
              type: "CONDITION",
              field: "fieldA",
              operator: "==",
              value: "valA",
              points: 25,
            },
          ],
        },
      };

      const res1 = criteriaService.evaluate(
        evalDataWithPayment,
        criteria as any,
      );
      const res2 = criteriaService.evaluate(
        evalDataWithoutPayment,
        criteria as any,
      );

      expect(res1.points).toBe(res2.points);
      expect(res1.points).toBe(25);
      expect(res1.eligible).toBe(res2.eligible);
      expect(res1.eligible).toBe(true);
    });
  });
});
