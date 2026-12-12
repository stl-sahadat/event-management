// Test Suite: Production Data Preparation, Reconciliation, Pilot Onboarding & Rollback
// Purpose: Validates mobile de-duplication, GeoUnit mapping, historical certificates, wave onboarding, and atomic rollback

import { describe, it, expect, beforeEach, vi } from "vitest";
import { ProductionDataService } from "../production-data.service";
import { TraineeImportRecord } from "../dto/production-data.dto";

describe("ProductionDataService", () => {
  let service: ProductionDataService;
  let mockPrisma: any;
  let mockMagicLinkService: any;
  let mockCertificateService: any;
  let mockNotificationService: any;

  beforeEach(() => {
    mockPrisma = {
      geoUnit: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "DIV-DHAKA",
            name: "Dhaka",
            nameBn: "ঢাকা",
            type: "division",
            parentId: null,
          },
          {
            id: "DIST-DHAKA",
            name: "Dhaka",
            nameBn: "ঢাকা",
            type: "district",
            parentId: "DIV-DHAKA",
          },
          {
            id: "DIST-CUMILLA",
            name: "Cumilla",
            nameBn: "কুমিল্লা",
            type: "district",
            parentId: "DIV-CHITTAGONG",
          },
          {
            id: "DIST-KURIGRAM",
            name: "Kurigram",
            nameBn: "কুড়িগ্রাম",
            type: "district",
            parentId: "DIV-RANGPUR",
          },
        ]),
        count: vi.fn().mockResolvedValue(5107),
      },
      event: {
        findUnique: vi.fn().mockResolvedValue({
          id: "ASF-EVT-2024-IMAM",
          title: "জাতীয় ইমাম সম্মেলন ২০২৪",
        }),
        create: vi.fn().mockResolvedValue({ id: "ASF-EVT-2024-IMAM" }),
        count: vi.fn().mockResolvedValue(4),
      },
      formDefinition: {
        create: vi.fn().mockResolvedValue({ id: "FORM-DEF-1" }),
      },
      formVersion: {
        create: vi.fn().mockResolvedValue({ id: "FORM-VER-1" }),
        findFirst: vi.fn().mockResolvedValue({ id: "FORM-VER-1" }),
      },
      profile: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn().mockImplementation((args) =>
          Promise.resolve({
            id: args.data.id || "new-prof-id",
            ...args.data,
          }),
        ),
        update: vi
          .fn()
          .mockImplementation((args) =>
            Promise.resolve({ id: args.where.id, ...args.data }),
          ),
        deleteMany: vi.fn().mockResolvedValue({ count: 5 }),
        count: vi.fn().mockResolvedValue(150),
      },
      checkIn: {
        upsert: vi.fn().mockResolvedValue({ id: "checkin-1" }),
        deleteMany: vi.fn().mockResolvedValue({ count: 5 }),
        count: vi.fn().mockResolvedValue(180),
      },
      formSubmission: {
        upsert: vi.fn().mockResolvedValue({ id: "sub-1" }),
        deleteMany: vi.fn().mockResolvedValue({ count: 5 }),
        count: vi.fn().mockResolvedValue(180),
      },
      certificate: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "cert-1" }),
        deleteMany: vi.fn().mockResolvedValue({ count: 5 }),
        count: vi.fn().mockResolvedValue(180),
      },
      magicLink: {
        deleteMany: vi.fn().mockResolvedValue({ count: 3 }),
      },
      deviceSession: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      resourceAccess: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      attendance: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      eventInvitation: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      pointLedger: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      activitySubmission: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      callLog: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      ratingSnapshot: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      automationExecutionLog: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: "audit-1" }),
      },
      adminUser: {
        count: vi.fn().mockResolvedValue(2),
      },
      $transaction: vi.fn().mockImplementation((cb) => {
        if (typeof cb === "function") {
          return cb(mockPrisma);
        }
        return Promise.all(cb);
      }),
    };

    mockMagicLinkService = {
      createMagicLink: vi
        .fn()
        .mockResolvedValue({ rawToken: "sample-magic-token-xyz" }),
    };

    mockCertificateService = {
      issueCertificate: vi.fn().mockResolvedValue({ id: "cert-issued" }),
    };

    mockNotificationService = {
      sendSmsBulk: vi
        .fn()
        .mockResolvedValue({ status: "QUEUED", totalSent: 1 }),
    };

    service = new ProductionDataService(
      mockPrisma,
      mockMagicLinkService,
      mockCertificateService,
      mockNotificationService,
    );
  });

  describe("1. Mobile Normalization and De-duplication", () => {
    it("should normalize Bangladeshi phone numbers to canonical E.164 and create new profiles", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue(null);

      const records: TraineeImportRecord[] = [
        {
          name: "মাওলানা আব্দুর রহমান",
          mobile: "01711223344",
          category: "IMAM",
          district: "ঢাকা",
        },
      ];

      const report = await service.importTrainees({ records, dryRun: false });

      expect(report.totalRecords).toBe(1);
      expect(report.newProfilesCreated).toBe(1);
      expect(report.duplicatesMerged).toBe(0);
      expect(report.skippedInvalid).toBe(0);
      expect(mockPrisma.profile.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            mobile: "+8801711223344",
            name: "মাওলানা আব্দুর রহমান",
            districtId: "DIST-DHAKA",
          }),
        }),
      );
    });

    it("should de-duplicate and merge attributes when phone number already exists", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "existing-prof-id",
        name: "আব্দুর রহমান",
        mobile: "+8801711223344",
        metadata: { completedEventIds: ["ASF-EVT-2024-IMAM"] },
      });

      const records: TraineeImportRecord[] = [
        {
          name: "মাওলানা আব্দুর রহমান (আপডেট)",
          mobile: "+8801711223344",
          category: "IMAM",
          district: "ঢাকা",
          pastEvents: ["ASF-EVT-2023-DAWAH"],
        },
      ];

      const report = await service.importTrainees({ records, dryRun: false });

      expect(report.totalRecords).toBe(1);
      expect(report.newProfilesCreated).toBe(0);
      expect(report.duplicatesMerged).toBe(1);
      expect(mockPrisma.profile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "existing-prof-id" },
          data: expect.objectContaining({
            metadata: expect.objectContaining({
              isTrainee: true,
              completedEventIds: expect.arrayContaining([
                "ASF-EVT-2024-IMAM",
                "ASF-EVT-2023-DAWAH",
              ]),
            }),
          }),
        }),
      );
    });

    it("should log an anomaly and skip invalid mobile numbers", async () => {
      const records: TraineeImportRecord[] = [
        {
          name: "অবৈধ ট্রেইনি",
          mobile: "12345",
          category: "VOLUNTEER",
        },
      ];

      const report = await service.importTrainees({ records, dryRun: true });

      expect(report.totalRecords).toBe(1);
      expect(report.skippedInvalid).toBe(1);
      expect(report.anomalies.length).toBe(1);
      expect(report.anomalies[0].actionTaken).toBe("SKIPPED");
    });
  });

  describe("2. Two-Way GeoUnit Mapping", () => {
    it("should map district specified in Bangla or English to canonical GeoUnit ID", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue(null);

      const records: TraineeImportRecord[] = [
        {
          name: "কুমিল্লার ইমাম",
          mobile: "01811223344",
          category: "IMAM",
          district: "কুমিল্লা",
        },
        {
          name: "Kurigram Imam",
          mobile: "01911223344",
          category: "IMAM",
          district: "Kurigram",
        },
      ];

      const report = await service.importTrainees({ records, dryRun: false });

      expect(report.locationMatch.matchedDistrict).toBe(2);
      expect(report.locationMatch.matchAccuracyPercentage).toBe(100);
      expect(mockPrisma.profile.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            districtId: "DIST-CUMILLA",
          }),
        }),
      );
      expect(mockPrisma.profile.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            districtId: "DIST-KURIGRAM",
          }),
        }),
      );
    });
  });

  describe("3. Historical Event Participation & Certificates", () => {
    it("should create CheckIn, FormSubmission, and Certificate for past event attendees", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue(null);

      const records: TraineeImportRecord[] = [
        {
          name: "মাওলানা তারেক",
          mobile: "01611223344",
          category: "IMAM",
          district: "Dhaka",
          pastEvents: ["ASF-EVT-2024-IMAM"],
        },
      ];

      const report = await service.importTrainees({ records, dryRun: false });

      expect(report.pastEventsLinked.totalCheckIns).toBe(1);
      expect(report.pastEventsLinked.totalCertificatesIssued).toBe(1);
      expect(mockPrisma.checkIn.upsert).toHaveBeenCalled();
      expect(mockPrisma.certificate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            eventId: "ASF-EVT-2024-IMAM",
            traineeName: "মাওলানা তারেক",
            status: "VALID",
          }),
        }),
      );
    });
  });

  describe("4. Pilot Group Wave Onboarding", () => {
    it("should onboard pilot imams in waves and generate Smart Magic Links with Bangla SMS guide", async () => {
      mockPrisma.profile.findMany.mockResolvedValue([
        {
          id: "imam-1",
          name: "মাওলানা আব্দুর রশীদ",
          mobile: "+8801711223344",
          metadata: { designation: "IMAM" },
        },
      ]);

      const result = await service.onboardPilotGroup({
        districts: ["Dhaka"],
        limitPerDistrict: 10,
        dryRun: false,
        sendSms: true,
      });

      expect(result.totalOnboarded).toBe(1);
      expect(result.waves.length).toBe(1);
      expect(result.waves[0].waveNumber).toBe(1);
      expect(result.waves[0].participants[0].magicLinkUrl).toContain(
        "/magic/sample-magic-token-xyz",
      );
      expect(result.waves[0].participants[0].smsPreview).toContain(
        "আস্-সুন্নাহ ফাউন্ডেশন ট্রেইনি পোর্টালে আপনাকে স্বাগতম!",
      );
      expect(mockNotificationService.sendSmsBulk).toHaveBeenCalled();
    });
  });

  describe("5. Atomic Batch Rollback", () => {
    it("should atomically delete all records matching importBatchId", async () => {
      mockPrisma.profile.findMany.mockResolvedValue([
        { id: "batch-prof-1" },
        { id: "batch-prof-2" },
      ]);

      const result = await service.rollbackBatch({
        batchId: "batch_test_12345",
        confirm: true,
      });

      expect(result.success).toBe(true);
      expect(result.deletedProfiles).toBe(5);
      expect(mockPrisma.certificate.deleteMany).toHaveBeenCalled();
      expect(mockPrisma.checkIn.deleteMany).toHaveBeenCalled();
      expect(mockPrisma.formSubmission.deleteMany).toHaveBeenCalled();
      expect(mockPrisma.profile.deleteMany).toHaveBeenCalled();
    });

    it("should reject rollback if confirm is false", async () => {
      await expect(
        service.rollbackBatch({ batchId: "batch_test", confirm: false }),
      ).rejects.toThrow();
    });
  });

  describe("6. CWE-1236 Formula Injection Sanitization", () => {
    it("should prefix formula injection characters (=, +, -, @) with single quote in CSV export", async () => {
      mockPrisma.profile.count.mockResolvedValue(10);
      mockPrisma.certificate.count.mockResolvedValue(5);
      mockPrisma.checkIn.count.mockResolvedValue(5);

      const records: TraineeImportRecord[] = [
        {
          name: "=cmd|’ /C calc’!A0", // Intentional malicious formula
          mobile: "+8801711223344",
          category: "IMAM",
          district: "@NonExistent",
        },
      ];

      await service.importTrainees({ records, dryRun: true });
      const csv = await service.exportReconciliationCsv();

      expect(csv).toContain("\"'=cmd");
      expect(csv).toContain("(@NonExistent)");
    });
  });
});
