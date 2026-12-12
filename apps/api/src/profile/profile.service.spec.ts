// Module: Profile Service Tests
// Purpose: Verification tests for single-profile-per-mobile guarantee, relation-aware merge, and verified number changes
// Key Features: Uniqueness tests, relation reassignment tests, dual-OTP verification tests

import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProfileService } from "./profile.service";
import {
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";

describe("ProfileService", () => {
  let service: ProfileService;
  let prisma: any;
  let audit: any;
  let otpService: any;

  beforeEach(() => {
    prisma = {
      profile: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        count: vi.fn(),
      },
      formSubmission: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      checkIn: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        delete: vi.fn(),
      },
      certificate: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      deviceSession: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
      magicLink: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
      resourceAccess: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn(),
      },
      mobileChangeRequest: {
        create: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      geoUnit: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
      },
      adminUser: {
        findUnique: vi.fn(),
      },
      $transaction: vi.fn().mockImplementation(async (cb: any) => {
        if (typeof cb === "function") {
          return cb(prisma);
        }
        return Promise.all(cb);
      }),
    };

    audit = {
      logAction: vi.fn().mockResolvedValue(undefined),
    };

    otpService = {
      sendOtp: vi.fn().mockResolvedValue({ message: "OTP sent" }),
      verifyOtp: vi.fn().mockResolvedValue({ verified: true }),
    };

    service = new ProfileService(prisma, audit, otpService);
  });

  describe("normalizeMobile formatting", () => {
    it("should correctly normalize all valid Bangladeshi and international formats and reject invalid", () => {
      expect(service.normalizeMobile("01712345678")).toBe("+8801712345678");
      expect(service.normalizeMobile("+8801712345678")).toBe("+8801712345678");
      expect(service.normalizeMobile("8801712345678")).toBe("+8801712345678");
      expect(service.normalizeMobile("008801712345678")).toBe("+8801712345678");
      expect(service.normalizeMobile("1712345678")).toBe("+8801712345678");
      expect(() => service.normalizeMobile("123")).toThrow();
      expect(() => service.normalizeMobile("")).toThrow();
    });
  });

  describe("Single Profile Per Mobile & Merge on Repeat Application", () => {
    it("should create new profile if mobile does not exist", async () => {
      prisma.profile.findUnique.mockResolvedValue(null);
      prisma.profile.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: "prof-new", ...data }),
      );

      const profile = await service.findOrCreateOrMergeProfile("01712345678", {
        name: "Abdullah",
        email: "abdullah@example.com",
      });

      expect(profile.id).toBe("prof-new");
      expect(profile.mobile).toBe("+8801712345678");
      expect(prisma.profile.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            mobile: "+8801712345678",
            name: "Abdullah",
            email: "abdullah@example.com",
          }),
        }),
      );
    });

    it("should merge incoming data into existing profile when same mobile appears again", async () => {
      const existing = {
        id: "prof-existing",
        mobile: "+8801712345678",
        name: null,
        email: null,
        districtId: null,
        category: "USER",
        metadata: { initialKey: "initialValue" },
      };

      prisma.profile.findUnique.mockResolvedValue(existing);
      prisma.profile.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ ...existing, ...data }),
      );

      const merged = await service.findOrCreateOrMergeProfile(
        "+8801712345678",
        {
          name: "Abdullah Hasan",
          email: "abdullah@example.com",
          districtId: "geo-dhaka",
          metadata: { newKey: "newValue" },
        },
      );

      expect(prisma.profile.create).not.toHaveBeenCalled();
      expect(prisma.profile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "prof-existing" },
          data: expect.objectContaining({
            name: "Abdullah Hasan",
            email: "abdullah@example.com",
            districtId: "geo-dhaka",
            metadata: { initialKey: "initialValue", newKey: "newValue" },
            last_activity_at: expect.any(Date),
          }),
        }),
      );
      expect(merged.name).toBe("Abdullah Hasan");
    });
  });

  describe("Duplicate Profile Merge Workflow", () => {
    it("should transactionally reassign relations, detect collisions, and soft-delete source profile", async () => {
      const sourceProfile = {
        id: "source-id",
        mobile: "+8801711111111",
        total_points: 50,
        stars: 3,
        metadata: { sourceField: "sourceVal" },
      };
      const targetProfile = {
        id: "target-id",
        mobile: "+8801722222222",
        total_points: 100,
        stars: 2,
        metadata: { targetField: "targetVal" },
      };

      prisma.profile.findUnique
        .mockResolvedValueOnce(sourceProfile) // find source
        .mockResolvedValueOnce(targetProfile); // find target

      // Check-ins: target already has ev-1; source has ev-1 and ev-2
      prisma.checkIn.findMany
        .mockResolvedValueOnce([
          { id: "chk-source-1", eventId: "ev-1" }, // duplicate collision
          { id: "chk-source-2", eventId: "ev-2" }, // should be reassigned to target
        ])
        .mockResolvedValueOnce([{ id: "chk-target-1", eventId: "ev-1" }]); // target check-ins

      prisma.deviceSession.findMany.mockResolvedValueOnce([
        { id: "sess-1", profileId: "source-id" },
      ]);

      const result = await service.mergeProfiles(
        "01711111111",
        "01722222222",
        "admin-user-1",
      );

      expect(result.success).toBe(true);
      expect(result.dryRun).toBe(false);

      // Reassign FormSubmissions (when no collisions, updateMany is invoked)
      expect(prisma.formSubmission.updateMany).toHaveBeenCalledWith({
        where: { profileId: "source-id" },
        data: { profileId: "target-id" },
      });

      // Check-in collision: target preserved, duplicate source retained on source, non-colliding updated
      expect(prisma.checkIn.delete).not.toHaveBeenCalled();
      expect(prisma.checkIn.update).toHaveBeenCalledWith({
        where: { id: "chk-source-2" },
        data: { profileId: "target-id" },
      });
      expect(result.conflicts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "CHECKIN_EVENT_COLLISION",
            table: "CheckIn",
            sourceRecordId: "chk-source-1",
            targetRecordId: "chk-target-1",
          }),
        ]),
      );

      // Reassign DeviceSessions
      expect(prisma.deviceSession.updateMany).toHaveBeenCalledWith({
        where: { profileId: "source-id" },
        data: { profileId: "target-id" },
      });

      // Update points, stars (max), metadata
      expect(prisma.profile.update).toHaveBeenCalledWith({
        where: { id: "target-id" },
        data: expect.objectContaining({
          total_points: 150, // 50 + 100
          stars: 3, // max(3, 2)
          metadata: { sourceField: "sourceVal", targetField: "targetVal" },
        }),
      });

      // Soft-delete source profile instead of hard deleting
      expect(prisma.profile.delete).not.toHaveBeenCalled();
      expect(prisma.profile.update).toHaveBeenCalledWith({
        where: { id: "source-id" },
        data: expect.objectContaining({
          status: "INACTIVE",
          mergedIntoId: "target-id",
          mergedAt: expect.any(Date),
          deletedAt: expect.any(Date),
        }),
      });

      // Audit log with counts and conflicts
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-user-1",
        "MERGE_PROFILES",
        expect.objectContaining({
          sourceId: "source-id",
          targetId: "target-id",
          sourceMobile: "+8801711111111",
          targetMobile: "+8801722222222",
          counts: expect.any(Object),
          conflicts: expect.any(Array),
        }),
      );
    });

    it("should simulate merge and write nothing when dryRun is true", async () => {
      const sourceProfile = {
        id: "source-id",
        mobile: "+8801711111111",
        total_points: 10,
        stars: 1,
      };
      const targetProfile = {
        id: "target-id",
        mobile: "+8801722222222",
        total_points: 20,
        stars: 2,
      };

      prisma.profile.findUnique
        .mockResolvedValueOnce(sourceProfile)
        .mockResolvedValueOnce(targetProfile);

      prisma.certificate.findMany
        .mockResolvedValueOnce([
          { id: "c-1", eventId: "ev-1", certificateNumber: "CERT-1" },
        ])
        .mockResolvedValueOnce([
          { id: "c-2", eventId: "ev-2", certificateNumber: "CERT-2" },
        ]);

      const result = await service.mergeProfiles(
        "01711111111",
        "01722222222",
        "admin-user-1",
        true, // dryRun
      );

      expect(result.dryRun).toBe(true);
      expect(result.counts.certificates).toBe(1);
      expect(prisma.profile.update).not.toHaveBeenCalled();
      expect(prisma.profile.delete).not.toHaveBeenCalled();
      expect(prisma.certificate.update).not.toHaveBeenCalled();
      expect(audit.logAction).not.toHaveBeenCalled();
    });

    it("should throw NotFoundException if source profile does not exist", async () => {
      prisma.profile.findUnique.mockResolvedValue(null);

      await expect(
        service.mergeProfiles("01700000000", "01711111111", "admin-1"),
      ).rejects.toThrow(NotFoundException);
    });

    it("should throw BadRequestException when attempting to merge profile into itself", async () => {
      await expect(
        service.mergeProfiles("01711111111", "+8801711111111", "admin-1"),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("Verified Number Change Workflow", () => {
    it("should dispatch OTP to both old and new numbers on request", async () => {
      const mockProfile = { id: "prof-1", mobile: "+8801711111111" };
      prisma.profile.findUnique
        .mockResolvedValueOnce(mockProfile) // profile lookup
        .mockResolvedValueOnce(null); // newMobile duplicate check

      prisma.mobileChangeRequest.create.mockResolvedValue({
        id: "mcr-1",
        profileId: "prof-1",
        oldMobile: "+8801711111111",
        newMobile: "+8801722222222",
        expiresAt: new Date(Date.now() + 15 * 60000),
      });

      const res = await service.requestMobileChange(
        "prof-1",
        "01722222222",
        "10.0.0.1",
      );

      expect(res.requestId).toBe("mcr-1");
      expect(res.oldMobile).toBe("+8801711111111");
      expect(res.newMobile).toBe("+8801722222222");

      // Sent to old mobile
      expect(otpService.sendOtp).toHaveBeenCalledWith(
        "+8801711111111",
        "10.0.0.1",
        "NUMBER_CHANGE_OLD",
        undefined,
      );

      // Sent to new mobile
      expect(otpService.sendOtp).toHaveBeenCalledWith(
        "+8801722222222",
        "10.0.0.1",
        "NUMBER_CHANGE_NEW",
        undefined,
      );
    });

    it("should reject mobile change if new number is already registered to another profile", async () => {
      const mockProfile = { id: "prof-1", mobile: "+8801711111111" };
      const alreadyTaken = { id: "prof-2", mobile: "+8801722222222" };

      prisma.profile.findUnique
        .mockResolvedValueOnce(mockProfile)
        .mockResolvedValueOnce(alreadyTaken);

      await expect(
        service.requestMobileChange("prof-1", "01722222222", "10.0.0.1"),
      ).rejects.toThrow(ConflictException);

      expect(otpService.sendOtp).not.toHaveBeenCalled();
    });

    it("should complete mobile change only after both old and new OTPs are verified", async () => {
      const mockRequest = {
        id: "mcr-1",
        profileId: "prof-1",
        oldMobile: "+8801711111111",
        newMobile: "+8801722222222",
        oldVerified: false,
        newVerified: false,
        status: "PENDING",
        expiresAt: new Date(Date.now() + 60000),
      };

      prisma.mobileChangeRequest.findUnique.mockResolvedValue(mockRequest);
      prisma.mobileChangeRequest.update.mockResolvedValue({
        ...mockRequest,
        oldVerified: true,
        newVerified: true,
      });

      const res = await service.verifyAndFinalizeMobileChange(
        "mcr-1",
        "111111",
        "222222",
        "10.0.0.1",
      );

      expect(res.success).toBe(true);
      expect(res.status).toBe("COMPLETED");
      expect(res.mobile).toBe("+8801722222222");

      // Verified both OTPs
      expect(otpService.verifyOtp).toHaveBeenCalledWith(
        "+8801711111111",
        "111111",
        "10.0.0.1",
        undefined,
        "NUMBER_CHANGE_OLD",
      );
      expect(otpService.verifyOtp).toHaveBeenCalledWith(
        "+8801722222222",
        "222222",
        "10.0.0.1",
        undefined,
        "NUMBER_CHANGE_NEW",
      );

      // Updated profile
      expect(prisma.profile.update).toHaveBeenCalledWith({
        where: { id: "prof-1" },
        data: expect.objectContaining({
          mobile: "+8801722222222",
          last_activity_at: expect.any(Date),
        }),
      });

      // Audit logged
      expect(audit.logAction).toHaveBeenCalledWith(
        "system",
        "MOBILE_NUMBER_CHANGED",
        expect.objectContaining({
          profileId: "prof-1",
          oldMobile: "+8801711111111",
          newMobile: "+8801722222222",
        }),
      );
    });

    it("should save stepUpToken when requesting mobile change", async () => {
      const mockProfile = { id: "prof-1", mobile: "+8801711111111" };
      prisma.profile.findUnique
        .mockResolvedValueOnce(mockProfile)
        .mockResolvedValueOnce(null);

      prisma.mobileChangeRequest.create.mockResolvedValue({
        id: "mcr-1",
        profileId: "prof-1",
        oldMobile: "+8801711111111",
        newMobile: "+8801722222222",
        stepUpToken: "valid-step-up-tok",
        expiresAt: new Date(Date.now() + 15 * 60000),
      });

      await service.requestMobileChange(
        "prof-1",
        "01722222222",
        "10.0.0.1",
        "Chrome",
        "valid-step-up-tok",
      );

      expect(prisma.mobileChangeRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            stepUpToken: "valid-step-up-tok",
          }),
        }),
      );
    });

    it("should throw ForbiddenException if user attempts to verify change request of another profile (IDOR)", async () => {
      const mockRequest = {
        id: "mcr-other",
        profileId: "prof-victim",
        oldMobile: "+8801711111111",
        newMobile: "+8801722222222",
        status: "PENDING",
        expiresAt: new Date(Date.now() + 60000),
      };

      prisma.mobileChangeRequest.findUnique.mockResolvedValue(mockRequest);

      await expect(
        service.verifyOldMobileChange(
          "mcr-other",
          "123456",
          "10.0.0.1",
          undefined,
          "prof-attacker",
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.verifyNewMobileChange(
          "mcr-other",
          "123456",
          "10.0.0.1",
          undefined,
          "prof-attacker",
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
