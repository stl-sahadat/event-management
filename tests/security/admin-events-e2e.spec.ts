import { test, expect, request as pwRequest } from "@playwright/test";
import * as jwt from "jsonwebtoken";
import * as fs from "node:fs";
import * as path from "node:path";

import { API_URL, WEB_URL, getAdminSession } from "../test-env";

function getJwtSecret(): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const envPath = path.join(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const m = fs
      .readFileSync(envPath, "utf8")
      .match(/^JWT_SECRET=["']?([^"'\n]+)["']?/m);
    if (m) return m[1];
  }
  throw new Error("JWT_SECRET not found in env or .env");
}

function toDhakaLocalInput(date: Date): string {
  const dhakaMs = date.getTime() + 6 * 60 * 60 * 1000;
  return new Date(dhakaMs).toISOString().slice(0, 16);
}

test.describe("Admin Event Management E2E & RBAC", () => {
  test("non-permitted role gets 403 on event mutations", async () => {
    const secret = getJwtSecret();

    const volunteerToken = jwt.sign(
      { sub: "vol-1", email: "vol@test.local", role: "check-in-volunteer" },
      secret,
      { expiresIn: "1h" },
    );

    const ctx = await pwRequest.newContext();
    const createRes = await ctx.post(`${API_URL}/events`, {
      headers: { Authorization: `Bearer ${volunteerToken}` },
      data: { title: "Unauthorized" },
    });
    expect(createRes.status()).toBe(403);

    const patchRes = await ctx.patch(`${API_URL}/events/nonexistent`, {
      headers: { Authorization: `Bearer ${volunteerToken}` },
      data: { title: "Unauthorized" },
    });
    expect(patchRes.status()).toBe(403);

    const pubRes = await ctx.post(`${API_URL}/events/nonexistent/publish`, {
      headers: { Authorization: `Bearer ${volunteerToken}` },
    });
    expect(pubRes.status()).toBe(403);
    await ctx.dispose();
  });

  test("admin creates and publishes event in UI, validation rejects empty form, and event appears on public pages & Notice", async ({
    page,
  }) => {
    test.setTimeout(60000);

    // 1. Authenticate real admin session cookies + localStorage on browser context
    const adminSession = await getAdminSession();
    const webHost = new URL(WEB_URL).hostname;
    await page.context().addCookies([
      ...adminSession.cookies,
      {
        name: "csrf_token",
        value: adminSession.csrfToken,
        domain: webHost,
        path: "/",
      },
    ]);

    await page.addInitScript((tok: string) => {
      window.localStorage.setItem("token", tok);
      window.localStorage.setItem("admin_token", tok);
    }, adminSession.accessToken);

    // 2. Navigate to /admin/events and open Create modal
    await page.goto(`${WEB_URL}/admin/events`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByTestId("create-event-btn").click();
    await expect(page.getByTestId("event-form-modal")).toBeVisible();

    // 3. Submit empty form -> Bangla validation error must appear
    await page.getByTestId("save-draft-event-btn").click();
    await expect(page.getByText("ইভেন্টের শিরোনাম আবশ্যক")).toBeVisible();

    // 4. Fill valid event details (soonest future event so Home countdown picks it)
    const uniqueTitle = `অ্যাডমিন E2E কর্মশালা ${Date.now()}`;
    const start = new Date(Date.now() + 90 * 60 * 1000);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const winStart = new Date(Date.now() - 30 * 60 * 1000);
    const winEnd = new Date(start.getTime() - 15 * 60 * 1000);

    await page.getByTestId("event-input-title").fill(uniqueTitle);
    await page
      .getByTestId("event-input-objective")
      .fill("দাওয়াহ ও সমাজকল্যাণ প্রশিক্ষণ");
    await page.getByTestId("event-input-start").fill(toDhakaLocalInput(start));
    await page.getByTestId("event-input-end").fill(toDhakaLocalInput(end));
    await page
      .getByTestId("event-input-win-start")
      .fill(toDhakaLocalInput(winStart));
    await page
      .getByTestId("event-input-win-end")
      .fill(toDhakaLocalInput(winEnd));
    await page.getByTestId("event-input-venue").fill("আস-সুন্নাহ মিলনায়তন, ঢাকা");
    await page.getByTestId("event-input-duration").fill("২ ঘণ্টা");
    await page.getByTestId("event-input-seats").fill("120");
    await page.getByTestId("event-input-eligibility").fill("সকল নিবন্ধিত ইমাম");
    await page
      .getByTestId("event-input-content")
      .fill("বিস্তারিত প্রশিক্ষণ সূচি ও কর্মশালা");
    await page
      .getByTestId("event-input-instructions")
      .fill("সময়মতো উপস্থিত থাকুন");

    // 5. Toggle preview and verify preview renders title
    await page.getByTestId("toggle-event-preview").click();
    await expect(page.getByTestId("event-preview-panel")).toContainText(
      uniqueTitle,
    );
    await page.getByTestId("toggle-event-preview").click();

    // 6. Publish with confirmation
    await page.getByTestId("publish-event-btn").click();
    await page.getByTestId("confirm-publish-event-btn").click();
    await expect(page.getByTestId("event-form-modal")).toBeHidden({
      timeout: 10000,
    });

    // Confirm event appears in admin table
    await expect(page.locator("table")).toContainText(uniqueTitle);

    // 7. Find created event ID via API and verify PATCH + public pages
    const eventsRes = await page.request.get(`${API_URL}/events`);
    expect(eventsRes.status()).toBe(200);
    const eventsList = await eventsRes.json();
    const created = (Array.isArray(eventsList) ? eventsList : []).find(
      (e: any) => e.title === uniqueTitle,
    );
    expect(created).toBeTruthy();

    // 8. Public Events list (/bn/events)
    await page.goto(`${WEB_URL}/bn/events`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText(uniqueTitle);

    // 9. Public Event Detail (/bn/events/:id)
    await page.goto(`${WEB_URL}/bn/events/${created.id}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator("body")).toContainText(uniqueTitle);

    // 10. Public Calendar (/bn/events/calendar) -> select today's date in Dhaka
    await page.goto(`${WEB_URL}/bn/events/calendar`, {
      waitUntil: "domcontentloaded",
    });
    const todayDhakaDay = Number(
      new Date(start.getTime() + 6 * 60 * 60 * 1000).toISOString().slice(8, 10),
    );
    const bnDay = String(todayDhakaDay).replace(
      /[0-9]/g,
      (d) => "০১২৩৪৫৬৭৮৯"[Number(d)],
    );
    await page.locator(`button:has-text("${bnDay}")`).first().click();
    await expect(page.locator("body")).toContainText(uniqueTitle);

    // 11. Public Notice (/bn/notice) -> automatic Notice created once
    await page.goto(`${WEB_URL}/bn/notice`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText(uniqueTitle);

    // 12. Home countdown (/bn) within revalidation window
    let foundOnHome = false;
    for (let i = 0; i < 5; i++) {
      await page.goto(`${WEB_URL}/bn`, { waitUntil: "domcontentloaded" });
      const text = await page.locator("body").innerText();
      if (text.includes(uniqueTitle)) {
        foundOnHome = true;
        break;
      }
      await page.waitForTimeout(4500);
    }
    expect(foundOnHome, `Home page must show "${uniqueTitle}"`).toBe(true);
  });
});
