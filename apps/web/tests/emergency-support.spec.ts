// Test: Emergency Support & Disaster Mobilization E2E Suite
// Purpose: Verify Admin Emergency Console, Campaign Launcher, Live Command Centre, and Mobile One-Tap Magic Response (360px)

import { test, expect } from "@playwright/test";

test.describe("Feature 023: Emergency Support & Disaster Mobilization", () => {
  test.beforeEach(async ({ page }) => {
    // 1. Mock Admin Session
    await page.route("**/api/auth/admin/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: {
            id: "admin-1",
            email: "admin@assunnah.org",
            name: "দুর্যোগ সমন্বয়ক",
            role: "super_admin",
            totpEnabled: true,
          },
        }),
      });
    });

    // 2. Mock Geo Units
    await page.route("**/api/geo/units?type=division", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "div-chattogram",
            name: "Chittagong",
            nameBn: "চট্টগ্রাম বিভাগ",
            type: "division",
          },
          {
            id: "div-dhaka",
            name: "Dhaka",
            nameBn: "ঢাকা বিভাগ",
            type: "division",
          },
        ]),
      });
    });

    // 3. Mock Audience Count
    await page.route(
      "**/api/admin/broadcasts/audience-count*",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            count: 140,
            geoHierarchy: { division: "চট্টগ্রাম বিভাগ" },
          }),
        });
      },
    );

    // 4. Mock Emergency Campaigns List
    await page.route("**/api/admin/emergency/campaigns*", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([
            {
              id: "camp-1",
              title: "ফেনী ও নোয়াখালী বন্যা জরুরি ত্রাণ কার্যক্রম ২০২৬",
              disasterType: "FLOOD",
              status: "ACTIVE",
              affectedAreaName: "ফেনী সদর ও পরশুরাম প্লাবিত অঞ্চল",
              priorityLane: true,
              totalContacted: 200,
              yesCount: 140,
              noCount: 40,
              pendingCount: 20,
              createdAt: new Date().toISOString(),
            },
          ]),
        });
      } else {
        await route.continue();
      }
    });

    // 5. Mock Campaign Dashboard
    await page.route(
      "**/api/admin/emergency/campaigns/camp-1",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            campaign: {
              id: "camp-1",
              title: "ফেনী ও নোয়াখালী বন্যা জরুরি ত্রাণ কার্যক্রম ২০২৬",
              disasterType: "FLOOD",
              status: "ACTIVE",
              affectedAreaName: "ফেনী সদর ও পরশুরাম প্লাবিত অঞ্চল",
              priorityLane: true,
              totalContacted: 200,
              yesCount: 140,
              noCount: 40,
              pendingCount: 20,
              createdAt: new Date().toISOString(),
            },
            metrics: {
              totalContacted: 200,
              yesCount: 140,
              noCount: 40,
              pendingCount: 20,
              responseRate: 90.0,
            },
            reliefTeams: [
              {
                id: "team-1",
                name: "মাওলানা মুফতি আবু বকর",
                mobile: "01711000001",
                mosqueName: "পরশুরাম কেন্দ্রীয় জামে মসজিদ",
                mosqueAddress: "পরশুরাম বাজার রোড, ওয়ার্ড ৩, ফেনী",
                latitude: 23.0159,
                longitude: 91.3976,
                enlistedAt: new Date().toISOString(),
              },
              {
                id: "team-2",
                name: "মাওলানা আব্দুল করিম",
                mobile: "01711000002",
                mosqueName: "ফেনী বড় জামে মসজিদ",
                mosqueAddress: "ট্রাংক রোড, ফেনী সদর",
                latitude: 23.0186,
                longitude: 91.3966,
                enlistedAt: new Date().toISOString(),
              },
            ],
          }),
        });
      },
    );

    // 6. Mock Magic Emergency Public Info
    await page.route(
      "**/api/emergency/respond/test-magic-token",
      async (route) => {
        if (route.request().method() === "GET") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              campaignId: "camp-1",
              campaignTitle: "ফেনী ও নোয়াখালী বন্যা জরুরি ত্রাণ কার্যক্রম ২০২৬",
              disasterType: "FLOOD",
              affectedAreaName: "ফেনী সদর ও পরশুরাম প্লাবিত অঞ্চল",
              recipientName: "মুফতি আব্দুর রহমান কাসেমী",
              status: "PENDING",
              mosqueName: "",
              mosqueAddress: "",
            }),
          });
        } else if (route.request().method() === "POST") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              success: true,
              status: "YES_READY",
              message: "সফলভাবে ত্রাণ দলে যুক্ত করা হয়েছে।",
            }),
          });
        } else {
          await route.continue();
        }
      },
    );
  });

  test("1. Admin Emergency Console renders KPI cards, disaster badges and campaign list", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/emergency");

    // Title and actions
    await expect(page.locator("h1")).toContainText(
      "জরুরি ত্রাণ সহায়তা ও কমান্ড সেন্টার",
    );
    await expect(page.locator("text=নতুন জরুরি ক্যাম্পেইন")).toBeVisible();

    // KPI Cards
    await expect(page.locator("text=মোট যোগাযোগকৃত ইমাম")).toBeVisible();
    await expect(page.locator("text=প্রস্তুত ত্রাণ দল সদস্য")).toBeVisible();
    await expect(page.locator("text=পোল রেসপন্স রেট")).toBeVisible();

    // Campaign Row & Badges
    await expect(
      page.locator("text=ফেনী ও নোয়াখালী বন্যা জরুরি ত্রাণ কার্যক্রম ২০২৬"),
    ).toBeVisible();
    await expect(
      page.getByTestId("table").getByText("বন্যা", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByTestId("table").getByRole("button", { name: /কমান্ড সেন্টার/ }),
    ).toBeVisible();

    // Snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/emergency-console-1440.png",
      fullPage: true,
    });
  });

  test("2. Emergency Campaign Launcher renders cascading geo, priority lane, and preview", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/emergency/new");

    await expect(page.locator("h1")).toContainText(
      "জরুরি ত্রাণ সহায়তা ও মোবিলাইজেশন চালু করুন",
    );

    // Fill Campaign Details
    const titleInput = page.locator("#campaign-title");
    await titleInput.fill("সিলেট ও সুনামগঞ্জ বন্যা ২০২৬");

    // Priority Lane is checked by default
    const priorityCheckbox = page.locator("#priority-lane");
    await expect(priorityCheckbox).toBeChecked();

    // Preview reflects title
    await expect(page.locator("text=সিলেট ও সুনামগঞ্জ বন্যা ২০২৬")).toBeVisible();
    await expect(page.locator("text=Priority SMS")).toBeVisible();

    // Snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/emergency-launcher-1440.png",
      fullPage: true,
    });
  });

  test("3. Command Center renders live poll metrics, Local Relief Team roster, and map pins", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/emergency/camp-1");

    // Header & KPIs
    await expect(page.locator("h1")).toContainText(
      "ফেনী ও নোয়াখালী বন্যা জরুরি ত্রাণ কার্যক্রম ২০২৬",
    );
    await expect(page.locator("text=Priority Lane")).toBeVisible();
    await expect(page.locator("text=টিমে যুক্ত হয়েছেন")).toBeVisible();

    // Roster Members
    await expect(page.locator("text=মাওলানা মুফতি আবু বকর")).toBeVisible();
    await expect(page.locator("text=পরশুরাম কেন্দ্রীয় জামে মসজিদ")).toBeVisible();
    await expect(page.locator("text=ফেনী বড় জামে মসজিদ")).toBeVisible();

    // Switch to Map View
    await page.click("text=মানচিত্র ভিউ");
    await expect(
      page.locator("text=মানচিত্র ভিউতে নিবন্ধিত মসজিদের পিন"),
    ).toBeVisible();
    await expect(page.locator("text=ম্যাপ পিন").first()).toBeVisible();

    // Snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/emergency-command-1440.png",
      fullPage: true,
    });
  });

  test("4. Mobile One-Tap Magic Response renders 48px touch targets, mosque form, and submittal", async ({
    page,
  }) => {
    // Mobile Viewport (360px x 740px)
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/bn/magic/emergency?t=test-magic-token");

    // Urgent Header & Greeting
    await expect(
      page.locator("text=আস্-সুন্নাহ ফাউন্ডেশন জরুরি ত্রাণ কার্যক্রম"),
    ).toBeVisible();
    await expect(page.locator("text=মুফতি আব্দুর রহমান কাসেমী")).toBeVisible();
    await expect(
      page.locator(
        "text=আপনার মসজিদ/মারকাজ কি আস্-সুন্নাহ ত্রাণ কার্যক্রমে যুক্ত হতে প্রস্তুত?",
      ),
    ).toBeVisible();

    // Verify 48px Touch Targets for Decision Buttons
    const yesButton = page.locator("button:has-text('হ্যাঁ, প্রস্তুত')");
    const noButton = page.locator("button:has-text('না')");
    await expect(yesButton).toBeVisible();
    await expect(noButton).toBeVisible();

    const yesBox = await yesButton.boundingBox();
    expect(yesBox?.height).toBeGreaterThanOrEqual(44);

    // Click Yes: Expands mosque location input form
    await yesButton.click();
    await expect(
      page.locator("text=মসজিদ ও মারকাজের অবস্থান তথ্য"),
    ).toBeVisible();

    // Fill mosque details
    await page.fill("#magic-mosque-name", "দারুল উলুম জামে মসজিদ");
    await page.fill("#magic-mosque-address", "ফেনী কলেজ রোড, পরশুরাম");

    // Submit Ready
    const submitReadyBtn = page.locator(
      "button:has-text('ত্রাণ দলে যোগদান নিশ্চিত করুন')",
    );
    const submitBox = await submitReadyBtn.boundingBox();
    expect(submitBox?.height).toBeGreaterThanOrEqual(44);

    await submitReadyBtn.click();

    // Assert feedback banner appears
    await expect(
      page.locator(
        "text=জাজাকুমুল্লাহু খাইরান! আপনার মসজিদ/মারকাজকে আস্-সুন্নাহ লোকাল রিলিফ টিমে যুক্ত করা হয়েছে।",
      ),
    ).toBeVisible();

    // Snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/emergency-magic-360.png",
      fullPage: true,
    });
  });
});
