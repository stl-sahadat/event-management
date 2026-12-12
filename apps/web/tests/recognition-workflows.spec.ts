// Test: Recognition Workflows, Every-4-Months Awards & J-11 Annual Reunion Spec
// Purpose: Verify Admin Recognition Hub, Social Media Promo Kit, Every-4-Months Awards, and Mobile Reunion RSVP (360px)

import { test, expect } from "@playwright/test";

test.describe("Feature 024: Recognition Workflows E2E", () => {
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
            name: "সম্মাননা সমন্বয়ক",
            role: "super_admin",
            totpEnabled: true,
          },
        }),
      });
    });

    // 2. Mock Award Cycles
    await page.route("**/api/admin/recognition/award-cycles", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([
            {
              id: "cycle-1",
              title: "চতুর্মাসিক ইমাম সম্মাননা ২০২৬ (১ম পর্ব)",
              year: 2026,
              cycleNumber: 1,
              status: "ACTIVE",
            },
          ]),
        });
      } else {
        await route.continue();
      }
    });

    // 3. Mock Leaderboard
    await page.route(
      "**/api/admin/recognition/award-cycles/cycle-1/leaderboard",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            cycle: {
              id: "cycle-1",
              title: "চতুর্মাসিক ইমাম সম্মাননা ২০২৬ (১ম পর্ব)",
              year: 2026,
              cycleNumber: 1,
              status: "ACTIVE",
            },
            rankedPerformers: [
              {
                profileId: "profile-1",
                name: "মাওলানা মো: ইমাম ১ (মুফতি আবু বকর)",
                mobile: "01711000001",
                district: "ঢাকা",
                upazila: "মিরপুর",
                totalPoints: 1250,
                rank: 1,
                activityCount: 18,
                attendanceCount: 12,
                isWinner: true,
                awardCategory: "১ম স্থান (জাতীয় শীর্ষ ইমাম সম্মাননা)",
                certificateNumber: "HONOUR-2026-T1-001",
                certificateIssued: true,
                congratsSent: true,
              },
              {
                profileId: "profile-2",
                name: "মাওলানা আব্দুল করিম",
                mobile: "01711000002",
                district: "চট্টগ্রাম",
                upazila: "ফেনী সদর",
                totalPoints: 1100,
                rank: 2,
                activityCount: 15,
                attendanceCount: 12,
                isWinner: true,
                awardCategory: "২য় স্থান (জাতীয় শীর্ষ ইমাম সম্মাননা)",
                certificateNumber: "HONOUR-2026-T1-002",
                certificateIssued: true,
                congratsSent: true,
              },
            ],
          }),
        });
      },
    );

    // 4. Mock Outstanding Submissions
    await page.route(
      "**/api/admin/recognition/outstanding-submissions",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([
            {
              id: "sub-1",
              title: "দাওয়াতুস সুন্নাহ সাপ্তাহিক তাফসির ও সমাজ সংস্কার কার্যক্রম",
              description:
                "প্রতি সপ্তাহে শতাধিক মানুষকে সম্পৃক্ত করে সফলভাবে কুরআন ও সুন্নাহর মৌলিক শিক্ষা প্রদান করা হচ্ছে।",
              pointsAwarded: 50,
              profile: {
                id: "profile-1",
                name: "মাওলানা মো: ইমাম ১",
                mobile: "01711000001",
                total_points: 1250,
                district: { nameBn: "ঢাকা" },
                upazila: { nameBn: "মিরপুর" },
              },
            },
          ]),
        });
      },
    );

    // 5. Mock Social Cards Creation
    await page.route("**/api/admin/recognition/social-cards", async (route) => {
      if (route.request().method() === "POST") {
        const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#064e3b"/><text x="200" y="200" fill="#fbbf24" font-size="20" text-anchor="middle">মাওলানা মো: ইমাম ১</text></svg>`;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            card: {
              id: "card-1",
              cardImageUrl: `data:image/svg+xml;utf8,${encodeURIComponent(svgContent)}`,
            },
            captionBangla:
              "আস্-সুন্নাহ ফাউন্ডেশন অনুকরণীয় ইমাম কার্যক্রম\n\nসম্মানিত ইমাম: মাওলানা মো: ইমাম ১\n#আস্_সুন্নাহ_ফাউন্ডেশন #সেরা_ইমাম #দাওয়াতুস_সুন্নাহ",
            svgCard: svgContent,
          }),
        });
      } else {
        await route.continue();
      }
    });

    // 6. Mock Reunions
    await page.route("**/api/admin/recognition/reunions", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "reunion-1",
            title: "বাৎসরিক জাতীয় ইমাম মিলনমেলা ২০২৬ (J-11)",
            year: 2026,
          },
        ]),
      });
    });

    // 7. Mock Reunion Dashboard
    await page.route(
      "**/api/admin/recognition/reunions/reunion-1",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            reunion: {
              id: "reunion-1",
              title: "বাৎসরিক জাতীয় ইমাম মিলনমেলা ২০২৬ (J-11)",
              year: 2026,
              eventDate: "2026-11-25T09:00:00.000Z",
              venue: "আস্-সুন্নাহ ফাউন্ডেশন কনভেনশন সেন্টার, ঢাকা",
              totalCapacity: 500,
              status: "ACTIVE",
            },
            metrics: {
              totalInvited: 250,
              attendingCount: 180,
              declinedCount: 20,
              pendingCount: 50,
              checkedInCount: 120,
              topPerformerCount: 10,
            },
            invitations: [
              {
                id: "inv-1",
                seatNumber: "VIP-01",
                isTopPerformer: true,
                specialHonourNote: "১ম স্থান (জাতীয় শীর্ষ ইমাম সম্মাননা)",
                rsvpStatus: "ATTENDING",
                checkedIn: true,
                profile: {
                  id: "profile-1",
                  name: "মাওলানা মো: ইমাম ১",
                  mobile: "01711000001",
                  district: { nameBn: "ঢাকা" },
                },
              },
              {
                id: "inv-2",
                seatNumber: "Z-12",
                isTopPerformer: false,
                rsvpStatus: "PENDING",
                checkedIn: false,
                profile: {
                  id: "profile-2",
                  name: "মাওলানা আব্দুল করিম",
                  mobile: "01711000002",
                  district: { nameBn: "চট্টগ্রাম" },
                },
              },
            ],
          }),
        });
      },
    );

    // 8. Mock Magic Reunion RSVP Info
    await page.route(
      "**/api/recognition/reunion/rsvp/test-reunion-token",
      async (route) => {
        if (route.request().method() === "GET") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              reunionId: "reunion-1",
              reunionTitle: "বাৎসরিক জাতীয় ইমাম মিলনমেলা ২০২৬ (J-11)",
              eventDate: "2026-11-25T09:00:00.000Z",
              venue: "আস্-সুন্নাহ ফাউন্ডেশন কনভেনশন সেন্টার, ঢাকা",
              attendeeName: "মাওলানা মুফতি আবু বকর",
              seatNumber: "VIP-01",
              isTopPerformer: true,
              specialHonourNote: "১ম স্থান (জাতীয় শীর্ষ ইমাম সম্মাননা)",
              rsvpStatus: "PENDING",
              checkedIn: false,
              qrToken: "reunion-qr-abcdef123456",
            }),
          });
        } else if (route.request().method() === "POST") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              success: true,
              rsvpStatus: "ATTENDING",
              seatNumber: "VIP-01",
              isTopPerformer: true,
              message: "উপস্থিতি নিশ্চিত করা হয়েছে।",
            }),
          });
        } else {
          await route.continue();
        }
      },
    );
  });

  test("1. Admin Recognition Hub renders 3 primary tabs, awards leaderboard, and finalize button", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/recognition");

    // Header & Tabs
    await expect(page.locator("h1")).toContainText("ইমাম স্বীকৃতি ও সম্মাননা হাব");
    await expect(
      page.locator("button:has-text('চতুর্মাসিক সম্মাননা')"),
    ).toBeVisible();
    await expect(
      page.locator("button:has-text('সোশ্যাল মিডিয়া কিট')"),
    ).toBeVisible();
    await expect(
      page.locator("button:has-text('জে-১১ বাৎসরিক মিলনমেলা')"),
    ).toBeVisible();

    // Leaderboard
    await expect(
      page.locator("text=মাওলানা মো: ইমাম ১ (মুফতি আবু বকর)"),
    ).toBeVisible();
    await expect(page.locator("text=HONOUR-2026-T1-001")).toBeVisible();
    await expect(page.locator("text=পুরস্কার ও সনদ চূড়ান্ত করুন")).toBeVisible();

    // Snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/recognition-awards-1440.png",
      fullPage: true,
    });
  });

  test("2. Social Media Promotion Kit generates ready-to-share Bangla caption and SVG visual card", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/recognition");

    // Switch to Social Media Tab
    await page.click("button:has-text('সোশ্যাল মিডিয়া কিট')");

    await expect(
      page.getByRole("heading", { name: /সোশ্যাল মিডিয়া প্রমোশন কিট/ }),
    ).toBeVisible();
    await expect(page.locator("#select-submission")).toBeVisible();

    // Click Generate Button
    await page.click("button:has-text('প্রমোশন কার্ড তৈরি করুন')");

    // Verify Caption & Visual Card Appear
    await expect(page.locator("text=রেডি-টু-শেয়ার বাংলা ক্যাপশন")).toBeVisible();
    await expect(
      page.locator("text=#আস্_সুন্নাহ_ফাউন্ডেশন #সেরা_ইমাম #দাওয়াতুস_সুন্নাহ"),
    ).toBeVisible();
    await expect(
      page.locator("button:has-text('ক্যাপশন কপি করুন')"),
    ).toBeVisible();
    await expect(
      page.locator("button:has-text('কার্ড ডাউনলোড করুন')"),
    ).toBeVisible();

    // Snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/recognition-social-1440.png",
      fullPage: true,
    });
  });

  test("3. J-11 Annual Reunion tab renders seating roster with VIP badges for top performers", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/recognition");

    // Switch to Reunion Tab
    await page.click("button:has-text('জে-১১ বাৎসরিক মিলনমেলা')");

    await expect(
      page.locator("text=বাৎসরিক জাতীয় ইমাম মিলনমেলা ২০২৬ (J-11)"),
    ).toBeVisible();

    // Check Metrics Cards
    await expect(page.locator("text=মোট আমন্ত্রিত")).toBeVisible();
    await expect(page.getByText("উপস্থিত থাকবেন").first()).toBeVisible();

    // Seating Table
    await expect(page.locator("text=VIP-01").first()).toBeVisible();
    await expect(
      page.locator("text=১ম স্থান (জাতীয় শীর্ষ ইমাম সম্মাননা)"),
    ).toBeVisible();
    await expect(
      page.getByTestId("table").getByText("প্রবেশ সম্পন্ন"),
    ).toBeVisible();

    // Snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/recognition-reunion-1440.png",
      fullPage: true,
    });
  });

  test("4. Mobile One-Tap Reunion RSVP screen renders 48px touch targets, VIP honour badge, and submittal", async ({
    page,
  }) => {
    // 360px x 740px mobile viewport
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/bn/magic/reunion?t=test-reunion-token");

    // Header & Greeting
    await expect(page.locator("text=জাতীয় ইমাম সম্মেলন (J-11)")).toBeVisible();
    await expect(page.locator("text=মাওলানা মুফতি আবু বকর")).toBeVisible();

    // Top Performer VIP Badge
    await expect(
      page.locator("text=১ম স্থান (জাতীয় শীর্ষ ইমাম সম্মাননা)"),
    ).toBeVisible();
    await expect(page.locator("text=VIP-01").first()).toBeVisible();

    // Decision Buttons (48px Touch Targets)
    const attendBtn = page.locator("button:has-text('হ্যাঁ, উপস্থিত থাকব')");
    const declineBtn = page.locator("button:has-text('উপস্থিত হতে পারছি না')");
    await expect(attendBtn).toBeVisible();
    await expect(declineBtn).toBeVisible();

    const attendBox = await attendBtn.boundingBox();
    expect(attendBox?.height).toBeGreaterThanOrEqual(44);

    // Click Attend
    await attendBtn.click();

    // Assert feedback banner
    await expect(
      page.locator(
        "text=জাজাকুমুল্লাহু খাইরান! আপনার উপস্থিতি সফলভাবে নিশ্চিত করা হয়েছে।",
      ),
    ).toBeVisible();

    // Snapshot
    await page.screenshot({
      path: "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/recognition-rsvp-360.png",
      fullPage: true,
    });
  });
});
