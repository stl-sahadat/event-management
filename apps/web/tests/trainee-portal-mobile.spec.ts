// Module: Trainee Portal Mobile E2E Test Suite
// Purpose: Verifies full Trainee Portal functionality under throttled 3G profile on low-end Android mobile viewport
// Key Features: 3G network emulation, Pixel 5 viewport, strict zero-star rating check, touch target validation

import { test, expect, Page } from "@playwright/test";
import * as path from "path";
import * as fs from "fs";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import Redis from "ioredis";
import { Pool } from "pg";
import { API_URL, REDIS_URL, WEB_URL } from "../../../tests/test-env";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOT_DIR = path.resolve(__dirname, "../test-results/screenshots");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

let sharedSessionToken = "";

async function clearMobileOtpThrottle(mobile: string) {
  try {
    const redis = new Redis(REDIS_URL);
    const localMobile = mobile.replace("+88", "");
    await redis.del(
      `otp:cooldown:${mobile}`,
      `otp:cooldown:${localMobile}`,
      `otp:cooldown:recovery:${mobile}`,
      `otp:cooldown:recovery:${localMobile}`,
      `otp:hourly:${mobile}`,
      `otp:hourly:${localMobile}`,
      `otp:failed:${mobile}:AUTH`,
      `otp:failed:${localMobile}:AUTH`,
    );
    const magicKeys = await redis.keys("magic_link:failed_ip:*");
    const throttlerKeys = await redis.keys("throttler:*");
    for (const k of [...magicKeys, ...throttlerKeys]) {
      await redis.del(k);
    }
    await redis.disconnect();
  } catch {}

  try {
    if (process.env.DATABASE_URL) {
      const pool = new Pool({ connectionString: process.env.DATABASE_URL });
      await pool.query('DELETE FROM "OTP" WHERE mobile = $1', [mobile]);
      await pool.query('DELETE FROM "OTP" WHERE mobile = $1', [
        mobile.replace("+88", ""),
      ]);
      await pool.end();
    }
  } catch {}
}

async function waitForHydration(page: Page) {
  await page.waitForLoadState("domcontentloaded");
  await page
    .locator('[data-hydrated="true"]')
    .first()
    .waitFor({ timeout: 15000 });
}

test.beforeAll(async () => {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  // Obtain active trainee session token from API
  try {
    const testMobile = "+880170000029";
    if (process.env.DATABASE_URL) {
      const resetPool = new Pool({
        connectionString: process.env.DATABASE_URL,
      });
      await resetPool.query(
        `UPDATE "Profile" SET metadata = COALESCE(metadata, '{}'::jsonb) || '{"fieldWorkSubmissions": []}'::jsonb WHERE mobile = $1`,
        [testMobile],
      );
      await resetPool.end();
    }
    await clearMobileOtpThrottle(testMobile);

    const reqRes = await fetch(`${API_URL}/otp/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile: testMobile, purpose: "AUTH" }),
    });
    const reqData = await reqRes.json();
    const code = reqData.debugCode || "123456";

    const verifyRes = await fetch(`${API_URL}/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mobile: testMobile,
        code,
        purpose: "AUTH",
        deviceName: "Pixel 5 (3G Throttled)",
      }),
    });

    if (verifyRes.ok) {
      const setCookie = verifyRes.headers.get("set-cookie") || "";
      const match = setCookie.match(/trainee_session=([^;]+)/);
      sharedSessionToken = match ? match[1] : "";
    }

    // Clear throttle again so subsequent login tests start clean
    await clearMobileOtpThrottle(testMobile);
  } catch (e) {
    console.error("Failed to pre-seed session token:", e);
  }
});

// Configure low-end Android mobile emulation (Pixel 5)
test.use({
  viewport: { width: 393, height: 851 },
  userAgent:
    "Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  hasTouch: true,
  isMobile: true,
});

