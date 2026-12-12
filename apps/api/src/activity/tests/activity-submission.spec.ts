import { describe, it, expect, beforeEach, vi } from "vitest";
import { ActivitySubmissionService } from "../activity-submission.service";
import { ImageVerificationService } from "../image-verification.service";
import sharp from "sharp";
import { BadRequestException, NotFoundException } from "@nestjs/common";

describe("Activity Submission & Verification Suite (TDD)", () => {
  let submissionService: ActivitySubmissionService;
  let imageService: ImageVerificationService;

  let mockPrisma: any;
  let mockPointsService: any;
  let mockMagicLinkService: any;
  let mockAudit: any;

  // In-memory simulation tables
  let profilesTable: Map<string, any>;
  let submissionsTable: Map<string, any>;
  let photosTable: Map<string, any>;
  let activityTypesTable: Map<string, any>;

  beforeEach(() => {
    profilesTable = new Map();
    submissionsTable = new Map();
    photosTable = new Map();
    activityTypesTable = new Map();

    // 1. Seed Profile
    profilesTable.set("prof-imam-101", {
      id: "prof-imam-101",
      name: "ইমাম মাওলানা আব্দুর রহমান",
      mobile: "+8801712345678",
      total_points: 0,
    });

    profilesTable.set("prof-imam-102", {
      id: "prof-imam-102",
      name: "ইমাম মাওলানা কায়সার",
      mobile: "+8801787654321",
      total_points: 0,
    });

    // 2. Seed Activity Type Config
    activityTypesTable.set("CLEANUP_CAMPAIGN", {
      id: "act-cleanup",
      code: "CLEANUP_CAMPAIGN",
      name: "Cleanup Campaign",
      nameBn: "পরিচ্ছন্নতা অভিযান",
      points: 20,
      monthlyCap: 40,
      active: true,
    });

    activityTypesTable.set("KHUTBA", {
      id: "act-khutba",
      code: "KHUTBA",
      name: "Khutba Delivered",
      nameBn: "জুমার খুতবা প্রদান",
      points: 5,
      monthlyCap: 25,
      active: true,
    });

    mockPrisma = {
      profile: {
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          const p = profilesTable.get(where.id);
          return Promise.resolve(p ? { ...p } : null);
        }),
      },
      activityTypeConfig: {
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          const item = activityTypesTable.get(where.code);
          return Promise.resolve(item ? { ...item } : null);
        }),
      },
      activitySubmission: {
        create: vi.fn().mockImplementation(({ data }: any) => {
          const id = `sub-${Date.now()}-${Math.random()}`;
          const rec = { id, ...data, createdAt: new Date() };
          submissionsTable.set(id, rec);
          return Promise.resolve(rec);
        }),
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          const rec = submissionsTable.get(where.id);
          return Promise.resolve(rec ? { ...rec } : null);
        }),
        update: vi.fn().mockImplementation(({ where, data }: any) => {
          const rec = submissionsTable.get(where.id);
          if (!rec) throw new Error("Submission not found");
          const updated = { ...rec, ...data };
          submissionsTable.set(where.id, updated);
          return Promise.resolve(updated);
        }),
        findMany: vi.fn().mockImplementation(() => {
          return Promise.resolve(Array.from(submissionsTable.values()));
        }),
      },
      submissionPhoto: {
        create: vi.fn().mockImplementation(({ data }: any) => {
          const id = `photo-${Date.now()}-${Math.random()}`;
          const rec = { id, ...data, createdAt: new Date() };
          photosTable.set(id, rec);
          return Promise.resolve(rec);
        }),
        findMany: vi.fn().mockImplementation(({ where }: any) => {
          let list = Array.from(photosTable.values());
          if (where?.submissionId)
            list = list.filter((p) => p.submissionId === where.submissionId);
          return Promise.resolve(list);
        }),
      },
      $transaction: vi.fn().mockImplementation(async (callback: any) => {
        return callback(mockPrisma);
      }),
    };

    mockPointsService = {
      awardPoints: vi
        .fn()
        .mockImplementation(async ({ profileId, points }: any) => {
          const prof = profilesTable.get(profileId);
          prof.total_points += points;
          return {
            id: `ledg-${Date.now()}`,
            points,
            balanceAfter: prof.total_points,
          };
        }),
    };

    mockMagicLinkService = {
      inspectMagicLink: vi.fn().mockImplementation(async (token: string) => {
        if (token === "valid-magic-cleanup-token") {
          return {
            valid: true,
            status: "valid",
            profileId: "prof-imam-101",
            metadata: { activityCode: "CLEANUP_CAMPAIGN" },
          };
        }
        if (token === "valid-magic-general-token") {
          return {
            valid: true,
            status: "valid",
            profileId: "prof-imam-102",
            metadata: {},
          };
        }
        return { valid: false, status: "expired" };
      }),
    };

    mockAudit = {
      logAction: vi.fn().mockResolvedValue({ id: "audit-act-1" }),
    };

    imageService = new ImageVerificationService();
    submissionService = new ActivitySubmissionService(
      mockPrisma,
      imageService,
      mockPointsService,
      mockMagicLinkService,
      mockAudit,
    );
  });

  describe("1. End-to-End Cleanup Campaign Submission via Magic Link", () => {
    it("should allow an imam to upload one photo via Magic Link, save it, and add 20 points within seconds", async () => {
      // Create a valid test photo
      const samplePhoto = await sharp({
        create: {
          width: 400,
          height: 300,
          channels: 3,
          background: { r: 60, g: 140, b: 60 },
        },
      })
        .composite([
          {
            input: Buffer.from(
              `<svg width="400" height="300"><text x="50" y="150" font-size="28" fill="white">মসজিদ পরিচ্ছন্নতা</text></svg>`,
            ),
          },
        ])
        .jpeg({ quality: 80 })
        .toBuffer();

      const result = await submissionService.submitViaMagicLink({
        token: "valid-magic-cleanup-token",
        title: "মসজিদ প্রাঙ্গণ পরিষ্কার কার্যক্রম",
        description:
          "জুমার নামাজের পর মুসল্লিদের সাথে নিয়ে মসজিদ আঙিনা পরিষ্কার করা হয়।",
        latitude: 23.8103,
        longitude: 90.4125,
        photos: [
          {
            data: samplePhoto.toString("base64"),
            mimeType: "image/jpeg",
            filename: "cleanup.jpg",
          },
        ],
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe("APPROVED");
      expect(result.pointsAwarded).toBe(20);
      expect(result.isSuspicious).toBe(false);

      // Verify points were posted to PointsService immediately
      expect(mockPointsService.awardPoints).toHaveBeenCalledTimes(1);
      expect(mockPointsService.awardPoints).toHaveBeenCalledWith(
        expect.objectContaining({
          profileId: "prof-imam-101",
          activityCode: "CLEANUP_CAMPAIGN",
          points: 20,
        }),
      );

      // Verify photo stored with perceptual hash
      const savedPhotos = Array.from(photosTable.values());
      expect(savedPhotos.length).toBe(1);
      expect(savedPhotos[0].pHash).toBeDefined();
      expect(savedPhotos[0].pHash.length).toBe(16);

      // Verify trainee points balance
      const imam = profilesTable.get("prof-imam-101");
      expect(imam.total_points).toBe(20);
    });

    it("should reject submission if Magic Link is invalid or expired", async () => {
      await expect(
        submissionService.submitViaMagicLink({
          token: "expired-or-invalid-token",
          activityCode: "CLEANUP_CAMPAIGN",
          photos: [],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("2. Perceptual Hash Duplicate Detection (Photo Reuse Interception)", () => {
    it("should detect duplicate photo reuse by a different trainee and mark NEEDS_REVIEW without awarding points", async () => {
      // 1. First imam uploads an original photo
      const originalPhoto = await sharp({
        create: {
          width: 500,
          height: 350,
          channels: 3,
          background: { r: 120, g: 70, b: 180 },
        },
      })
        .composite([
          {
            input: Buffer.from(
              `<svg width="500" height="350"><circle cx="250" cy="175" r="100" fill="gold"/></svg>`,
            ),
          },
        ])
        .jpeg({ quality: 85 })
        .toBuffer();

      // Submit by Imam 1
      await submissionService.submitViaMagicLink({
        token: "valid-magic-cleanup-token",
        photos: [
          { data: originalPhoto.toString("base64"), mimeType: "image/jpeg" },
        ],
      });

      expect(mockPointsService.awardPoints).toHaveBeenCalledTimes(1);

      // 2. Second imam attempts to reuse the same photo (slightly resized/recompressed)
      const reusedPhoto = await sharp(originalPhoto)
        .resize(400, 280)
        .jpeg({ quality: 65 })
        .toBuffer();

      const secondResult = await submissionService.submitViaMagicLink({
        token: "valid-magic-general-token",
        activityCode: "CLEANUP_CAMPAIGN",
        photos: [
          { data: reusedPhoto.toString("base64"), mimeType: "image/jpeg" },
        ],
      });

      // Verification checks: Should be accepted into DB for audit, but marked suspicious with 0 points
      expect(secondResult.success).toBe(true);
      expect(secondResult.status).toBe("NEEDS_REVIEW");
      expect(secondResult.isSuspicious).toBe(true);
      expect(secondResult.suspiciousReasons).toContain(
        "DUPLICATE_PHOTO_DETECTED",
      );
      expect(secondResult.pointsAwarded).toBe(0);

      // PointsService should NOT have been called for the second submission
      expect(mockPointsService.awardPoints).toHaveBeenCalledTimes(1);

      const imam2 = profilesTable.get("prof-imam-102");
      expect(imam2.total_points).toBe(0);
    });
  });

  describe("3. Corrupt or Blank Image Interception", () => {
    it("should throw BadRequestException when uploading corrupt image data", async () => {
      await expect(
        submissionService.submitViaMagicLink({
          token: "valid-magic-cleanup-token",
          photos: [{ data: Buffer.from("bad data").toString("base64") }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it("should throw BadRequestException when uploading solid blank dummy image", async () => {
      const solidWhite = await sharp({
        create: {
          width: 300,
          height: 300,
          channels: 3,
          background: { r: 255, g: 255, b: 255 },
        },
      })
        .png()
        .toBuffer();

      await expect(
        submissionService.submitViaMagicLink({
          token: "valid-magic-cleanup-token",
          photos: [
            { data: solidWhite.toString("base64"), mimeType: "image/png" },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("4. Monthly Summary Report Mode", () => {
    it("should accept free-text monthly report with photos for previous month", async () => {
      const reportPhoto = await sharp({
        create: {
          width: 400,
          height: 300,
          channels: 3,
          background: { r: 40, g: 80, b: 120 },
        },
      })
        .composite([
          {
            input: Buffer.from(
              `<svg width="400" height="300"><text x="30" y="100" fill="white">মাসিক রিপোর্ট</text></svg>`,
            ),
          },
        ])
        .jpeg({ quality: 80 })
        .toBuffer();

      const result = await submissionService.submitViaPortal("prof-imam-101", {
        activityCode: "CLEANUP_CAMPAIGN",
        title: "অক্টোবর ২০২৬ মাসিক কার্যক্রম প্রতিবেদন",
        description:
          "বিগত মাসে ৪টি জুমার খুতবা, ২টি তালিম হালাকা এবং ১টি পরিচ্ছন্নতা অভিযান সফলভাবে সম্পন্ন হয়েছে।",
        isMonthlyReport: true,
        reportMonth: "2026-10",
        photos: [
          { data: reportPhoto.toString("base64"), mimeType: "image/jpeg" },
        ],
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe("APPROVED");

      const savedSubmissions = Array.from(submissionsTable.values());
      const report = savedSubmissions.find((s) => s.isMonthlyReport === true);
      expect(report).toBeDefined();
      expect(report.reportMonth).toBe("2026-10");
    });
  });
});
