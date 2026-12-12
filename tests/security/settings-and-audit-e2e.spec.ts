import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as argon2 from "argon2";
import Redis from "ioredis";

import { API_URL, WEB_URL, TEST_DB_URL, REDIS_URL } from "../test-env";

const DB_URL = TEST_DB_URL;

async function clearIpThrottle() {
  const redis = new Redis(REDIS_URL);
  try {
    const keys = await redis.keys("throttler:*");
    if (keys.length > 0) await redis.del(...keys);
  } finally {
    await redis.quit();
  }
}

test.describe("Admin Settings (/admin/settings) & Audit Logs (/admin/audit-logs) E2E", () => {
  let prisma: PrismaClient;
  const ts = Date.now();
  const superEmail = `e2e-set-sup-${ts}@assunnah.org`;
  const adminEmail = `e2e-set-adm-${ts}@assunnah.org`;
  const reviewerEmail = `e2e-set-rev-${ts}@assunnah.org`;
  const password = "StrongPassword123!";
  let hijriJobId = "";
  let initialNextRunAt: Date | null = null;
  let originalOffsetSetting: string | null = null;

  test.beforeAll(async () => {
    const adapter = new PrismaPg({ connectionString: DB_URL });
    prisma = new PrismaClient({ adapter });
    const pwHash = await argon2.hash(password, { type: argon2.argon2id });

    const prevOffsetRow = await prisma.setting.findUnique({
      where: { key: "hijri_offset" },
    });
    originalOffsetSetting = prevOffsetRow?.value ?? null;
    await prisma.setting.upsert({
      where: { key: "hijri_offset" },
      create: { key: "hijri_offset", value: "0" },
      update: { value: "0" },
    });

    const superRole = await prisma.role.upsert({
      where: { name: "super_admin" },
      update: {},
      create: { name: "super_admin" },
    });
    const adminRole = await prisma.role.upsert({
      where: { name: "admin" },
      update: {},
      create: { name: "admin" },
    });
    const reviewerRole = await prisma.role.upsert({
      where: { name: "reviewer" },
      update: {},
      create: { name: "reviewer" },
    });

    await prisma.adminUser.createMany({
      data: [
        {
          email: superEmail,
          passwordHash: pwHash,
          roleId: superRole.id,
          totpEnabled: true,
          isActive: true,
          mustChangePassword: false,
        },
        {
          email: adminEmail,
          passwordHash: pwHash,
          roleId: adminRole.id,
          totpEnabled: false,
          isActive: true,
          mustChangePassword: false,
        },
        {
          email: reviewerEmail,
          passwordHash: pwHash,
          roleId: reviewerRole.id,
          totpEnabled: false,
          isActive: true,
          mustChangePassword: false,
        },
      ],
    });

    // Enable TOTP on superEmail? Not needed if we bypass via DB? Wait: AuthService.loginAdmin checks totpEnabled!
    // Let's set totpEnabled: false first, login, setup & verify OR just set totpEnabled: false for API and setup for superEmail:
    await prisma.adminUser.update({
      where: { email: superEmail },
      data: { totpEnabled: false },
    });

    // Seed an active HIJRI automation job and a PENDING run
    initialNextRunAt = new Date(Date.now() + 86400_000 * 5);
    const job = await prisma.automationJob.create({
      data: {
        name: `E2E Hijri Job ${ts}`,
        scheduleType: "HIJRI",
        hijriRule: { type: "MONTHLY_DAY", day: 12, time: "20:00" },
        audienceConfig: {},
        channels: ["SMS"],
        template: { body: "হিজরি পরীক্ষা" },
        enabled: true,
        nextRunAt: initialNextRunAt,
      },
    });
    hijriJobId = job.id;

    await prisma.automationJobRun.create({
      data: {
        jobId: hijriJobId,
        period: "HIJRI-INITIAL",
        status: "PENDING",
      },
    });
  });

  test.afterAll(async () => {
    if (hijriJobId) {
      await prisma.automationJobRun
        .deleteMany({ where: { jobId: hijriJobId } })
        .catch(() => {});
      await prisma.automationJob
        .deleteMany({ where: { id: hijriJobId } })
        .catch(() => {});
    }
    if (originalOffsetSetting !== null) {
      await prisma.setting
        .upsert({
          where: { key: "hijri_offset" },
          create: { key: "hijri_offset", value: originalOffsetSetting },
          update: { value: originalOffsetSetting },
        })
        .catch(() => {});
    }
    await prisma.adminUser
      .deleteMany({
        where: { email: { in: [superEmail, adminEmail, reviewerEmail] } },
      })
      .catch(() => {});
    await prisma.$disconnect();
  });

  async function apiLogin(email: string, code?: string) {
    await clearIpThrottle();
    const res = await fetch(`${API_URL}/auth/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, code }),
    });
    return { status: res.status, data: await res.json() };
  }

  test("Settings RBAC, Hijri offset preview & job reschedule, Audit Log viewer & CSV export", async ({
    page,
  }) => {
    // 1. Setup TOTP for superEmail via API so /admin/* doesn't redirect to /admin/totp-setup
    const { generateSync } = await import("otplib");
    const initLogin = await apiLogin(superEmail);
    expect(initLogin.status).toBe(200);
    const setupRes = await fetch(`${API_URL}/auth/admin/totp/setup`, {
      method: "POST",
      headers: { Authorization: `Bearer ${initLogin.data.accessToken}` },
    });
    const setupJson = await setupRes.json();
    const totpSecret = setupJson.secret;
    await fetch(`${API_URL}/auth/admin/totp/verify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${initLogin.data.accessToken}`,
      },
      body: JSON.stringify({ code: generateSync({ secret: totpSecret }) }),
    });

    const suLogin = await apiLogin(
      superEmail,
      generateSync({ secret: totpSecret }),
    );
    const admLogin = await apiLogin(adminEmail);
    const revLogin = await apiLogin(reviewerEmail);
    expect(suLogin.status).toBe(200);
    expect(admLogin.status).toBe(200);
    expect(revLogin.status).toBe(200);

    // 2. Non-super_admin gets 403 on /admin/settings
    const admSettingsGet = await fetch(`${API_URL}/admin/settings`, {
      headers: { Authorization: `Bearer ${admLogin.data.accessToken}` },
    });
    expect(admSettingsGet.status).toBe(403);

    const revSettingsPut = await fetch(`${API_URL}/admin/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${revLogin.data.accessToken}`,
      },
      body: JSON.stringify({ hijriOffset: 1 }),
    });
    expect(revSettingsPut.status).toBe(403);

    // 3. Non-permitted role (reviewer without audit.view) gets 403 on /admin/audit-logs
    const revAuditGet = await fetch(`${API_URL}/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${revLogin.data.accessToken}` },
    });
    expect(revAuditGet.status).toBe(403);

    const revAuditExport = await fetch(`${API_URL}/admin/audit-logs/export`, {
      headers: { Authorization: `Bearer ${revLogin.data.accessToken}` },
    });
    expect(revAuditExport.status).toBe(403);

    // 4. Read-only enforcement: no update or delete endpoints on /admin/audit-logs
    const delAudit = await fetch(`${API_URL}/admin/audit-logs/some-id`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${suLogin.data.accessToken}` },
    });
    expect([404, 405]).toContain(delAudit.status);

    // 5. Super admin opens /admin/settings in browser
    const webHost = new URL(WEB_URL).hostname;
    await page.context().addCookies([
      {
        name: "admin_token",
        value: suLogin.data.accessToken,
        domain: webHost,
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      },
      {
        name: "admin_csrf_token",
        value: "set-e2e-csrf",
        domain: webHost,
        path: "/",
        httpOnly: false,
        sameSite: "Lax",
      },
    ]);
    await page.goto(`${WEB_URL}/admin/settings`);
    await page.evaluate((tok) => {
      localStorage.setItem("admin_token", tok);
      localStorage.setItem("token", tok);
    }, suLogin.data.accessToken);
    await page.reload();

    const previewBefore = await page
      .getByTestId("settings-hijri-preview")
      .innerText();
    expect(previewBefore).toContain(`E2E Hijri Job ${ts}`);

    // Change Hijri offset from 0 to 1 -> preview updates
    await page.getByTestId("settings-hijri-offset").selectOption("1");
    await expect(page.getByTestId("settings-hijri-preview")).toContainText(
      "+1",
    );
    const previewAfter = await page
      .getByTestId("settings-hijri-preview")
      .innerText();
    expect(previewAfter).not.toBe(previewBefore);

    await page.getByTestId("settings-reason-input").fill("E2E চাঁদ দেখা সমন্বয়");
    await page.getByTestId("settings-save-btn").click();
    await expect(page.getByTestId("settings-status-msg")).toContainText(
      "পুনঃনির্ধারিত হিজরি জব",
    );
    await expect(page.getByTestId("settings-history-table")).toContainText(
      "SETTINGS_UPDATED",
    );

    // Verify pending Hijri job actually rescheduled in DB
    const updatedJob = await prisma.automationJob.findUnique({
      where: { id: hijriJobId },
    });
    expect(updatedJob?.nextRunAt).toBeTruthy();
    expect(updatedJob!.nextRunAt!.getTime()).not.toBe(
      initialNextRunAt!.getTime(),
    );

    // 6. Super admin opens /admin/audit-logs, filters, views detail, and exports CSV
    await page.goto(`${WEB_URL}/admin/audit-logs`);
    await expect(page.getByTestId("audit-logs-table")).toContainText(
      "SETTINGS_UPDATED",
    );

    await page.getByTestId("audit-filter-action").fill("SETTINGS_UPDATED");
    await page.getByTestId("audit-filter-apply-btn").click();
    await expect(page.getByTestId("audit-logs-table")).toContainText(
      superEmail,
    );

    // Open detail modal on first row
    const firstDetailBtn = page
      .locator('[data-testid^="audit-detail-btn-"]')
      .first();
    await firstDetailBtn.click();
    await expect(page.getByTestId("audit-detail-json")).toContainText(
      "SystemSetting",
    );
    await page.keyboard.press("Escape");

    // Verify CSV export via API and that export is itself audited
    const exportRes = await fetch(
      `${API_URL}/admin/audit-logs/export?action=SETTINGS_UPDATED`,
      {
        headers: { Authorization: `Bearer ${suLogin.data.accessToken}` },
      },
    );
    expect(exportRes.status).toBe(200);
    const csvText = await exportRes.text();
    expect(csvText).toContain("SETTINGS_UPDATED");
    expect(csvText).toContain(superEmail);

    const exportAuditRow = await prisma.auditLog.findFirst({
      where: {
        action: "AUDIT_LOG_EXPORTED",
      },
      orderBy: { createdAt: "desc" },
    });
    expect(exportAuditRow).toBeTruthy();
  });
});