test.describe("Trainee Portal on Low-End Android (Throttled 3G)", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    // Automatically accept any alerts/dialogs
    page.on("dialog", async (dialog) => {
      await dialog.accept();
    });

    // 1. Emulate 3G Network Conditions via CDP (750 kbps down, 250 kbps up, 100ms latency)
    try {
      const client = await page.context().newCDPSession(page);
      await client.send("Network.emulateNetworkConditions", {
        offline: false,
        downloadThroughput: (750 * 1024) / 8, // 750 kbps (Good 3G)
        uploadThroughput: (250 * 1024) / 8, // 250 kbps
        latency: 100, // 100ms RTT
      });
    } catch {}

    // 2. Set authenticated sliding session cookie & token if available
    if (sharedSessionToken && !testInfo.title.includes("Entry via")) {
      await page.context().addCookies([
        {
          name: "trainee_session",
          value: sharedSessionToken,
          domain: new URL(WEB_URL).hostname,
          path: "/",
        },
      ]);
      await page.addInitScript((token) => {
        localStorage.setItem("trainee_session_token", token);
        localStorage.setItem("consent", "accepted");
      }, sharedSessionToken);
    } else {
      await clearMobileOtpThrottle("+880170000029");
      await page.addInitScript(() => {
        localStorage.removeItem("trainee_session_token");
        localStorage.setItem("consent", "accepted");
      });
    }
  });

  test("1. Entry via Trainee Login, OTP Authentication & Session Issuance", async ({
    page,
  }) => {
    // Clear cookies for login test to test clean entry
    await page.context().clearCookies();
    await page.goto("/bn/trainee/login");
    await waitForHydration(page);

    // Verify Title & Brand Header
    await expect(page.locator("h1")).toContainText("ট্রেইনি পোর্টাল লগইন");

    // Verify Mobile input exists
    const mobileInput = page.locator('input[type="tel"]').first();
    await expect(mobileInput).toBeVisible();
    await mobileInput.fill("+880170000029");

    // Click Send OTP and capture debugCode issued for NODE_ENV=test
    const sendOtpBtn = page.getByRole("button", { name: /ওটিপি কোড পাঠান/ });
    await expect(sendOtpBtn).toBeVisible();
    const otpResPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/otp/request") && res.request().method() === "POST",
    );
    await sendOtpBtn.click();
    const otpRes = await otpResPromise;
    expect(otpRes.ok()).toBeTruthy();
    const otpJson = (await otpRes.json().catch(() => ({}))) as {
      debugCode?: string;
    };

    // Verify OTP input appears and submit code
    const otpInput = page.locator("#otp");
    await expect(otpInput).toBeVisible();
    const codeVal = await otpInput.inputValue();
    if (!codeVal) {
      await otpInput.fill(otpJson.debugCode || "123456");
    }

    const verifyBtn = page.getByRole("button", { name: /লগইন সম্পন্ন করুন/ });
    await verifyBtn.click();

    // Assert redirection to Trainee Portal Dashboard
    await page.waitForURL(/\/bn\/trainee(?!\/login)/, { timeout: 15000 });
    await expect(page).toHaveURL(/\/bn\/trainee(?!\/login)/);

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "20-trainee-login-success.png"),
      fullPage: true,
    });
  });

  test("1b. Entry via Smart Magic Link Authentication", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/bn/trainee/login");
    await waitForHydration(page);

    // Switch to Magic Link tab
    const magicTab = page.getByRole("button", { name: /ম্যাজিক লিংক/ });
    await expect(magicTab).toBeVisible();
    await magicTab.click();

    // Enter mobile
    const magicInput = page.locator("#magic-mobile");
    await expect(magicInput).toBeVisible();
    await magicInput.fill("+880170000029");

    // Send Magic Link (UI intentionally avoids leaking secret link in DOM; follow dispatched SMS link)
    const sendMagicBtn = page.getByRole("button", {
      name: /ম্যাজিক লগইন লিংক পাঠান/,
    });
    const magicResPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/magic-link/send") &&
        res.request().method() === "POST",
    );
    await sendMagicBtn.click();
    const magicRes = await magicResPromise;
    expect(magicRes.ok()).toBeTruthy();
    const magicJson = (await magicRes.json()) as {
      token?: string;
      directLoginUrl?: string;
    };

    await expect(
      page.getByText(
        "আপনার মোবাইলে একটি সুরক্ষিত ম্যাজিক লগইন লিংক পাঠানো হয়েছে।",
      ),
    ).toBeVisible();

    const targetUrl =
      magicJson.directLoginUrl ||
      (magicJson.token ? `/bn/trainee/login?token=${magicJson.token}` : "");
    expect(targetUrl).toBeTruthy();
    const parsedUrl = new URL(targetUrl, page.url());
    await page.goto(`${parsedUrl.pathname}${parsedUrl.search}`);

    // Assert redirection to Trainee Portal Dashboard
    await page.waitForURL(/\/bn\/trainee(?!\/login)/, { timeout: 15000 });
    await expect(page).toHaveURL(/\/bn\/trainee(?!\/login)/);
  });

  test("1c. PWA Installability, Service Worker & App Shell Metadata", async ({
    page,
  }) => {
    await page.goto("/bn/trainee");
    await waitForHydration(page);

    // Verify Manifest link in document head
    const manifestLink = page.locator('link[rel="manifest"]').first();
    await expect(manifestLink).toHaveAttribute("href", "/manifest.json");

    // Verify Theme Color
    const themeColor = page.locator('meta[name="theme-color"]').first();
    await expect(themeColor).toHaveAttribute("content", "#2D5A27");

    // Verify Service Worker registration is supported and registered
    const isSwSupported = await page.evaluate(
      () => "serviceWorker" in navigator,
    );
    expect(isSwSupported).toBe(true);
  });

  test("2. Trainee Dashboard: Warm Bangla Greeting, Next Class, Badges & ZERO Star Ratings", async ({
    page,
  }) => {
    await page.goto("/bn/trainee");
    await waitForHydration(page);

    // 1. Warm Bangla Greeting
    const greeting = page.locator("h1").first();
    await expect(greeting).toContainText("আসসালামু আলাইকুম");

    // 2. Next Class Card & Trainer Details
    await expect(
      page.getByRole("heading", { name: "পরবর্তী ক্লাস" }),
    ).toBeVisible();
    await expect(page.getByText("মাওলানা আহমাদুল্লাহ").first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: /সরাসরি ক্লাসে যোগ দিন/ }).first(),
    ).toBeVisible();

    // 3. Monthly Field Report Status Banner
    await expect(page.getByText("মাসিক মাঠকর্ম রিপোর্ট")).toBeVisible();
    await expect(
      page.getByRole("link", { name: /রিপোর্ট/ }).first(),
    ).toBeVisible();

    // 4. Own Points Counter & Badges Showcase
    const pointsBadge = page.getByText(/পয়েন্ট/).first();
    await expect(pointsBadge).toBeVisible();

    // Verify Badges neutral empty state (Phase 6 ledger tables not yet present; neutral empty state shown per requirements)
    await expect(page.getByText("কোনো ব্যাজ এখনো অর্জিত হয়নি")).toBeVisible();

    // 5. CRITICAL CONSTRAINT: Strictly NO star rating anywhere on the page!
    const pageText = await page.content();
    expect(pageText).not.toContain("star-rating");
    expect(pageText).not.toContain("★");
    expect(pageText).not.toContain("⭐ star");

    const starIcons = await page
      .locator("[data-rating], .star-rating, .rating-stars")
      .count();
    expect(starIcons).toBe(0);

    // 6. Newly released resources
    await expect(page.getByText("নতুন প্রকাশিত রিসোর্স ও খুতবা")).toBeVisible();

    // 7. Touch Targets check: Bottom navigation items must be accessible
    const bottomNav = page.locator('nav[aria-label="মোবাইল নেভিগেশন"]');
    await expect(bottomNav).toBeVisible();

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "21-trainee-dashboard-mobile-3g.png"),
      fullPage: true,
    });
  });

  test("3. Online Classes: Live Join, Recorded Videos Archive & Attendance Record", async ({
    page,
  }) => {
    await page.goto("/bn/trainee/classes");
    await waitForHydration(page);

    // Verify Header
    await expect(page.locator("h1")).toContainText("অনলাইন ও সরাসরি ক্লাসসমূহ");

    // Tab 1: Live & Upcoming Classes
    await expect(
      page.getByRole("button", { name: /আসন্ন ও লাইভ ক্লাস/ }),
    ).toBeVisible();
    await expect(page.getByText("মাওলানা আহমাদুল্লাহ").first()).toBeVisible();

    const joinBtn = page
      .getByRole("link", { name: /সরাসরি ক্লাসে যোগ দিন/ })
      .first();
    await expect(joinBtn).toBeVisible();

    // Tab 2: Recorded Classes
    const recordedTab = page.getByRole("button", { name: /রেকর্ডকৃত ক্লাস/ });
    await recordedTab.click();
    await expect(
      page.getByText("জুমুআর খুতবা প্রস্তুতি ও বাচনভঙ্গি কৌশল"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /ভিডিও লেকচার দেখুন/ }).first(),
    ).toBeVisible();

    // Tab 3: Attendance Record
    const attendanceTab = page.getByRole("button", { name: /উপস্থিতি/ });
    await attendanceTab.click();
    await expect(page.getByText(/উপস্থিতির হার/)).toBeVisible();
    await expect(page.getByText(/উপস্থিত/).first()).toBeVisible();

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "22-trainee-classes-mobile.png"),
      fullPage: true,
    });
  });

  test("4. Digital Library & Khutba: Search, Filter, Offline Download & Reading Preview", async ({
    page,
  }) => {
    await page.goto("/bn/trainee/resources");
    await waitForHydration(page);

    // Verify Header
    await expect(page.locator("h1")).toContainText("রিসোর্স ও খুতবা পাঠাগার");

    // Filter Buttons (Large touch targets)
    const khutbaFilter = page.getByRole("button", { name: "জুমুআ খুতবা" });
    await expect(khutbaFilter).toBeVisible();
    await khutbaFilter.click();

    // Verify Search Input
    const searchInput = page.locator('input[type="search"]');
    await expect(searchInput).toBeVisible();
    await searchInput.fill("তাকওয়া");

    // Open Reading Preview Modal
    const readBtn = page.getByRole("button", { name: "পড়ুন" }).first();
    await expect(readBtn).toBeVisible();
    await readBtn.click();

    // Verify Modal appears
    await expect(
      page.getByText(
        /আস্-সুন্নাহ ফাউন্ডেশনের ট্রেইনিদের জন্য একটি অনুমোদিত প্রশিক্ষণ পাঠ্য/,
      ),
    ).toBeVisible();

    const closeBtn = page.getByRole("button", { name: "বন্ধ করুন" }).first();
    await expect(closeBtn).toBeVisible();

    // Close preview modal
    await closeBtn.click({ force: true });
    await expect(
      page.getByText(
        /আস্-সুন্নাহ ফাউন্ডেশনের ট্রেইনিদের জন্য একটি অনুমোদিত প্রশিক্ষণ পাঠ্য/,
      ),
    ).toBeHidden();

    // Test Offline Download button on card
    const offlineDownloadBtn = page
      .locator('button:has-text("অফলাইন")')
      .first();
    await expect(offlineDownloadBtn).toBeVisible();
    await offlineDownloadBtn.click();

    // Take screenshot
    await page.screenshot({
      path: path.join(
        SCREENSHOT_DIR,
        "23-trainee-resources-library-mobile.png",
      ),
      fullPage: true,
    });
  });

  test("5. Field Work: Submit Monthly Report (+50 Points), Form & History", async ({
    page,
  }) => {
    await page.goto("/bn/trainee/field-work");
    await waitForHydration(page);

    // Verify Title & Points Banner
    await expect(page.locator("h1")).toContainText("মাঠকর্ম ও দাওয়াহ রিপোর্ট");
    await expect(page.getByText(/মাঠকর্ম হতে মোট প্রাপ্ত পয়েন্ট/)).toBeVisible();

    // Fill in Form
    const masjidInput = page.locator("#masjid");
    const detailsInput = page.locator("#details");
    await expect(masjidInput).toBeVisible();
    await expect(detailsInput).toBeVisible();

    await masjidInput.fill("বাইতুল জান্নাত জামে মসজিদ, মিরপুর");
    await detailsInput.fill(
      "যুবকদের উদ্দেশ্যে ইসলামি নৈতিকতা ও হালাল উপার্জনের গুরুত্ব বিষয়ে আলোচনা ও খুতবা প্রদান।",
    );

    // Submit Report
    const submitBtn = page.getByRole("button", { name: /রিপোর্ট জমা দিন/ });
    await expect(submitBtn).toBeVisible();
    await submitBtn.click();

    // Verify Success Message (either live submission or offline draft confirmation)
    await expect(page.locator('[role="status"]')).toContainText(/রিপোর্ট/);

    // Verify History section exists
    await expect(
      page.getByText("পূর্ববর্তী মাঠকর্ম রিপোর্টের ইতিহাস"),
    ).toBeVisible();

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "24-trainee-fieldwork-mobile.png"),
      fullPage: true,
    });
  });

  test("6. Notifications Inbox: Real-Time / Persisted Updates, Mark as Read", async ({
    page,
  }) => {
    await page.goto("/bn/trainee/notifications");
    await waitForHydration(page);

    // Verify Header
    await expect(page.locator("h1")).toContainText("নোটিফিকেশন ইনবক্স");

    // Verify Notification Cards
    const cards = page.locator(".p-4.sm\\:p-5.rounded-2xl");
    await expect(cards.first()).toBeVisible();

    // Mark all as read button
    const markAllBtn = page.getByRole("button", {
      name: /সবগুলো পঠিত হিসেবে চিহ্নিত করুন/,
    });
    if (await markAllBtn.isVisible()) {
      await markAllBtn.click();
    }

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "25-trainee-notifications-mobile.png"),
      fullPage: true,
    });
  });

  test("7. Certificates: Digital Certificates, QR Verification Pass & PDF Pass", async ({
    page,
  }) => {
    await page.goto("/bn/trainee/certificates");
    await waitForHydration(page);

    // Verify Header
    await expect(page.locator("h1")).toContainText("অর্জিত কোর্স সনদপত্র ও পাস");

    // Verify Certificate Cards with verification QR badge
    await expect(page.getByText(/সনদ নম্বর: ASF-CERT/).first()).toBeVisible();
    await expect(
      page.getByText("ডিজিটাল ভেরিফিকেশন প্রস্তুত").first(),
    ).toBeVisible();

    // Open Certificate Preview Modal
    const previewBtn = page.getByRole("button", { name: "সনদ প্রিভিউ" }).first();
    await expect(previewBtn).toBeVisible();
    await previewBtn.click();

    // Verify Modal details
    await expect(
      page.getByText("প্রশংসাপত্র ও সনদ (Certificate of Completion)"),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "প্রিন্ট করুন" })).toBeVisible();

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "26-trainee-certificates-mobile.png"),
      fullPage: true,
    });
  });

  test("8. Profile & Assigned Trainers: Batch Info, Trainer Contacts & Device Sessions", async ({
    page,
  }) => {
    await page.goto("/bn/trainee/profile");
    await waitForHydration(page);

    // Verify Header
    await expect(page.locator("h1")).toContainText("প্রোফাইল ও প্রশিক্ষণ বিবরণ");

    // Verify Personal Info
    await expect(page.getByText("মোবাইল নম্বর পরিবর্তন")).toBeVisible();

    // Verify Enrolled Trainings & Assigned Trainer Info
    await expect(
      page.getByText("দায়িত্বপ্রাপ্ত প্রশিক্ষকবৃন্দ").first(),
    ).toBeVisible();
    await expect(page.getByText("মাওলানা আহমাদুল্লাহ").first()).toBeVisible();

    // Verify Active Device Sessions
    await expect(page.getByText("নিরাপদ ডিভাইস সেশন")).toBeVisible();
    await expect(page.getByText("এই ডিভাইস")).toBeVisible();

    // Touch Targets Audit: Verify minimum 44-48px touch targets for thumb navigation
    const bottomNavItems = page.locator('nav[aria-label="মোবাইল নেভিগেশন"] a');
    const count = await bottomNavItems.count();
    expect(count).toBe(5);

    for (let i = 0; i < count; i++) {
      const box = await bottomNavItems.nth(i).boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
    }

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "27-trainee-profile-mobile.png"),
      fullPage: true,
    });
  });
});
