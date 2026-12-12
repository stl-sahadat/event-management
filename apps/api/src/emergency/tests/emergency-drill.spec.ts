// Test: Emergency Support Engine & 200-Recipient Sandbox Drill Suite
// Purpose: Formally test priority-lane emergency dispatch, quiet-hours bypass,
//          high-throughput one-tap responses, auto-enlisting Local Relief Teams,
//          non-responder reminders, and CSV exports.
// DONE WHEN: A drill with 200 sandbox recipients produces a correct relief team within minutes.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { EmergencyStatus, EmergencyResponseStatus } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../audit/audit.service";
import { EmergencyService } from "../emergency.service";

describe("Emergency Support & 200-Recipient Drill Suite", () => {
  let emergencyService: EmergencyService;

  // In-Memory Database Stores
  let geoUnitsDb: Map<string, any>;
  let profilesDb: Map<string, any>;
  let emergencyCampaignsDb: Map<string, any>;
  let emergencyRecipientsDb: Map<string, any>;
  let localReliefTeamsDb: Map<string, any>;
  let emergencyFollowUpsDb: Map<string, any>;
  let auditLogsDb: any[];

  // Test Area IDs
  let distFeniId: string;
  let upzFeniSadarId: string;
  const adminId = "admin-coordinator-uuid-1";

  beforeEach(async () => {
    geoUnitsDb = new Map();
    profilesDb = new Map();
    emergencyCampaignsDb = new Map();
    emergencyRecipientsDb = new Map();
    localReliefTeamsDb = new Map();
    emergencyFollowUpsDb = new Map();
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
          if (where.upazilaId)
            list = list.filter((p) => p.upazilaId === where.upazilaId);
          else if (where.districtId)
            list = list.filter((p) => p.districtId === where.districtId);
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
          if (where.upazilaId)
            list = list.filter((p) => p.upazilaId === where.upazilaId);
          else if (where.districtId)
            list = list.filter((p) => p.districtId === where.districtId);
          return Promise.resolve(list);
        }),
      },
      emergencyCampaign: {
        create: vi.fn().mockImplementation(({ data }: { data: any }) => {
          const id = `camp-${Date.now()}-${Math.random()}`;
          const c = {
            id,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...data,
          };
          emergencyCampaignsDb.set(id, c);
          return Promise.resolve(c);
        }),
        findUnique: vi
          .fn()
          .mockImplementation(
            ({ where, include }: { where: { id: string }; include?: any }) => {
              const c = emergencyCampaignsDb.get(where.id);
              if (!c) return Promise.resolve(null);
              if (include?.reliefTeams) {
                const reliefTeams = Array.from(
                  localReliefTeamsDb.values(),
                ).filter((t) => t.campaignId === where.id);
                return Promise.resolve({ ...c, reliefTeams });
              }
              return Promise.resolve(c);
            },
          ),
        findMany: vi.fn().mockImplementation(({ where }: { where?: any }) => {
          let list = Array.from(emergencyCampaignsDb.values());
          if (where?.status)
            list = list.filter((c) => c.status === where.status);
          return Promise.resolve(list);
        }),
        update: vi
          .fn()
          .mockImplementation(
            ({ where, data }: { where: { id: string }; data: any }) => {
              const c = emergencyCampaignsDb.get(where.id);
              if (!c) throw new Error("Campaign not found");
              const updated = { ...c, updatedAt: new Date() };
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
              emergencyCampaignsDb.set(where.id, updated);
              return Promise.resolve(updated);
            },
          ),
      },
      emergencyRecipient: {
        createMany: vi.fn().mockImplementation(({ data }: { data: any[] }) => {
          for (const item of data) {
            const id = `rcp-${Date.now()}-${Math.random()}`;
            emergencyRecipientsDb.set(id, {
              id,
              status: EmergencyResponseStatus.PENDING,
              reminderCount: 0,
              lastReminderAt: null,
              createdAt: new Date(),
              updatedAt: new Date(),
              ...item,
            });
          }
          return Promise.resolve({ count: data.length });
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
                for (const r of emergencyRecipientsDb.values()) {
                  if (r.magicToken === where.magicToken) {
                    rcp = r;
                    break;
                  }
                }
              } else if (where.id) {
                rcp = emergencyRecipientsDb.get(where.id);
              }
              if (!rcp) return Promise.resolve(null);
              if (include?.campaign) {
                rcp = {
                  ...rcp,
                  campaign: emergencyCampaignsDb.get(rcp.campaignId),
                };
              }
              if (include?.reliefTeam) {
                let team = null;
                for (const t of localReliefTeamsDb.values()) {
                  if (t.recipientId === rcp.id) {
                    team = t;
                    break;
                  }
                }
                rcp = { ...rcp, reliefTeam: team };
              }
              return Promise.resolve(rcp);
            },
          ),
        findMany: vi.fn().mockImplementation(({ where }: { where: any }) => {
          let list = Array.from(emergencyRecipientsDb.values());
          if (where.campaignId)
            list = list.filter((r) => r.campaignId === where.campaignId);
          if (where.status)
            list = list.filter((r) => r.status === where.status);
          return Promise.resolve(list);
        }),
        update: vi
          .fn()
          .mockImplementation(
            ({ where, data }: { where: { id: string }; data: any }) => {
              const r = emergencyRecipientsDb.get(where.id);
              if (!r) throw new Error("Recipient not found");
              const updated = { ...r, ...data, updatedAt: new Date() };
              emergencyRecipientsDb.set(where.id, updated);
              return Promise.resolve(updated);
            },
          ),
        updateMany: vi
          .fn()
          .mockImplementation(({ where, data }: { where: any; data: any }) => {
            let count = 0;
            for (const [id, r] of emergencyRecipientsDb.entries()) {
              if (
                (!where.campaignId || r.campaignId === where.campaignId) &&
                (!where.status || r.status === where.status)
              ) {
                const updated = { ...r, updatedAt: new Date() };
                if (data.reminderCount?.increment) {
                  updated.reminderCount =
                    (updated.reminderCount || 0) + data.reminderCount.increment;
                }
                if (data.lastReminderAt) {
                  updated.lastReminderAt = data.lastReminderAt;
                }
                emergencyRecipientsDb.set(id, updated);
                count++;
              }
            }
            return Promise.resolve({ count });
          }),
      },
      localReliefTeam: {
        upsert: vi
          .fn()
          .mockImplementation(
            ({
              where,
              create,
              update,
            }: {
              where: { recipientId: string };
              create: any;
              update: any;
            }) => {
              let existingId: string | null = null;
              for (const [id, t] of localReliefTeamsDb.entries()) {
                if (t.recipientId === where.recipientId) {
                  existingId = id;
                  break;
                }
              }
              if (existingId) {
                const updated = {
                  ...localReliefTeamsDb.get(existingId),
                  ...update,
                };
                localReliefTeamsDb.set(existingId, updated);
                return Promise.resolve(updated);
              } else {
                const id = `team-${Date.now()}-${Math.random()}`;
                const t = { id, joinedAt: new Date(), ...create };
                localReliefTeamsDb.set(id, t);
                return Promise.resolve(t);
              }
            },
          ),
        findMany: vi
          .fn()
          .mockImplementation(
            ({ where }: { where: { campaignId: string } }) => {
              const list = Array.from(localReliefTeamsDb.values()).filter(
                (t) => t.campaignId === where.campaignId,
              );
              return Promise.resolve(list);
            },
          ),
        deleteMany: vi
          .fn()
          .mockImplementation(
            ({ where }: { where: { recipientId: string } }) => {
              let count = 0;
              for (const [id, t] of localReliefTeamsDb.entries()) {
                if (t.recipientId === where.recipientId) {
                  localReliefTeamsDb.delete(id);
                  count++;
                }
              }
              return Promise.resolve({ count });
            },
          ),
      },
      emergencyFollowUp: {
        create: vi.fn().mockImplementation(({ data }: { data: any }) => {
          const id = `fu-${Date.now()}-${Math.random()}`;
          const fu = { id, sentAt: new Date(), ...data };
          emergencyFollowUpsDb.set(id, fu);
          return Promise.resolve(fu);
        }),
      },
      $transaction: vi
        .fn()
        .mockImplementation((cb: (tx: any) => Promise<any>) => cb(mockPrisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmergencyService,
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
      ],
    }).compile();

    emergencyService = module.get<EmergencyService>(EmergencyService);

    // 1. Seed Geographic Hierarchy (Feni Sadar)
    const distFeni = await mockPrisma.geoUnit.create({
      data: { name: "Feni", nameBn: "ফেনী", type: "district" },
    });
    distFeniId = distFeni.id;

    const upzFeniSadar = await mockPrisma.geoUnit.create({
      data: {
        name: "Feni Sadar",
        nameBn: "ফেনী সদর",
        type: "upazila",
        parentId: distFeniId,
      },
    });
    upzFeniSadarId = upzFeniSadar.id;

    // 2. Seed 200 Sandbox Profiles in Feni Sadar
    for (let i = 1; i <= 200; i++) {
      const pad = String(i).padStart(3, "0");
      await mockPrisma.profile.create({
        data: {
          mobile: `+8801811000${pad}`,
          name: `মাওলানা ইমাম #${pad}`,
          districtId: distFeniId,
          upazilaId: upzFeniSadarId,
          status: "ACTIVE",
        },
      });
    }
  });

  // =========================================================================
  // 1. Core Drill: 200 Sandbox Recipients Mobilization & Relief Team Proof
  // =========================================================================

  describe("1. High-Throughput 200-Recipient Sandbox Drill", () => {
    it("should dispatch priority-lane emergency campaign to 200 sandbox imams bypassing quiet hours", async () => {
      const res = await emergencyService.createCampaign(
        {
          title: "ফেনী বন্যা জরুরি ত্রাণ সহায়তা ২০২৬",
          disasterType: "FLOOD",
          districtId: distFeniId,
          upazilaId: upzFeniSadarId,
          affectedAreaName: "ফেনী সদর বন্যা প্লাবিত এলাকা",
          priorityLane: true,
        },
        adminId,
      );

      expect(res.success).toBe(true);
      expect(res.recipientCount).toBe(200);
      expect(res.priorityLane).toBe(true);
      expect(res.bypassedQuietHours).toBe(true);

      // Verify Campaign in DB
      const campaign = emergencyCampaignsDb.get(res.campaignId);
      expect(campaign).toBeDefined();
      expect(campaign.totalContacted).toBe(200);
      expect(campaign.pendingCount).toBe(200);
      expect(campaign.yesCount).toBe(0);
      expect(campaign.noCount).toBe(0);

      // Verify 200 recipients seeded with 128-bit magic tokens
      const recipients = Array.from(emergencyRecipientsDb.values()).filter(
        (r) => r.campaignId === res.campaignId,
      );
      expect(recipients.length).toBe(200);
      expect(recipients[0].magicToken).toBeDefined();
      expect(recipients[0].magicToken.length).toBe(32); // 16 bytes = 32 hex chars
    });

    it("should process 200 responses in drill and form correct Local Relief Team within seconds", async () => {
      // Step A: Launch campaign
      const launch = await emergencyService.createCampaign(
        {
          title: "ফেনী বন্যা জরুরি ত্রাণ সহায়তা ২০২৬",
          disasterType: "FLOOD",
          districtId: distFeniId,
          upazilaId: upzFeniSadarId,
        },
        adminId,
      );
      const campaignId = launch.campaignId;

      const recipients = Array.from(emergencyRecipientsDb.values()).filter(
        (r) => r.campaignId === campaignId,
      );
      expect(recipients.length).toBe(200);

      // Step B: Simulate 200 rapid drill responses
      // 140 respond "YES_READY" with mosque info
      // 40 respond "NO_UNABLE"
      // 20 remain "PENDING" (no response)
      const yesBatch = recipients.slice(0, 140);
      const noBatch = recipients.slice(140, 180);
      // const pendingBatch = recipients.slice(180, 200); // 20 remain pending

      // Fire 140 YES responses concurrently
      await Promise.all(
        yesBatch.map((rcp, idx) =>
          emergencyService.submitResponse(rcp.magicToken, {
            response: EmergencyResponseStatus.YES_READY,
            mosqueName: `বায়তুল আমান জামে মসজিদ #${idx + 1}`,
            mosqueAddress: `ওয়ার্ড নং ${(idx % 15) + 1}, ফেনী সদর`,
            latitude: 23.0159 + idx * 0.001,
            longitude: 91.3976 + idx * 0.001,
          }),
        ),
      );

      // Fire 40 NO responses concurrently
      await Promise.all(
        noBatch.map((rcp) =>
          emergencyService.submitResponse(rcp.magicToken, {
            response: EmergencyResponseStatus.NO_UNABLE,
          }),
        ),
      );

      // Step C: Verify Campaign Counters & Dashboard
      const dashboard = await emergencyService.getCampaignDashboard(campaignId);

      expect(dashboard.metrics.totalContacted).toBe(200);
      expect(dashboard.metrics.yesCount).toBe(140);
      expect(dashboard.metrics.noCount).toBe(40);
      expect(dashboard.metrics.pendingCount).toBe(20);
      expect(dashboard.metrics.responseRate).toBe(90.0); // (140+40)/200 = 90%

      // PROOF: LocalReliefTeam records count MUST EQUAL exactly 140
      expect(dashboard.reliefTeams.length).toBe(140);

      // Inspect first and last team members
      const firstVolunteer = dashboard.reliefTeams[0];
      expect(firstVolunteer.name).toContain("মাওলানা ইমাম");
      expect(firstVolunteer.mosqueName).toContain("বায়তুল আমান জামে মসজিদ");
      expect(firstVolunteer.mosqueAddress).toContain("ফেনী সদর");
      expect(firstVolunteer.isAvailable).toBe(true);

      // PROOF: None of the 40 "No" or 20 "Pending" recipients are in LocalReliefTeam
      const teamRecipientIds = dashboard.reliefTeams.map(
        (t: any) => t.recipientId,
      );
      for (const noRcp of noBatch) {
        expect(teamRecipientIds).not.toContain(noRcp.id);
      }
      for (const pendingRcp of recipients.slice(180, 200)) {
        expect(teamRecipientIds).not.toContain(pendingRcp.id);
      }
    });
  });

  // =========================================================================
  // 2. Response Status Switching & Atomic Invariant
  // =========================================================================

  describe("2. Response Modification & Counter Invariants", () => {
    it("should handle volunteer switching from YES_READY to NO_UNABLE without data corruption", async () => {
      const launch = await emergencyService.createCampaign(
        {
          title: "ঘূর্ণিঝড় সতর্কতা ক্যাম্পেইন",
          disasterType: "CYCLONE",
          districtId: distFeniId,
        },
        adminId,
      );

      const recipient = Array.from(emergencyRecipientsDb.values()).find(
        (r) => r.campaignId === launch.campaignId,
      )!;

      // 1. Volunteer initially taps YES
      await emergencyService.submitResponse(recipient.magicToken, {
        response: EmergencyResponseStatus.YES_READY,
        mosqueName: "উপকূলীয় কেন্দ্রীয় জামে মসজিদ",
      });

      let dashboard = await emergencyService.getCampaignDashboard(
        launch.campaignId,
      );
      expect(dashboard.metrics.yesCount).toBe(1);
      expect(dashboard.reliefTeams.length).toBe(1);

      // 2. Volunteer switches mind to NO
      await emergencyService.submitResponse(recipient.magicToken, {
        response: EmergencyResponseStatus.NO_UNABLE,
      });

      dashboard = await emergencyService.getCampaignDashboard(
        launch.campaignId,
      );
      expect(dashboard.metrics.yesCount).toBe(0);
      expect(dashboard.metrics.noCount).toBe(1);
      expect(dashboard.metrics.pendingCount).toBe(199);
      expect(dashboard.reliefTeams.length).toBe(0); // Safely removed from team
    });
  });

  // =========================================================================
  // 3. Reminders, Team Follow-Ups & CSV Export
  // =========================================================================

  describe("3. Reminders, Team Follow-Ups & CSV Export", () => {
    let campaignId: string;
    let recipients: any[];

    beforeEach(async () => {
      const launch = await emergencyService.createCampaign(
        {
          title: "ফেনী সদর বন্যা ক্যাম্পেইন",
          disasterType: "FLOOD",
          districtId: distFeniId,
        },
        adminId,
      );
      campaignId = launch.campaignId;
      recipients = Array.from(emergencyRecipientsDb.values()).filter(
        (r) => r.campaignId === campaignId,
      );

      // Seed 5 YES responses
      for (let i = 0; i < 5; i++) {
        await emergencyService.submitResponse(recipients[i].magicToken, {
          response: EmergencyResponseStatus.YES_READY,
          mosqueName: `মসজিদ #${i + 1}`,
          mosqueAddress: "ফেনী",
          latitude: 23.01,
          longitude: 91.39,
        });
      }
    });

    it("should send reminders strictly to non-responders", async () => {
      const res = await emergencyService.sendRemindersToNonResponders(
        campaignId,
        adminId,
        { customReminderMessage: "জরুরি: আপনার দ্রুত মতামত প্রয়োজন।" },
      );

      // 200 total - 5 answered = 195 pending
      expect(res.success).toBe(true);
      expect(res.reminderCount).toBe(195);

      const pendingRecipients = Array.from(
        emergencyRecipientsDb.values(),
      ).filter(
        (r) =>
          r.campaignId === campaignId &&
          r.status === EmergencyResponseStatus.PENDING,
      );
      for (const p of pendingRecipients) {
        expect(p.reminderCount).toBe(1);
        expect(p.lastReminderAt).toBeDefined();
      }

      // Answered recipients must NOT have received reminders
      const answeredRecipients = Array.from(
        emergencyRecipientsDb.values(),
      ).filter(
        (r) =>
          r.campaignId === campaignId &&
          r.status === EmergencyResponseStatus.YES_READY,
      );
      for (const a of answeredRecipients) {
        expect(a.reminderCount).toBe(0);
      }
    });

    it("should broadcast follow-up instructions exclusively to confirmed Local Relief Team", async () => {
      const followUpRes = await emergencyService.sendFollowUpToReliefTeam(
        campaignId,
        adminId,
        {
          message:
            "সকল টিম মেম্বারদের আগামীকাল সকাল ৮টায় জেলা ত্রাণ গুদামে উপস্থিত থাকার অনুরোধ।",
        },
      );

      expect(followUpRes.success).toBe(true);
      expect(followUpRes.recipientCount).toBe(5); // Only 5 confirmed volunteers

      const followUps = Array.from(emergencyFollowUpsDb.values()).filter(
        (f) => f.campaignId === campaignId,
      );
      expect(followUps.length).toBe(1);
      expect(followUps[0].recipientCount).toBe(5);
    });

    it("should export confirmed relief team roster to valid UTF-8 BOM CSV and neutralize formula injection", async () => {
      // Simulate malicious input
      const maliciousRecipient = Array.from(emergencyRecipientsDb.values())[0];
      await emergencyService.submitResponse(maliciousRecipient.magicToken, {
        response: EmergencyResponseStatus.YES_READY,
        mosqueName: "=cmd|'/C calc'!A0",
        mosqueAddress: "+8801700000000",
      });

      const csv = await emergencyService.exportReliefTeamCsv(campaignId);

      // Verify UTF-8 BOM for Excel Bangla rendering
      expect(csv.startsWith("\uFEFF")).toBe(true);
      expect(csv).toContain("সদস্যের নাম");
      expect(csv).toContain("মোবাইল নম্বর");
      expect(csv).toContain("মসজিদ / মারকাজের নাম");
      // Assert formula injection is neutralized with leading quote
      expect(csv).toContain("'=cmd|'/C calc'!A0");
      expect(csv).toContain("'+8801700000000");
    });
  });
});
