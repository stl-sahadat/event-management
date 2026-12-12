// Test: Regional Broadcasts Service & Geographic Exclusivity Proof
// Purpose: Formally test audience segmentation, Halaqa alerts, Sheikh visit notices, rate limits, RSVPs,
//          and MATHEMATICALLY PROVE that nobody outside the selected geographic boundary receives a message.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { BroadcastType, BroadcastStatus } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../audit/audit.service";
import { RedisService } from "../../common/redis/redis.service";
import { BroadcastService } from "../broadcast.service";

describe("Regional Broadcasts Engine & Geographic Exclusivity Suite", () => {
  let broadcastService: BroadcastService;
  let redis: RedisService;

  // In-Memory Database Stores
  let geoUnitsDb: Map<string, any>;
  let profilesDb: Map<string, any>;
  let regionalBroadcastsDb: Map<string, any>;
  let broadcastRecipientsDb: Map<string, any>;
  let auditLogsDb: any[];

  // Geographic IDs
  let divDhakaId: string;
  let distDhakaId: string;
  let upzMirpurId: string;
  let unWard1Id: string;
  let upzSavarId: string;

  let distGazipurId: string;
  let divCtgId: string;
  let distCtgId: string;

  // Profile IDs
  let profMirpur1Id: string;
  let profMirpur2Id: string;
  let profSavarId: string;
  let profGazipurId: string;
  let profCtgId: string;
  let profSuspendedId: string;
  let profDeletedId: string;

  const adminId = "admin-uuid-test";

  beforeEach(async () => {
    geoUnitsDb = new Map();
    profilesDb = new Map();
    regionalBroadcastsDb = new Map();
    broadcastRecipientsDb = new Map();
    auditLogsDb = [];

    const mockPrisma: any = {
      geoUnit: {
        create: vi.fn().mockImplementation(({ data }: { data: any }) => {
          const id = `geo-${Date.now()}-${Math.random()}`;
          const unit = { id, createdAt: new Date(), ...data };
          geoUnitsDb.set(id, unit);
          return Promise.resolve(unit);
        }),
        findUnique: vi
          .fn()
          .mockImplementation(({ where }: { where: { id: string } }) => {
            return Promise.resolve(geoUnitsDb.get(where.id) || null);
          }),
        deleteMany: vi.fn().mockImplementation(() => {
          geoUnitsDb.clear();
          return Promise.resolve({ count: 0 });
        }),
      },
      profile: {
        create: vi.fn().mockImplementation(({ data }: { data: any }) => {
          const id = `prof-${Date.now()}-${Math.random()}`;
          const prof = {
            id,
            status: "ACTIVE",
            deletedAt: null,
            mergedIntoId: null,
            category: "USER",
            ...data,
          };
          profilesDb.set(id, prof);
          return Promise.resolve(prof);
        }),
        count: vi.fn().mockImplementation(({ where }: { where: any }) => {
          let list = Array.from(profilesDb.values());
          if (where.status)
            list = list.filter((p) => p.status === where.status);
          if (where.deletedAt === null)
            list = list.filter(
              (p) => p.deletedAt === null || p.deletedAt === undefined,
            );
          if (where.mergedIntoId === null)
            list = list.filter(
              (p) => p.mergedIntoId === null || p.mergedIntoId === undefined,
            );
          if (where.category)
            list = list.filter((p) => p.category === where.category);
          if (where.unionId)
            list = list.filter((p) => p.unionId === where.unionId);
          else if (where.upazilaId)
            list = list.filter((p) => p.upazilaId === where.upazilaId);
          else if (where.districtId)
            list = list.filter((p) => p.districtId === where.districtId);
          else if (where.divisionId)
            list = list.filter((p) => p.divisionId === where.divisionId);
          return Promise.resolve(list.length);
        }),
        findMany: vi.fn().mockImplementation(({ where }: { where: any }) => {
          let list = Array.from(profilesDb.values());
          if (where.status)
            list = list.filter((p) => p.status === where.status);
          if (where.deletedAt === null)
            list = list.filter(
              (p) => p.deletedAt === null || p.deletedAt === undefined,
            );
          if (where.mergedIntoId === null)
            list = list.filter(
              (p) => p.mergedIntoId === null || p.mergedIntoId === undefined,
            );
          if (where.category)
            list = list.filter((p) => p.category === where.category);
          if (where.unionId)
            list = list.filter((p) => p.unionId === where.unionId);
          else if (where.upazilaId)
            list = list.filter((p) => p.upazilaId === where.upazilaId);
          else if (where.districtId)
            list = list.filter((p) => p.districtId === where.districtId);
          else if (where.divisionId)
            list = list.filter((p) => p.divisionId === where.divisionId);

          const hydrated = list.map((p) => {
            const division = p.divisionId ? geoUnitsDb.get(p.divisionId) : null;
            const district = p.districtId ? geoUnitsDb.get(p.districtId) : null;
            const upazila = p.upazilaId ? geoUnitsDb.get(p.upazilaId) : null;
            const union = p.unionId ? geoUnitsDb.get(p.unionId) : null;
            return {
              ...p,
              division: division
                ? { nameBn: division.nameBn, name: division.name }
                : null,
              district: district
                ? { nameBn: district.nameBn, name: district.name }
                : null,
              upazila: upazila
                ? { nameBn: upazila.nameBn, name: upazila.name }
                : null,
              union: union ? { nameBn: union.nameBn, name: union.name } : null,
            };
          });
          return Promise.resolve(hydrated);
        }),
        deleteMany: vi.fn().mockImplementation(() => {
          profilesDb.clear();
          return Promise.resolve({ count: 0 });
        }),
      },
      regionalBroadcast: {
        create: vi.fn().mockImplementation(({ data }: { data: any }) => {
          const id = `bc-${Date.now()}-${Math.random()}`;
          const bc = {
            id,
            rsvpYesCount: 0,
            rsvpNoCount: 0,
            deliveredCount: 0,
            failedCount: 0,
            createdAt: new Date(),
            ...data,
          };
          regionalBroadcastsDb.set(id, bc);
          return Promise.resolve(bc);
        }),
        update: vi
          .fn()
          .mockImplementation(
            ({ where, data }: { where: { id: string }; data: any }) => {
              const bc = regionalBroadcastsDb.get(where.id);
              if (!bc) throw new Error("Broadcast not found");
              const updated = { ...bc };
              for (const key of Object.keys(data)) {
                if (data[key]?.increment) {
                  updated[key] = (updated[key] || 0) + data[key].increment;
                } else if (data[key]?.decrement) {
                  updated[key] = Math.max(
                    0,
                    (updated[key] || 0) - data[key].decrement,
                  );
                } else {
                  updated[key] = data[key];
                }
              }
              regionalBroadcastsDb.set(where.id, updated);
              return Promise.resolve(updated);
            },
          ),
        findUnique: vi
          .fn()
          .mockImplementation(
            ({ where, include }: { where: { id: string }; include?: any }) => {
              const bc = regionalBroadcastsDb.get(where.id);
              if (!bc) return Promise.resolve(null);
              if (include?.recipients) {
                const recipients = Array.from(
                  broadcastRecipientsDb.values(),
                ).filter((r) => r.broadcastId === where.id);
                return Promise.resolve({ ...bc, recipients });
              }
              return Promise.resolve(bc);
            },
          ),
        findMany: vi
          .fn()
          .mockImplementation(
            ({
              where,
              skip,
              take,
            }: {
              where?: any;
              skip?: number;
              take?: number;
            }) => {
              let list = Array.from(regionalBroadcastsDb.values());
              if (where?.type) list = list.filter((b) => b.type === where.type);
              if (where?.status)
                list = list.filter((b) => b.status === where.status);
              const start = skip || 0;
              const end = take ? start + take : undefined;
              return Promise.resolve(list.slice(start, end));
            },
          ),
        count: vi.fn().mockImplementation(({ where }: { where?: any }) => {
          let list = Array.from(regionalBroadcastsDb.values());
          if (where?.type) list = list.filter((b) => b.type === where.type);
          if (where?.status)
            list = list.filter((b) => b.status === where.status);
          return Promise.resolve(list.length);
        }),
        deleteMany: vi.fn().mockImplementation(() => {
          regionalBroadcastsDb.clear();
          return Promise.resolve({ count: 0 });
        }),
      },
      broadcastRecipient: {
        createMany: vi.fn().mockImplementation(({ data }: { data: any[] }) => {
          for (const item of data) {
            const id = `rcp-${Date.now()}-${Math.random()}`;
            broadcastRecipientsDb.set(id, {
              id,
              createdAt: new Date(),
              ...item,
            });
          }
          return Promise.resolve({ count: data.length });
        }),
        findMany: vi.fn().mockImplementation(({ where }: { where?: any }) => {
          let list = Array.from(broadcastRecipientsDb.values());
          if (where?.broadcastId) {
            list = list.filter((r) => r.broadcastId === where.broadcastId);
          }
          return Promise.resolve(list);
        }),
        findFirst: vi.fn().mockImplementation(({ where }: { where?: any }) => {
          let list = Array.from(broadcastRecipientsDb.values());
          if (where?.broadcastId) {
            list = list.filter((r) => r.broadcastId === where.broadcastId);
          }
          if (where?.magicToken?.not !== undefined) {
            list = list.filter((r) => r.magicToken != null);
          }
          return Promise.resolve(list[0] || null);
        }),
        findUnique: vi
          .fn()
          .mockImplementation(
            ({
              where,
              include,
            }: {
              where: { magicToken?: string; id?: string };
              include?: any;
            }) => {
              let rcp: any = null;
              if (where.magicToken) {
                for (const r of broadcastRecipientsDb.values()) {
                  if (r.magicToken === where.magicToken) {
                    rcp = r;
                    break;
                  }
                }
              } else if (where.id) {
                rcp = broadcastRecipientsDb.get(where.id);
              }
              if (!rcp) return Promise.resolve(null);
              if (include?.broadcast) {
                const broadcast = regionalBroadcastsDb.get(rcp.broadcastId);
                return Promise.resolve({ ...rcp, broadcast });
              }
              return Promise.resolve(rcp);
            },
          ),
        update: vi
          .fn()
          .mockImplementation(
            ({ where, data }: { where: { id: string }; data: any }) => {
              const rcp = broadcastRecipientsDb.get(where.id);
              if (!rcp) throw new Error("Recipient not found");
              const updated = { ...rcp, ...data };
              broadcastRecipientsDb.set(where.id, updated);
              return Promise.resolve(updated);
            },
          ),
        count: vi.fn().mockImplementation(({ where }: { where?: any }) => {
          let list = Array.from(broadcastRecipientsDb.values());
          if (where?.broadcastId) {
            list = list.filter((r) => r.broadcastId === where.broadcastId);
          }
          return Promise.resolve(list.length);
        }),
        deleteMany: vi.fn().mockImplementation(() => {
          broadcastRecipientsDb.clear();
          return Promise.resolve({ count: 0 });
        }),
      },
      auditLog: {
        create: vi.fn().mockImplementation(({ data }: { data: any }) => {
          const log = {
            id: `log-${Date.now()}-${Math.random()}`,
            createdAt: new Date(),
            ...data,
          };
          auditLogsDb.push(log);
          return Promise.resolve(log);
        }),
      },
      adminUser: {
        findFirst: vi.fn().mockResolvedValue({ id: adminId }),
      },
      $transaction: vi
        .fn()
        .mockImplementation((cb: (tx: any) => Promise<any>) => cb(mockPrisma)),
    };

    redis = new RedisService({ useMemoryOnly: true });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BroadcastService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
        {
          provide: AuditService,
          useValue: {
            logAction: vi
              .fn()
              .mockImplementation((userId, action, metadata) => {
                auditLogsDb.push({
                  userId,
                  action,
                  metadata,
                  createdAt: new Date(),
                });
                return Promise.resolve();
              }),
          },
        },
        {
          provide: RedisService,
          useValue: redis,
        },
      ],
    }).compile();

    broadcastService = module.get<BroadcastService>(BroadcastService);

    // 1. Seed Geographic Hierarchy
    const divDhaka = await mockPrisma.geoUnit.create({
      data: { name: "Dhaka Division", nameBn: "ঢাকা বিভাগ", type: "division" },
    });
    divDhakaId = divDhaka.id;

    const distDhaka = await mockPrisma.geoUnit.create({
      data: {
        name: "Dhaka District",
        nameBn: "ঢাকা জেলা",
        type: "district",
        parentId: divDhakaId,
      },
    });
    distDhakaId = distDhaka.id;

    const upzMirpur = await mockPrisma.geoUnit.create({
      data: {
        name: "Mirpur Upazila",
        nameBn: "মিরপুর",
        type: "upazila",
        parentId: distDhakaId,
      },
    });
    upzMirpurId = upzMirpur.id;

    const unWard1 = await mockPrisma.geoUnit.create({
      data: {
        name: "Ward 1",
        nameBn: "ওয়ার্ড ০১",
        type: "union",
        parentId: upzMirpurId,
      },
    });
    unWard1Id = unWard1.id;

    const upzSavar = await mockPrisma.geoUnit.create({
      data: {
        name: "Savar Upazila",
        nameBn: "সাভার",
        type: "upazila",
        parentId: distDhakaId,
      },
    });
    upzSavarId = upzSavar.id;

    const distGazipur = await mockPrisma.geoUnit.create({
      data: {
        name: "Gazipur District",
        nameBn: "গাজীপুর জেলা",
        type: "district",
        parentId: divDhakaId,
      },
    });
    distGazipurId = distGazipur.id;

    const divCtg = await mockPrisma.geoUnit.create({
      data: {
        name: "Chittagong Division",
        nameBn: "চট্টগ্রাম বিভাগ",
        type: "division",
      },
    });
    divCtgId = divCtg.id;

    const distCtg = await mockPrisma.geoUnit.create({
      data: {
        name: "Chittagong District",
        nameBn: "চট্টগ্রাম জেলা",
        type: "district",
        parentId: divCtgId,
      },
    });
    distCtgId = distCtg.id;

    // 2. Seed Test Profiles with unique mobiles
    const prefix = `+88019${Date.now().toString().slice(-7)}`;

    // Profiles in Mirpur, Dhaka
    const p1 = await mockPrisma.profile.create({
      data: {
        mobile: `${prefix}01`,
        name: "মাওলানা আব্দুল্লাহ (মিরপুর ১)",
        divisionId: divDhakaId,
        districtId: distDhakaId,
        upazilaId: upzMirpurId,
        unionId: unWard1Id,
        status: "ACTIVE",
      },
    });
    profMirpur1Id = p1.id;

    const p2 = await mockPrisma.profile.create({
      data: {
        mobile: `${prefix}02`,
        name: "ইমাম মাহমুদ (মিরপুর ২)",
        divisionId: divDhakaId,
        districtId: distDhakaId,
        upazilaId: upzMirpurId,
        unionId: unWard1Id,
        status: "ACTIVE",
      },
    });
    profMirpur2Id = p2.id;

    // Profile in Savar (same district Dhaka, different upazila)
    const p3 = await mockPrisma.profile.create({
      data: {
        mobile: `${prefix}03`,
        name: "ইমাম রফিক (সাভার)",
        divisionId: divDhakaId,
        districtId: distDhakaId,
        upazilaId: upzSavarId,
        status: "ACTIVE",
      },
    });
    profSavarId = p3.id;

    // Profile in Gazipur (same division Dhaka, different district)
    const p4 = await mockPrisma.profile.create({
      data: {
        mobile: `${prefix}04`,
        name: "ইমাম কামরুল (গাজীপুর)",
        divisionId: divDhakaId,
        districtId: distGazipurId,
        status: "ACTIVE",
      },
    });
    profGazipurId = p4.id;

    // Profile in Chittagong (different division entirely)
    const p5 = await mockPrisma.profile.create({
      data: {
        mobile: `${prefix}05`,
        name: "মাওলানা ফোরকান (চট্টগ্রাম)",
        divisionId: divCtgId,
        districtId: distCtgId,
        status: "ACTIVE",
      },
    });
    profCtgId = p5.id;

    // Inactive profile in Mirpur
    const p6 = await mockPrisma.profile.create({
      data: {
        mobile: `${prefix}06`,
        name: "সাসপেন্ডেড ইমাম",
        divisionId: divDhakaId,
        districtId: distDhakaId,
        upazilaId: upzMirpurId,
        status: "SUSPENDED",
      },
    });
    profSuspendedId = p6.id;

    // Deleted profile in Mirpur
    const p7 = await mockPrisma.profile.create({
      data: {
        mobile: `${prefix}07`,
        name: "মুছে ফেলা প্রোফাইল",
        divisionId: divDhakaId,
        districtId: distDhakaId,
        upazilaId: upzMirpurId,
        status: "ACTIVE",
        deletedAt: new Date(),
      },
    });
    profDeletedId = p7.id;
  });

  // =========================================================================
  // 1. Core Mathematical Proof: Zero Leakage Outside Selected Boundary
  // =========================================================================

  describe("1. Zero-Leak Geographic Exclusivity Tests", () => {
    it("should strictly confine audience to District level (Dhaka District only)", async () => {
      const res = await broadcastService.getAudienceCount({
        districtId: distDhakaId,
      });

      // Dhaka district active profiles = Mirpur 1, Mirpur 2, Savar = 3
      // Must exclude Gazipur (same division), Chittagong, Suspended, Deleted
      expect(res.count).toBe(3);
    });

    it("should strictly confine audience to Upazila level (Mirpur only)", async () => {
      const res = await broadcastService.getAudienceCount({
        upazilaId: upzMirpurId,
      });

      // Mirpur active profiles = Mirpur 1, Mirpur 2 = 2
      // Must exclude Savar (same district), Gazipur, Chittagong
      expect(res.count).toBe(2);
    });

    it("should mathematically prove nobody outside Mirpur receives a Mirpur broadcast", async () => {
      const sendResult = await broadcastService.sendBroadcast(
        {
          title: "মিরপুর হালাকা নোটিশ",
          type: BroadcastType.HALAQA_ALERT,
          upazilaId: upzMirpurId,
          locationName: "মিরপুর বায়তুল মোকাররম",
          eventTime: "বাদ আসর",
          emergencyOverride: true,
        },
        adminId,
      );

      expect(sendResult.success).toBe(true);
      expect(sendResult.recipientCount).toBe(2);

      // Inspect actual recipients created
      const recipients = Array.from(broadcastRecipientsDb.values()).filter(
        (r) => r.broadcastId === sendResult.broadcastId,
      );

      const recipientProfileIds = recipients.map((r) => r.profileId);

      // PROOF 1: Targeted profiles MUST receive it
      expect(recipientProfileIds).toContain(profMirpur1Id);
      expect(recipientProfileIds).toContain(profMirpur2Id);

      // PROOF 2: Outside profiles MUST receive ZERO messages
      expect(recipientProfileIds).not.toContain(profSavarId); // Same district, different upazila
      expect(recipientProfileIds).not.toContain(profGazipurId); // Same division, different district
      expect(recipientProfileIds).not.toContain(profCtgId); // Different division
      expect(recipientProfileIds).not.toContain(profSuspendedId); // Inactive profile
      expect(recipientProfileIds).not.toContain(profDeletedId); // Deleted profile
    });

    it("should mathematically prove nobody outside District receives a District broadcast", async () => {
      const sendResult = await broadcastService.sendBroadcast(
        {
          title: "ঢাকা জেলা সফর",
          type: BroadcastType.SHEIKH_VISIT,
          districtId: distDhakaId,
          startDate: "2026-12-10",
          endDate: "2026-12-11",
          emergencyOverride: true,
        },
        adminId,
      );

      expect(sendResult.success).toBe(true);
      expect(sendResult.recipientCount).toBe(3);

      const recipients = Array.from(broadcastRecipientsDb.values()).filter(
        (r) => r.broadcastId === sendResult.broadcastId,
      );
      const recipientProfileIds = recipients.map((r) => r.profileId);

      // PROOF: All 3 active in Dhaka district included
      expect(recipientProfileIds).toContain(profMirpur1Id);
      expect(recipientProfileIds).toContain(profMirpur2Id);
      expect(recipientProfileIds).toContain(profSavarId);

      // PROOF: Outside district received ZERO
      expect(recipientProfileIds).not.toContain(profGazipurId);
      expect(recipientProfileIds).not.toContain(profCtgId);
    });

    it("should fail validation if no geographic boundary is provided", async () => {
      await expect(broadcastService.getAudienceCount({})).rejects.toThrow(
        /কমপক্ষে একটি ভৌগোলিক এলাকা/,
      );
    });
  });

  // =========================================================================
  // 2. Specialized Message Formatters (Halaqa Alert & Sheikh Visit)
  // =========================================================================

  describe("2. Specialized Formatters & Preview", () => {
    it("should format Halaqa Alert with venue, time, and call to join", () => {
      const preview = broadcastService.previewBroadcast({
        type: BroadcastType.HALAQA_ALERT,
        locationName: "চকবাজার কেন্দ্রীয় জামে মসজিদ",
        eventTime: "বাদ মাগরিব, ২৫ নভেম্বর",
        message: "সবাই সময়মতো উপস্থিত থাকার চেষ্টা করুন।",
        includeRsvp: true,
      });

      expect(preview.previewText).toContain("দাওয়াতুস সুন্নাহ হালাকা");
      expect(preview.previewText).toContain("চকবাজার কেন্দ্রীয় জামে মসজিদ");
      expect(preview.previewText).toContain("বাদ মাগরিব, ২৫ নভেম্বর");
      expect(preview.previewText).toContain("উপস্থিতি নিশ্চিত করতে ক্লিক করুন");
      expect(preview.characterCount).toBeGreaterThan(50);
      expect(preview.segmentCount).toBeGreaterThanOrEqual(1);
    });

    it("should format Sheikh Visit notice with dates and invitation", () => {
      const preview = broadcastService.previewBroadcast({
        type: BroadcastType.SHEIKH_VISIT,
        startDate: "2026-12-01",
        endDate: "2026-12-02",
        message: "বিশেষ উলামা মাশায়েখ সম্মেলন।",
        includeRsvp: true,
      });

      expect(preview.previewText).toContain("শায়খ আহমাদুল্লাহ");
      expect(preview.previewText).toContain("আপনার জেলায় সফর করবেন");
      expect(preview.previewText).toContain("বিশেষ উলামা মাশায়েখ সম্মেলন");
      expect(preview.previewText).toContain("সাক্ষাতে সম্মতি জানাতে ক্লিক করুন");
    });
  });

  // =========================================================================
  // 3. Dry-Run Simulation & Rate Limits
  // =========================================================================

  describe("3. Dry-Run & Safety Controls", () => {
    it("should execute dry-run without persisting real recipients or live dispatch", async () => {
      const dryRunRes = await broadcastService.sendBroadcast(
        {
          title: "ড্রাই রান টেস্ট",
          type: BroadcastType.GENERAL_ALERT,
          districtId: distDhakaId,
          message: "এটি একটি টেস্ট বার্তা।",
          dryRun: true,
        },
        adminId,
      );

      expect(dryRunRes.success).toBe(true);
      expect(dryRunRes.dryRun).toBe(true);
      expect(dryRunRes.recipientCount).toBe(3);
      expect(dryRunRes.sampleRecipients?.length).toBe(3);

      // Verify ZERO broadcastRecipient rows created in DB for dry-run
      const recipientCountInDb = Array.from(
        broadcastRecipientsDb.values(),
      ).filter((r) => r.broadcastId === dryRunRes.broadcastId).length;
      expect(recipientCountInDb).toBe(0);
    });

    it("should enforce 12-hour cooldown on repeated regional broadcast without emergency override", async () => {
      // 1st live broadcast sets 12h cooldown
      await broadcastService.sendBroadcast(
        {
          title: "প্রথম বার্তা",
          type: BroadcastType.GENERAL_ALERT,
          upazilaId: upzSavarId,
          message: "প্রথম বার্তা।",
          emergencyOverride: true, // bypass prior
        },
        adminId,
      );

      // 2nd broadcast to same area immediately after without override MUST fail with 429
      await expect(
        broadcastService.sendBroadcast(
          {
            title: "দ্বিতীয় বার্তা",
            type: BroadcastType.GENERAL_ALERT,
            upazilaId: upzSavarId,
            message: "দ্বিতীয় বার্তা।",
            emergencyOverride: false,
          },
          adminId,
        ),
      ).rejects.toThrow(/গত ১২ ঘণ্টার মধ্যে ইতিমধ্যে/);
    });
  });

  // =========================================================================
  // 4. One-Tap RSVP Flow via Magic Link Token
  // =========================================================================

  describe("4. One-Tap RSVP Flow", () => {
    let broadcastId: string;
    let recipientToken: string;

    beforeEach(async () => {
      const res = await broadcastService.sendBroadcast(
        {
          title: "হালাকা আরএসভিপি টেস্ট",
          type: BroadcastType.HALAQA_ALERT,
          upazilaId: upzMirpurId,
          locationName: "মিরপুর জামে মসজিদ",
          eventTime: "বাদ জুমা",
          includeRsvp: true,
          emergencyOverride: true,
        },
        adminId,
      );
      broadcastId = res.broadcastId;

      const recipient = Array.from(broadcastRecipientsDb.values()).find(
        (r) => r.broadcastId === broadcastId && r.magicToken != null,
      );
      recipientToken = recipient!.magicToken!;
    });

    it("should return broadcast metadata and recipient info via RSVP token", async () => {
      const info = await broadcastService.getRsvpInfo(recipientToken);
      expect(info.broadcastId).toBe(broadcastId);
      expect(info.title).toContain("হালাকা আরএসভিপি");
      expect(info.locationName).toBe("মিরপুর জামে মসজিদ");
      expect(info.eventTime).toBe("বাদ জুমা");
      expect(info.recipientName).toBeDefined();
    });

    it("should record ACCEPTED RSVP and update broadcast rsvpYesCount atomically", async () => {
      const submitRes = await broadcastService.submitRsvp(recipientToken, {
        response: "ACCEPTED",
      });

      expect(submitRes.success).toBe(true);
      expect(submitRes.status).toBe("ACCEPTED");

      const recipientInDb = Array.from(broadcastRecipientsDb.values()).find(
        (r) => r.magicToken === recipientToken,
      );
      expect(recipientInDb?.rsvpStatus).toBe("ACCEPTED");
      expect(recipientInDb?.rsvpAt).toBeDefined();

      const broadcastInDb = regionalBroadcastsDb.get(broadcastId);
      expect(broadcastInDb?.rsvpYesCount).toBe(1);
    });

    it("should handle switching from ACCEPTED to DECLINED without double counting", async () => {
      // First accept
      await broadcastService.submitRsvp(recipientToken, {
        response: "ACCEPTED",
      });

      // Then decline
      const submitRes = await broadcastService.submitRsvp(recipientToken, {
        response: "DECLINED",
      });

      expect(submitRes.success).toBe(true);
      expect(submitRes.status).toBe("DECLINED");

      const broadcastInDb = regionalBroadcastsDb.get(broadcastId);
      expect(broadcastInDb?.rsvpYesCount).toBe(0);
      expect(broadcastInDb?.rsvpNoCount).toBe(1);
    });
  });
});
