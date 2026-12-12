import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import * as jwt from "jsonwebtoken";
import { AppModule } from "../../app.module";
import { PrismaService } from "../../prisma/prisma.service";

describe("Circular API Integration (C-2 RED-GREEN)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let baseUrl = "";
  let superAdminToken = "";
  let staffReadOnlyToken = "";
  let traineeToken = "";
  let dhakaId = "";
  let cumillaId = "";

  const runId = Date.now();
  const origFlag = process.env.ENABLE_DISTRICT_CIRCULARS;

  let createdCircularId = "";
  let createdEventId = "";
  let createdSuperAdminId = "";
  let createdStaffUserId = "";

  beforeAll(async () => {
    process.env.ENABLE_DISTRICT_CIRCULARS = "true";
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    await app.listen(0);
    baseUrl = await app.getUrl();
    prisma = app.get(PrismaService);

    // Ensure Dhaka & Cumilla GeoUnits exist
    let dhaka = await prisma.geoUnit.findFirst({
      where: { type: "district", name: "Dhaka" },
    });
    if (!dhaka) {
      dhaka = await prisma.geoUnit.create({
        data: { name: "Dhaka", nameBn: "ঢাকা", type: "district" },
      });
    }
    let cumilla = await prisma.geoUnit.findFirst({
      where: { type: "district", name: "Cumilla" },
    });
    if (!cumilla) {
      cumilla = await prisma.geoUnit.create({
        data: { name: "Cumilla", nameBn: "কুমিল্লা", type: "district" },
      });
    }
    dhakaId = dhaka.id;
    cumillaId = cumilla.id;

    // Mint test tokens for super_admin, read-only staff, and trainee
    const secret = process.env.JWT_SECRET || "dev-secret";
    const superRole = await prisma.role.upsert({
      where: { name: "super_admin" },
      update: {},
      create: { name: "super_admin" },
    });
    const staffRole = await prisma.role.upsert({
      where: { name: "staff" },
      update: {},
      create: { name: "staff" },
    });
    const superAdmin = await prisma.adminUser.upsert({
      where: { email: `circ-super-${runId}@test.local` },
      update: {},
      create: {
        email: `circ-super-${runId}@test.local`,
        roleId: superRole.id,
        isActive: true,
      },
    });
    const staffUser = await prisma.adminUser.upsert({
      where: { email: `circ-staff-${runId}@test.local` },
      update: {},
      create: {
        email: `circ-staff-${runId}@test.local`,
        roleId: staffRole.id,
        isActive: true,
      },
    });
    createdSuperAdminId = superAdmin.id;
    createdStaffUserId = staffUser.id;

    superAdminToken = jwt.sign(
      {
        sub: superAdmin.id,
        email: superAdmin.email,
        role: "super_admin",
        tokenVersion: superAdmin.tokenVersion,
        permissions: [
          "super_admin",
          "circular.view",
          "circular.manage",
          "circular.export",
        ],
      },
      secret,
      { expiresIn: "1h" },
    );

    staffReadOnlyToken = jwt.sign(
      {
        sub: staffUser.id,
        email: staffUser.email,
        role: "staff",
        tokenVersion: staffUser.tokenVersion,
        permissions: ["circular.view"],
      },
      secret,
      { expiresIn: "1h" },
    );

    traineeToken = jwt.sign(
      { sub: "prof-trainee-test", role: "trainee", type: "trainee" },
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
        .deleteMany({ where: { formDefinition: { eventId: createdEventId } } })
        .catch(() => {});
      await prisma.formDefinition
        .deleteMany({ where: { eventId: createdEventId } })
        .catch(() => {});
      await prisma.event
        .deleteMany({ where: { id: createdEventId } })
        .catch(() => {});
    }
    if (prisma && (createdSuperAdminId || createdStaffUserId)) {
      await prisma.adminUser
        .deleteMany({
          where: {
            id: {
              in: [createdSuperAdminId, createdStaffUserId].filter(Boolean),
            },
          },
        })
        .catch(() => {});
    }
    if (origFlag === undefined) delete process.env.ENABLE_DISTRICT_CIRCULARS;
    else process.env.ENABLE_DISTRICT_CIRCULARS = origFlag;
    if (app) await app.close();
  });

  it("returns 404 on all circular routes when ENABLE_DISTRICT_CIRCULARS is false", async () => {
    process.env.ENABLE_DISTRICT_CIRCULARS = "false";
    expect((await fetch(`${baseUrl}/circulars`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/circulars/ticker`)).status).toBe(404);
    expect(
      (
        await fetch(`${baseUrl}/admin/circulars`, {
          headers: { Authorization: `Bearer ${superAdminToken}` },
        })
      ).status,
    ).toBe(404);
  });

  it("enforces RBAC permissions: blocks anonymous, trainee, and read-only staff writes", async () => {
    expect((await fetch(`${baseUrl}/admin/circulars`)).status).toBe(401);
    expect(
      (
        await fetch(`${baseUrl}/admin/circulars`, {
          headers: { Authorization: `Bearer ${traineeToken}` },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/admin/circulars`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${staffReadOnlyToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Test" }),
        })
      ).status,
    ).toBe(403);
  });

  it("creates, sanitizes XSS, allocates districts, publishes idempotently (1 Notice + 1 Event), handles 20 parallel applies (1 success, 19 conflicts), and hides PII/stars", async () => {
    const now = Date.now();
    const start = new Date(now - 3600_000).toISOString();
    const end = new Date(now + 7 * 86400_000).toISOString();

    // 1. Create with XSS in title & summary
    const createRes = await fetch(`${baseUrl}/admin/circulars`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        circularNo: `CIR-${runId}`,
        slug: `imam-training-${runId}`,
        title: `<script>alert(1)</script>ইমাম প্রশিক্ষণ ${runId}`,
        summary: `<img src=x onerror=alert(2)>জেলাভিত্তিক ইমাম প্রশিক্ষণ`,
        body: `<p>বিস্তারিত</p><script>evil()</script>`,
        applicationWindowStart: start,
        applicationWindowEnd: end,
        scheduleStart: new Date(now + 14 * 86400_000).toISOString(),
        scheduleEnd: new Date(now + 16 * 86400_000).toISOString(),
        showInTicker: true,
        tickerPriority: 10,
        showCounts: true,
        requireProfileDistrictMatch: false,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    createdCircularId = created.id;
    createdEventId = created.eventId;
    expect(created.title).not.toContain("<script>");
    expect(created.summary).not.toContain("onerror");
    expect(created.body).not.toContain("<script>");

    // 2. Bulk upsert district allocations (Dhaka OPEN 2 seats, Cumilla CLOSED)
    const allocRes = await fetch(
      `${baseUrl}/admin/circulars/${created.id}/districts`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${superAdminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          allocations: [
            {
              districtId: dhakaId,
              seats: 2,
              waitlistSeats: 1,
              maxApplicationsCap: 5,
              status: "OPEN",
            },
            {
              districtId: cumillaId,
              seats: 2,
              waitlistSeats: 0,
              status: "CLOSED",
            },
          ],
        }),
      },
    );
    expect(allocRes.status).toBe(200);

    // 3. Publish idempotently (exactly 1 Notice + 1 Event)
    const pub1 = await fetch(
      `${baseUrl}/admin/circulars/${created.id}/publish`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${superAdminToken}` },
      },
    );
    expect(pub1.status).toBe(200);
    const pub2 = await fetch(
      `${baseUrl}/admin/circulars/${created.id}/publish`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${superAdminToken}` },
      },
    );
    expect(pub2.status).toBe(200);

    const noticesCount = await prisma.notice.count({
      where: { eventId: created.eventId },
    });
    expect(noticesCount).toBe(1);

    // 4. Closed district refused
    const closedApply = await fetch(
      `${baseUrl}/circulars/${created.slug}/apply`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: "01711000001",
          districtId: cumillaId,
          data: { name: "ইমাম ১", districtId: cumillaId },
        }),
      },
    );
    expect(closedApply.status).toBe(400);

    // 5. 20 parallel applications from the same mobile -> 1 success (201), 19 conflicts (409)
    const parallelMobile = `01899${String(Math.floor(100000 + Math.random() * 899999))}`;
    const attempts = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        fetch(`${baseUrl}/circulars/${created.slug}/apply`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mobile: parallelMobile,
            districtId: dhakaId,
            data: { name: `=CMD|test ${i}`, districtId: dhakaId },
          }),
        }),
      ),
    );
    const statuses = attempts.map((r) => r.status);
    expect(statuses.filter((s) => s === 201).length).toBe(1);
    expect(statuses.filter((s) => s === 409).length).toBe(19);

    // 6. Public API leaks zero mobile numbers, stars, or red_flag
    const detailRes = await fetch(`${baseUrl}/circulars/${created.slug}`);
    expect(detailRes.status).toBe(200);
    const detailText = await detailRes.text();
    expect(detailText).not.toContain(parallelMobile.slice(-8));
    expect(detailText).not.toContain("stars");
    expect(detailText).not.toContain("red_flag");

    // 7. CSV export formula-injection neutralized
    const csvRes = await fetch(
      `${baseUrl}/admin/circulars/${created.id}/export/csv`,
      {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      },
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain("'=CMD|test");
  });
});
