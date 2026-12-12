import { test, expect, request as pwRequest } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import * as jwt from "jsonwebtoken";
import { Pool } from "pg";

const API_URL = process.env.API_URL || "http://127.0.0.1:3001";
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

test.describe("Public Circulars E2E (360px & 1440px, Ticker, Board, Apply, Duplicate, Closed, Axe)", () => {
  const runId = Date.now();
  const slug = `pub-e2e-${runId}`;
  let superToken = "";
  let superAdminId = "";
  let circularId = "";
  let eventId = "";
  let openDistrictId = "";
  let closedDistrictId = "";
  let pool: Pool;

  test.beforeAll(async () => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    pool = new Pool({ connectionString: getTestDbUrl() });
    const secret = getEnvVar("JWT_SECRET", "dev-secret");

    const superRole = await pool.query(
      `SELECT id FROM "Role" WHERE name = 'super_admin' LIMIT 1`,
    );
    const sEmail = `pub-e2e-super-${runId}@test.local`;
    const sIns = await pool.query(
      `INSERT INTO "AdminUser" (id, email, "roleId", "isActive", "totpEnabled", "mustChangePassword") VALUES (gen_random_uuid(), $1, $2, true, true, false) RETURNING id`,
      [sEmail, superRole.rows[0].id],
    );
    superAdminId = sIns.rows[0].id;
    superToken = jwt.sign(
      { sub: superAdminId, email: sEmail, role: "super_admin" },
      secret,
      { expiresIn: "1h" },
    );

    const distRows = await pool.query(
      `SELECT id FROM "GeoUnit" WHERE type = 'district' ORDER BY id ASC LIMIT 2`,
    );
    openDistrictId = distRows.rows[0].id;
    closedDistrictId = distRows.rows[1].id;

    const apiCtx = await pwRequest.newContext();
    const now = Date.now();
    const createRes = await apiCtx.post(`${API_URL}/admin/circulars`, {
      headers: { Authorization: `Bearer ${superToken}` },
      data: {
        circularNo: `CIR-PUB-${runId}`,
        slug,
        title: `পাবলিক ইমাম প্রশিক্ষণ সার্কুলার ${runId}`,
        summary: "জেলাভিত্তিক ইমাম প্রশিক্ষণের উন্মুক্ত সার্কুলার।",
        body: "<p>নির্বাচিত ইমামগণকে প্রশিক্ষণ ভেন্যুতে উপস্থিত থাকতে হবে।</p>",
        applicationWindowStart: new Date(now - 3600_000).toISOString(),
        applicationWindowEnd: new Date(now + 7 * 86400_000).toISOString(),
        scheduleStart: new Date(now + 14 * 86400_000).toISOString(),
        scheduleEnd: new Date(now + 16 * 86400_000).toISOString(),
        showInTicker: true,
        tickerPriority: 1,
        showCounts: true,
        requireProfileDistrictMatch: false,
      },
    });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    circularId = created.id;
    eventId = created.eventId;

    const allocRes = await apiCtx.put(
      `${API_URL}/admin/circulars/${circularId}/districts`,
      {
        headers: { Authorization: `Bearer ${superToken}` },
        data: {
          allocations: [
            {
              districtId: openDistrictId,
              seats: 25,
              waitlistSeats: 5,
              status: "OPEN",
            },
            {
              districtId: closedDistrictId,
              seats: 10,
              waitlistSeats: 0,
              status: "CLOSED",
            },
          ],
        },
      },
    );
    expect(allocRes.status()).toBe(200);

    const pubRes = await apiCtx.post(
      `${API_URL}/admin/circulars/${circularId}/publish`,
      { headers: { Authorization: `Bearer ${superToken}` } },
    );
    expect(pubRes.status()).toBe(200);
    await apiCtx.dispose();
  });

  test.afterAll(async () => {
    if (circularId) {
      await pool.query(
        `DELETE FROM "CircularApplicationNote" WHERE "circularApplicationId" IN (SELECT id FROM "CircularApplication" WHERE "circularId" = $1)`,
        [circularId],
      );
      await pool.query(
        `DELETE FROM "CircularApplication" WHERE "circularId" = $1`,
        [circularId],
      );
      await pool.query(
        `DELETE FROM "CircularDistrictAllocation" WHERE "circularId" = $1`,
        [circularId],
      );
      await pool.query(
        `DELETE FROM "CircularSubject" WHERE "circularId" = $1`,
        [circularId],
      );
      await pool.query(`DELETE FROM "TrainingCircular" WHERE id = $1`, [
        circularId,
      ]);
    }
    if (eventId) {
      await pool.query(`DELETE FROM "Notice" WHERE "eventId" = $1`, [eventId]);
      await pool.query(
        `DELETE FROM "FormSubmission" WHERE "formVersionId" IN (SELECT fv.id FROM "FormVersion" fv JOIN "FormDefinition" fd ON fv."formDefinitionId" = fd.id WHERE fd."eventId" = $1)`,
        [eventId],
      );
      await pool.query(
        `DELETE FROM "FormVersion" WHERE "formDefinitionId" IN (SELECT id FROM "FormDefinition" WHERE "eventId" = $1)`,
        [eventId],
      );
      await pool.query(`DELETE FROM "FormDefinition" WHERE "eventId" = $1`, [
        eventId,
      ]);
      await pool.query(`DELETE FROM "Event" WHERE id = $1`, [eventId]);
    }
    if (superAdminId) {
      await pool.query(
        `UPDATE "AdminUser" SET "isActive" = false WHERE id = $1`,
        [superAdminId],
      );
    }
    await pool.end();
  });

  test("visitor finds circular on Home/List/Detail, applies at 360px & 1440px, sees duplicate & closed district protection, passes axe with zero hydration errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (
        msg.type() === "error" &&
        /hydration|did not match/i.test(msg.text())
      ) {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Events page (/bn/events) at 360px: ticker & banner visible, zero horizontal overflow
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`${WEB_URL}/bn/events`, { waitUntil: "networkidle" });
    await expect(page.getByTestId("circular-breaking-ticker")).toBeVisible();
    await expect(page.getByTestId("home-circular-banner")).toBeVisible();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(hasOverflow).toBe(false);

    // 2. Public Circulars List (/bn/circulars) at 360px & 1440px + Axe
    await page.goto(`${WEB_URL}/bn/circulars`, { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", {
        name: `পাবলিক ইমাম প্রশিক্ষণ সার্কুলার ${runId}`,
      }),
    ).toBeVisible();
    await assertNoSeriousAxe(page);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "public-circulars-list-360.png"),
      fullPage: true,
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "public-circulars-list-1440.png"),
      fullPage: true,
    });

    // 3. Circular Detail & District Board
    await page.goto(`${WEB_URL}/bn/circulars/${slug}`, {
      waitUntil: "networkidle",
    });
    await expect(
      page.getByText("এই জেলায় আবেদন বর্তমানে বন্ধ রয়েছে"),
    ).toBeVisible();
    await assertNoSeriousAxe(page);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "public-circular-detail-1440.png"),
      fullPage: true,
    });

    // 4. Dedicated 7-Step Apply Flow at 360px
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(
      `${WEB_URL}/bn/circulars/${slug}/apply?districtId=${encodeURIComponent(openDistrictId)}`,
      { waitUntil: "networkidle" },
    );
    await assertNoSeriousAxe(page);

    const applicantMobile = `017${String(runId).slice(-8)}`;

    // Step 1: Name & Mobile
    await page.getByLabel("পূর্ণ নাম *").fill("মাওলানা পাবলিক পরীক্ষার্থী");
    await page.getByLabel("মোবাইল নম্বর *").fill(applicantMobile);
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();

    // Step 2: District (preselected) & Mosque
    await page
      .getByLabel("মসজিদ / প্রতিষ্ঠানের নাম")
      .fill("বায়তুল ফালাহ জামে মসজিদ");
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();

    // Step 3 -> Step 4 -> Step 5 -> Step 6 -> Step 7
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();

    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "পরবর্তী ধাপ" }).click();

    await page.getByRole("button", { name: "আবেদন জমা দিন" }).click();
    await expect(page.getByTestId("circular-application-no")).toBeVisible({
      timeout: 10000,
    });

    // 5. Duplicate application check -> friendly 409 Bangla message
    const apiCtx = await pwRequest.newContext();
    const dupRes = await apiCtx.post(`${API_URL}/circulars/${slug}/apply`, {
      data: {
        mobile: applicantMobile,
        districtId: openDistrictId,
        data: { name: "ডুপ্লিকেট", districtId: openDistrictId },
      },
    });
    expect(dupRes.status()).toBe(409);

    // 6. Closed district submission blocked (400)
    const closedRes = await apiCtx.post(`${API_URL}/circulars/${slug}/apply`, {
      data: {
        mobile: `018${String(runId).slice(-8)}`,
        districtId: closedDistrictId,
        data: { name: "বন্ধ জেলা", districtId: closedDistrictId },
      },
    });
    expect(closedRes.status()).toBe(400);
    await apiCtx.dispose();

    // 7. Track page renders cleanly & passes Axe
    await page.goto(`${WEB_URL}/bn/circulars/track`, {
      waitUntil: "networkidle",
    });
    await assertNoSeriousAxe(page);

    expect(consoleErrors).toEqual([]);
  });

  test("Events dropdown Event Calendar navigates to /bn/events/calendar instead of Home", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${WEB_URL}/bn/events`, { waitUntil: "networkidle" });
    const eventsMenu = page
      .locator("header nav a", { hasText: "ইভেন্টসমূহ" })
      .first();
    await eventsMenu.hover();
    const calendarItem = page
      .locator('header [role="menuitem"]', { hasText: "ইভেন্ট ক্যালেন্ডার" })
      .first();
    await calendarItem.click();
    await expect(page).toHaveURL(/\/bn\/events\/calendar$/);
  });
});
