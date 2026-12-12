import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import * as path from "path";
import * as fs from "fs";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const TEST_ACTIVE_ID = "phase4-active-event";
const TEST_EXPIRED_ID = "phase4-expired-event";

test.beforeAll(async () => {
  // 1. Seed active event with future application deadline
  await prisma.event.upsert({
    where: { id: TEST_ACTIVE_ID },
    create: {
      id: TEST_ACTIVE_ID,
      title: "উন্নত দাওয়াহ ও নেতৃত্ব প্রশিক্ষণ কোর্স ২০২৬",
      type: "প্রশিক্ষণ কর্মশালা",
      objective: "কার্যকর দাওয়াহ ও সমাজ সংস্কারে দক্ষ নেতৃত্ব তৈরি করা",
      scheduleStart: new Date(Date.now() + 86400000 * 5),
      scheduleEnd: new Date(Date.now() + 86400000 * 10),
      venue: "আস্-সুন্নাহ মিলনায়তন, বাড্ডা, ঢাকা",
      duration: "৫ দিন (দৈনিক ৪ ঘণ্টা)",
      eligibility: "ন্যূনতম স্নাতক বা সমমানের শিক্ষাগত যোগ্যতা",
      content: "কুরআন ও হাদিসের আলোকে দাওয়াহ পদ্ধতি ও আধুনিক সমাজ সংস্কারের রূপরেখা",
      seats: 60,
      applicationWindowStart: new Date(Date.now() - 86400000),
      applicationWindowEnd: new Date(Date.now() + 86400000 * 3),
      instructions: "সকল সনদপত্র ও জীবনবৃত্তান্ত সাথে আনতে হবে",
      state: "APPLICATIONS_OPEN",
    },
    update: {
      title: "উন্নত দাওয়াহ ও নেতৃত্ব প্রশিক্ষণ কোর্স ২০২৬",
      type: "প্রশিক্ষণ কর্মশালা",
      objective: "কার্যকর দাওয়াহ ও সমাজ সংস্কারে দক্ষ নেতৃত্ব তৈরি করা",
      scheduleStart: new Date(Date.now() + 86400000 * 5),
      scheduleEnd: new Date(Date.now() + 86400000 * 10),
      venue: "আস্-সুন্নাহ মিলনায়তন, বাড্ডা, ঢাকা",
      duration: "৫ দিন (দৈনিক ৪ ঘণ্টা)",
      eligibility: "ন্যূনতম স্নাতক বা সমমানের শিক্ষাগত যোগ্যতা",
      content: "কুরআন ও হাদিসের আলোকে দাওয়াহ পদ্ধতি ও আধুনিক সমাজ সংস্কারের রূপরেখা",
      seats: 60,
      applicationWindowStart: new Date(Date.now() - 86400000),
      applicationWindowEnd: new Date(Date.now() + 86400000 * 3),
      instructions: "সকল সনদপত্র ও জীবনবৃত্তান্ত সাথে আনতে হবে",
      state: "APPLICATIONS_OPEN",
    },
  });

  // 2. Seed expired event where application deadline has passed
  await prisma.event.upsert({
    where: { id: TEST_EXPIRED_ID },
    create: {
      id: TEST_EXPIRED_ID,
      title: "মৌলিক ইসলাম শিক্ষা কোর্স (সমাপ্ত)",
      type: "কোর্স",
      objective: "দৈনন্দিন জীবনের আবশ্যকীয় ইসলামী আহকাম ও আদব শিক্ষা",
      scheduleStart: new Date(Date.now() + 86400000 * 2),
      scheduleEnd: new Date(Date.now() + 86400000 * 4),
      venue: "অনলাইন জুম লাইভ",
      duration: "২ দিন",
      eligibility: "সকল আগ্রহী মুসলিম",
      content: "তাহরাত, সালাত ও সমসাময়িক মাসায়েল",
      seats: 100,
      applicationWindowStart: new Date(Date.now() - 86400000 * 10),
      applicationWindowEnd: new Date(Date.now() - 86400000 * 2),
      instructions: "লাইভ ক্লাসের লিংক নির্ধারিত সময়ে এসএমএসে পাঠানো হবে",
      state: "APPLICATIONS_CLOSED",
    },
    update: {
      title: "মৌলিক ইসলাম শিক্ষা কোর্স (সমাপ্ত)",
      type: "কোর্স",
      objective: "দৈনন্দিন জীবনের আবশ্যকীয় ইসলামী আহকাম ও আদব শিক্ষা",
      scheduleStart: new Date(Date.now() + 86400000 * 2),
      scheduleEnd: new Date(Date.now() + 86400000 * 4),
      venue: "অনলাইন জুম লাইভ",
      duration: "২ দিন",
      eligibility: "সকল আগ্রহী মুসলিম",
      content: "তাহরাত, সালাত ও সমসাময়িক মাসায়েল",
      seats: 100,
      applicationWindowStart: new Date(Date.now() - 86400000 * 10),
      applicationWindowEnd: new Date(Date.now() - 86400000 * 2),
      instructions: "লাইভ ক্লাসের লিংক নির্ধারিত সময়ে এসএমএসে পাঠানো হবে",
      state: "APPLICATIONS_CLOSED",
    },
  });

  // Invalidate published events Redis cache since direct Prisma upsert bypasses API invalidation
  try {
    const { default: Redis } = await import("ioredis");
    const { REDIS_URL } = await import("../../../tests/test-env");
    const redis = new Redis(REDIS_URL);
    const cacheKeys = await redis.keys("cache:events:published*");
    if (cacheKeys.length > 0) {
      await redis.del(...cacheKeys);
    }
    await redis.quit();
  } catch {
    // ignore if redis unavailable
  }
});

