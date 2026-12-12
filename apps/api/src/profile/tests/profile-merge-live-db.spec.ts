// Module: Profile Merge Live PostgreSQL Integration Suite
// Purpose: End-to-end database verification against live PostgreSQL instance
// Key Features: Real foreign-key RESTRICT enforcement, atomic transaction rollback, dry-run zero-mutation, certificate preservation

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import * as dotenv from "dotenv";
import * as path from "path";
import { Pool } from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { ProfileService } from "../profile.service";
import { AuditService } from "../../audit/audit.service";
import { OtpService } from "../../otp/otp.service";

// Populate missing vars from workspace root .env without clobbering TEST DATABASE_URL
dotenv.config({
  path: path.resolve(__dirname, "../../../../../.env"),
  override: !process.env.DATABASE_URL,
});

describe("Profile Merge Live PostgreSQL Integration Suite", () => {
  let pool: Pool;
  let prisma: any;
  let auditService: AuditService;
  let otpService: OtpService;
  let profileService: ProfileService;

  const testEvent1Id = "evt-live-merge-1";
  const testEvent2Id = "evt-live-merge-2";
  const testEventCollisionId = "evt-live-merge-collision";
  const sourceMobile = "+8801999888111";
  const targetMobile = "+8801999888222";
  const collisionSourceMobile = "+8801999888333";
  const collisionTargetMobile = "+8801999888444";

  let sourceProfileId: string;
  let targetProfileId: string;
  let colSourceProfileId: string;
  let colTargetProfileId: string;

  beforeAll(async () => {
    const connectionString = process.env.DATABASE_URL;
    pool = new Pool({ connectionString });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });
    await prisma.$connect();

    auditService = new AuditService(prisma as any);
    otpService = {
      sendOtp: async () => ({ message: "mock" }),
      verifyOtp: async () => ({ verified: true }),
    } as any;
    profileService = new ProfileService(
      prisma as any,
      auditService,
      otpService,
    );

    // Clean up any leftovers from previous test runs
    await cleanupTestData();

    // 1. Seed Events
    const baseEventData = {
      type: "Workshop",
      objective: "Objective",
      scheduleStart: new Date(),
      scheduleEnd: new Date(Date.now() + 86400000),
      venue: "Auditorium",
      duration: "1 day",
      eligibility: "All",
      content: "Content",
      seats: 100,
      applicationWindowStart: new Date(),
      applicationWindowEnd: new Date(Date.now() + 86400000),
      instructions: "Instructions",
    };

    await prisma.event.createMany({
      data: [
        { id: testEvent1Id, title: "Live Merge Workshop 1", ...baseEventData },
        { id: testEvent2Id, title: "Live Merge Workshop 2", ...baseEventData },
        {
          id: testEventCollisionId,
          title: "Live Merge Collision Event",
          ...baseEventData,
        },
      ],
    });

    // 2. Seed Primary Profiles
    const src = await prisma.profile.create({
      data: {
        mobile: sourceMobile,
        name: "Live Source User",
        total_points: 50,
        stars: 2,
        red_flag: true,
      },
    });
    sourceProfileId = src.id;

    const tgt = await prisma.profile.create({
      data: {
        mobile: targetMobile,
        name: "Live Target User",
        total_points: 100,
        stars: 3,
        red_flag: false,
      },
    });
    targetProfileId = tgt.id;

    // 3. Seed Certificates on both profiles (different events)
    await prisma.certificate.create({
      data: {
        certificateNumber: "LIVE-CERT-SRC-001",
        eventId: testEvent1Id,
        profileId: sourceProfileId,
        traineeName: "Live Source User",
        eventTitle: "Live Merge Workshop 1",
        qrToken: "qr-live-src-001",
      },
    });

    await prisma.certificate.create({
      data: {
        certificateNumber: "LIVE-CERT-TGT-002",
        eventId: testEvent2Id,
        profileId: targetProfileId,
        traineeName: "Live Target User",
        eventTitle: "Live Merge Workshop 2",
        qrToken: "qr-live-tgt-002",
      },
    });
  });

  afterAll(async () => {
    await cleanupTestData();
    if (prisma) {
      await prisma.$disconnect();
    }
    if (pool) {
      await pool.end();
    }
  });

  async function cleanupTestData() {
    await prisma.certificate.deleteMany({
      where: {
        OR: [
          {
            eventId: {
              in: [testEvent1Id, testEvent2Id, testEventCollisionId],
            },
          },
          {
            certificateNumber: {
              in: [
                "LIVE-CERT-SRC-001",
                "LIVE-CERT-TGT-002",
                "LIVE-CERT-COL-001",
                "LIVE-CERT-COL-002",
                "LIVE-CERT-RB-001",
              ],
            },
          },
        ],
      },
    });
    await prisma.checkIn.deleteMany({
      where: {
        eventId: { in: [testEvent1Id, testEvent2Id, testEventCollisionId] },
      },
    });
    const testMobiles = [
      sourceMobile,
      targetMobile,
      collisionSourceMobile,
      collisionTargetMobile,
      "+8801999888555",
      "+8801999888666",
    ];
    await prisma.profile.updateMany({
      where: { mobile: { in: testMobiles }, mergedIntoId: { not: null } },
      data: { mergedIntoId: null },
    });
    await prisma.profile.deleteMany({
      where: { mobile: { in: testMobiles } },
    });
    await prisma.event.deleteMany({
      where: {
        id: { in: [testEvent1Id, testEvent2Id, testEventCollisionId] },
      },
    });
  }

  it("1. Live Dry-Run: should report what would move without mutating real PostgreSQL rows", async () => {
    const dryRunResult = await profileService.mergeProfiles(
      sourceMobile,
      targetMobile,
      "system",
      true, // dryRun: true
    );

    expect(dryRunResult.success).toBe(true);
    expect(dryRunResult.dryRun).toBe(true);
    expect(dryRunResult.counts.certificates).toBe(1);
    expect(dryRunResult.conflicts).toHaveLength(0);

    // Verify source certificate STILL belongs to source profile in PostgreSQL
    const srcCert = await prisma.certificate.findUnique({
      where: { certificateNumber: "LIVE-CERT-SRC-001" },
    });
    expect(srcCert.profileId).toBe(sourceProfileId);

    // Verify source profile is still ACTIVE and not soft-deleted
    const srcProfile = await prisma.profile.findUnique({
      where: { id: sourceProfileId },
    });
    expect(srcProfile.status).toBe("ACTIVE");
    expect(srcProfile.mergedIntoId).toBeNull();
  });

  it("2. Live Merge: target leaves with all certificates and source is soft-deleted with Restrict constraint", async () => {
    const mergeResult = await profileService.mergeProfiles(
      sourceMobile,
      targetMobile,
      "system",
      false, // live execution
    );

    expect(mergeResult.success).toBe(true);
    expect(mergeResult.dryRun).toBe(false);
    expect(mergeResult.counts.certificates).toBe(1);

    // 1. Target profile now owns BOTH certificates in PostgreSQL
    const targetCerts = await prisma.certificate.findMany({
      where: { profileId: targetProfileId },
    });
    expect(targetCerts).toHaveLength(2);
    const certNumbers = targetCerts.map((c: any) => c.certificateNumber);
    expect(certNumbers).toContain("LIVE-CERT-SRC-001");
    expect(certNumbers).toContain("LIVE-CERT-TGT-002");

    // 2. Source profile in PostgreSQL is soft-deleted (status: INACTIVE, mergedIntoId set)
    const updatedSource = await prisma.profile.findUnique({
      where: { id: sourceProfileId },
    });
    expect(updatedSource.status).toBe("INACTIVE");
    expect(updatedSource.mergedIntoId).toBe(targetProfileId);
    expect(updatedSource.mergedAt).not.toBeNull();
    expect(updatedSource.deletedAt).not.toBeNull();

    // 3. Target profile received red_flag from source and merged points
    const updatedTarget = await prisma.profile.findUnique({
      where: { id: targetProfileId },
    });
    expect(updatedTarget.red_flag).toBe(true);
    expect(updatedTarget.total_points).toBe(150); // 50 + 100
    expect(updatedTarget.stars).toBe(3);

    // 4. PostgreSQL foreign key RESTRICT prevents deleting target profile with earned certificates
    await expect(
      prisma.profile.delete({ where: { id: targetProfileId } }),
    ).rejects.toThrow();
  });

  it("3. Live Unique Constraint Collision: detects collision on CheckIn/Certificate without throwing PostgreSQL error", async () => {
    // Seed collision profiles
    const colSrc = await prisma.profile.create({
      data: { mobile: collisionSourceMobile, name: "Collision Source User" },
    });
    colSourceProfileId = colSrc.id;

    const colTgt = await prisma.profile.create({
      data: { mobile: collisionTargetMobile, name: "Collision Target User" },
    });
    colTargetProfileId = colTgt.id;

    // Both profiles checked into the collision event
    await prisma.checkIn.createMany({
      data: [
        {
          eventId: testEventCollisionId,
          profileId: colSourceProfileId,
          gateId: "GATE-A",
          status: "CHECKED_IN",
        },
        {
          eventId: testEventCollisionId,
          profileId: colTargetProfileId,
          gateId: "GATE-B",
          status: "CHECKED_IN",
        },
      ],
    });

    // Execute merge
    const result = await profileService.mergeProfiles(
      collisionSourceMobile,
      collisionTargetMobile,
      "system",
      false,
    );

    expect(result.success).toBe(true);
    // Collision detected and reported
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0].type).toBe("CHECKIN_EVENT_COLLISION");
    expect(result.conflicts[0].table).toBe("CheckIn");
    expect(result.conflicts[0].identifier).toBe(testEventCollisionId);

    // Target profile still has its original check-in
    const tgtCheckIns = await prisma.checkIn.findMany({
      where: { profileId: colTargetProfileId },
    });
    expect(tgtCheckIns).toHaveLength(1);
    expect(tgtCheckIns[0].gateId).toBe("GATE-B");

    // Conflicting check-in safely retained on soft-deleted source profile
    const srcCheckIns = await prisma.checkIn.findMany({
      where: { profileId: colSourceProfileId },
    });
    expect(srcCheckIns).toHaveLength(1);
    expect(srcCheckIns[0].gateId).toBe("GATE-A");
  });

  it("4. Live Atomic Rollback: mid-transaction failure rolls back all live PostgreSQL changes", async () => {
    const rollbackSrcMobile = "+8801999888555";
    const rollbackTgtMobile = "+8801999888666";

    const rbSrc = await prisma.profile.create({
      data: {
        mobile: rollbackSrcMobile,
        name: "Rollback Src User",
        status: "ACTIVE",
      },
    });
    const rbTgt = await prisma.profile.create({
      data: {
        mobile: rollbackTgtMobile,
        name: "Rollback Tgt User",
        status: "ACTIVE",
      },
    });

    await prisma.certificate.create({
      data: {
        certificateNumber: "LIVE-CERT-RB-001",
        eventId: testEvent1Id,
        profileId: rbSrc.id,
        traineeName: "Rollback Src User",
        eventTitle: "Live Merge Workshop 1",
        qrToken: "qr-live-rb-001",
      },
    });

    // Spy on tx.profile.update to force an error at the end of the transaction
    const orig$transaction = prisma.$transaction.bind(prisma);
    const txSpy = vi
      .spyOn(prisma, "$transaction")
      .mockImplementationOnce(async (cb: any) => {
        return orig$transaction(async (tx: any) => {
          const origUpdate = tx.profile.update.bind(tx);
          tx.profile.update = async (args: any) => {
            if (
              args.where?.id === rbSrc.id &&
              args.data?.status === "INACTIVE"
            ) {
              throw new Error(
                "Simulated mid-transaction failure before commit",
              );
            }
            return origUpdate(args);
          };
          return cb(tx);
        });
      });

    await expect(
      profileService.mergeProfiles(
        rollbackSrcMobile,
        rollbackTgtMobile,
        "admin-test",
        false,
      ),
    ).rejects.toThrow("Simulated mid-transaction failure before commit");

    txSpy.mockRestore();

    // Verify atomic rollback in live PostgreSQL:
    // 1. Certificate was rolled back to source profile
    const cert = await prisma.certificate.findUnique({
      where: { certificateNumber: "LIVE-CERT-RB-001" },
    });
    expect(cert.profileId).toBe(rbSrc.id);

    // 2. Source profile was rolled back to ACTIVE with no mergedIntoId
    const srcProf = await prisma.profile.findUnique({
      where: { id: rbSrc.id },
    });
    expect(srcProf.status).toBe("ACTIVE");
    expect(srcProf.mergedIntoId).toBeNull();
    expect(srcProf.mergedAt).toBeNull();

    // Clean up
    await prisma.certificate.deleteMany({
      where: { certificateNumber: "LIVE-CERT-RB-001" },
    });
    await prisma.profile.deleteMany({
      where: { id: { in: [rbSrc.id, rbTgt.id] } },
    });
  });
});
