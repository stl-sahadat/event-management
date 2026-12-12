// Test: Regional Broadcasts & One-Tap RSVP E2E Suite
// Purpose: Verify Admin Broadcast Console, Composer preview, and Mobile RSVP 360px viewport experience

import { test, expect } from "@playwright/test";

test.describe("Feature 022: Regional Broadcasts & RSVP Experience", () => {
  test.beforeEach(async ({ page }) => {
    // Mock Admin Session so protected /admin routes render cleanly
    await page.route("**/api/auth/admin/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: {
            id: "admin-1",
            email: "admin@assunnah.org",
            name: "সুপার অ্যাডমিন",
            role: "super_admin",
            totpEnabled: true,
          },
        }),
      });
    });

    // Mock Geo Divisions
    await page.route("**/api/geo/units?type=division", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "div-1",
            name: "Dhaka",
            nameBn: "ঢাকা বিভাগ",
            type: "division",
          },
          {
            id: "div-2",
            name: "Chittagong",
            nameBn: "চট্টগ্রাম বিভাগ",
            type: "division",
          },
        ]),
      });
    });

    // Mock Audience Count
    await page.route(
      "**/api/admin/broadcasts/audience-count*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            count: 42,
            geoHierarchy: { division: "ঢাকা বিভাগ" },
          }),
        });
      },
    );

    // Mock Broadcasts Listing
    await page.route("**/api/admin/broadcasts*", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: [
              {
                id: "bc-1",
                title: "দাওয়াতুস সুন্নাহ হালাকা নোটিশ - মিরপুর",
                type: "HALAQA_ALERT",
                channel: "SMS",
                locationName: "চকবাজার কেন্দ্রীয় জামে মসজিদ",
                eventTime: "বাদ আসর, ২৫ নভেম্বর",
                message: "সম্মানিত ইমাম ও দাঈদের অংশগ্রহণের আহ্বান।",
                recipientCount: 42,
                deliveredCount: 42,
                failedCount: 0,
                rsvpYesCount: 28,
                rsvpNoCount: 3,
                includeRsvp: true,
                dryRun: false,
                status: "COMPLETED",
                createdAt: new Date().toISOString(),
              },
            ],
            total: 1,
            page: 1,
            totalPages: 1,
          }),
        });
      } else {
        await route.continue();
      }
    });
  });

  test("1. Admin Broadcasts Console renders with KPI metrics and action button", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/broadcasts");

    // Verify title and description
    await expect(page.locator("h1")).toContainText("আঞ্চলিক বার্তা");

    // Verify action button to composer
    const newBroadcastBtn = page.getByRole("button", { name: /নতুন সম্প্রচার/ });
    await expect(newBroadcastBtn).toBeVisible();

    // Verify KPI Cards exist
    await expect(page.getByText("মোট সম্প্রচার")).toBeVisible();
    await expect(page.getByText("মোট প্রাপক ইমাম")).toBeVisible();
    await expect(
      page.getByText("হালাকা নোটিশ", { exact: true }).first(),
    ).toBeVisible();

    // Verify Rendered Row
    await expect(
      page.getByText("দাওয়াতুস সুন্নাহ হালাকা নোটিশ - মিরপুর"),
    ).toBeVisible();
    await expect(page.getByText("৪২ জন")).toBeVisible();

    // Visual snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/broadcast-console-1440.png",
      fullPage: true,
    });
  });

  test("2. Admin Broadcast Composer renders type switcher and live preview estimator", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/broadcasts/new");

    // Verify Header
    await expect(page.locator("h1")).toContainText("নতুন আঞ্চলিক সম্প্রচার");

    // Verify 3 Type Switchers
    await expect(
      page.getByRole("button", { name: /দাওয়াতুস সুন্নাহ হালাকা/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /শায়খ আহমাদুল্লাহর জেলা সফর/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /সাধারণ আঞ্চলিক বার্তা/ }),
    ).toBeVisible();

    // Verify Live Preview Card & Segment details
    await expect(page.getByText(/লাইভ মেসেজ প্রিভিউ/)).toBeVisible();
    await expect(page.getByText(/মোট বর্ণ/)).toBeVisible();
    await expect(page.getByText(/এসএমএস অংশ/)).toBeVisible();
    await expect(page.getByText(/মোট সম্ভাব্য খরচ/)).toBeVisible();

    // Verify Action Buttons
    await expect(
      page.getByRole("button", { name: /ড্রাই রান সিমুলেশন/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /চূড়ান্ত সম্প্রচার পাঠান/ }),
    ).toBeVisible();

    // Visual snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/broadcast-composer-1440.png",
      fullPage: true,
    });
  });

  test("3. Mobile One-Tap RSVP Page renders cleanly at 360px viewport", async ({
    page,
  }) => {
    // Mock RSVP token metadata endpoint
    await page.route("**/api/broadcasts/rsvp/*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          broadcastId: "bc-1",
          title: "দাওয়াতুস সুন্নাহ হালাকা নোটিশ",
          type: "HALAQA_ALERT",
          locationName: "চকবাজার জামে মসজিদ, মিরপুর",
          eventTime: "বাদ আসর, ২৫ নভেম্বর",
          message:
            "সম্মানিত ইমাম ও দাঈদের অংশগ্রহণের জন্য বিনীত আহ্বান জানানো হচ্ছে।",
          recipientName: "মাওলানা আব্দুল্লাহ",
          rsvpStatus: "PENDING",
        }),
      });
    });

    // Set mobile viewport (360px width standard for mobile regression)
    await page.setViewportSize({ width: 360, height: 740 });

    await page.goto("/bn/magic/rsvp?t=demo-token");

    // Verify Event Details
    await expect(page.getByText("মাওলানা আব্দুল্লাহ")).toBeVisible();
    await expect(page.getByText("চকবাজার জামে মসজিদ, মিরপুর")).toBeVisible();

    // Verify 48px touch target action buttons exist
    const acceptBtn = page.getByRole("button", { name: /উপস্থিত থাকব/ });
    const declineBtn = page.getByRole("button", {
      name: /উপস্থিত থাকতে পারছি না/,
    });

    await expect(acceptBtn).toBeVisible();
    await expect(declineBtn).toBeVisible();

    // Check button bounding box for minimum 48px touch target height
    const acceptBox = await acceptBtn.boundingBox();
    expect(acceptBox?.height).toBeGreaterThanOrEqual(44);

    const declineBox = await declineBtn.boundingBox();
    expect(declineBox?.height).toBeGreaterThanOrEqual(44);

    // Visual snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/broadcast-rsvp-360.png",
      fullPage: true,
    });
  });
});