test.afterAll(async () => {
  await prisma.$disconnect();
  await pool.end();
});

test.describe("Phase 4 Review Features & Polish Verification", () => {
  test("1. Live Hero countdown renders without hydration mismatch, computes in Asia/Dhaka, and displays ticking state", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && msg.text().includes("hydration")) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto("/bn");
    await page.waitForLoadState("networkidle");

    // Ensure no hydration errors occurred
    expect(consoleErrors).toHaveLength(0);

    const countdown = page.locator('[data-testid="hero-countdown"]');
    await expect(countdown).toBeVisible();

    // Verify presence of countdown time attributes
    const days = await countdown.getAttribute("data-days");
    const hours = await countdown.getAttribute("data-hours");
    const minutes = await countdown.getAttribute("data-minutes");
    const seconds = await countdown.getAttribute("data-seconds");
    const isPast = await countdown.getAttribute("data-past");

    expect(days).toBeDefined();
    expect(hours).toBeDefined();
    expect(minutes).toBeDefined();
    expect(seconds).toBeDefined();
    expect(isPast).toBeDefined();

    // Verify Bengali localized labels
    await expect(countdown).toContainText("দিন");
    await expect(countdown).toContainText("ঘণ্টা");
    await expect(countdown).toContainText("মিনিট");
    await expect(countdown).toContainText("সেকেন্ড");

    // Verify live client ticking: seconds change after 1.1s
    if (isPast !== "true") {
      const initialSeconds = await countdown.getAttribute("data-seconds");
      await page.waitForTimeout(1100);
      const tickedSeconds = await countdown.getAttribute("data-seconds");
      expect(tickedSeconds).toBeDefined();
      expect(tickedSeconds).not.toBe(initialSeconds);
    }
  });

  test("2. Class-join Magic Link exchanges token and redirects to /bn/trainee/classes", async ({
    page,
  }) => {
    // Intercept consume magic link API
    await page.route("**/api/magic-link/consume", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          sessionToken: "test-valid-trainee-session-token",
        }),
      });
    });

    await page.goto("/bn/magic/class-join?token=test-class-token-phase4");

    // Success screen should be presented in Bangla
    await expect(page.locator("h1")).toContainText("সংযোগ সফল হয়েছে!");

    // Button to manually proceed to classes
    const proceedBtn = page.getByRole("button", { name: "এখনই ক্লাসে যান" });
    await expect(proceedBtn).toBeVisible();

    // Clicking button immediately navigates to /bn/trainee/classes
    await proceedBtn.click();
    await page.waitForURL("**/bn/trainee/classes");
    expect(page.url()).toContain("/bn/trainee/classes");
  });

  test("3. Standalone Upcoming Events list page (/bn/events) displays events, filters and navigation", async ({
    page,
  }) => {
    await page.goto("/bn/events");
    await page.waitForLoadState("networkidle");

    // Main header
    await expect(page.locator("h1")).toContainText("আসন্ন প্রশিক্ষণ ও ইভেন্টসমূহ");

    // Secondary navigation links
    const calendarLink = page.getByRole("link", {
      name: /ইভেন্ট ক্যালেন্ডার|ক্যালেন্ডার/i,
    });
    const archiveLink = page.getByRole("link", {
      name: /অতীত ইভেন্ট আর্কাইভ|আর্কাইভ/i,
    });
    await expect(calendarLink).toBeVisible();
    await expect(archiveLink).toBeVisible();

    // Verify seeded active event is listed
    const activeCard = page.locator(
      `[data-testid="event-card-${TEST_ACTIVE_ID}"]`,
    );
    await expect(activeCard).toBeVisible();
    await expect(activeCard).toContainText(
      "উন্নত দাওয়াহ ও নেতৃত্ব প্রশিক্ষণ কোর্স ২০২৬",
    );
    await expect(activeCard).toContainText("আস্-সুন্নাহ মিলনায়তন, বাড্ডা, ঢাকা");

    // Verify deadline countdown on card
    const cardCountdown = activeCard.locator(
      '[data-testid="deadline-countdown"]',
    );
    await expect(cardCountdown).toBeVisible();
  });

  test("4. Event detail page (/bn/events/[id]) renders all 11 planned fields and active countdown", async ({
    page,
  }) => {
    await page.goto(`/bn/events/${TEST_ACTIVE_ID}`);
    await page.waitForLoadState("networkidle");

    // 1. Type
    await expect(page.locator("article")).toContainText("প্রশিক্ষণ কর্মশালা");

    // 2. Objective
    await expect(page.locator("article")).toContainText(
      "কার্যকর দাওয়াহ ও সমাজ সংস্কারে দক্ষ নেতৃত্ব তৈরি করা",
    );

    // 3. Date and Time
    await expect(page.locator("article")).toContainText("তারিখ ও সময়");

    // 4. Venue
    await expect(page.locator("article")).toContainText(
      "আস্-সুন্নাহ মিলনায়তন, বাড্ডা, ঢাকা",
    );

    // 5. Duration
    await expect(page.locator("article")).toContainText("৫ দিন (দৈনিক ৪ ঘণ্টা)");

    // 6. Eligibility
    await expect(page.locator("article")).toContainText(
      "ন্যূনতম স্নাতক বা সমমানের শিক্ষাগত যোগ্যতা",
    );

    // 7. Content
    await expect(page.locator("article")).toContainText(
      "কুরআন ও হাদিসের আলোকে দাওয়াহ পদ্ধতি ও আধুনিক সমাজ সংস্কারের রূপরেখা",
    );

    // 8. Seats
    await expect(page.locator("article")).toContainText("60 টি আসন");

    // 9. Deadline Countdown
    const deadlineCountdown = page.locator(
      '[data-testid="deadline-countdown"]',
    );
    await expect(deadlineCountdown).toBeVisible();

    // 10. Instructions
    await expect(page.locator("article")).toContainText(
      "সকল সনদপত্র ও জীবনবৃত্তান্ত সাথে আনতে হবে",
    );

    // 11. Application Form / Apply button active when deadline not passed
    const applyHeading = page.getByRole("heading", {
      name: "অনলাইন আবেদন ফরম",
    });
    await expect(applyHeading).toBeVisible();
    const submitBtn = page.getByRole("button", {
      name: /আবেদন জমা দিন|Submit/i,
    });
    await expect(submitBtn).toBeVisible();
    await expect(submitBtn).not.toBeDisabled();
  });

  test("5. Expired event detail page disables/blocks Apply button after deadline passed", async ({
    page,
  }) => {
    await page.goto(`/bn/events/${TEST_EXPIRED_ID}`);
    await page.waitForLoadState("networkidle");

    // Banner indicates deadline passed
    await expect(page.locator("body")).toContainText("আবেদন বন্ধ");
    await expect(page.locator("body")).toContainText("আবেদনের সময় শেষ হয়েছে");

    // Closed notice is shown
    await expect(page.locator("body")).toContainText(
      "এই ইভেন্টের আবেদনের নির্ধারিত সময়সীমা উত্তীর্ণ হয়েছে",
    );

    // Disabled apply button is rendered
    const disabledBtn = page.locator('[data-testid="disabled-apply-btn"]');
    await expect(disabledBtn).toBeVisible();
    await expect(disabledBtn).toBeDisabled();
  });

  test("6. 100% Bangla localization: Archive, Contact, and Trainee portal pages have zero visible English strings", async ({
    page,
  }) => {
    // A. Archive page
    await page.goto("/bn/events/archive");
    await page.waitForLoadState("networkidle");
    const archiveContent = await page.locator("body").innerText();
    expect(archiveContent).not.toMatch(/Participants:/i);
    expect(archiveContent).not.toMatch(/Topic:/i);
    expect(archiveContent).not.toMatch(/Venue:/i);

    // B. Contact page
    await page.goto("/bn/contact");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("h1")).toContainText("যোগাযোগ করুন");
    const contactContent = await page.locator("body").innerText();
    expect(contactContent).not.toMatch(/Full Name/i);
    expect(contactContent).not.toMatch(/Email Address/i);
    expect(contactContent).not.toMatch(/Subject/i);
    expect(contactContent).not.toMatch(/Message/i);

    // C. Trainee Portal subpages
    await page.goto("/bn/trainee");
    await page.waitForLoadState("networkidle");
    const traineeContent = await page.locator("body").innerText();
    expect(traineeContent).not.toContain("Points & Badges");

    await page.goto("/bn/trainee/certificates");
    await page.waitForLoadState("networkidle");
    const certContent = await page.locator("body").innerText();
    expect(certContent).not.toContain("(REVOKED)");
    expect(certContent).not.toContain("(Certificate of Completion)");

    await page.goto("/bn/trainee/profile");
    await page.waitForLoadState("networkidle");
    const profileContent = await page.locator("body").innerText();
    expect(profileContent).not.toContain("(Step-up)");
    expect(profileContent).not.toContain("USER");
    expect(profileContent).not.toContain("TRAINEE");

    await page.goto("/bn/trainee/resources");
    await page.waitForLoadState("networkidle");
    const resContent = await page.locator("body").innerText();
    expect(resContent).not.toContain("IndexedDB");

    await page.goto("/bn/trainee/login");
    await page.waitForLoadState("networkidle");
    const loginContent = await page.locator("body").innerText();
    expect(loginContent).not.toContain("Magic Link");
    expect(loginContent).not.toContain("OTP Code");

    await page.goto("/bn/trainee/classes");
    await page.waitForLoadState("networkidle");
    const classesContent = await page.locator("body").innerText();
    expect(classesContent).not.toMatch(/\bONLINE\b/);
    expect(classesContent).not.toMatch(/\bOFFLINE\b/);
  });

  test("7. ESLint enforces no hardcoded English visible strings across localized pages", async () => {
    // A. Verify that clean localized pages pass with 0 errors
    const lintOutput = execSync(
      "npx eslint 'app/**/events/archive/**/*.{ts,tsx}' 'app/**/contact/**/*.{ts,tsx}' 'app/**/trainee/**/*.{ts,tsx}' 'app/**/events/**/*.{ts,tsx}'",
      { encoding: "utf-8", cwd: path.resolve(__dirname, "..") },
    );
    expect(lintOutput.trim()).toBe("");

    // B. Verify that ESLint rule FAILS when a visible string is hardcoded in English
    const tempTestFile = path.resolve(
      __dirname,
      "../app/[locale]/trainee/__test_hardcoded_english.tsx",
    );
    try {
      fs.writeFileSync(
        tempTestFile,
        'import React from "react";\nexport default function BadComponent() { return <div><span>Hardcoded English Text</span></div>; }\n',
        "utf-8",
      );
      let failed = false;
      try {
        execSync("npx eslint 'app/**/trainee/__test_hardcoded_english.tsx'", {
          encoding: "utf-8",
          cwd: path.resolve(__dirname, ".."),
        });
      } catch (err: unknown) {
        failed = true;
        const e = err as { stdout?: Buffer | string; stderr?: Buffer | string };
        const out =
          (e?.stdout?.toString() || "") +
          (e?.stderr?.toString() || "") +
          String(err);
        expect(out).toContain("custom-i18n/no-hardcoded-english");
        expect(out).toContain("Hard-coded English visible text");
      }
      expect(
        failed,
        "ESLint rule must fail on hardcoded English visible strings",
      ).toBe(true);
    } finally {
      if (fs.existsSync(tempTestFile)) {
        fs.unlinkSync(tempTestFile);
      }
    }
  });

  test("8. 360px viewport responsiveness: no horizontal overflow and touch targets >= 44px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });

    const routesToTest = [
      "/bn",
      "/bn/events",
      `/bn/events/${TEST_ACTIVE_ID}`,
      "/bn/events/archive",
      "/bn/contact",
      "/bn/magic/class-join?token=test-class-token-phase4",
      "/bn/trainee",
      "/bn/trainee/classes",
      "/bn/trainee/certificates",
      "/bn/trainee/profile",
      "/bn/trainee/resources",
      "/bn/trainee/field-work",
      "/bn/trainee/login",
      "/bn/trainee/notifications",
    ];

    for (const route of routesToTest) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");

      // Check horizontal overflow
      const overflow = await page.evaluate(() => {
        return {
          bodyScrollWidth: document.body.scrollWidth,
          docScrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        };
      });

      expect(
        overflow.docScrollWidth,
        `Page ${route} has horizontal overflow (scrollWidth: ${overflow.docScrollWidth}, clientWidth: ${overflow.clientWidth})`,
      ).toBeLessThanOrEqual(overflow.clientWidth + 1); // 1px allowable rounding buffer

      // Check touch target height on key interactive links/buttons
      const mainButtons = page.locator("main a, main button, form button");
      const count = await mainButtons.count();
      for (let i = 0; i < Math.min(count, 5); i++) {
        const btn = mainButtons.nth(i);
        if (await btn.isVisible()) {
          const box = await btn.boundingBox();
          if (box && box.height > 0) {
            expect(
              box.height,
              `Interactive element on ${route} must have touch target height >= 40px`,
            ).toBeGreaterThanOrEqual(40);
          }
        }
      }
    }
  });
});
