import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as jwt from "jsonwebtoken";
import helmet from "helmet";
import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { Client } from "pg";
import { AppModule } from "../../app.module";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../audit/audit.service";
import {
  buildAcknowledgementPdfHtml,
  buildOfficialCircularHtml,
} from "../circular-pdf.util";

describe("Circular Security, RBAC Matrix, Data Concurrency, Dhaka Deadline & Migration Reversibility", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auditService: AuditService;
  let baseUrl = "";
  let secret = "";
  const runId = Date.now();
  const origFlag = process.env.ENABLE_DISTRICT_CIRCULARS;

  const createdAdminIds: string[] = [];
  const createdProfileIds: string[] = [];
  let createdCircularId = "";
  let createdCircularSlug = "";
  let createdEventId = "";

  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    process.env.ENABLE_DISTRICT_CIRCULARS = "true";
    process.env.ENABLE_DEBUG_OTP = "true";

    const modRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = modRef.createNestApplication();
    app.use(helmet());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.enableVersioning({ type: VersioningType.URI });
    await app.init();
    await app.listen(0);
    baseUrl = await app.getUrl();

    prisma = app.get(PrismaService);
    auditService = app.get(AuditService);
    secret = process.env.JWT_SECRET!;
    expect(secret).toBeTruthy();

    const roles = [
      "SUPER_ADMIN",
      "ADMIN",
      "EVENT_MANAGER",
      "STAFF",
      "FINANCE",
      "VIEWER",
    ] as const;

    for (const r of roles) {
      const roleRec = await prisma.role.findUnique({
        where: { name: r.toLowerCase() },
      });
      if (!roleRec) continue;
      const admin = await prisma.adminUser.create({
        data: {
          email: `sec-${r.toLowerCase()}-${runId}@assunnah.test`,
          passwordHash: "unused-in-jwt-test",
          roleId: roleRec.id,
          isActive: true,
        },
      });
      createdAdminIds.push(admin.id);
      tokens[r] = jwt.sign(
        { sub: admin.id, email: admin.email, role: r.toLowerCase() },
        secret,
        { expiresIn: "1h" },
      );
    }

    const traineeProfile = await prisma.profile.create({
      data: {
        mobile: `+88018${String(runId).slice(-8)}`,
        name: "ট্রেইনি টোকেন টেস্ট",
        category: "USER",
        is_verified_imam: true,
        status: "ACTIVE",
      },
    });
    createdProfileIds.push(traineeProfile.id);
    tokens.TRAINEE = jwt.sign(
      {
        sub: traineeProfile.id,
        mobile: traineeProfile.mobile,
        type: "trainee",
      },
      secret,
      { expiresIn: "1h" },
    );
  });

  beforeEach(() => {
    process.env.ENABLE_DISTRICT_CIRCULARS = "true";
  });

  afterAll(async () => {
    if (prisma && createdCircularId) {
      await prisma.circularApplicationEdit
        .deleteMany({
          where: { circularApplication: { circularId: createdCircularId } },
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
    if (prisma && createdAdminIds.length > 0) {
      await prisma.adminUser
        .deleteMany({ where: { id: { in: createdAdminIds } } })
        .catch(() => {});
    }
    if (origFlag === undefined) delete process.env.ENABLE_DISTRICT_CIRCULARS;
    else process.env.ENABLE_DISTRICT_CIRCULARS = origFlag;
    if (app) await app.close();
  });

  it("enforces full RBAC authorization matrix, blocks IDOR, rejects mass assignment & unsafe PDF URLs, sanitizes XSS & CSV formulas, protects PII/stars/red_flag, verifies Helmet headers, enforces concurrency uniqueness & Asia/Dhaka deadline", async () => {
    const districts = await prisma.geoUnit.findMany({
      where: { type: "district" },
      take: 2,
      orderBy: { id: "desc" },
    });
    expect(districts.length).toBe(2);
    const [distA] = districts;
    const now = Date.now();
    createdCircularSlug = `sec-circ-${runId}`;

    // 1. Mass assignment & DTO whitelist check
    const massRes = await fetch(`${baseUrl}/admin/circulars`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.SUPER_ADMIN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        circularNo: `CIR-SEC-${runId}`,
        slug: createdCircularSlug,
        title: "সিকিউরিটি টেস্ট",
        summary: "সারসংক্ষেপ",
        body: "<p>বিস্তারিত</p>",
        applicationWindowStart: new Date(now - 3600_000).toISOString(),
        applicationWindowEnd: new Date(now + 86400_000).toISOString(),
        scheduleStart: new Date(now + 2 * 86400_000).toISOString(),
        scheduleEnd: new Date(now + 3 * 86400_000).toISOString(),
        isAdmin: true,
        stars: 5,
      }),
    });
    expect(massRes.status).toBe(400);

    // 2. Unsafe PDF URL (javascript: / SSRF metadata IP) rejected
    for (const badUrl of [
      "javascript:alert(1)",
      "http://169.254.169.254/latest/meta-data/",
      "http://127.0.0.1:8080/internal.pdf",
    ]) {
      const badPdfRes = await fetch(`${baseUrl}/admin/circulars`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.SUPER_ADMIN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          circularNo: `CIR-BADPDF-${runId}`,
          slug: `${createdCircularSlug}-bad`,
          title: "অবৈধ পিডিএফ",
          summary: "সারসংক্ষেপ",
          body: "<p>বিস্তারিত</p>",
          pdfUrl: badUrl,
          applicationWindowStart: new Date(now - 3600_000).toISOString(),
          applicationWindowEnd: new Date(now + 86400_000).toISOString(),
          scheduleStart: new Date(now + 2 * 86400_000).toISOString(),
          scheduleEnd: new Date(now + 3 * 86400_000).toISOString(),
        }),
      });
      expect(badPdfRes.status).toBe(400);
    }

    // 3. Create circular with XSS payloads in title, summary, body, venue & coordinator
    const xss = `<script>alert(1)</script><img src=x onerror=alert(1)>`;
    const createRes = await fetch(`${baseUrl}/admin/circulars`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.SUPER_ADMIN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        circularNo: `CIR-SEC-${runId}`,
        slug: createdCircularSlug,
        title: `ইমাম প্রশিক্ষণ ${xss}`,
        summary: `সারসংক্ষেপ ${xss}`,
        body: `<p>মূল অংশ</p>${xss}`,
        venue: `মসজিদ ${xss}`,
        applicationWindowStart: new Date(now - 3600_000).toISOString(),
        applicationWindowEnd: new Date(now + 86400_000).toISOString(),
        scheduleStart: new Date(now + 2 * 86400_000).toISOString(),
        scheduleEnd: new Date(now + 3 * 86400_000).toISOString(),
      }),
    });
    expect(createRes.status).toBe(201);
    const circular = await createRes.json();
    createdCircularId = circular.id;
    createdEventId = circular.eventId;
    expect(circular.body).not.toContain("<script>");
    expect(circular.body).not.toContain("onerror=");

    const distRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/districts`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${tokens.SUPER_ADMIN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          allocations: [
            {
              districtId: distA.id,
              seats: 10,
              venue: `কেন্দ্র ${xss}`,
              coordinatorName: `সমন্বয়ক ${xss}`,
            },
          ],
        }),
      },
    );
    expect(distRes.status).toBe(200);

    const pubRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/publish`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${tokens.SUPER_ADMIN}` },
      },
    );
    expect(pubRes.status).toBe(200);

    // 4. Verify HTML/PDF templates escape XSS
    const pdfHtml = buildOfficialCircularHtml({
      title: circular.title,
      circularNo: circular.circularNo,
      summary: circular.summary,
      sanitizedBodyHtml: circular.body,
      windowStart: new Date(now - 3600_000),
      windowEnd: new Date(now + 86400_000),
      allocations: [
        {
          districtName: distA.nameBn || distA.name,
          seats: 10,
          venue: `কেন্দ্র ${xss}`,
        },
      ],
    });
    expect(pdfHtml).not.toContain("<script>");
    expect(pdfHtml).not.toMatch(/<[^>]*onerror\s*=/i);

    const ackHtml = buildAcknowledgementPdfHtml({
      applicationNo: "CIR-2026-TEST",
      circularTitle: circular.title,
      circularNo: circular.circularNo,
      applicantName: `ইমাম ${xss}`,
      mobile: "+8801700000001",
      districtName: distA.nameBn || distA.name,
      submittedAtDhaka: "২০২৬-১২-০১",
    });
    expect(ackHtml).not.toContain("<script>");
    expect(ackHtml).not.toMatch(/<[^>]*onerror\s*=/i);

    // 5. Authorization matrix across anonymous, trainee, and all admin roles
    const matrix: Array<{
      actor: string;
      token?: string;
      readStatus: number[];
      writeStatus: number[];
      exportStatus: number[];
    }> = [
      {
        actor: "ANON",
        readStatus: [401],
        writeStatus: [401],
        exportStatus: [401],
      },
      {
        actor: "TRAINEE",
        token: tokens.TRAINEE,
        readStatus: [401, 403],
        writeStatus: [401, 403],
        exportStatus: [401, 403],
      },
      {
        actor: "VIEWER",
        token: tokens.VIEWER,
        readStatus: [403],
        writeStatus: [403],
        exportStatus: [403],
      },
      {
        actor: "STAFF",
        token: tokens.STAFF,
        readStatus: [403],
        writeStatus: [403],
        exportStatus: [403],
      },
      {
        actor: "FINANCE",
        token: tokens.FINANCE,
        readStatus: [403],
        writeStatus: [403],
        exportStatus: [403],
      },
      {
        actor: "EVENT_MANAGER",
        token: tokens.EVENT_MANAGER,
        readStatus: [403],
        writeStatus: [403],
        exportStatus: [403],
      },
      {
        actor: "ADMIN",
        token: tokens.ADMIN,
        readStatus: [403],
        writeStatus: [403],
        exportStatus: [403],
      },
      {
        actor: "SUPER_ADMIN",
        token: tokens.SUPER_ADMIN,
        readStatus: [200],
        writeStatus: [200],
        exportStatus: [200],
      },
    ];

    for (const row of matrix) {
      if (row.actor !== "ANON" && !row.token) continue;
      const headers: Record<string, string> = row.token
        ? { Authorization: `Bearer ${row.token}` }
        : {};
      const rRes = await fetch(`${baseUrl}/admin/circulars`, { headers });
      expect(row.readStatus).toContain(rRes.status);

      const wRes = await fetch(`${baseUrl}/admin/circulars/${circular.id}`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ summary: `সারসংক্ষেপ ${row.actor}` }),
      });
      expect(row.writeStatus).toContain(wRes.status);

      const eRes = await fetch(
        `${baseUrl}/admin/circulars/${circular.id}/export/csv`,
        { headers },
      );
      expect(row.exportStatus).toContain(eRes.status);
    }

    // 6. Audit log fails closed on write failure
    const origLogAction = auditService.logAction.bind(auditService);
    auditService.logAction = async () => {
      throw new Error("Simulated audit log failure");
    };
    const failClosedRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/close`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${tokens.SUPER_ADMIN}` },
      },
    );
    expect(failClosedRes.status).toBe(500);
    auditService.logAction = origLogAction;
    const stillPublished = await prisma.trainingCircular.findUnique({
      where: { id: circular.id },
      select: { status: true },
    });
    expect(stillPublished?.status).toBe("PUBLISHED");

    // 7. Public response security: Helmet headers + no PII/stars/red_flag
    const pubDetailRes = await fetch(
      `${baseUrl}/circulars/${createdCircularSlug}`,
    );
    expect(pubDetailRes.status).toBe(200);
    expect(pubDetailRes.headers.get("x-content-type-options")).toBe("nosniff");
    const pubDetailText = await pubDetailRes.text();
    expect(pubDetailText).not.toContain('"stars"');
    expect(pubDetailText).not.toContain('"red_flag"');
    expect(pubDetailText).not.toContain('"mobile"');

    // 8. Concurrent duplicate mobile apply -> exactly 1 succeeds (201), others 409
    const suffix = String(runId).slice(-6);
    const raceMobile = `017${suffix}88`;
    const raceResponses = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        fetch(`${baseUrl}/circulars/${createdCircularSlug}/apply`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mobile: raceMobile,
            districtId: distA.id,
            captchaToken: "test-token",
            data: {
              name: `=CMD|'/C calc'!A${idx}`,
              mosqueName: `+SUM(1,2)`,
              districtId: distA.id,
            },
          }),
        }),
      ),
    );
    const statuses = raceResponses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201).length).toBe(1);
    expect(statuses.filter((s) => s === 409).length).toBe(4);
    expect(statuses.filter((s) => s >= 500).length).toBe(0);

    const winnerIdx = statuses.indexOf(201);
    const appA = await raceResponses[winnerIdx].json();
    expect(appA.acknowledgementToken).toBeTruthy();

    // 9. CSV Formula injection protection verified
    const csvRes = await fetch(
      `${baseUrl}/admin/circulars/${circular.id}/export/csv`,
      { headers: { Authorization: `Bearer ${tokens.SUPER_ADMIN}` } },
    );
    expect(csvRes.status).toBe(200);
    const csvBody = await csvRes.text();
    expect(csvBody).toContain(`"'=CMD|'/C calc'!A`);

    // 10. IDOR checks: Trainee B cannot read A's tracking status or acknowledgement PDF
    const mobileB = `017${suffix}99`;
    const applyBRes = await fetch(
      `${baseUrl}/circulars/${createdCircularSlug}/apply`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: mobileB,
          districtId: distA.id,
          captchaToken: "test-token",
          data: { name: "আবেদনকারী বি", districtId: distA.id },
        }),
      },
    );
    expect(applyBRes.status).toBe(201);
    const appB = await applyBRes.json();

    // Wrong token for appA's acknowledgement PDF -> 403
    const idorPdfRes = await fetch(
      `${baseUrl}/circulars/${createdCircularSlug}/acknowledgement-pdf?applicationNo=${encodeURIComponent(appA.applicationNo)}&token=${encodeURIComponent(appB.acknowledgementToken)}`,
    );
    expect(idorPdfRes.status).toBe(403);

    // Valid token for appA's acknowledgement PDF -> 200 PDF
    const validPdfRes = await fetch(
      `${baseUrl}/circulars/${createdCircularSlug}/acknowledgement-pdf?applicationNo=${encodeURIComponent(appA.applicationNo)}&token=${encodeURIComponent(appA.acknowledgementToken)}`,
    );
    expect(validPdfRes.status).toBe(200);
    expect(validPdfRes.headers.get("content-type")).toContain(
      "application/pdf",
    );

    // Wrong OTP / cross-applicant tracking -> 401/403/404
    const otpReqB = await fetch(`${baseUrl}/circulars/track/request-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        applicationNo: appB.applicationNo,
        mobile: mobileB,
      }),
    });
    expect(otpReqB.status).toBe(200);
    const otpJsonB = await otpReqB.json();
    const idorTrackRes = await fetch(`${baseUrl}/circulars/track/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        applicationNo: appA.applicationNo,
        mobile: mobileB,
        otp: otpJsonB.debugOtp || "000000",
      }),
    });
    expect([400, 401, 403, 404]).toContain(idorTrackRes.status);

    // 11. Asia/Dhaka deadline boundary: 1s past deadline -> rejected (400)
    await prisma.event.update({
      where: { id: createdEventId },
      data: { applicationWindowEnd: new Date(Date.now() - 1000) },
    });
    const pastDeadlineRes = await fetch(
      `${baseUrl}/circulars/${createdCircularSlug}/apply`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: `017${suffix}77`,
          districtId: distA.id,
          captchaToken: "test-token",
          data: { name: "সময়সীমা শেষ", districtId: distA.id },
        }),
      },
    );
    expect(pastDeadlineRes.status).toBe(400);
  }, 45000);

  it("verifies migration reversibility on a throwaway database (migrate deploy -> down.sql -> migrate deploy -> migrate diff clean)", async () => {
    const baseDbUrl = process.env.DATABASE_URL!;
    const throwawayDb = `circular_rev_${runId}`;
    const adminUrl = baseDbUrl.replace(/\/[^/?]+(\?.*)?$/, "/postgres$1");
    const targetUrl = baseDbUrl.replace(
      /\/[^/?]+(\?.*)?$/,
      `/${throwawayDb}$1`,
    );

    const adminClient = new Client({ connectionString: adminUrl });
    await adminClient.connect();
    await adminClient.query(`CREATE DATABASE "${throwawayDb}"`);
    await adminClient.end();

    try {
      const repoRoot = path.resolve(__dirname, "../../../../..");
      execSync("npx prisma7 migrate deploy", {
        cwd: repoRoot,
        env: { ...process.env, DATABASE_URL: targetUrl },
        stdio: "pipe",
      });

      const downSql = fs.readFileSync(
        path.join(
          repoRoot,
          "prisma/migrations/20261130143300_add_district_circular_tables/down.sql",
        ),
        "utf8",
      );
      const targetClient = new Client({ connectionString: targetUrl });
      await targetClient.connect();
      await targetClient.query(downSql);
      await targetClient.query(
        `DELETE FROM "_prisma_migrations" WHERE migration_name = '20261130143300_add_district_circular_tables'`,
      );
      const checkDropped = await targetClient.query(
        `SELECT to_regclass('public."TrainingCircular"') AS tbl`,
      );
      expect(checkDropped.rows[0].tbl).toBeNull();
      const checkEventIntact = await targetClient.query(
        `SELECT to_regclass('public."Event"') AS tbl`,
      );
      expect(checkEventIntact.rows[0].tbl).toBe('"Event"');
      await targetClient.end();

      // Re-apply migration and verify clean diff
      execSync("npx prisma7 migrate deploy", {
        cwd: repoRoot,
        env: { ...process.env, DATABASE_URL: targetUrl },
        stdio: "pipe",
      });
      execSync(
        `npx prisma7 migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`,
        {
          cwd: repoRoot,
          env: { ...process.env, DATABASE_URL: targetUrl },
          stdio: "pipe",
        },
      );
    } finally {
      const dropClient = new Client({ connectionString: adminUrl });
      await dropClient.connect();
      await dropClient.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [throwawayDb],
      );
      await dropClient.query(`DROP DATABASE IF EXISTS "${throwawayDb}"`);
      await dropClient.end();
    }
  }, 60000);
});
