import { test, expect, request as pwRequest } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { API_URL, TEST_DB_URL } from "../test-env";

const FORBIDDEN_KEY_PATTERNS = [
  /^stars?$/i,
  /^ratings?$/i,
  /^star_?ratings?$/i,
  /^rating_?snapshots?$/i,
  /^red_?flags?$/i,
  /^internal_?notes?$/i,
  /^call_?logs?$/i,
  /^gps(_?locations?|_?coords?|_?coordinates?)?$/i,
  /^latitude$/i,
  /^longitude$/i,
];

function findForbiddenKeysDeep(root: unknown): string[] {
  const hits: string[] = [];
  const seen = new WeakSet<object>();
  const stack: Array<{ node: unknown; p: string }> = [{ node: root, p: "" }];

  while (stack.length > 0) {
    const { node, p } = stack.pop()!;
    if (!node || typeof node !== "object") continue;
    if (seen.has(node)) continue;
    seen.add(node);

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        stack.push({ node: node[i], p: `${p}[${i}]` });
      }
      continue;
    }

    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      const nextPath = p ? `${p}.${key}` : key;
      if (FORBIDDEN_KEY_PATTERNS.some((rx) => rx.test(key))) {
        hits.push(nextPath);
      }
      if (val && typeof val === "object") {
        stack.push({ node: val, p: nextPath });
      }
    }
  }
  return hits;
}

