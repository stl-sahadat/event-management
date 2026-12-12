import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import * as jwt from "jsonwebtoken";
import { AppModule } from "../../app.module";
import { PrismaService } from "../../prisma/prisma.service";
import { CertificateService } from "../../certificate/certificate.service";
import { MagicLinkService } from "../../magic-link/magic-link.service";

describe("Circular District Screening, Selection, Exports & Lifecycle (300 Applicants)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let certificateService: CertificateService;
  let magicLinkService: MagicLinkService;
  let baseUrl = "";
  let superAdminToken = "";
  let createdSuperAdminId = "";
  let createdCircularId = "";
  let createdEventId = "";
  const createdProfileIds: string[] = [];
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
    certificateService = app.get(CertificateService);
    magicLinkService = app.get(MagicLinkService);

    const secret = process.env.JWT_SECRET || "dev-secret";
    const superRole = await prisma.role.upsert({
      where: { name: "super_admin" },
      update: {},
      create: { name: "super_admin" },
    });
    const superAdmin = await prisma.adminUser.upsert({
      where: { email: `circ-scr-${runId}@test.local` },
      update: {},
      create: {
        email: `circ-scr-${runId}@test.local`,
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
    if (prisma && createdCircularId) {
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
      await prisma.circularSubject
        .deleteMany({ where: { circularId: createdCircularId } })
        .catch(() => {});
      await prisma.trainingCircular
        .deleteMany({ where: { id: createdCircularId } })
        .catch(() => {});
    }
    if (prisma && createdEventId) {
      await prisma.notificationLog
        .deleteMany({
          where: {
            OR: [
              {
                idempotencyKey: { startsWith: `circ-msg-${createdCircularId}` },
              },
              { idempotencyKey: { startsWith: `sel-sms-${createdEventId}` } },
              {
                idempotencyKey: {
                  startsWith: `waitlist-promo-${createdEventId}`,
                },
              },
            ],
          },
        })
        .catch(() => {});
      await prisma.certificate
        .deleteMany({ where: { eventId: createdEventId } })
        .catch(() => {});
      await prisma.checkIn
        .deleteMany({ where: { eventId: createdEventId } })
        .catch(() => {});
      await prisma.eventInvitation
        .deleteMany({ where: { eventId: createdEventId } })
        .catch(() => {});
      await prisma.screeningResult
        .deleteMany({
          where: {
            formSubmission: {
              formVersion: { formDefinition: { eventId: createdEventId } },
            },
          },
        })
        .catch(() => {});
      await prisma.screeningCriteria
        .deleteMany({ where: { eventId: createdEventId } })
        .catch(() => {});
      await prisma.notice
        .deleteMany({ where: { eventId: createdEventId } })
        .catch(() => {});
      await prisma.formSubmission
        .deleteMany({
          where: {
            formVersion: { formDefinition: { eventId: createdEventId } },
          },
        })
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
      await (prisma as any).magicLink
        ?.deleteMany({ where: { profileId: { in: createdProfileIds } } })
        .catch(() => {});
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

  it("screens 300 applicants across 5 unequal districts, enforces quotas & waitlist promotion, sends dry-run & idempotent SMS, exports safe CSV/PDF, and preserves post-completion certificate & portal activation", async () => {
    const districts = await prisma.geoUnit.findMany({
      where: { type: "district" },
      take: 5,
      orderBy: { id: "asc" },
    });
    expect(districts.length).toBe(5);

    // Unequal seats: [15, 10, 8, 5, 2] = 40 total seats; 300 applicants: [80, 70, 60, 50, 40]
    const seatsPlan = [15, 10, 8, 5, 2];
    const applicantsPlan = [80, 70, 60, 50, 40];
    const now = Date.now();

    // 1. Create & publish circular
    const createRes = await fetch(`${baseUrl}/admin/circulars`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        circularNo: `CIR-300-${runId}`,
        slug: `imam-300-${runId}`,
        title: `ইমাম প্রশিক্ষণ ৩০০ স্কেল ${runId}`,
        summary: "৫ জেলায় ৩০০ আবেদনকারীসহ স্ক্রিনিং ও সিলেকশন পরীক্ষা",
        body: "<p>বিস্তারিত নির্দেশনা</p>",
        applicationWindowStart: new Date(now - 3600_000).toISOString(),
        applicationWindowEnd: new Date(now + 7 * 86400_000).toISOString(),
        scheduleStart: new Date(now + 10 * 86400_000).toISOString(),
        scheduleEnd: new Date(now + 12 * 86400_000).toISOString(),
        showCounts: true,
      }),
    });
    expect(createRes.status).toBe(201);
    const circular = await createRes.json();
    createdCircularId = circular.id;
    createdEventId = circular.eventId;

    const allocRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/districts`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          allocations: districts.map((d, idx) => ({
            districtId: d.id,
            seats: seatsPlan[idx],
            waitlistSeats: 20,
            status: "OPEN",
          })),
        }),
      },
    );
    expect(allocRes.status).toBe(200);

    const pubRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/publish`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${superAdminToken}` },
      },
    );
    expect(pubRes.status).toBe(200);

    const formVer = await prisma.formVersion.findFirstOrThrow({
      where: { formDefinition: { eventId: circular.eventId }, isActive: true },
    });

    // 2. Seed 300 applicants across the 5 districts directly via DB in chunks for fast setup
    let seq = 0;
    for (let dIdx = 0; dIdx < 5; dIdx++) {
      const d = districts[dIdx];
      const count = applicantsPlan[dIdx];
      for (let i = 0; i < count; i++) {
        seq++;
        const mobile = `+88017${String(runId).slice(-4)}${String(seq).padStart(4, "0")}`;
        const optedOut = seq === 1; // 1 opted-out selected candidate
        const name = seq === 2 ? `=CMD|calc` : `ইমাম পরীক্ষার্থী ${seq}`;
        const profile = await prisma.profile.create({
          data: {
            mobile,
            name,
            category: "USER",
            is_verified_imam: true,
            districtId: d.id,
            metadata: optedOut
              ? { channelPreferences: { smsOptOut: true } }
              : {},
          },
        });
        createdProfileIds.push(profile.id);

        const sub = await prisma.formSubmission.create({
          data: {
            formVersionId: formVer.id,
            profileId: profile.id,
            data: {
              name,
              districtId: d.id,
              district: d.name,
              experienceYears: (count - i) % 15,
            },
          },
        });

        await prisma.circularApplication.create({
          data: {
            circularId: circular.id,
            formSubmissionId: sub.id,
            profileId: profile.id,
            districtId: d.id,
            applicationNo: `CIR-${runId}-${String(seq).padStart(4, "0")}`,
            status: "SUBMITTED",
          },
        });
      }
    }

    // 3. Run district screening
    const screenRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/screen`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ finalize: true }),
      },
    );
    expect(screenRes.status).toBe(200);
    const screenJson = await screenRes.json();
    expect(screenJson.districtSummary.length).toBe(5);

    for (let dIdx = 0; dIdx < 5; dIdx++) {
      const ds = screenJson.districtSummary.find(
        (x: any) => x.districtId === districts[dIdx].id,
      );
      expect(ds.seats).toBe(seatsPlan[dIdx]);
      expect(ds.selected).toBe(seatsPlan[dIdx]);
      expect(ds.waitlisted).toBe(applicantsPlan[dIdx] - seatsPlan[dIdx]);
    }

    // QR passes issued for all 40 selected
    const invCount = await prisma.eventInvitation.count({
      where: { eventId: circular.eventId },
    });
    expect(invCount).toBe(40);

    // 4. Admin override on a waitlisted applicant -> ELIGIBLE/SELECTED with mandatory reason
    const waitApp = await prisma.circularApplication.findFirstOrThrow({
      where: {
        circularId: circular.id,
        districtId: districts[0].id,
        status: "WAITLISTED",
      },
    });
    const ovRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/applications/${waitApp.id}/override`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          outcome: "ELIGIBLE",
          reason: "বিশেষ বিবেচনায় নির্বাচিত",
        }),
      },
    );
    expect(ovRes.status).toBe(200);

    // 5. Waitlist promotion per district -> promotes once, second call idempotent
    const promo1 = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/districts/${districts[1].id}/promote`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      },
    );
    expect(promo1.status).toBe(200);
    const promo1Json = await promo1.json();
    expect(promo1Json.promoted).toBe(true);
    const promotedSubId = promo1Json.candidate.formSubmissionId;

    const promo2 = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/districts/${districts[1].id}/promote`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ submissionId: promotedSubId }),
      },
    );
    expect(promo2.status).toBe(200);
    const promo2Json = await promo2.json();
    expect(promo2Json.idempotent).toBe(true);
    expect(promo2Json.messageSent).toBe(false);

    // 6. Selection messages: dry-run first, then live send + retry idempotency
    const dryRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/messages/selection`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "SELECTED", dryRun: true }),
      },
    );
    expect(dryRes.status).toBe(200);
    const dryJson = await dryRes.json();
    expect(dryJson.dryRun).toBe(true);
    expect(dryJson.audienceSize).toBeGreaterThanOrEqual(40);
    expect(dryJson.optedOutCount).toBe(1);
    expect(dryJson.estimate.totalSegments).toBeGreaterThan(0);

    const send1 = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/messages/selection`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status: "SELECTED",
          dryRun: false,
          respectQuietHours: false,
        }),
      },
    );
    expect(send1.status).toBe(200);
    const send1Json = await send1.json();
    expect(send1Json.sent).toBe(dryJson.audienceSize);

    // Retry must send 0 new messages
    const send2 = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/messages/selection`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status: "SELECTED",
          dryRun: false,
          respectQuietHours: false,
        }),
      },
    );
    expect(send2.status).toBe(200);
    const send2Json = await send2.json();
    expect(send2Json.sent).toBe(0);

    // 7. Check-in, Certificate & Portal Activation on the circular event
    const selectedApp = await prisma.circularApplication.findFirstOrThrow({
      where: { circularId: circular.id, status: "SELECTED" },
    });
    await prisma.checkIn.create({
      data: {
        profileId: selectedApp.profileId,
        eventId: circular.eventId,
        gateId: "MAIN_GATE",
        status: "CHECKED_IN",
      },
    });
    await prisma.event.update({
      where: { id: circular.eventId },
      data: { state: "COMPLETED" },
    });
    const cert = await certificateService.issueCertificate({
      profileId: selectedApp.profileId,
      eventId: circular.eventId,
    });
    expect(cert.certificateNumber).toBeTruthy();

    const magic = await magicLinkService.createMagicLink({
      profileId: selectedApp.profileId,
      purpose: "SESSION",
      scope: "PORTAL_LOGIN",
    });
    expect(magic.rawToken).toBeTruthy();

    // 8. Reports & Exports match exact DB counts + safe CSV + Bangla PDF
    const summaryRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/reports/summary`,
      { headers: { Authorization: `Bearer ${superAdminToken}` } },
    );
    expect(summaryRes.status).toBe(200);
    const summaryJson = await summaryRes.json();
    const dbTotalApps = await prisma.circularApplication.count({
      where: { circularId: circular.id, status: { not: "WITHDRAWN" } },
    });
    const dbSelected = await prisma.circularApplication.count({
      where: { circularId: circular.id, status: "SELECTED" },
    });
    expect(summaryJson.totals.applications).toBe(dbTotalApps);
    expect(summaryJson.totals.selected).toBe(dbSelected);
    expect(summaryJson.totals.checkedIn).toBe(1);

    const csvAttRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/export/csv?type=attendance`,
      { headers: { Authorization: `Bearer ${superAdminToken}` } },
    );
    expect(csvAttRes.status).toBe(200);
    const csvAttText = await csvAttRes.text();
    expect(csvAttText).not.toContain(",=CMD");
    expect(csvAttText).toContain("'=CMD");

    const summaryPdfRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/reports/district-summary/pdf`,
      { headers: { Authorization: `Bearer ${superAdminToken}` } },
    );
    expect(summaryPdfRes.status).toBe(200);
    expect(summaryPdfRes.headers.get("content-type")).toContain(
      "application/pdf",
    );
    const pdfBuf = Buffer.from(await summaryPdfRes.arrayBuffer());
    expect(pdfBuf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  }, 60000);
});
