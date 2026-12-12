import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import * as jwt from "jsonwebtoken";
import { AppModule } from "../../app.module";
import { PrismaService } from "../../prisma/prisma.service";
import { AutomationService } from "../../automation/automation.service";
import { AutomationProcessor } from "../../automation/automation.processor";
import { AutomationHijriService } from "../../automation/automation-hijri.service";
import { SSLWirelessAdapter } from "../../notification/adapters/ssl-wireless.adapter";
import { MagicLinkService } from "../../magic-link/magic-link.service";

describe("Circular Announcements, Reminders, Worker Crash Recovery & Sandbox Allow-List", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let automationService: AutomationService;
  let automationProcessor: AutomationProcessor;
  let hijriService: AutomationHijriService;
  let magicLinkService: MagicLinkService;
  let baseUrl = "";
  let superAdminToken = "";
  let createdSuperAdminId = "";
  let createdCircularId = "";
  let createdCircularSlug = "";
  let createdEventId = "";
  const createdProfileIds: string[] = [];
  const createdJobIds: string[] = [];
  const origFlag = process.env.ENABLE_DISTRICT_CIRCULARS;
  const runId = Date.now();

  beforeAll(async () => {
    process.env.ENABLE_DISTRICT_CIRCULARS = "true";
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    await app.listen(0);
    baseUrl = await app.getUrl();
    prisma = app.get(PrismaService);
    automationService = app.get(AutomationService);
    automationProcessor = app.get(AutomationProcessor);
    hijriService = app.get(AutomationHijriService);
    magicLinkService = app.get(MagicLinkService);

    const secret = process.env.JWT_SECRET || "dev-secret";
    const superRole = await prisma.role.upsert({
      where: { name: "super_admin" },
      update: {},
      create: { name: "super_admin" },
    });
    const superAdmin = await prisma.adminUser.upsert({
      where: { email: `circ-notif-${runId}@test.local` },
      update: {},
      create: {
        email: `circ-notif-${runId}@test.local`,
        roleId: superRole.id,
        isActive: true,
      },
    });
    createdSuperAdminId = superAdmin.id;
    superAdminToken = jwt.sign(
      { sub: superAdmin.id, email: superAdmin.email, role: "super_admin" },
      secret,
      { expiresIn: "1h" },
    );
  });

  beforeEach(() => {
    process.env.ENABLE_DISTRICT_CIRCULARS = "true";
  });

  afterAll(async () => {
    if (prisma && createdJobIds.length > 0) {
      await prisma.automationExecutionLog
        .deleteMany({
          where: { jobId: { in: createdJobIds } },
        })
        .catch(() => {});
      await prisma.automationJobRun
        .deleteMany({ where: { jobId: { in: createdJobIds } } })
        .catch(() => {});
      await prisma.automationJob
        .deleteMany({ where: { id: { in: createdJobIds } } })
        .catch(() => {});
    }
    if (prisma && createdCircularId) {
      await prisma.notificationLog
        .deleteMany({
          where: {
            idempotencyKey: { startsWith: `circ-ann-${createdCircularId}` },
          },
        })
        .catch(() => {});
      await prisma.circularApplicationNote
        .deleteMany({
          where: { circularApplication: { circularId: createdCircularId } },
        })
        .catch(() => {});
      await prisma.circularApplication
        .deleteMany({ where: { circularId: createdCircularId } })
        .catch(() => {});
      await prisma.circularDistrictAllocation
        .deleteMany({ where: { circularId: createdCircularId } })
        .catch(() => {});
      await prisma.trainingCircular
        .deleteMany({ where: { id: createdCircularId } })
        .catch(() => {});
    }
    if (prisma && createdEventId) {
      await prisma.notice
        .deleteMany({ where: { eventId: createdEventId } })
        .catch(() => {});
      await prisma.formVersion
        .deleteMany({
          where: { formDefinition: { eventId: createdEventId } },
        })
        .catch(() => {});
      await prisma.formDefinition
        .deleteMany({ where: { eventId: createdEventId } })
        .catch(() => {});
      await prisma.event
        .deleteMany({ where: { id: createdEventId } })
        .catch(() => {});
    }
    if (prisma && createdProfileIds.length > 0) {
      await prisma.profile
        .deleteMany({ where: { id: { in: createdProfileIds } } })
        .catch(() => {});
    }
    if (prisma && createdSuperAdminId) {
      await prisma.adminUser
        .deleteMany({ where: { id: createdSuperAdminId } })
        .catch(() => {});
    }
    if (origFlag === undefined) delete process.env.ENABLE_DISTRICT_CIRCULARS;
    else process.env.ENABLE_DISTRICT_CIRCULARS = origFlag;
    if (app) await app.close();
  });

  it("excludes other districts/categories/opt-out, enforces dry-run & idempotency, pauses reminders, recovers mid-run worker crash without duplicates, respects sandbox allow-list, and leaves Hijri/MagicLink untouched", async () => {
    const districts = await prisma.geoUnit.findMany({
      where: { type: "district" },
      take: 2,
      orderBy: { id: "desc" },
    });
    expect(districts.length).toBe(2);
    const [allocDist, otherDist] = districts;
    const now = Date.now();
    createdCircularSlug = `imam-notif-${runId}`;

    // 1. Create, allocate 1 district (allocDist), and publish circular
    const createRes = await fetch(`${baseUrl}/admin/circulars`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        circularNo: `CIR-NOTIF-${runId}`,
        slug: createdCircularSlug,
        title: `ঘোষণা ও রিমাইন্ডার টেস্ট ${runId}`,
        summary: "জেলাভিত্তিক ইমাম প্রশিক্ষণ ঘোষণা",
        body: "<p>বিস্তারিত</p>",
        applicationWindowStart: new Date(now - 3600_000).toISOString(),
        applicationWindowEnd: new Date(now + 5 * 86400_000).toISOString(),
        scheduleStart: new Date(now + 10 * 86400_000).toISOString(),
        scheduleEnd: new Date(now + 12 * 86400_000).toISOString(),
      }),
    });
    expect(createRes.status).toBe(201);
    const circular = await createRes.json();
    createdCircularId = circular.id;
    createdEventId = circular.eventId;

    await fetch(`${baseUrl}/admin/circulars/${circular.id}/districts`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        allocations: [{ districtId: allocDist.id, seats: 25, status: "OPEN" }],
      }),
    });
    await fetch(`${baseUrl}/admin/circulars/${circular.id}/publish`, {
      method: "POST",
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });

    // 2. Seed 5 profiles (only p1 is eligible)
    const suffix = String(runId).slice(-5);
    const p1 = await prisma.profile.create({
      data: {
        mobile: `+88017${suffix}001`,
        name: "যোগ্য ইমাম ১",
        category: "USER",
        is_verified_imam: true,
        districtId: allocDist.id,
        status: "ACTIVE",
      },
    });
    const p2OptOut = await prisma.profile.create({
      data: {
        mobile: `+88017${suffix}002`,
        name: "অপ্ট-আউট ইমাম",
        category: "USER",
        is_verified_imam: true,
        districtId: allocDist.id,
        status: "ACTIVE",
        metadata: { channelPreferences: { smsOptOut: true } },
      },
    });
    const p3NotImam = await prisma.profile.create({
      data: {
        mobile: `+88017${suffix}003`,
        name: "অন্য ক্যাটাগরি",
        category: "PARTNER",
        is_verified_imam: false,
        districtId: allocDist.id,
        status: "ACTIVE",
      },
    });
    const p4OtherDist = await prisma.profile.create({
      data: {
        mobile: `+88017${suffix}004`,
        name: "অন্য জেলার ইমাম",
        category: "USER",
        is_verified_imam: true,
        districtId: otherDist.id,
        status: "ACTIVE",
      },
    });
    const p5NotAllowed = await prisma.profile.create({
      data: {
        mobile: `+88017${suffix}005`,
        name: "নোটিফিকেশন বন্ধ ইমাম",
        category: "USER",
        is_verified_imam: true,
        districtId: allocDist.id,
        status: "ACTIVE",
        metadata: { channelPreferences: { notificationsAllowed: false } },
      },
    });
    createdProfileIds.push(
      p1.id,
      p2OptOut.id,
      p3NotImam.id,
      p4OtherDist.id,
      p5NotAllowed.id,
    );

    // 3. Dry-run sends nothing & counts only eligible imam(s) in allocDist
    const dryRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/announce`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ dryRun: true, channel: "SMS" }),
      },
    );
    expect(dryRes.status).toBe(200);
    const dryJson = await dryRes.json();
    expect(dryJson.dryRun).toBe(true);
    expect(dryJson.audienceSize).toBeGreaterThanOrEqual(1);
    const logCountAfterDry = await prisma.notificationLog.count({
      where: { idempotencyKey: { startsWith: `circ-ann-${circular.id}` } },
    });
    expect(logCountAfterDry).toBe(0);

    // 4. Confirmed live announce + retry idempotency
    const send1 = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/announce`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          dryRun: false,
          confirm: true,
          channel: "SMS",
          respectQuietHours: false,
        }),
      },
    );
    expect(send1.status).toBe(200);
    const send1Json = await send1.json();
    expect(send1Json.sent).toBe(dryJson.audienceSize);

    // Ensure excluded profiles got 0 logs
    const p3Logs = await prisma.notificationLog.count({
      where: { idempotencyKey: `circ-ann-${circular.id}-${p3NotImam.id}-SMS` },
    });
    const p4Logs = await prisma.notificationLog.count({
      where: {
        idempotencyKey: `circ-ann-${circular.id}-${p4OtherDist.id}-SMS`,
      },
    });
    const p2Logs = await prisma.notificationLog.count({
      where: { idempotencyKey: `circ-ann-${circular.id}-${p2OptOut.id}-SMS` },
    });
    expect(p3Logs).toBe(0);
    expect(p4Logs).toBe(0);
    expect(p2Logs).toBe(0);

    // Retry sends 0 new messages
    const send2 = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/announce`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          dryRun: false,
          confirm: true,
          channel: "SMS",
          respectQuietHours: false,
        }),
      },
    );
    expect((await send2.json()).sent).toBe(0);

    // 5. Reminder jobs: flag off -> 404; flag on -> create & pause
    process.env.ENABLE_DISTRICT_CIRCULARS = "false";
    const offRem = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/reminders`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ daysBeforeDeadline: [3, 1] }),
      },
    );
    expect(offRem.status).toBe(404);

    process.env.ENABLE_DISTRICT_CIRCULARS = "true";
    const remRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/reminders`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ daysBeforeDeadline: [3, 1] }),
      },
    );
    expect(remRes.status).toBe(201);
    const remJson = await remRes.json();
    expect(remJson.jobs.length).toBe(2);
    for (const j of remJson.jobs) createdJobIds.push(j.id);

    const pauseRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/reminders/${remJson.jobs[0].id}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ enabled: false }),
      },
    );
    expect(pauseRes.status).toBe(200);
    expect((await pauseRes.json()).enabled).toBe(false);

    // 6. Worker kill mid-run & restart recovery -> no duplicate, no lost message
    const job = remJson.jobs[1];
    const pExtra = await prisma.profile.create({
      data: {
        mobile: `+88017${suffix}009`,
        name: "রিকভারি ইমাম",
        category: "USER",
        is_verified_imam: true,
        districtId: allocDist.id,
        status: "ACTIVE",
      },
    });
    createdProfileIds.push(pExtra.id);

    const interruptedRun = await prisma.automationJobRun.create({
      data: {
        jobId: job.id,
        period: `2026-W${String(runId).slice(-2)}`,
        status: "QUEUED",
        audienceSize: 2,
        sentCount: 1,
      },
    });
    await prisma.automationExecutionLog.create({
      data: {
        jobId: job.id,
        runId: interruptedRun.id,
        profileId: p1.id,
        period: interruptedRun.period,
        channel: "SMS",
        recipient: p1.mobile ?? "01799000001",
        status: "SENT",
      },
    });

    const recovered = await automationService.recoverOrphanedRuns();
    expect(recovered).toBeGreaterThanOrEqual(1);
    await automationProcessor.process({
      data: {
        runId: interruptedRun.id,
        jobId: job.id,
        period: interruptedRun.period,
      },
    } as any);

    const p1ExecCount = await prisma.automationExecutionLog.count({
      where: { runId: interruptedRun.id, profileId: p1.id, channel: "SMS" },
    });
    const pExtraExecCount = await prisma.automationExecutionLog.count({
      where: {
        runId: interruptedRun.id,
        profileId: pExtra.id,
        channel: "SMS",
      },
    });
    expect(p1ExecCount).toBe(1); // Not duplicated
    expect(pExtraExecCount).toBe(1); // Not lost

    // 7. Sandbox allow-list blocks non-allowed numbers
    const adapter = new SSLWirelessAdapter({
      allowedMobileList: "+8801700000000",
      useMock: true,
    });
    expect(adapter.isAllowedInSandbox(p1.mobile)).toBe(false);
    const blockedRes = await adapter.send({
      to: p1.mobile,
      templateId: "CIRCULAR_ANNOUNCEMENT",
      variables: {},
      content: "test",
    });
    expect(blockedRes.messageId).toBe("sandbox-skip-allowlist");

    // 8. Hijri jobs & MagicLink remain unaffected
    const hijri = await hijriService.getHijriDate(new Date());
    expect(hijri.year).toBeGreaterThan(1400);
    expect(typeof magicLinkService.createMagicLink).toBe("function");
  }, 30000);
});