test.describe("STEP 1: Live Trainee & Resource Sanitizer Privacy Barrier", () => {
  let prisma: PrismaClient;
  const ts = Date.now();
  const profileId = `step1-prof-${ts}`;
  const mobile = `+88016${String(ts).slice(-8)}`;
  const resourceId = `step1-res-${ts}`;
  const sessionToken = crypto.randomBytes(24).toString("hex");
  const uploadRelPath = `/uploads/step1-sample-${ts}.txt`;
  const uploadAbsPath = path.join(
    process.cwd(),
    "uploads",
    `step1-sample-${ts}.txt`,
  );
  let csrfToken = "step1-csrf-token";

  test.beforeAll(async () => {
    const adapter = new PrismaPg({ connectionString: TEST_DB_URL });
    prisma = new PrismaClient({ adapter });

    fs.mkdirSync(path.dirname(uploadAbsPath), { recursive: true });
    fs.writeFileSync(uploadAbsPath, "Sample study material text for Step 1.");

    const callerAdmin = await prisma.adminUser.findFirst({
      select: { id: true },
    });

    await prisma.profile.create({
      data: {
        id: profileId,
        name: "Step 1 Privacy Trainee",
        mobile,
        category: "USER",
        status: "ACTIVE",
        is_verified_imam: true,
        portal_enabled: true,
        imam_role: "Imam",
        stars: 5,
        red_flag: true,
        total_points: 500,
        metadata: {
          isTrainee: true,
          stars: 5,
          rating: 4.95,
          red_flag: true,
          internalNotes: "Sensitive internal note",
          callLog: [{ outcome: "ESCALATE", note: "Secret call note" }],
        },
      },
    });

    await prisma.ratingSnapshot.create({
      data: {
        profileId,
        stars: 5,
        pointsRolling12M: 500,
        activityBreadth: 3,
        monthlyConsistency: 4,
        percentile: 98.5,
        period: "2026-11",
        metadata: { rating: 4.95, stars: 5 },
      },
    });

    if (callerAdmin) {
      await prisma.callLog.create({
        data: {
          profileId,
          callerAdminId: callerAdmin.id,
          outcome: "ESCALATE",
          notes: "Confidential follow-up log",
          clearedRedFlag: false,
        },
      });
    }

    await prisma.resource.create({
      data: {
        id: resourceId,
        title: `Step 1 Resource ${ts}`,
        type: "ARTICLE",
        topic: "Fiqh",
        fileUrl: uploadRelPath,
        fileSize: 38,
        mimeType: "text/plain",
        isPublished: true,
        publishDate: new Date(),
        virusScanStatus: "CLEAN",
        audienceCriteria: {},
      },
    });

    const tokenHash = crypto
      .createHash("sha256")
      .update(sessionToken)
      .digest("hex");
    await prisma.deviceSession.create({
      data: {
        profileId,
        tokenHash,
        deviceId: `step1-dev-${ts}`,
        deviceName: "Step1 Test Browser",
        ipAddress: "127.0.0.1",
        isRevoked: false,
        expiresAt: new Date(Date.now() + 7 * 86400_000),
      },
    });
  });

  test.afterAll(async () => {
    await prisma.resourceAccess
      .deleteMany({ where: { resourceId } })
      .catch(() => {});
    await prisma.resource
      .deleteMany({ where: { id: resourceId } })
      .catch(() => {});
    await prisma.callLog.deleteMany({ where: { profileId } }).catch(() => {});
    await prisma.ratingSnapshot
      .deleteMany({ where: { profileId } })
      .catch(() => {});
    await prisma.deviceSession
      .deleteMany({ where: { profileId } })
      .catch(() => {});
    await prisma.profile
      .deleteMany({ where: { id: profileId } })
      .catch(() => {});
    await prisma.$disconnect();
    if (fs.existsSync(uploadAbsPath)) fs.unlinkSync(uploadAbsPath);
  });

  test("EVERY /trainee/* and trainee-accessible /resources/* route returns 200 with zero stars, rating, or red_flag keys", async () => {
    const ctx = await pwRequest.newContext();
    const baseHeaders: Record<string, string> = {
      Authorization: `Bearer ${sessionToken}`,
      "x-trainee-session-token": sessionToken,
      Cookie: `trainee_session=${sessionToken}; trainee_csrf_token=${csrfToken}`,
      "x-csrf-token": csrfToken,
    };

    // Obtain step-up token for /trainee/export-data
    const stepSend = await ctx.post(`${API_URL}/trainee/step-up/send`, {
      headers: baseHeaders,
    });
    expect(stepSend.status()).toBe(201);
    const stepSendJson = await stepSend.json();
    expect(stepSendJson.debugCode).toBeTruthy();

    const stepVerify = await ctx.post(`${API_URL}/trainee/step-up/verify`, {
      headers: baseHeaders,
      data: { code: stepSendJson.debugCode },
    });
    expect(stepVerify.status()).toBe(201);
    const stepVerifyJson = await stepVerify.json();
    expect(findForbiddenKeysDeep(stepVerifyJson)).toEqual([]);
    const stepUpToken = stepVerifyJson.stepUpToken as string;
    expect(stepUpToken).toBeTruthy();

    const headers = {
      ...baseHeaders,
      "x-step-up-token": stepUpToken,
    };

    const getRoutes = [
      "/trainee/dashboard",
      "/trainee/trainings",
      "/trainee/classes",
      "/trainee/field-work",
      "/trainee/notifications",
      "/trainee/certificates",
      "/trainee/resources",
      "/trainee/profile",
      "/trainee/devices",
      "/trainee/export-data",
      "/resources",
      "/resources/khutba/slots",
      "/resources/trainee/library",
      `/resources/${resourceId}`,
      `/resources/${resourceId}/preview`,
    ];

    for (const route of getRoutes) {
      const res = await ctx.get(`${API_URL}${route}`, { headers });
      expect(
        res.status(),
        `Expected 200 on GET ${route}, got ${res.status()}`,
      ).toBe(200);
      const ct = res.headers()["content-type"] || "";
      if (ct.includes("application/json")) {
        const json = await res.json();
        const hits = findForbiddenKeysDeep(json);
        expect(
          hits,
          `Forbidden keys on GET ${route}: ${hits.join(", ")}`,
        ).toEqual([]);
      }
    }

    // Signed URL -> /resources/:id/access -> 200 & zero leaks
    const signedRes = await ctx.post(
      `${API_URL}/resources/${resourceId}/signed-url`,
      {
        headers,
        data: { action: "view" },
      },
    );
    expect(signedRes.status()).toBe(201);
    const signedJson = await signedRes.json();
    expect(findForbiddenKeysDeep(signedJson)).toEqual([]);
    const rawSignedUrl = (signedJson.signedUrl || signedJson.url) as string;
    expect(rawSignedUrl).toBeTruthy();

    const parsedSigned = new URL(
      rawSignedUrl.startsWith("http")
        ? rawSignedUrl
        : `${API_URL}${rawSignedUrl}`,
    );
    const apiPath =
      parsedSigned.pathname.replace(/^\/api/, "") + parsedSigned.search;
    const accessRes = await ctx.get(`${API_URL}${apiPath}`, { headers });
    expect(accessRes.status()).toBe(200);

    // /resources/:id/download -> 200 & zero leaks
    const dlRes = await ctx.get(`${API_URL}/resources/${resourceId}/download`, {
      headers,
    });
    expect(dlRes.status()).toBe(200);
    const dlCt = dlRes.headers()["content-type"] || "";
    if (dlCt.includes("application/json")) {
      expect(findForbiddenKeysDeep(await dlRes.json())).toEqual([]);
    }

    await ctx.dispose();
  });
});
