import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

import { API_URL, WEB_URL, getAdminSession } from "../test-env";

async function getAdminHeaders() {
  return (await getAdminSession()).authHeaders;
}

test.describe("Item 2: Home page real events, no 1.5s timeout or hardcoded defaultEvents", () => {
  test("Home page and CalendarPanelSection have no hardcoded defaultEvents/sampleEvents or 1500ms timeout", () => {
    const pageSrc = fs.readFileSync(
      path.join(process.cwd(), "apps/web/app/[locale]/page.tsx"),
      "utf8",
    );
    expect(pageSrc).not.toContain("defaultEvents");
    expect(pageSrc).not.toContain("ev-upcoming-main");
    expect(pageSrc).not.toMatch(/setTimeout\([^)]*1500/);

    const calSrc = fs.readFileSync(
      path.join(
        process.cwd(),
        "apps/web/components/home/CalendarPanelSection.tsx",
      ),
      "utf8",
    );
    expect(calSrc).not.toContain("sampleEvents");
  });

  test("Publishing an event in admin appears on Home within the revalidation window", async ({
    request,
    page,
  }) => {
    test.setTimeout(45000);
    const headers = await getAdminHeaders();
    const uniqueTitle = `Item2 Live Event ${Date.now()}`;
    const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const winStart = new Date(Date.now() - 60 * 60 * 1000);
    const winEnd = new Date(start.getTime() - 30 * 60 * 1000);

    const createRes = await request.post(`${API_URL}/events`, {
      headers,
      data: {
        title: uniqueTitle,
        type: "OFFLINE",
        objective: "Test live SSR revalidation",
        scheduleStart: start.toISOString(),
        scheduleEnd: end.toISOString(),
        venue: "As-Sunnah Auditorium, Dhaka",
        duration: "2 hours",
        eligibility: "All",
        content: "Live event content",
        seats: 100,
        applicationWindowStart: winStart.toISOString(),
        applicationWindowEnd: winEnd.toISOString(),
        instructions: "Arrive on time",
        state: "APPLICATIONS_OPEN",
      },
    });
    expect(createRes.status()).toBe(201);

    // Wait up to 35s (within 60s revalidation window) for Home to show the new event
    let found = false;
    for (let attempt = 0; attempt < 8; attempt++) {
      await page.goto(`${WEB_URL}/bn`, { waitUntil: "domcontentloaded" });
      const bodyText = await page.locator("body").innerText();
      if (bodyText.includes(uniqueTitle)) {
        found = true;
        break;
      }
      await page.waitForTimeout(5000);
    }
    expect(
      found,
      `Expected Home page to render "${uniqueTitle}" within revalidation window`,
    ).toBe(true);
  });
});
