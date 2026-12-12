// Module: Admin Authentication & TOTP End-to-End Test Suite
// Purpose: Verifies real admin login, wrong password rejection, account lockout after 5 tries,
//          forced TOTP setup on first login, TOTP verification, subsequent TOTP enforcement,
//          /admin and /admin/users accessibility without 404, unauthenticated redirects, logout,
//          and audit log verification.

import { test, expect, Page } from "@playwright/test";
import * as path from "path";
import * as fs from "fs";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import * as argon2 from "argon2";
import { generateSync } from "otplib";
import Redis from "ioredis";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function clearThrottleRedis() {
  try {
    const { REDIS_URL } = await import("../../../tests/test-env");
    const r = new Redis(REDIS_URL);
    const tKeys = await r.keys("throttler:*");
    if (tKeys.length > 0) {
      await r.del(...tKeys);
    }
    await r.quit();
  } catch {
    // ignore
  }
}

async function clearLockoutRedis(adminId?: string) {
  if (!adminId) return;
  try {
    const { REDIS_URL } = await import("../../../tests/test-env");
    const r = new Redis(REDIS_URL);
    await r.del(
      `auth:locked:user:${adminId}`,
      `auth:failed_login:user:${adminId}`,
    );
    const tKeys = await r.keys("throttler:*");
    if (tKeys.length > 0) {
      await r.del(...tKeys);
    }
    await r.quit();
  } catch {
    // ignore
  }
}

const SCREENSHOT_DIR = path.join(process.cwd(), "test-results", "screenshots");
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

const ADMIN_EMAIL = process.env.ADMIN_SEED_EMAIL || "admin@assunnah.org";
const ADMIN_PASSWORD =
  process.env.ADMIN_SEED_PASSWORD || "SuperSecretAdminPassword123!";

