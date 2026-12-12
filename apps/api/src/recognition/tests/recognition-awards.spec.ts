// Test: Recognition Workflows, Every-4-Months Awards & J-11 Annual Reunion Spec
// Purpose: Verify social media promotion kit, every-4-months awards execution (< 10 minutes requirement), honour certificates, and J-11 annual reunion with seating & QR check-in reuse

import { describe, it, expect, beforeEach, vi } from "vitest";
import { RecognitionService } from "../recognition.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../audit/audit.service";
import { AwardCycleStatus } from "@prisma/client";

describe("Feature 024: Recognition Workflows Suite", () => {
  let recognitionService: RecognitionService;
  let mockPrisma: any;
  let mockAudit: any;

  // In-memory mock database
  const profilesDb = new Map<string, any>();
  const submissionsDb = new Map<string, any>();
  const socialCardsDb = new Map<string, any>();
  const awardCyclesDb = new Map<string, any>();
  const awardWinnersDb = new Map<string, any>();
  const reunionEventsDb = new Map<string, any>();
  const reunionInvitationsDb = new Map<string, any>();

  beforeEach(() => {
    profilesDb.clear();
    submissionsDb.clear();
    socialCardsDb.clear();
    awardCyclesDb.clear();
    awardWinnersDb.clear();
    reunionEventsDb.clear();
    reunionInvitationsDb.clear();

    // Seed 10 sample imams with varying points
    for (let i = 1; i <= 10; i++) {
      const id = `profile-${i}`;
      profilesDb.set(id, {
        id,
        name: `মাওলানা মো: ইমাম ${i}`,
        mobile: `+880171100000${i}`,
        status: "ACTIVE",
        deletedAt: null,
        mergedIntoId: null,
        total_points: (11 - i) * 100, // profile-1 has 1000 pts, profile-2 has 900 pts...
        district: { name: "Dhaka", nameBn: "ঢাকা" },
        upazila: { name: "Mirpur", nameBn: "মিরপুর" },
        _count: {
          activitySubmissions: 15 - i,
          attendances: 10,
        },
      });
    }

    // Seed an approved outstanding activity submission
    submissionsDb.set("sub-1", {
      id: "sub-1",
      profileId: "profile-1",
      title: "দাওয়াতুস সুন্নাহ সাপ্তাহিক তাফসির ও সমাজ সংস্কার কার্যক্রম",
      description:
        "প্রতি সপ্তাহে শতাধিক সাধারণ মানুষকে সম্পৃক্ত করে সফলভাবে কুরআন ও সুন্নাহর মৌলিক শিক্ষা প্রদান করা হচ্ছে।",
      pointsAwarded: 50,
      status: "APPROVED",
      feedHidden: false,
      createdAt: new Date(),
    });

    mockPrisma = {
      profile: {
        findUnique: vi
          .fn()
          .mockImplementation(({ where }: { where: { id: string } }) => {
            return Promise.resolve(profilesDb.get(where.id) || null);
          }),
        findMany: vi
          .fn()
          .mockImplementation(({ where, take, orderBy }: any) => {
            let list = Array.from(profilesDb.values());
            if (where?.id?.in) {
              list = list.filter((p) => where.id.in.includes(p.id));
            }
            if (where?.status) {
              list = list.filter((p) => p.status === where.status);
            }
            if (orderBy?.[0]?.total_points === "desc") {
              list.sort((a, b) => b.total_points - a.total_points);
            }
            if (take) {
              list = list.slice(0, take);
            }
            return Promise.resolve(list);
          }),
      },
      activitySubmission: {
        findUnique: vi
          .fn()
          .mockImplementation(({ where }: { where: { id: string } }) => {
            return Promise.resolve(submissionsDb.get(where.id) || null);
          }),
        findMany: vi.fn().mockImplementation(() => {
          const list = Array.from(submissionsDb.values()).map((s) => ({
            ...s,
            profile: profilesDb.get(s.profileId),
          }));
          return Promise.resolve(list);
        }),
      },
      socialPromotionCard: {
        create: vi.fn().mockImplementation(({ data }: any) => {
          const id = `card-${Date.now()}`;
          const rec = { id, createdAt: new Date(), ...data };
          socialCardsDb.set(id, rec);
          return Promise.resolve(rec);
        }),
        findMany: vi.fn().mockImplementation(() => {
          return Promise.resolve(Array.from(socialCardsDb.values()));
        }),
      },
      awardCycle: {
        findFirst: vi.fn().mockImplementation(({ where }: any) => {
          for (const c of awardCyclesDb.values()) {
            if (c.year === where.year && c.cycleNumber === where.cycleNumber)
              return Promise.resolve(c);
          }
          return Promise.resolve(null);
        }),
        findUnique: vi
          .fn()
          .mockImplementation(({ where }: { where: { id: string } }) => {
            const c = awardCyclesDb.get(where.id);
            if (!c) return Promise.resolve(null);
            const winners = Array.from(awardWinnersDb.values()).filter(
              (w) => w.cycleId === c.id,
            );
            return Promise.resolve({ ...c, winners });
          }),
        create: vi.fn().mockImplementation(({ data }: any) => {
          const id = `cycle-${Date.now()}`;
          const rec = { id, createdAt: new Date(), ...data };
          awardCyclesDb.set(id, rec);
          return Promise.resolve(rec);
        }),
        update: vi.fn().mockImplementation(({ where, data }: any) => {
          const existing = awardCyclesDb.get(where.id);
          if (existing) {
            const updated = { ...existing, ...data };
            awardCyclesDb.set(where.id, updated);
            return Promise.resolve(updated);
          }
          return Promise.resolve(null);
        }),
        findMany: vi.fn().mockImplementation(() => {
          const list = Array.from(awardCyclesDb.values()).map((c) => ({
            ...c,
            winners: Array.from(awardWinnersDb.values())
              .filter((w) => w.cycleId === c.id)
              .map((w) => ({ ...w, profile: profilesDb.get(w.profileId) })),
          }));
          return Promise.resolve(list);
        }),
      },
      awardWinner: {
        findMany: vi.fn().mockImplementation(() => {
          return Promise.resolve(Array.from(awardWinnersDb.values()));
        }),
        upsert: vi.fn().mockImplementation(({ where, create, update }: any) => {
          const key = `${where.cycleId_profileId.cycleId}-${where.cycleId_profileId.profileId}`;
          let rec = awardWinnersDb.get(key);
          if (rec) {
            rec = { ...rec, ...update, updatedAt: new Date() };
          } else {
            rec = {
              id: `win-${Date.now()}-${Math.random()}`,
              createdAt: new Date(),
              updatedAt: new Date(),
              ...create,
            };
          }
          awardWinnersDb.set(key, rec);
          return Promise.resolve(rec);
        }),
      },
      reunionEvent: {
        create: vi.fn().mockImplementation(({ data }: any) => {
          const id = `reunion-${Date.now()}`;
          const rec = { id, createdAt: new Date(), ...data };
          reunionEventsDb.set(id, rec);
          return Promise.resolve(rec);
        }),
        findUnique: vi
          .fn()
          .mockImplementation(({ where }: { where: { id: string } }) => {
            const r = reunionEventsDb.get(where.id);
            if (!r) return Promise.resolve(null);
            const invitations = Array.from(reunionInvitationsDb.values())
              .filter((i) => i.reunionId === r.id)
              .map((i) => ({ ...i, profile: profilesDb.get(i.profileId) }));
            return Promise.resolve({ ...r, invitations });
          }),
        findMany: vi.fn().mockImplementation(() => {
          const list = Array.from(reunionEventsDb.values()).map((r) => ({
            ...r,
            _count: {
              invitations: Array.from(reunionInvitationsDb.values()).filter(
                (i) => i.reunionId === r.id,
              ).length,
            },
          }));
          return Promise.resolve(list);
        }),
      },
      reunionInvitation: {
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          for (const inv of reunionInvitationsDb.values()) {
            if (where.magicToken && inv.magicToken === where.magicToken) {
              return Promise.resolve({
                ...inv,
                reunion: reunionEventsDb.get(inv.reunionId),
                profile: profilesDb.get(inv.profileId),
              });
            }
            if (where.qrToken && inv.qrToken === where.qrToken) {
              return Promise.resolve({
                ...inv,
                reunion: reunionEventsDb.get(inv.reunionId),
                profile: profilesDb.get(inv.profileId),
              });
            }
          }
          return Promise.resolve(null);
        }),
        upsert: vi.fn().mockImplementation(({ where, create, update }: any) => {
          const key = `${where.reunionId_profileId.reunionId}-${where.reunionId_profileId.profileId}`;
          let rec = reunionInvitationsDb.get(key);
          if (rec) {
            rec = { ...rec, ...update, updatedAt: new Date() };
          } else {
            rec = {
              id: `inv-${Date.now()}-${Math.random()}`,
              createdAt: new Date(),
              updatedAt: new Date(),
              checkedIn: false,
              ...create,
            };
          }
          reunionInvitationsDb.set(key, rec);
          return Promise.resolve(rec);
        }),
        update: vi.fn().mockImplementation(({ where, data }: any) => {
          for (const [k, inv] of reunionInvitationsDb.entries()) {
            if (inv.id === where.id) {
              const updated = { ...inv, ...data, updatedAt: new Date() };
              reunionInvitationsDb.set(k, updated);
              return Promise.resolve(updated);
            }
          }
          return Promise.resolve(null);
        }),
        updateMany: vi.fn().mockImplementation(({ where, data }: any) => {
          let count = 0;
          for (const [k, inv] of reunionInvitationsDb.entries()) {
            if (
              inv.id === where.id &&
              (where.checkedIn === undefined ||
                Boolean(inv.checkedIn) === Boolean(where.checkedIn))
            ) {
              const updated = { ...inv, ...data, updatedAt: new Date() };
              reunionInvitationsDb.set(k, updated);
              count++;
            }
          }
          return Promise.resolve({ count });
        }),
      },
      $transaction: vi.fn().mockImplementation(async (cb: any) => {
        if (typeof cb === "function") {
          return cb(mockPrisma);
        }
        if (Array.isArray(cb)) {
          return Promise.all(cb);
        }
        return cb;
      }),
    };

    mockAudit = {
      logAction: vi.fn().mockResolvedValue({ id: "audit-1" }),
    };

    recognitionService = new RecognitionService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
    );
  });

  // ==========================================
  // Test Suite 1: Social Media Promotion Kit
  // ==========================================
  describe("1. Social Media Promotion Kit", () => {
    it("should fetch outstanding approved submissions", async () => {
      const submissions = await recognitionService.getOutstandingSubmissions();
      expect(submissions.length).toBeGreaterThan(0);
      expect(submissions[0].id).toBe("sub-1");
      expect(submissions[0].profile.name).toContain("মাওলানা মো: ইমাম 1");
    });

    it("should generate formatted Bangla social copy with official hashtags and SVG card", async () => {
      const result = await recognitionService.generateSocialCard(
        {
          profileId: "profile-1",
          submissionId: "sub-1",
          templateTheme: "EMERALD_GOLD",
        },
        "admin-user-1",
      );

      expect(result.card).toBeDefined();
      expect(result.captionBangla).toContain(
        "আস্-সুন্নাহ ফাউন্ডেশন অনুকরণীয় ইমাম কার্যক্রম",
      );
      expect(result.captionBangla).toContain("মাওলানা মো: ইমাম 1");
      expect(result.captionBangla).toContain(
        "#আস্_সুন্নাহ_ফাউন্ডেশন #সেরা_ইমাম #দাওয়াতুস_সুন্নাহ",
      );
      expect(result.svgCard).toContain("<svg");
      expect(result.svgCard).toContain("মাওলানা মো: ইমাম 1");

      // Verify Audit Log
      expect(mockAudit.logAction).toHaveBeenCalledWith(
        "admin-user-1",
        "RECOGNITION_SOCIAL_CARD_GENERATED",
        expect.objectContaining({
          profileId: "profile-1",
        }),
      );
    });
  });

  // ==========================================
  // Test Suite 2: Every-4-Months Awards Engine
  // ==========================================
  describe("2. Every-4-Months Awards Engine & Execution Benchmark", () => {
    it("should create an active 4-month award cycle", async () => {
      const cycle = await recognitionService.createAwardCycle(
        {
          title: "চতুর্মাসিক ইমাম সম্মাননা ২০২৬ (১ম পর্ব)",
          year: 2026,
          cycleNumber: 1,
          startDate: "2026-01-01",
          endDate: "2026-04-30",
          topPerformerCount: 5,
        },
        "admin-user-1",
      );

      expect(cycle.id).toBeDefined();
      expect(cycle.status).toBe(AwardCycleStatus.ACTIVE);
      expect(cycle.cycleNumber).toBe(1);
    });

    it("should rank performers accurately by cumulative points on the cycle leaderboard", async () => {
      const cycle = await recognitionService.createAwardCycle(
        {
          title: "চতুর্মাসিক ইমাম সম্মাননা ২০২৬ (১ম পর্ব)",
          year: 2026,
          cycleNumber: 1,
          startDate: "2026-01-01",
          endDate: "2026-04-30",
          topPerformerCount: 5,
        },
        "admin-user-1",
      );

      const leaderboard = await recognitionService.getCycleLeaderboard(
        cycle.id,
      );
      expect(leaderboard.rankedPerformers.length).toBe(5);

      // Rank 1 must have highest points (1000)
      expect(leaderboard.rankedPerformers[0].rank).toBe(1);
      expect(leaderboard.rankedPerformers[0].totalPoints).toBe(1000);
      expect(leaderboard.rankedPerformers[0].name).toContain("ইমাম 1");

      // Rank 2 must have 900 points
      expect(leaderboard.rankedPerformers[1].rank).toBe(2);
      expect(leaderboard.rankedPerformers[1].totalPoints).toBe(900);
    });

    it("should finalize awards in under 10 seconds: mark winners, issue honour certs & dispatch congratulations (meeting Done When < 10 mins requirement)", async () => {
      const cycle = await recognitionService.createAwardCycle(
        {
          title: "চতুর্মাসিক ইমাম সম্মাননা ২০২৬ (১ম পর্ব)",
          year: 2026,
          cycleNumber: 1,
          startDate: "2026-01-01",
          endDate: "2026-04-30",
          topPerformerCount: 3,
        },
        "admin-user-1",
      );

      const startTime = Date.now();

      // Finalize top 3 winners
      const result = await recognitionService.finalizeAwards(
        cycle.id,
        {
          winnerProfileIds: ["profile-1", "profile-2", "profile-3"],
          issueCertificates: true,
          sendCongratsMessage: true,
        },
        "admin-user-1",
      );

      const durationMs = Date.now() - startTime;

      expect(result.success).toBe(true);
      expect(result.winnerCount).toBe(3);

      // Assert Done When: Awards flow finishes in under 10 seconds (way below 10 minutes limit)
      expect(durationMs).toBeLessThan(10000);

      // Verify certificate numbers format
      const winners = Array.from(awardWinnersDb.values());
      expect(winners.length).toBe(3);

      const rank1Winner = winners.find((w) => w.rank === 1);
      expect(rank1Winner?.certificateIssued).toBe(true);
      expect(rank1Winner?.certificateNumber).toBe("HONOUR-2026-T1-001");
      expect(rank1Winner?.congratsMessageSent).toBe(true);

      const rank2Winner = winners.find((w) => w.rank === 2);
      expect(rank2Winner?.certificateNumber).toBe("HONOUR-2026-T1-002");

      // Verify cycle completed
      const updatedCycle = awardCyclesDb.get(cycle.id);
      expect(updatedCycle.status).toBe(AwardCycleStatus.COMPLETED);

      // Verify idempotency & double-send prevention: attempting to re-finalize throws BadRequestException
      await expect(
        recognitionService.finalizeAwards(
          cycle.id,
          {
            winnerProfileIds: ["profile-1"],
          },
          "admin-user-1",
        ),
      ).rejects.toThrow("এই সম্মাননা সাইকেলটি ইতোমধ্যে চূড়ান্ত করা হয়েছে");
    });

    it("should reject invalid award cycle inputs defensively", async () => {
      await expect(
        recognitionService.createAwardCycle(
          {
            title: "",
            year: 2026,
            cycleNumber: 1,
            startDate: "2026-01-01",
            endDate: "2026-04-30",
          },
          "admin-1",
        ),
      ).rejects.toThrow("সম্মাননা সাইকেলের শিরোনাম প্রদান করা আবশ্যক");

      await expect(
        recognitionService.createAwardCycle(
          {
            title: "Test Cycle",
            year: 2026,
            cycleNumber: 5, // Invalid: must be 1, 2, or 3
            startDate: "2026-01-01",
            endDate: "2026-04-30",
          },
          "admin-1",
        ),
      ).rejects.toThrow("সাইকেল নম্বর ১, ২ অথবা ৩ হতে হবে");
    });
  });

  // ==========================================
  // Test Suite 3: J-11 Annual Reunion & Seating
  // ==========================================
  describe("3. J-11 Annual Reunion Management, Seating & QR Check-In", () => {
    it("should create annual reunion event and dispatch invitations with VIP seating for top performers", async () => {
      const reunion = await recognitionService.createReunionEvent(
        {
          title: "বাৎসরিক জাতীয় ইমাম মিলনমেলা ২০২৬ (J-11)",
          year: 2026,
          eventDate: "2026-11-25T09:00:00Z",
          venue: "আস্-সুন্নাহ ফাউন্ডেশন কনভেনশন সেন্টার, ঢাকা",
          totalCapacity: 10,
        },
        "admin-user-1",
      );

      expect(reunion.id).toBeDefined();

      // Mark profile-1 as an award winner
      awardWinnersDb.set("cycle-profile-1", {
        profileId: "profile-1",
        rank: 1,
        awardCategory: "জাতীয় শীর্ষ ইমাম সম্মাননা",
      });

      // Dispatch invitations
      const dispatchRes = await recognitionService.dispatchInvitations(
        reunion.id,
        { includeTopPerformersOnly: false },
        "admin-user-1",
      );

      expect(dispatchRes.success).toBe(true);
      expect(dispatchRes.invitationCount).toBe(10);

      // Top performer must have VIP seat and special honour note
      const invites = Array.from(reunionInvitationsDb.values());
      const topInvite = invites.find((i) => i.profileId === "profile-1");
      expect(topInvite?.isTopPerformer).toBe(true);
      expect(topInvite?.seatNumber).toContain("VIP");
      expect(topInvite?.specialHonourNote).toContain("জাতীয় শীর্ষ ইমাম সম্মাননা");

      // Regular invite has Zone seat
      const regularInvite = invites.find((i) => i.profileId === "profile-10");
      expect(regularInvite?.seatNumber).toContain("Z-");
    });

    it("should resolve public magic link RSVP and record attendance confirmation", async () => {
      const reunion = await recognitionService.createReunionEvent(
        {
          title: "বাৎসরিক জাতীয় ইমাম মিলনমেলা ২০২৬",
          year: 2026,
          eventDate: "2026-11-25T09:00:00Z",
          venue: "আস্-সুন্নাহ মিলনায়তন",
          totalCapacity: 5,
        },
        "admin-user-1",
      );

      await recognitionService.dispatchInvitations(
        reunion.id,
        {},
        "admin-user-1",
      );

      const invite = Array.from(reunionInvitationsDb.values())[0];

      // 1. Get RSVP Info
      const rsvpInfo = await recognitionService.getReunionRsvpInfo(
        invite.magicToken,
      );
      expect(rsvpInfo.reunionTitle).toContain("বাৎসরিক জাতীয় ইমাম মিলনমেলা");
      expect(rsvpInfo.rsvpStatus).toBe("PENDING");

      // 2. Submit Positive RSVP
      const rsvpRes = await recognitionService.submitReunionRsvp(
        invite.magicToken,
        {
          response: "ATTENDING",
        },
      );
      expect(rsvpRes.success).toBe(true);
      expect(rsvpRes.rsvpStatus).toBe("ATTENDING");

      // Verify updated in DB
      const updatedInvite = Array.from(reunionInvitationsDb.values())[0];
      expect(updatedInvite.rsvpStatus).toBe("ATTENDING");
    });

    it("should reuse QR check-in to validate entry at the reunion gate and prevent duplicate scans", async () => {
      const reunion = await recognitionService.createReunionEvent(
        {
          title: "বাৎসরিক জাতীয় ইমাম মিলনমেলা ২০২৬",
          year: 2026,
          eventDate: "2026-11-25T09:00:00Z",
          venue: "আস্-সুন্নাহ মিলনায়তন",
          totalCapacity: 5,
        },
        "admin-user-1",
      );

      await recognitionService.dispatchInvitations(
        reunion.id,
        {},
        "admin-user-1",
      );
      const invite = Array.from(reunionInvitationsDb.values())[0];

      // First QR scan -> Gate entry success
      const firstScan = await recognitionService.checkInReunionAttendee(
        invite.qrToken,
        "gate-admin-1",
      );
      expect(firstScan.success).toBe(true);
      expect(firstScan.alreadyCheckedIn).toBe(false);
      expect(firstScan.checkedInAt).toBeDefined();

      // Second QR scan -> Prevent duplicate pass reuse
      const secondScan = await recognitionService.checkInReunionAttendee(
        invite.qrToken,
        "gate-admin-1",
      );
      expect(secondScan.success).toBe(true);
      expect(secondScan.alreadyCheckedIn).toBe(true);
      expect(secondScan.message).toContain("ইতোমধ্যে প্রবেশ করেছেন");
    });
  });
});
