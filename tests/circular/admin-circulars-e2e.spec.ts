import { test, expect, request as pwRequest } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import * as jwt from "jsonwebtoken";
import { Pool } from "pg";

const API_URL = process.env.API_URL || "http://127.0.0.1:3126";
const WEB_URL = process.env.WEB_URL || "http://127.0.0.1:3125";
const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  "docs/features/district-circular/screenshots",
);

function getEnvVar(name: string, fallback = ""): string {
  const envPath = path.resolve(process.cwd(), ".env");
  const env = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const m = env.match(new RegExp(`^${name}=(.+)$`, "m"));
  return m
    ? m[1].trim().replace(/^["']|["']$/g, "")
    : process.env[name] || fallback;
}

function getTestDbUrl(): string {
  const raw = getEnvVar("DATABASE_URL");
  return raw.replace(/\/event_management(\?|$)/, "/event_management_test$1");
}

async function assertNoSeriousAxe(page: import("@playwright/test").Page) {
  const axePath = require.resolve("axe-core/axe.min.js");
  await page.addScriptTag({ path: axePath });
  const results = await page.evaluate(async () => {
    const target = document.querySelector("main") || document;
    // @ts-expect-error axe injected globally
    return await window.axe.run(target, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
    });
  });
  const serious = (results.violations || []).filter(
    (v: { impact?: string }) =>
      v.impact === "serious" || v.impact === "critical",
  );
  expect(
    serious,
    `Axe serious/critical violations: ${JSON.stringify(serious.map((v: { id: string; nodes: unknown[] }) => ({ id: v.id, count: v.nodes?.length })))}`,
  ).toEqual([]);
}

test.describe("Admin Circulars E2E (RBAC, Wizard, Board, Screening, Messaging, Export, Axe, Screenshots)", () => {
  const runId = Date.now();
  let superToken = "";
  let staffToken = "";
  let superAdminId = "";
  let staffAdminId = "";
  let createdCircularId = "";
  let createdEventId = "";
  let pool: Pool;

  test.beforeAll(async () => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    pool = new Pool({ connectionString: getTestDbUrl() });
    const secret = getEnvVar("JWT_SECRET", "dev-secret");

    const superRole = await pool.query(
      `SELECT id FROM "Role" WHERE name = 'super_admin' LIMIT 1`,
    );
    const staffRole = await pool.query(
      `SELECT id FROM "Role" WHERE name = 'staff' LIMIT 1`,
    );
    const superRoleId = superRole.rows[0].id;
    const staffRoleId = staffRole.rows[0].id;

    const sEmail = `e2e-circ-super-${runId}@test.local`;
    const stEmail = `e2e-circ-staff-${runId}@test.local`;

    const sIns = await pool.query(
      `INSERT INTO "AdminUser" (id, email, "roleId", "isActive", "totpEnabled", "mustChangePassword") VALUES (gen_random_uuid(), $1, $2, true, true, false) RETURNING id`,
      [sEmail, superRoleId],
    );
    superAdminId = sIns.rows[0].id;
    superToken = jwt.sign(
      { sub: superAdminId, email: sEmail, role: "super_admin" },
      secret,
      { expiresIn: "1h" },
    );

    const stIns = await pool.query(
      `INSERT INTO "AdminUser" (id, email, "roleId", "isActive", "totpEnabled", "mustChangePassword") VALUES (gen_random_uuid(), $1, $2, true, true, false) RETURNING id`,
      [stEmail, staffRoleId],
    );
    staffAdminId = stIns.rows[0].id;
    staffToken = jwt.sign(
      { sub: staffAdminId, email: stEmail, role: "staff" },
      secret,
      { expiresIn: "1h" },
    );
  });

  test.afterAll(async () => {
    if (createdCircularId) {
      await pool.query(
        `DELETE FROM "CircularApplicationNote" WHERE "circularApplicationId" IN (SELECT id FROM "CircularApplication" WHERE "circularId" = $1)`,
        [createdCircularId],
      );
      await pool.query(
        `DELETE FROM "CircularApplication" WHERE "circularId" = $1`,
        [createdCircularId],
      );
      await pool.query(
        `DELETE FROM "CircularDistrictAllocation" WHERE "circularId" = $1`,
        [createdCircularId],
      );
      await pool.query(
        `DELETE FROM "CircularSubject" WHERE "circularId" = $1`,
        [createdCircularId],
      );
      await pool.query(`DELETE FROM "TrainingCircular" WHERE id = $1`, [
        createdCircularId,
      ]);
    }
    if (createdEventId) {
      await pool.query(`DELETE FROM "EventInvitation" WHERE "eventId" = $1`, [
        createdEventId,
      ]);
      await pool.query(
        `DELETE FROM "ScreeningResult" WHERE "formSubmissionId" IN (SELECT fs.id FROM "FormSubmission" fs JOIN "FormVersion" fv ON fs."formVersionId" = fv.id JOIN "FormDefinition" fd ON fv."formDefinitionId" = fd.id WHERE fd."eventId" = $1)`,
        [createdEventId],
      );
      await pool.query(`DELETE FROM "ScreeningCriteria" WHERE "eventId" = $1`, [
        createdEventId,
      ]);
      await pool.query(`DELETE FROM "Notice" WHERE "eventId" = $1`, [
        createdEventId,
      ]);
      await pool.query(
        `DELETE FROM "FormSubmission" WHERE "formVersionId" IN (SELECT fv.id FROM "FormVersion" fv JOIN "FormDefinition" fd ON fv."formDefinitionId" = fd.id WHERE fd."eventId" = $1)`,
        [createdEventId],
      );
      await pool.query(
        `DELETE FROM "FormVersion" WHERE "formDefinitionId" IN (SELECT id FROM "FormDefinition" WHERE "eventId" = $1)`,
        [createdEventId],
      );
      await pool.query(`DELETE FROM "FormDefinition" WHERE "eventId" = $1`, [
        createdEventId,
      ]);
      await pool.query(`DELETE FROM "Event" WHERE id = $1`, [createdEventId]);
    }
    if (superAdminId || staffAdminId) {
      const ids = [superAdminId, staffAdminId].filter(Boolean);
      await pool
        .query(`DELETE FROM "AuditLog" WHERE "adminId" = ANY($1::text[])`, [
          ids,
        ])
        .catch(() => {});
      await pool
        .query(`DELETE FROM "AdminUser" WHERE id = ANY($1::text[])`, [ids])
        .catch(() => {});
    }
    await pool.end();
  });

  test("forbidden staff role is blocked from circular UI and API", async ({
    page,
  }) => {
    await page.addInitScript((tok) => {
      window.localStorage.setItem("admin_token", tok);
    }, staffToken);

    await page.goto(`${WEB_URL}/admin/circulars`, {
      waitUntil: "networkidle",
    });
    await expect(page.getByText("অনুমতি নেই")).toBeVisible();

    const apiCtx = await pwRequest.newContext();
    const res = await apiCtx.post(`${API_URL}/admin/circulars`, {
      headers: { Authorization: `Bearer ${staffToken}` },
      data: { title: "Blocked" },
    });
    expect(res.status()).toBe(403);
    await apiCtx.dispose();
  });

  test("super_admin creates, allocates, publishes, sees district board update, screens, messages in mock mode, exports, passes axe & captures 768/1440 screenshots", async ({
    page,
  }) => {
    await page.addInitScript((tok) => {
      window.localStorage.setItem("admin_token", tok);
    }, superToken);

    // 1. Open List Page at 1440px & 768px + Axe check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${WEB_URL}/admin/circulars`, {
      waitUntil: "networkidle",
    });
    await expect(
      page.getByRole("heading", { name: /জেলাভিত্তিক ইমাম প্রশিক্ষণ সার্কুলার/i }),
    ).toBeVisible();
    await assertNoSeriousAxe(page);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "admin-circulars-list-1440.png"),
      fullPage: true,
    });

    await page.setViewportSize({ width: 768, height: 900 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "admin-circulars-list-768.png"),
      fullPage: true,
    });

    // 2. Navigate to 5-Step Wizard (/admin/circulars/new)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${WEB_URL}/admin/circulars/new`, {
      waitUntil: "networkidle",
    });
    await assertNoSeriousAxe(page);

    const uniqueTitle = `E2E ইমাম প্রশিক্ষণ সার্কুলার ${runId}`;
    const uniqueSlug = `e2e-circular-${runId}`;

    // Step 1: Basic Info
    await page
      .getByPlaceholder("যেমন: জাতীয় ইমাম প্রশিক্ষণ সার্কুলার ২০২৬")
      .fill(uniqueTitle);
    await page
      .getByPlaceholder("যেমন: আস-সুন্নাহ/ইমাম/২০২৬/০১")
      .fill(`CIR-E2E-${runId}`);
    await page.getByPlaceholder("imam-training-2026").fill(uniqueSlug);
    await page
      .getByPlaceholder("সার্কুলারের মূল সারসংক্ষেপ লিখুন...")
      .fill("জেলাভিত্তিক E2E সারসংক্ষেপ");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "admin-circulars-wizard-1440.png"),
      fullPage: true,
    });

    // Step 2 -> Step 3 (District allocation)
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();

    // Pick first district (e.g. Dhaka / Barguna)
    const distSelect = page.getByLabel("জেলা নির্বাচন করুন");
    const firstOptVal = await distSelect
      .locator("option")
      .nth(1)
      .getAttribute("value");
    expect(firstOptVal).toBeTruthy();
    await distSelect.selectOption(firstOptVal!);
    await page.getByRole("button", { name: "যোগ করুন", exact: true }).click();

    // Go to Step 5 (Review & Publish)
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();

    await page.getByRole("button", { name: "প্রকাশ করুন" }).click();
    await page.getByRole("button", { name: "হ্যাঁ, প্রকাশ করুন" }).click();

    // Wait for redirect to /admin/circulars/[id]
    await page.waitForURL(/\/admin\/circulars\/[0-9a-f-]+$/i, {
      timeout: 15000,
    });
    createdCircularId = page.url().split("/").pop() || "";

    const apiCtx = await pwRequest.newContext();
    const cInfo = await apiCtx.get(
      `${API_URL}/admin/circulars/${createdCircularId}`,
      { headers: { Authorization: `Bearer ${superToken}` } },
    );
    const cJson = await cInfo.json();
    createdEventId = cJson.eventId;

    // 3. Submit a public application to verify District Board updates
    const applyRes = await apiCtx.post(
      `${API_URL}/circulars/${uniqueSlug}/apply`,
      {
        data: {
          mobile: `017${String(runId).slice(-8)}`,
          districtId: firstOptVal,
          data: { name: "মাওলানা E2E প্রার্থী", districtId: firstOptVal },
        },
      },
    );
    expect(applyRes.status()).toBe(201);
    await apiCtx.dispose();

    // Reload dashboard and verify District Board shows 1 application
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("আবেদন: ১")).toBeVisible();
    await assertNoSeriousAxe(page);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "admin-circulars-dashboard-1440.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 768, height: 900 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "admin-circulars-dashboard-768.png"),
      fullPage: true,
    });

    // 4. Run Screening via UI
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "স্ক্রিনিং ও সিলেকশন চালান" }).click();
    await page.getByRole("button", { name: "নিশ্চিত করুন" }).click();
    await expect(
      page.getByText("জেলাভিত্তিক স্ক্রিনিং এবং QR পাস তৈরি সম্পন্ন হয়েছে।"),
    ).toBeVisible();

    // 5. Messaging Tab -> Dry-run & Send in Mock Mode
    await page.getByRole("tab", { name: "সিলেকশন মেসেজিং" }).click();
    await page.getByRole("button", { name: "ড্রাই-রান প্রিভিউ" }).click();
    await expect(page.getByText(/মোট প্রাপক:/)).toBeVisible();
    await page.getByRole("button", { name: "পাঠান (Mock Mode)" }).click();
    await page.getByRole("button", { name: "নিশ্চিত করুন" }).click();
    await expect(
      page.getByText("সিলেকশন এসএমএস প্রেরণ সম্পন্ন হয়েছে।"),
    ).toBeVisible();

    // 6. Reports & Exports Tab -> Download CSV & District Summary PDF
    await page.getByRole("tab", { name: "রিপোর্ট ও এক্সপোর্ট" }).click();
    const [dlCsv] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "CSV" }).first().click(),
    ]);
    expect(dlCsv.suggestedFilename()).toContain(".csv");

    const [dlPdf] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "এক-ক্লিক জেলা সারসংক্ষেপ PDF" }).click(),
    ]);
    expect(dlPdf.suggestedFilename()).toContain("district-summary.pdf");
  });
});