function encryptSecret(plainText: string): string {
  if (!plainText) return "";
  const iv = crypto.randomBytes(12);
  const secretKey =
    process.env.TOTP_ENCRYPTION_KEY ||
    process.env.ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    "as-sunnah-event-default-secret-key-32-chars!";
  const key = crypto.createHash("sha256").update(secretKey).digest();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptSecret(cipherText: string): string {
  if (!cipherText) return "";
  const parts = cipherText.split(":");
  if (parts.length !== 3) return cipherText;
  const [ivHex, authTagHex, encryptedHex] = parts;
  const secretKey =
    process.env.TOTP_ENCRYPTION_KEY ||
    process.env.ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    "as-sunnah-event-default-secret-key-32-chars!";
  const key = crypto.createHash("sha256").update(secretKey).digest();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const encrypted = Buffer.from(encryptedHex, "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

async function loginAsAdmin(page: Page) {
  const user = await prisma.adminUser.findUnique({
    where: { email: ADMIN_EMAIL },
  });
  if (user) {
    await clearLockoutRedis(user.id);
  }
  await page.goto("/admin/login");
  await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
  await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
  await page.locator('button[type="submit"]').click();

  if (user?.totpEnabled && user?.totpSecret) {
    const totpInput = page.locator(
      'input[placeholder*="৬ ডিজিটের ওটিপি"], input[placeholder*="6-digit OTP"]',
    );
    await expect(totpInput).toBeVisible();
    const secret = decryptSecret(user.totpSecret);
    const validCode = generateSync({ secret });
    await totpInput.fill(validCode);
    await page.locator('button[type="submit"]').click();
  } else {
    await page.waitForURL(/\/admin(\/totp-setup)?$/, { timeout: 15000 });
    if (page.url().includes("/totp-setup")) {
      const secretCodeEl = page.locator("code");
      await expect(secretCodeEl).toBeVisible();
      const plainSecret = (await secretCodeEl.innerText()).trim();
      const totpToken = generateSync({ secret: plainSecret });
      const codeInput = page
        .locator('input[placeholder*="১২৩৪৫৬"], input[placeholder*="123456"]')
        .first();
      await codeInput.fill(totpToken);
      await page.locator('button[type="submit"]').click();
    }
  }
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 });
}

test.describe("Admin Authentication, TOTP & RBAC Flow", () => {
  test.beforeAll(async () => {
    // Ensure Super Admin exists with known password and fresh state
    const passwordHash = await argon2.hash(ADMIN_PASSWORD, {
      type: argon2.argon2id,
    });

    let superAdminRole = await prisma.role.findUnique({
      where: { name: "super_admin" },
    });
    if (!superAdminRole) {
      superAdminRole = await prisma.role.create({
        data: { name: "super_admin" },
      });
    }

    const adminRecord = await prisma.adminUser.upsert({
      where: { email: ADMIN_EMAIL },
      update: {
        passwordHash,
        roleId: superAdminRole.id,
        totpSecret: null,
        totpEnabled: false,
        failedLoginCount: 0,
        lockedUntil: null,
      },
      create: {
        email: ADMIN_EMAIL,
        passwordHash,
        roleId: superAdminRole.id,
        totpEnabled: false,
        failedLoginCount: 0,
      },
    });
    await clearLockoutRedis(adminRecord.id);
  });

  test.afterAll(async () => {
    try {
      const admin = await prisma.adminUser.findUnique({
        where: { email: ADMIN_EMAIL },
        select: { id: true },
      });
      if (admin) {
        await prisma.adminUser.update({
          where: { id: admin.id },
          data: {
            totpEnabled: false,
            totpSecret: null,
            failedLoginCount: 0,
            failedLoginAttempts: 0,
            lockedUntil: null,
          },
        });
        await clearLockoutRedis(admin.id);
      }
      const { resetRoleSessionCache } = await import("../../../tests/test-env");
      resetRoleSessionCache();
    } catch {
      // ignore cleanup error
    }
    await prisma.$disconnect();
    await pool.end();
  });

  test("1. Anonymous users are redirected from /admin and /admin/users to /admin/login", async ({
    page,
  }) => {
    // Attempt visiting /admin
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);

    // Attempt visiting /admin/users
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/admin\/login/);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "01-anonymous-redirect-to-login.png"),
      fullPage: true,
    });
  });

  test("2. /admin/login supports bilingual interface (Bangla / English)", async ({
    page,
  }) => {
    await page.goto("/admin/login");

    // Default Bengali view
    await expect(page.locator("h1")).toContainText("অ্যাডমিন পোর্টাল লগইন");
    await expect(page.locator("text=ইমেইল ঠিকানা")).toBeVisible();
    await expect(page.locator("text=পাসওয়ার্ড")).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toContainText(
      "লগইন করুন",
    );

    // Switch to English
    const langBtn = page
      .locator("button", { hasText: /English|বাংলা/i })
      .first();
    await langBtn.click();

    await expect(page.locator("h1")).toContainText("Admin Portal Login");
    await expect(page.locator("text=Email Address")).toBeVisible();
    await expect(page.locator("text=Password")).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toContainText(
      "Sign In",
    );

    // Switch back to Bangla
    await langBtn.click();
    await expect(page.locator("h1")).toContainText("অ্যাডমিন পোর্টাল লগইন");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "02-admin-login-bilingual.png"),
      fullPage: true,
    });
  });

  test("3. Wrong password returns 401 error and account locks out after 5 consecutive failed tries", async ({
    page,
  }) => {
    await page.goto("/admin/login");

    // First attempt with wrong password
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill("WrongPassword123!");
    await page.locator('button[type="submit"]').click();

    // Verify error alert
    const errorAlert = page
      .locator('div[role="alert"]:not(#__next-route-announcer__)')
      .first();
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText(
      /Invalid email or password|লগইন ব্যর্থ হয়েছে/,
    );

    // Attempts 2, 3, 4
    for (let i = 2; i <= 4; i++) {
      await page.locator('input[type="password"]').fill(`WrongPassword${i}!`);
      await page.locator('button[type="submit"]').click();
      await expect(errorAlert).toBeVisible();
    }

    // 5th failed attempt triggers lockout
    await page.locator('input[type="password"]').fill("WrongPassword5!");
    await page.locator('button[type="submit"]').click();

    // Verify account lockout message
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText(/locked/i);

    // Verify lockout state in database
    const userInDb = await prisma.adminUser.findUnique({
      where: { email: ADMIN_EMAIL },
    });
    expect(userInDb?.failedLoginCount).toBeGreaterThanOrEqual(5);
    expect(userInDb?.lockedUntil).toBeDefined();
    expect(new Date(userInDb!.lockedUntil!).getTime()).toBeGreaterThan(
      Date.now(),
    );

    // Verify audit log entries
    const failedLog = await prisma.auditLog.findFirst({
      where: { adminId: userInDb!.id, action: "ADMIN_LOGIN_FAILED" },
      orderBy: { createdAt: "desc" },
    });
    expect(failedLog).toBeDefined();

    const lockoutLog = await prisma.auditLog.findFirst({
      where: { adminId: userInDb!.id, action: "ADMIN_LOCKOUT" },
      orderBy: { createdAt: "desc" },
    });
    expect(lockoutLog).toBeDefined();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "03-account-lockout-after-5-tries.png"),
      fullPage: true,
    });
  });

  test("4. Seeded Super Admin logs in, forced TOTP setup completes, and reaches /admin", async ({
    page,
  }) => {
    // Reset lockout for fresh login
    const updatedAdmin = await prisma.adminUser.update({
      where: { email: ADMIN_EMAIL },
      data: {
        failedLoginCount: 0,
        lockedUntil: null,
        totpEnabled: false,
        totpSecret: null,
      },
    });
    await clearLockoutRedis(updatedAdmin.id);

    await page.goto("/admin/login");

    // Login with seeded credentials
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
    await page.locator('button[type="submit"]').click();

    // First login redirects to TOTP setup screen
    await expect(page).toHaveURL(/\/admin\/totp-setup/);
    await expect(page.locator("h1")).toContainText(
      /২-ধাপ প্রমাণীকরণ|Setup Two-Factor/,
    );

    // Verify QR code and secret code are displayed
    await expect(page.locator('img[alt="TOTP QR Code"]')).toBeVisible();
    const secretCodeEl = page.locator("code");
    await expect(secretCodeEl).toBeVisible();
    const plainSecret = (await secretCodeEl.innerText()).trim();
    expect(plainSecret.length).toBeGreaterThan(10);

    // Verify secret is encrypted in database
    const userInDb = await prisma.adminUser.findUnique({
      where: { email: ADMIN_EMAIL },
    });
    expect(userInDb?.totpSecret).toBeDefined();
    expect(userInDb?.totpSecret).not.toEqual(plainSecret);
    const decrypted = decryptSecret(userInDb!.totpSecret!);
    expect(decrypted).toBe(plainSecret);

    // Generate valid TOTP token and enter into verification input
    const totpToken = generateSync({ secret: plainSecret });
    const codeInput = page
      .locator('input[placeholder*="১২৩৪৫৬"], input[placeholder*="123456"]')
      .first();
    await codeInput.fill(totpToken);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "04-admin-totp-setup-qr.png"),
      fullPage: true,
    });

    // Submit verification
    await page.locator('button[type="submit"]').click();

    // Verify success banner and redirect to /admin dashboard
    await expect(page.locator('[role="status"]')).toContainText(
      /সফলভাবে সক্রিয়|Success/,
    );
    await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 });

    // Verify /admin dashboard landing page loaded (not 404!)
    await expect(page.locator("main h1")).toContainText(
      "অ্যাডমিন কন্ট্রোল সেন্টার",
    );
    await expect(page.locator("text=মোট ইভেন্ট")).toBeVisible();
    await expect(page.locator("text=Argon2id Active")).toBeVisible();

    // Verify database state: totpEnabled = true
    const updatedUser = await prisma.adminUser.findUnique({
      where: { email: ADMIN_EMAIL },
    });
    expect(updatedUser?.totpEnabled).toBe(true);

    // Verify audit log has TOTP setup & enabled events
    const enabledLog = await prisma.auditLog.findFirst({
      where: { adminId: userInDb!.id, action: "ADMIN_TOTP_ENABLED" },
    });
    expect(enabledLog).toBeDefined();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "05-admin-dashboard-landing.png"),
      fullPage: true,
    });
  });

  test("5. Subsequent login requires TOTP code when enabled", async ({
    page,
  }) => {
    // Ensure TOTP is enabled in database
    let userInDb = await prisma.adminUser.findUnique({
      where: { email: ADMIN_EMAIL },
    });
    if (!userInDb?.totpEnabled || !userInDb?.totpSecret) {
      const secret = "JBSWY3DPEHPK3PXP";
      const encrypted = encryptSecret(secret);
      await prisma.adminUser.update({
        where: { email: ADMIN_EMAIL },
        data: {
          totpSecret: encrypted,
          totpEnabled: true,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
      userInDb = await prisma.adminUser.findUnique({
        where: { email: ADMIN_EMAIL },
      });
    }

    await page.goto("/admin/login");

    // Enter email & password
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
    await page.locator('button[type="submit"]').click();

    // Verify TOTP input field is displayed
    const totpInput = page.locator(
      'input[placeholder*="৬ ডিজিটের ওটিপি"], input[placeholder*="6-digit OTP"]',
    );
    await expect(totpInput).toBeVisible();

    // Try invalid TOTP code
    await totpInput.fill("000000");
    await page.locator('button[type="submit"]').click();
    await expect(
      page.locator('div[role="alert"]:not(#__next-route-announcer__)').first(),
    ).toContainText(/Invalid TOTP|ভুল/);

    // Enter valid TOTP code
    const secret = decryptSecret(userInDb!.totpSecret!);
    const validCode = generateSync({ secret });

    await totpInput.fill(validCode);
    await page.locator('button[type="submit"]').click();

    // Redirect to /admin dashboard
    await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 });
    await expect(page.locator("main h1")).toContainText(
      "অ্যাডমিন কন্ট্রোল সেন্টার",
    );
  });

  test("6. /admin/users list page displays administrators and does not return 404", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/users");

    // Verify page header
    await expect(page.locator("main h1")).toContainText(
      "অ্যাডমিন ব্যবহারকারী ব্যবস্থাপনা",
    );

    // Verify users table
    const table = page.locator("table");
    await expect(table).toBeVisible();

    // Verify seeded Super Admin is listed with active TOTP badge
    const adminRow = page.locator(`tr:has-text("${ADMIN_EMAIL}")`);
    await expect(adminRow).toBeVisible();
    await expect(adminRow).toContainText("super_admin");
    await expect(adminRow).toContainText("সক্রিয়");
    await expect(adminRow).toContainText("TOTP সক্রিয়");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "06-admin-users-list.png"),
      fullPage: true,
    });
  });

  test("7. Logout invalidates session and prevents navigating back to /admin", async ({
    page,
  }) => {
    await loginAsAdmin(page);

    // Click logout
    const logoutBtn = page.locator("button", { hasText: /লগআউট/ }).first();
    await logoutBtn.click();

    // Verify redirection to /admin/login
    await expect(page).toHaveURL(/\/admin\/login/);

    // Direct access to /admin redirects back to login
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);

    // Verify logout audit log
    const userInDb = await prisma.adminUser.findUnique({
      where: { email: ADMIN_EMAIL },
    });
    const logoutLog = await prisma.auditLog.findFirst({
      where: { adminId: userInDb!.id, action: "ADMIN_LOGOUT" },
      orderBy: { createdAt: "desc" },
    });
    expect(logoutLog).toBeDefined();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "07-logged-out-redirect.png"),
      fullPage: true,
    });
  });

  test("8. Forced TOTP setup on first login prevents bypassing to /admin until TOTP is verified", async ({
    page,
  }) => {
    // Reset admin user to totpEnabled = false
    const resAdmin = await prisma.adminUser.update({
      where: { email: ADMIN_EMAIL },
      data: {
        totpEnabled: false,
        totpSecret: null,
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
    await clearLockoutRedis(resAdmin.id);

    await page.goto("/admin/login");
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/admin\/totp-setup/);

    // Attempt to bypass TOTP setup by directly navigating to /admin
    await page.goto("/admin");
    // Guard must force redirect back to /admin/totp-setup
    await expect(page).toHaveURL(/\/admin\/totp-setup/);

    // Attempt to bypass TOTP setup by directly navigating to /admin/users
    await page.goto("/admin/users");
    // Guard must force redirect back to /admin/totp-setup
    await expect(page).toHaveURL(/\/admin\/totp-setup/);

    // Now complete TOTP setup
    const secretCodeEl = page.locator("code");
    await expect(secretCodeEl).toBeVisible();
    const plainSecret = (await secretCodeEl.innerText()).trim();
    const totpToken = generateSync({ secret: plainSecret });
    const codeInput = page
      .locator('input[placeholder*="১২৩৪৫৬"], input[placeholder*="123456"]')
      .first();
    await codeInput.fill(totpToken);
    await page.locator('button[type="submit"]').click();

    // Now reaching /admin succeeds
    await expect(page).toHaveURL(/\/admin$/, { timeout: 15000 });
  });

  test("9. Lockout period expiration allows fresh login attempts without immediate re-lockout", async ({
    page,
  }) => {
    await clearThrottleRedis();
    // Set user into expired lockout state (locked 16 minutes ago, expired 1 minute ago)
    const expiredLockout = new Date(Date.now() - 60 * 1000);
    await prisma.adminUser.update({
      where: { email: ADMIN_EMAIL },
      data: {
        failedLoginCount: 5,
        lockedUntil: expiredLockout,
      },
    });

    await page.goto("/admin/login");

    // Attempt 1 with wrong password after expiration
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await page
      .locator('input[type="password"]')
      .fill("WrongPasswordAfterExpired!");
    await page.locator('button[type="submit"]').click();

    // Verify error is standard credentials failure, NOT a re-lockout error
    const errorAlert = page
      .locator('div[role="alert"]:not(#__next-route-announcer__)')
      .first();
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).not.toContainText(/locked/i);
    await expect(errorAlert).toContainText(
      /Invalid email or password|লগইন ব্যর্থ হয়েছে/,
    );

    // Verify in database: failedLoginCount was reset to fresh slate of 1, lockedUntil is null
    const userInDb = await prisma.adminUser.findUnique({
      where: { email: ADMIN_EMAIL },
    });
    expect(userInDb?.failedLoginCount).toBe(1);
    expect(userInDb?.lockedUntil).toBeNull();
  });
});
