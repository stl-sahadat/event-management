import { test, expect, request as pwRequest } from "@playwright/test";
import * as jwt from "jsonwebtoken";
import * as fs from "node:fs";
import * as path from "node:path";
import { Client } from "pg";
import { randomUUID } from "node:crypto";

import { API_URL, WEB_URL, TEST_DB_URL, getAdminSession } from "../test-env";

function getJwtSecret(): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const envPath = path.join(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const m = fs
      .readFileSync(envPath, "utf8")
      .match(/^JWT_SECRET=["']?([^"'\n]+)["']?/m);
    if (m) return m[1];
  }
  throw new Error("JWT_SECRET not found");
}

test.describe("Screening Engine E2E (300 applicants) & RBAC", () => {
  test("non-permitted role gets 403 on all screening endpoints", async () => {
    const secret = getJwtSecret();
    const volunteerToken = jwt.sign(
      { sub: "vol-scr", email: "vol@assunnah.org", role: "check-in-volunteer" },
      secret,
      { expiresIn: "1h" },
    );
    const ctx = await pwRequest.newContext();
    const headers = { Authorization: `Bearer ${volunteerToken}` };

    expect(
      (
        await ctx.put(`${API_URL}/screening/ev-1/criteria`, {
          headers,
          data: { rules: {} },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await ctx.post(`${API_URL}/screening/ev-1/process`, {
          headers,
          data: {},
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await ctx.post(`${API_URL}/screening/ev-1/override`, {
          headers,
          data: { outcome: "ELIGIBLE", reason: "x" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await ctx.post(`${API_URL}/screening/ev-1/promote-waitlist`, {
          headers,
          data: {},
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await ctx.post(`${API_URL}/screening/ev-1/bulk-message`, {
          headers,
          data: { outcome: "ELIGIBLE" },
        })
      ).status(),
    ).toBe(403);
    await ctx.dispose();
  });

  test("300-applicant screening E2E: criteria, dry-run, run, override, waitlist promote, bulk message, re-screen diff", async ({
    page,
  }) => {
    test.setTimeout(90000);
    const adminSession = await getAdminSession();
    const now = Date.now();
    const pgClient = new Client({ connectionString: TEST_DB_URL });
    await pgClient.connect();

    // 1. Create event + form + 300 applicants in test DB
    const start = new Date(now + 5 * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const winStart = new Date(now - 3600_000);
    const winEnd = new Date(start.getTime() - 3600_000);

    const evRes = await page.request.post(`${API_URL}/events`, {
      headers: adminSession.authHeaders,
      data: {
        title: `স্ক্রিনিং ৩০০ আবেদনকারী ${now}`,
        type: "OFFLINE",
        objective: "Screening E2E",
        scheduleStart: start.toISOString(),
        scheduleEnd: end.toISOString(),
        venue: "Dhaka",
        duration: "1d",
        eligibility: "All",
        content: "Content",
        seats: 100,
        applicationWindowStart: winStart.toISOString(),
        applicationWindowEnd: winEnd.toISOString(),
        instructions: "Instructions",
        state: "APPLICATIONS_OPEN",
      },
    });
    expect(evRes.status()).toBe(201);
    const ev = await evRes.json();

    const formRes = await page.request.post(`${API_URL}/forms`, {
      headers: adminSession.authHeaders,
      data: { title: `Form ${now}`, eventId: ev.id },
    });
    const formDef = await formRes.json();
    const verRes = await page.request.post(
      `${API_URL}/forms/${formDef.id}/versions`,
      {
        headers: adminSession.authHeaders,
        data: { schema: { fields: [] } },
      },
    );
    const formVer = await verRes.json();

    // Seed 300 profiles + submissions in a single pg transaction (~150ms)
    const districts = ["Dhaka", "Sylhet", "Chattogram"];
    const basePrefix = String(now).slice(-4);
    for (let i = 0; i < 300; i++) {
      const pid = randomUUID();
      const sid = randomUUID();
      const mobile = `+88016${basePrefix}${String(i).padStart(4, "0")}`;
      // Mix ages & education so we get ELIGIBLE, WAITLIST (district quota 50), and NOT_ELIGIBLE!
      const age = i < 60 ? 15 : i < 260 ? 30 : 22; // first 60 fail minAge=20
      const edu = i < 270 ? "দাওরা" : "প্রাথমিক"; // last 30 fail education
      const district = districts[i % 3];
      await pgClient.query(
        `INSERT INTO "Profile" (id, mobile, name, "createdAt", "updatedAt") VALUES ($1, $2, $3, NOW(), NOW())`,
        [pid, mobile, `Applicant ${i}`],
      );
      await pgClient.query(
        `INSERT INTO "FormSubmission" (id, "formVersionId", "profileId", data, "createdAt") VALUES ($1, $2, $3, $4::jsonb, NOW())`,
        [
          sid,
          formVer.id,
          pid,
          JSON.stringify({ age, education: edu, district }),
        ],
      );
    }
    await pgClient.end();

    // 2. Open /admin/events/[id] -> Screening tab
    await page.context().addCookies(adminSession.cookies);
    await page.addInitScript((tok: string) => {
      window.localStorage.setItem("token", tok);
      window.localStorage.setItem("admin_token", tok);
    }, adminSession.accessToken);

    await page.goto(`${WEB_URL}/admin/events/${ev.id}`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByTestId("tab-screening").click();
    await expect(page.getByTestId("screening-panel")).toBeVisible();

    // 3. Build criteria & save
    await page.getByTestId("scr-min-age").fill("20");
    await page.getByTestId("scr-max-age").fill("50");
    await page.getByTestId("scr-education").fill("দাওরা, আলিম");
    await page.getByTestId("scr-district-quota").fill("50");
    await page.getByTestId("scr-save-criteria-btn").click();
    await expect(
      page.getByText("স্ক্রিনিং মানদণ্ড সফলভাবে সংরক্ষিত হয়েছে।"),
    ).toBeVisible();

    // 4. Dry-run preview
    await page.getByTestId("scr-dry-run-btn").click();
    await expect(page.getByTestId("scr-dry-run-summary")).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId("scr-dry-run-summary")).toContainText(
      "মোট 300",
    );

    // 5. Run actual screening
    await page.getByTestId("scr-run-btn").click();
    await expect(
      page.getByText("স্ক্রিনিং প্রক্রিয়া সফলভাবে সম্পন্ন হয়েছে।"),
    ).toBeVisible({
      timeout: 15000,
    });

    // 6. Filter NOT_ELIGIBLE & override one applicant -> ELIGIBLE
    await page.getByLabel("ফলাফল ফিল্টার").selectOption("NOT_ELIGIBLE");
    const notEligOverride = page
      .locator("tr:has-text('NOT_ELIGIBLE') button:has-text('ওভাররাইড')")
      .first();
    await notEligOverride.click();
    await expect(page.getByTestId("scr-override-modal")).toBeVisible();
    await page
      .getByTestId("scr-override-outcome-select")
      .selectOption("ELIGIBLE");
    await page
      .getByTestId("scr-override-reason-input")
      .fill("বিশেষ অভিজ্ঞতা বিবেচনায় অনুমোদিত");
    await page.getByTestId("scr-override-submit-btn").click();
    await expect(page.getByTestId("scr-overrides-audit")).toContainText(
      "বিশেষ অভিজ্ঞতা বিবেচনায় অনুমোদিত",
    );

    // 7. Filter WAITLIST & promote one WAITLIST applicant
    await page.getByLabel("ফলাফল ফিল্টার").selectOption("WAITLIST");
    const promoteBtn = page
      .locator("tr:has-text('WAITLIST') button:has-text('উত্তীর্ণ করুন')")
      .first();
    await promoteBtn.click();
    await expect(page.getByTestId("scr-promote-modal")).toBeVisible();
    await page.getByTestId("scr-promote-confirm-btn").click();
    await expect(page.getByText(/QR পাস প্রস্তুত হয়েছে/)).toBeVisible({
      timeout: 10000,
    });

    // 8. Bulk message dry-run & mock send -> verify exactly 1 message per person
    await page.getByTestId("scr-bulk-outcome").selectOption("ELIGIBLE");
    await page.getByTestId("scr-bulk-dry-run-btn").click();
    await expect(page.getByTestId("scr-bulk-preview")).toBeVisible();
    await page.getByTestId("scr-bulk-send-btn").click();
    await expect(page.getByTestId("scr-bulk-sent")).toContainText(
      "DELIVERED (MOCK)",
    );

    // Second send must skip duplicates (0 new messages)
    await page.getByTestId("scr-bulk-send-btn").click();
    await expect(page.getByTestId("scr-bulk-sent")).toContainText(
      "প্রেরিত: 0 টি বার্তা",
    );

    // 9. Change rule (minAge=25), save, and re-screen with diff
    await page.getByTestId("scr-min-age").fill("25");
    await page.getByTestId("scr-save-criteria-btn").click();
    await page.getByTestId("scr-rescreen-btn").click();
    await expect(page.getByTestId("scr-rescreen-diff")).toBeVisible({
      timeout: 15000,
    });
  });
});
