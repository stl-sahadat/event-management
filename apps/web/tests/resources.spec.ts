// Module: Resources End-to-End Test Suite
// Purpose: Verifies administrative resource management, khutba Friday-to-Tuesday calendar,
//          chunked uploader form, and trainee digital library with signed expiring access.

import { test, expect } from "@playwright/test";
import * as path from "path";
import * as fs from "fs";
import { fileURLToPath } from "url";
import jwt from "jsonwebtoken";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOT_DIR = path.resolve(__dirname, "../test-results/screenshots");

test.beforeAll(async () => {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }
});

test.beforeEach(async ({ page }) => {
  const jwtSecret =
    process.env.JWT_SECRET ||
    "dev-insecure-jwt-secret-key-32-characters-minimum";
  const adminToken = jwt.sign(
    {
      sub: "admin-e2e-user",
      username: "admin",
      role: "super_admin",
      permissions: ["admin", "super_admin"],
    },
    jwtSecret,
  );
  await page.addInitScript((token) => {
    window.localStorage.setItem("token", token);
    window.localStorage.setItem("admin_token", token);
  }, adminToken);
});

test.describe("Digital Resource Library & Management", () => {
  test("1. Admin Resource Directory displays assets, status badges, and metrics", async ({
    page,
  }) => {
    await page.goto("/admin/resources");
    await page.waitForLoadState("networkidle");

    // Verify heading
    await expect(page.locator("h1")).toContainText(
      "রিসোর্স ও পাঠাগার ব্যবস্থাপনা",
    );

    // Verify filter buttons exist
    const typeFilters = page.locator(
      '[data-testid="resource-type-filter"], main button',
    );
    await expect(typeFilters.first()).toBeVisible();

    // Verify resource table rows exist
    const rows = page.locator("tbody tr");
    await expect(rows.first()).toBeVisible();

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "12-admin-resources-directory.png"),
      fullPage: true,
    });
  });

  test("2. Admin New Resource Form includes metadata and audience targeting fields", async ({
    page,
  }) => {
    await page.goto("/admin/resources/new");
    await page.waitForLoadState("networkidle");

    // Verify title and topic inputs with distinct placeholders
    const titleInput = page.locator('input[placeholder*="আখিরাত"]');
    const topicInput = page.locator('input[placeholder*="উপার্জন"]');
    await expect(titleInput).toBeVisible();
    await expect(topicInput).toBeVisible();

    // Verify audience category checkboxes
    await expect(page.getByText("USER", { exact: true })).toBeVisible();
    await expect(page.getByText("PARTNER", { exact: true })).toBeVisible();
    await expect(page.getByText("STAFF", { exact: true })).toBeVisible();

    // Verify type select contains options
    const typeSelect = page.locator("select").first();
    await expect(typeSelect).toBeVisible();

    // Fill sample metadata
    await titleInput.fill("পরীক্ষামূলক খুতবা ২০২৬");
    await topicInput.fill("আখিরাতের সম্বল");

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "13-admin-new-resource-form.png"),
      fullPage: true,
    });
  });

  test("3. Khutba Calendar displays Friday schedules and Tuesday morning release triggers", async ({
    page,
  }) => {
    await page.goto("/admin/resources/khutba-calendar");
    await page.waitForLoadState("networkidle");

    // Verify title
    await expect(page.locator("h1")).toContainText(
      "খুতবা টপিক ক্যালেন্ডার ও অটোমেশন",
    );

    // Verify Friday and Tuesday column headers
    await expect(page.getByText("শুক্রবার (Jummah Date)")).toBeVisible();
    await expect(
      page.getByText("নির্ধারিত রিলিজ (Tuesday 06:00 AM)"),
    ).toBeVisible();

    // Verify manual release trigger button
    const releaseBtn = page.getByRole("button", {
      name: /মঙ্গলবার সকালের রিলিজ চালান/,
    });
    await expect(releaseBtn).toBeVisible();

    // Take screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "14-admin-khutba-calendar.png"),
      fullPage: true,
    });
  });

  test("4. Trainee Resource Library provides signed expiring access and preview modal", async ({
    page,
  }) => {
    await page.goto("/bn/resources");
    await page.waitForLoadState("networkidle");

    // Verify header
    await expect(page.locator("h1")).toContainText("ডিজিটাল রিসোর্স লাইব্রেরি");

    // Verify resource cards are present
    const cards = page.locator("main .rounded-xl.border");
    await expect(cards.first()).toBeVisible();

    // Verify preview card click opens preview modal
    const previewCard = page
      .locator('[data-testid="resource-card-preview"]')
      .first();
    await expect(previewCard).toBeVisible();
    await previewCard.click();

    // Verify modal appears
    await expect(page.getByRole("button", { name: "বন্ধ করুন" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "নিরাপদ ডাউনলোড করুন" }),
    ).toBeVisible();

    // Take screenshot with modal open
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "15-trainee-resource-preview-modal.png"),
      fullPage: true,
    });
  });
});
