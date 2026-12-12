import { describe, it, expect, beforeEach, vi } from "vitest";
import { ActivitySubmissionService } from "../activity-submission.service";
import { ImageVerificationService } from "../image-verification.service";
import { BadRequestException, NotFoundException } from "@nestjs/common";

describe("Activity Moderation & Cancellation Workflow Suite (TDD)", () => {
  let submissionService: ActivitySubmissionService;
  let imageService: ImageVerificationService;

  let mockPrisma: any;
  let mockPointsService: any;
  let mockMagicLinkService: any;
  let mockNotificationService: any;
  let mockAudit: any;

  let profilesTable: Map<string, any>;
  let submissionsTable: Map<string, any>;
  let pointLedgerTable: Map<string, any>;
  let activityTypesTable: Map<string, any>;

  beforeEach(() => {
    profilesTable = new Map();
    submissionsTable = new Map();
    pointLedgerTable = new Map();
    activityTypesTable = new Map();

    // 1. Seed Profile
    profilesTable.set("prof-imam-201", {
      id: "prof-imam-201",
      name: "মাওলানা মোহাম্মদ আব্দুল্লাহ",
      mobile: "+8801711223344",
      total_points: 20,
      district: { name: "কুমিল্লা" },
    });

    profilesTable.set("prof-imam-202", {
      id: "prof-imam-202",
      name: "মাওলানা উসামা",
      mobile: "+8801722334455",
      total_points: 20,
      district: { name: "ফেনী" },
    });

    // 2. Seed Activity Type Config
    activityTypesTable.set("CLEANUP_CAMPAIGN", {
      id: "act-cleanup",
      code: "CLEANUP_CAMPAIGN",
      name: "Cleanup Campaign",
      nameBn: "পরিচ্ছন্নতা অভিযান",
      points: 20,
      active: true,
    });

    // 3. Seed an APPROVED submission with linked PointLedger entry
    submissionsTable.set("sub-cleanup-01", {
      id: "sub-cleanup-01",
      profileId: "prof-imam-201",
      activityCode: "CLEANUP_CAMPAIGN",
      title: "মসজিদ প্রাঙ্গণ পরিচ্ছন্নতা",
      description: "মাঠ ও আঙিনা পরিষ্কার করা হয়।",
      photoUrl: "https://storage.as-sunnah.org/cleanup1.jpg",
      pHash: "1234567890abcdef",
      status: "APPROVED",
      pointsAwarded: 20,
      isSuspicious: false,
      suspiciousReasons: [],
      createdAt: new Date("2026-11-20T10:00:00Z"),
    });

    pointLedgerTable.set("ledg-cleanup-01", {
      id: "ledg-cleanup-01",
      profileId: "prof-imam-201",
      submissionId: "sub-cleanup-01",
      activityCode: "CLEANUP_CAMPAIGN",
      points: 20,
      balanceAfter: 20,
      reason: "অটো-ভেরিফাইড কার্যক্রম: মসজিদ প্রাঙ্গণ পরিচ্ছন্নতা",
      isReversal: false,
      createdAt: new Date("2026-11-20T10:00:00Z"),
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
        findUnique: vi.fn().mockImplementation(({ where, include }: any) => {
          const rec = submissionsTable.get(where.id);
          if (!rec) return Promise.resolve(null);
          const cloned = { ...rec };
          if (include?.profile)
            cloned.profile = profilesTable.get(rec.profileId);
          if (include?.pointLedgerEntries) {
            cloned.pointLedgerEntries = Array.from(
              pointLedgerTable.values(),
            ).filter((l) => l.submissionId === rec.id && !l.isReversal);
          }
          return Promise.resolve(cloned);
        }),
        update: vi.fn().mockImplementation(({ where, data }: any) => {
          const rec = submissionsTable.get(where.id);
          if (!rec) throw new Error("Submission not found");
          const updated = { ...rec, ...data };
          submissionsTable.set(where.id, updated);
          return Promise.resolve(updated);
        }),
        findMany: vi.fn().mockImplementation(({ where }: any) => {
          let list = Array.from(submissionsTable.values());
          if (where?.OR) {
            list = list.filter((s) => {
              return where.OR.some((cond: any) => {
                if (cond.status && s.status === cond.status) return true;
                if (
                  cond.isSuspicious !== undefined &&
                  s.isSuspicious === cond.isSuspicious
                )
                  return true;
                return false;
              });
            });
          }
          if (where?.status) {
            if (where.status.in) {
              list = list.filter((s) => where.status.in.includes(s.status));
            } else {
              list = list.filter((s) => s.status === where.status);
            }
          }
          if (typeof where?.isSuspicious === "boolean") {
            list = list.filter((s) => s.isSuspicious === where.isSuspicious);
          }
          if (where?.activityCode) {
            list = list.filter((s) => s.activityCode === where.activityCode);
          }
          return Promise.resolve(
            list.map((s) => ({
              ...s,
              profile: profilesTable.get(s.profileId),
            })),
          );
        }),
        count: vi
          .fn()
          .mockImplementation(() => Promise.resolve(submissionsTable.size)),
      },
      pointLedger: {
        findMany: vi.fn().mockImplementation(({ where }: any) => {
          let list = Array.from(pointLedgerTable.values());
          if (where?.submissionId)
            list = list.filter((l) => l.submissionId === where.submissionId);
          if (where?.isReversal !== undefined)
            list = list.filter((l) => l.isReversal === where.isReversal);
          return Promise.resolve(list);
        }),
      },
      submissionPhoto: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      $transaction: vi
        .fn()
        .mockImplementation(async (callback: any) => callback(mockPrisma)),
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
      reversePoints: vi
        .fn()
        .mockImplementation(
          async (ledgerId: string, reason: string, adminId?: string) => {
            const original = pointLedgerTable.get(ledgerId);
            if (!original) throw new Error("Ledger entry not found");
            const prof = profilesTable.get(original.profileId);
            prof.total_points -= original.points;

            const rev = {
              id: `rev-${Date.now()}`,
              profileId: original.profileId,
              submissionId: original.submissionId,
              points: -original.points,
              balanceAfter: prof.total_points,
              isReversal: true,
              reversalOfId: ledgerId,
              reversedBy: adminId,
              reason: `Reversal: ${reason}`,
              createdAt: new Date(),
            };
            pointLedgerTable.set(rev.id, rev);
            return rev;
          },
        ),
    };

    mockMagicLinkService = {
      inspectMagicLink: vi.fn(),
    };

    mockNotificationService = {
      send: vi
        .fn()
        .mockResolvedValue({ messageId: "sms-reversal-1", status: "SENT" }),
    };

    mockAudit = {
      logAction: vi.fn().mockResolvedValue({ id: "audit-mod-1" }),
    };

    imageService = new ImageVerificationService();
    submissionService = new ActivitySubmissionService(
      mockPrisma,
      imageService,
      mockPointsService,
      mockMagicLinkService,
      mockAudit,
      mockNotificationService,
    );
  });

  describe("1. Submission Cancellation & Points Reversal Workflow", () => {
    it("should cancel submission, reverse points atomically, deduct profile total_points, log audit, and notify trainee politely", async () => {
      const cancelDto = {
        reason: "ছবিটি ইন্টারনেট থেকে সংগৃহীত এবং ভুয়া বলে প্রমাণিত হয়েছে।",
        notifyTrainee: true,
      };

      const result = await submissionService.cancelSubmission(
        "sub-cleanup-01",
        "admin-reviewer-01",
        cancelDto,
      );

      expect(result).toBeDefined();
      expect(result!.status).toBe("CANCELLED");
      expect(result!.pointsAwarded).toBe(0);
      expect(result!.rejectionReason).toBe(cancelDto.reason);

      // Verify PointsService.reversePoints was called with target ledger entry
      expect(mockPointsService.reversePoints).toHaveBeenCalledTimes(1);
      expect(mockPointsService.reversePoints).toHaveBeenCalledWith(
        "ledg-cleanup-01",
        cancelDto.reason,
        "admin-reviewer-01",
      );

      // Verify profile total points decremented back to 0
      const imam = profilesTable.get("prof-imam-201");
      expect(imam.total_points).toBe(0);

      // Verify Audit Log recorded
      expect(mockAudit.logAction).toHaveBeenCalledWith(
        "admin-reviewer-01",
        "ACTIVITY_SUBMISSION_CANCELLED",
        expect.objectContaining({
          submissionId: "sub-cleanup-01",
          profileId: "prof-imam-201",
          pointsReversed: 20,
        }),
      );

      // Verify polite Bengali notification was sent
      expect(mockNotificationService.send).toHaveBeenCalledTimes(1);
      const notifCall = mockNotificationService.send.mock.calls[0][0];
      expect(notifCall.to).toBe("+8801711223344");
      expect(notifCall.body).toContain("বাতিল করা হয়েছে");
      expect(notifCall.body).toContain(cancelDto.reason);
    });

    it("should reject cancellation if submission is already cancelled", async () => {
      submissionsTable.get("sub-cleanup-01").status = "CANCELLED";

      await expect(
        submissionService.cancelSubmission(
          "sub-cleanup-01",
          "admin-reviewer-01",
          {
            reason: "পুনরায় বাতিল চেষ্টা",
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("2. 'Needs Review' Priority Queue", () => {
    it("should return submissions requiring review with highlighted suspicious reasons", async () => {
      submissionsTable.set("sub-suspicious-01", {
        id: "sub-suspicious-01",
        profileId: "prof-imam-202",
        activityCode: "CLEANUP_CAMPAIGN",
        title: "সন্দেহভাজন পরিষ্কার অভিযান",
        status: "NEEDS_REVIEW",
        isSuspicious: true,
        suspiciousReasons: ["DUPLICATE_PHOTO_DETECTED"],
        createdAt: new Date(),
      });

      const queue = await submissionService.getNeedsReviewQueue();
      expect(queue.items.length).toBe(1);
      expect(queue.items[0].id).toBe("sub-suspicious-01");
      expect(queue.items[0].suspiciousReasons).toContain(
        "DUPLICATE_PHOTO_DETECTED",
      );
    });
  });

  describe("3. Bulk Moderation Actions", () => {
    it("should bulk approve or bulk cancel multiple submissions in batch", async () => {
      submissionsTable.set("sub-pending-01", {
        id: "sub-pending-01",
        profileId: "prof-imam-201",
        activityCode: "CLEANUP_CAMPAIGN",
        title: "পেন্ডিং ১",
        status: "NEEDS_REVIEW",
        pointsAwarded: 0,
        createdAt: new Date(),
      });

      submissionsTable.set("sub-pending-02", {
        id: "sub-pending-02",
        profileId: "prof-imam-202",
        activityCode: "CLEANUP_CAMPAIGN",
        title: "পেন্ডিং ২",
        status: "NEEDS_REVIEW",
        pointsAwarded: 0,
        createdAt: new Date(),
      });

      const bulkResult = await submissionService.bulkAction("admin-super-01", {
        action: "APPROVE",
        submissionIds: ["sub-pending-01", "sub-pending-02"],
        reason: "এডমিন কর্তৃক বাল্ক অনুমোদন",
      });

      expect(bulkResult.processedCount).toBe(2);
      expect(submissionsTable.get("sub-pending-01").status).toBe("APPROVED");
      expect(submissionsTable.get("sub-pending-02").status).toBe("APPROVED");
    });
  });

  describe("4. Random Sample Selection for Phone Call-Back Verification", () => {
    it("should extract cryptographically randomized sample of approved submissions with contact info", async () => {
      // Seed 10 approved submissions
      for (let i = 1; i <= 10; i++) {
        const id = `sub-sample-${i}`;
        submissionsTable.set(id, {
          id,
          profileId: "prof-imam-201",
          activityCode: "CLEANUP_CAMPAIGN",
          title: `কার্যক্রম ${i}`,
          photoUrl: `https://storage.as-sunnah.org/photo-${i}.jpg`,
          status: "APPROVED",
          pointsAwarded: 20,
          createdAt: new Date(),
        });
      }

      const sample = await submissionService.generateRandomSample(
        "admin-qa-01",
        {
          sampleSize: 3,
          status: "APPROVED",
        },
      );

      expect(sample.items.length).toBe(3);
      expect(sample.items[0].mobile).toBe("+8801711223344");
      expect(sample.items[0].traineeName).toContain("মাওলানা");
      expect(mockAudit.logAction).toHaveBeenCalledWith(
        "admin-qa-01",
        "ACTIVITY_CALLBACK_SAMPLE_GENERATED",
        expect.objectContaining({
          sampleSize: 3,
        }),
      );
    });
  });
});
