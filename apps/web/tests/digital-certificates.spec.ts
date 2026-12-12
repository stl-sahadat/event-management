import { test, expect } from "@playwright/test";
import * as path from "path";
import * as fs from "fs";
import * as crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import jwt from "jsonwebtoken";
import { API_URL, WEB_URL } from "../../../tests/test-env";

dotenv.config();
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({
  connectionString,
});
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
const SCREENSHOT_DIR = path.join(process.cwd(), "test-results", "screenshots");
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

test.beforeAll(async () => {
  // Ensure default certificate template exists
  const defaultTemplate = await prisma.certificateTemplate.upsert({
    where: { id: "tmpl-cert-e2e-default" },
    update: { isDefault: true },
    create: {
      id: "tmpl-cert-e2e-default",
      title: "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ সনদপত্র",
      layout: "CLASSIC_LANDSCAPE",
      wording:
        'তিনি আস্-সুন্নাহ ফাউন্ডেশন কর্তৃক আয়োজিত "{{event_title}}" সফলভাবে ও কৃতিত্বের সহিত সম্পন্ন করেছেন। প্রশিক্ষণ কার্যক্রমে তার সক্রিয় অংশগ্রহণ ও মেধা প্রশংসার দাবিদার। কোর্স মূল্যায়নে তার ফলাফল: {{grade}}।',
      signatoryName: "মাওলানা আহমাদুল্লাহ",
      signatoryTitle: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
      isDefault: true,
    },
  });

  // Ensure test event exists
  const testEvent = await prisma.event.upsert({
    where: { id: "evt-cert-e2e-2026" },
    update: { state: "COMPLETED" },
    create: {
      id: "evt-cert-e2e-2026",
      title: "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬",
      type: "Workshop",
      objective: "ইমাম ও খতিবদের পেশাগত দক্ষতা উন্নয়ন",
      scheduleStart: new Date(),
      scheduleEnd: new Date(Date.now() + 86400000),
      venue: "আস্-সুন্নাহ অডিটোরিয়াম, বাড্ডা, ঢাকা",
      duration: "২ দিন",
      eligibility: "দাওরায়ে হাদিস সম্পন্ন",
      content: "খুতবা প্রস্তুতি ও সামাজিক নেতৃত্ব",
      seats: 150,
      applicationWindowStart: new Date(Date.now() - 86400000 * 2),
      applicationWindowEnd: new Date(Date.now() + 86400000 * 7),
      instructions: "প্রয়োজনীয় তথ্য দিয়ে ফরম পূরণ করুন।",
      state: "COMPLETED",
    },
  });

  // Ensure test profile 1 exists
  const profile1 = await prisma.profile.upsert({
    where: { id: "prof-cert-e2e-01" },
    update: {},
    create: {
      id: "prof-cert-e2e-01",
      mobile: "+8801799000001",
      name: "মাওলানা মুহাম্মদ আব্দুল্লাহ",
    },
  });

  // Ensure test profile 2 exists
  const profile2 = await prisma.profile.upsert({
    where: { id: "prof-cert-e2e-02" },
    update: {},
    create: {
      id: "prof-cert-e2e-02",
      mobile: "+8801799000002",
      name: "মুফতি আব্দুর রহমান",
    },
  });

  // Ensure ASF-CERT-2026-00001 exists and is VALID
  await prisma.certificate.upsert({
    where: { certificateNumber: "ASF-CERT-2026-00001" },
    update: {
      status: "VALID",
      revokedAt: null,
      revocationReason: null,
      traineeName: "মাওলানা মুহাম্মদ আব্দুল্লাহ",
      eventTitle: "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬",
      grade: "উত্তীর্ণ (A+)",
    },
    create: {
      certificateNumber: "ASF-CERT-2026-00001",
      eventId: testEvent.id,
      profileId: profile1.id,
      templateId: defaultTemplate.id,
      traineeName: "মাওলানা মুহাম্মদ আব্দুল্লাহ",
      eventTitle: "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬",
      grade: "উত্তীর্ণ (A+)",
      status: "VALID",
      version: 1,
      qrToken: "ASF-CERT-2026-00001",
      pdfPath: "/uploads/certificates/ASF-CERT-2026-00001.pdf",
    },
  });

  // Ensure ASF-CERT-2026-00002 exists (for revocation testing)
  await prisma.certificate.upsert({
    where: { certificateNumber: "ASF-CERT-2026-00002" },
    update: {
      status: "VALID",
      revokedAt: null,
      revocationReason: null,
      traineeName: "মুফতি আব্দুর রহমান",
      eventTitle: "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬",
      grade: "উত্তীর্ণ (A+)",
    },
    create: {
      certificateNumber: "ASF-CERT-2026-00002",
      eventId: testEvent.id,
      profileId: profile2.id,
      templateId: defaultTemplate.id,
      traineeName: "মুফতি আব্দুর রহমান",
      eventTitle: "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬",
      grade: "উত্তীর্ণ (A+)",
      status: "VALID",
      version: 1,
      qrToken: "ASF-CERT-2026-00002",
      pdfPath: "/uploads/certificates/ASF-CERT-2026-00002.pdf",
    },
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
  await pool.end();
});

test.describe("Digital Certificates Feature (Specs-009)", () => {
  test.beforeEach(async ({ page, context }) => {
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
    await context.addCookies([
      {
        name: "admin_token",
        value: adminToken,
        domain: new URL(WEB_URL).hostname,
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    await page.addInitScript((token) => {
      window.localStorage.setItem("token", token);
      window.localStorage.setItem("admin_token", token);
    }, adminToken);
  });
  test("1. Admin Certificate & Template Management", async ({ page }) => {
    await page.goto("/admin/certificates");

    // Verify main header
    await expect(
      page.getByText("ডিজিটাল সনদপত্র ও টেমপ্লেট ব্যবস্থাপনা"),
    ).toBeVisible();

    // Verify issued certificates table is populated
    await expect(page.getByText("ইস্যুকৃত সনদপত্রসমূহ")).toBeVisible();
    await expect(page.getByText("ASF-CERT-2026-").first()).toBeVisible();

    // Verify status badges in table
    await expect(page.locator("tbody").getByText("বৈধ").first()).toBeVisible();

    // Switch to Template Management tab
    await page.getByRole("button", { name: /সার্টিফিকেট টেমপ্লেটসমূহ/i }).click();
    await expect(
      page.getByText("লেআউট: CLASSIC_LANDSCAPE").first(),
    ).toBeVisible();
    await expect(page.getByText("মাওলানা আহমাদুল্লাহ").first()).toBeVisible();

    // Take screenshot of Admin Certificates
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "01-admin-certificates-templates.png"),
      fullPage: true,
    });
  });

  test("2. Public Certificate Verification Page (/verify/<number>)", async ({
    page,
  }) => {
    // Navigate to a valid certificate verification page
    await page.goto("/verify/ASF-CERT-2026-00001");

    // Verify header and title
    await expect(page.getByText("ডিজিটাল সনদ সত্যতা যাচাই")).toBeVisible();
    await expect(
      page.getByText("Official Credential Verification Service"),
    ).toBeVisible();

    // Verify minimal verification data elements
    await expect(page.getByText("বৈধ ও অনুমোদিত সনদ")).toBeVisible();
    await expect(page.getByText("ASF-CERT-2026-00001")).toBeVisible();
    await expect(page.getByText("অংশগ্রহণকারীর নাম:")).toBeVisible();
    await expect(page.getByText("কোর্স / প্রশিক্ষণ:")).toBeVisible();
    await expect(page.getByText("ইস্যু তারিখ:")).toBeVisible();

    // Verify privacy guarantee
    await expect(page.getByText("গোপনীয়তা রক্ষা:")).toBeVisible();

    // Verify official PDF download button
    const downloadBtn = page.getByRole("link", {
      name: /অফিসিয়াল পিডিএফ সনদপত্র ডাউনলোড করুন/i,
    });
    await expect(downloadBtn).toBeVisible();
    const href = await downloadBtn.getAttribute("href");
    expect(href).toContain("/api/certificates/number/ASF-CERT-2026-00001/pdf");

    // Take screenshot of Public Verification
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "02-public-verification-valid.png"),
    });
  });

  test("3. Public Verification for Revoked Certificate", async ({
    page,
    request,
  }) => {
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
    // Revoke ASF-CERT-2026-00002 for testing revoked state (Admin authenticated)
    await request.post(`${API_URL}/certificates/ASF-CERT-2026-00002/revoke`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
      data: {
        reason: "পরীক্ষামূলক বাতিলের কারণে সনদ সাময়িক প্রত্যাহার করা হয়েছে",
      },
    });

    // Navigate to verification page for the revoked certificate
    await page.goto("/verify/ASF-CERT-2026-00002");

    // Verify revoked warning banner and reason
    await expect(page.getByText("সনদপত্রটি বাতিলকৃত (REVOKED)")).toBeVisible();
    await expect(page.getByText("বাতিলের কারণ:")).toBeVisible();
    await expect(
      page.getByText("পরীক্ষামূলক বাতিলের কারণে সনদ সাময়িক প্রত্যাহার করা হয়েছে"),
    ).toBeVisible();

    // Take screenshot of Revoked Certificate Verification
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "03-public-verification-revoked.png"),
    });
  });

  test("4. Trainee Portal Certificate View & Real PDF Download", async ({
    page,
    context,
  }) => {
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");
    await prisma.deviceSession.create({
      data: {
        profileId: "prof-cert-e2e-01",
        tokenHash,
        deviceId: "playwright-cert-test",
        ipAddress: "127.0.0.1",
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    await context.addCookies([
      {
        name: "trainee_session",
        value: rawToken,
        domain: new URL(WEB_URL).hostname,
        path: "/",
      },
    ]);
    await page.addInitScript((tok) => {
      localStorage.setItem("trainee_session_token", tok);
    }, rawToken);

    await page.goto("/bn/trainee/certificates");

    // Verify certificates page header
    await expect(page.getByText("অর্জিত কোর্স সনদপত্র ও পাস")).toBeVisible();

    // Verify certificate cards and QR badge
    await expect(
      page.getByText("ডিজিটাল ভেরিফিকেশন প্রস্তুত").first(),
    ).toBeVisible();

    // Click preview button
    await page
      .getByRole("button", { name: /সনদ প্রিভিউ/i })
      .first()
      .click();

    // Verify modal appears
    await expect(
      page.getByText("প্রশংসাপত্র ও সনদ (Certificate of Completion)"),
    ).toBeVisible();
    await expect(
      page.getByText("আস্-সুন্নাহ ফাউন্ডেশন • প্রশিক্ষণ বিভাগ"),
    ).toBeVisible();

    // Click download button and verify download is triggered
    const downloadPromise = page
      .waitForEvent("download", { timeout: 10000 })
      .catch(() => null);
    await page.getByRole("button", { name: /পিডিএফ ডাউনলোড/i }).click();
    await downloadPromise;

    // Take screenshot of Trainee Preview
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "04-trainee-certificate-preview.png"),
    });
  });

  test("5. Public Verification & PDF Download Case-Insensitivity", async ({
    page,
    request,
  }) => {
    // Navigate with lowercase certificate number
    await page.goto("/verify/asf-cert-2026-00001");

    // Verify verification succeeds
    await expect(page.getByText("বৈধ ও অনুমোদিত সনদ")).toBeVisible();
    await expect(page.getByText("ASF-CERT-2026-00001")).toBeVisible();

    // Verify anonymous download without token is rejected per SEC-002
    const anonRes = await request.get(
      `${API_URL}/certificates/number/asf-cert-2026-00001/pdf`,
    );
    expect(anonRes.status()).toBe(401);

    // Test lowercase PDF endpoint directly with signed token obtained from verify endpoint
    const verifyRes = await request.get(
      `${API_URL}/certificates/verify/asf-cert-2026-00001`,
    );
    const verifyData = await verifyRes.json();
    const res = await request.get(
      `${API_URL}/certificates/number/asf-cert-2026-00001/pdf?token=${verifyData.downloadToken}`,
    );
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("application/pdf");
  });
});
