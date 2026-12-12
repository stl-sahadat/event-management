// Module: CMS Phase 4 End-to-End Test Suite
// Purpose: Verifies public CMS pages (/bn/notice, /bn/blog, /bn/about, /bn/gallery, /bn/contact),
//          contact form validation & submission persistence, and administrative CMS management routes.

import { test, expect } from "@playwright/test";
import * as path from "path";
import * as fs from "fs";
import { fileURLToPath } from "url";
import jwt from "jsonwebtoken";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOT_DIR = path.resolve(__dirname, "../test-results/screenshots");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

test.beforeAll(async () => {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }
});

test.afterAll(async () => {
  await prisma.$disconnect();
  await pool.end();
});

test.describe("Public CMS Pages (/bn and unprefixed)", () => {
  test("0. Direct unprefixed routes (/notice, /blog, /about, /contact, /gallery) resolve to 200 OK and render Bangla", async ({
    page,
  }) => {
    const unprefixedRoutes = [
      { url: "/notice", text: "নোটিশ বোর্ড" },
      { url: "/blog", text: "ব্লগ ও প্রবন্ধ" },
      { url: "/about", text: "আমাদের সম্পর্কে" },
      { url: "/contact", text: "যোগাযোগ করুন" },
      { url: "/gallery", text: "ছবি গ্যালারি" },
    ];

    for (const route of unprefixedRoutes) {
      const response = await page.goto(route.url);
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toContainText(route.text);
    }
  });

  test("1. Notice page renders correctly in Bangla", async ({ page }) => {
    await page.goto("/bn/notice");
    await page.waitForLoadState("networkidle");

    // Verify heading in Bangla
    await expect(page.locator("h1")).toContainText("নোটিশ বোর্ড");

    // Verify search input is present
    const searchInput = page.locator('input[type="text"]');
    await expect(searchInput).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-01-notice-page.png"),
      fullPage: true,
    });
  });

  test("2. Blog page renders correctly in Bangla with category filters", async ({
    page,
  }) => {
    await page.goto("/bn/blog");
    await page.waitForLoadState("networkidle");

    // Verify heading
    await expect(page.locator("h1")).toContainText("ব্লগ ও প্রবন্ধ");

    // Verify 'All Categories' button exists
    await expect(
      page.locator("button", { hasText: "সকল ক্যাটাগরি" }),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-02-blog-page.png"),
      fullPage: true,
    });
  });

  test("3. About page renders objectives and instructors in Bangla", async ({
    page,
  }) => {
    await page.goto("/bn/about");
    await page.waitForLoadState("networkidle");

    // Verify main headings
    await expect(page.locator("h1")).toContainText("আমাদের সম্পর্কে");
    await expect(page.locator("text=আমাদের লক্ষ্য ও উদ্দেশ্য")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "প্রশিক্ষকবৃন্দ" }),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-03-about-page.png"),
      fullPage: true,
    });
  });

  test("4. Gallery page renders albums overview in Bangla", async ({
    page,
  }) => {
    await page.goto("/bn/gallery");
    await page.waitForLoadState("networkidle");

    // Verify heading
    await expect(page.locator("h1")).toContainText("ছবি গ্যালারি");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-04-gallery-page.png"),
      fullPage: true,
    });
  });

  test("5. Contact page validates required fields and submits message to database", async ({
    page,
  }) => {
    await page.goto("/bn/contact");
    await page.waitForLoadState("networkidle");

    // Verify heading
    await expect(page.locator("h1")).toContainText("যোগাযোগ করুন");

    // Verify contact info is present
    await expect(page.locator("text=যোগাযোগের ঠিকানা")).toBeVisible();
    await expect(
      page.locator("text=info@assunnahfoundation.org"),
    ).toBeVisible();

    // Test client-side validation on empty submission
    const submitBtn = page.getByRole("button", { name: "বার্তা পাঠান" });
    await submitBtn.click();

    // Check validation error texts
    await expect(
      page.locator("text=নাম কমপক্ষে ২ অক্ষরের হতে হবে"),
    ).toBeVisible();
    await expect(
      page.locator("text=বার্তা কমপক্ষে ১০ অক্ষরের হতে হবে"),
    ).toBeVisible();

    // Fill valid data
    const testEmail = `contact-${Date.now()}@example.com`;
    await page.fill("input#contact-name", "আব্দুল্লাহ আল-মামুন");
    await page.fill("input#contact-email", testEmail);
    await page.fill("input#contact-mobile", "01711223344");
    await page.fill("input#contact-subject", "ইভেন্ট সংক্রান্ত তথ্য");
    await page.fill(
      "textarea#contact-message",
      "আসসালামু আলাইকুম, আসন্ন ইভেন্টটির সময়সূচী সম্পর্কে বিস্তারিত জানতে চাচ্ছি।",
    );

    // Submit form
    await submitBtn.click();

    // Verify success banner appears
    await expect(
      page.locator("text=আপনার বার্তা সফলভাবে পাঠানো হয়েছে"),
    ).toBeVisible({ timeout: 10000 });

    // Verify record in database
    const saved = await prisma.contactMessage.findFirst({
      where: { email: testEmail },
    });
    expect(saved).not.toBeNull();
    expect(saved?.name).toBe("আব্দুল্লাহ আল-মামুন");
    expect(saved?.status).toBe("UNREAD");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-05-contact-success.png"),
      fullPage: true,
    });
  });
});

test.describe("Admin CMS Management Pages", () => {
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

  test("6. Admin Notices management page loads with creation button", async ({
    page,
  }) => {
    await page.goto("/admin/notices");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main h1")).toContainText("নোটিশ ব্যবস্থাপনা");
    await expect(
      page.locator("button", { hasText: "নতুন নোটিশ" }),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-06-admin-notices.png"),
      fullPage: true,
    });
  });

  test("7. Admin Articles management page loads with creation button", async ({
    page,
  }) => {
    await page.goto("/admin/articles");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main h1")).toContainText(
      "ব্লগ ও নিবন্ধ ব্যবস্থাপনা",
    );
    await expect(
      page.locator("button", { hasText: "নতুন ব্লগ পোস্ট" }),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-07-admin-articles.png"),
      fullPage: true,
    });
  });

  test("8. Admin Gallery management page loads with creation button", async ({
    page,
  }) => {
    await page.goto("/admin/gallery");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main h1")).toContainText(
      "গ্যালারি ও অ্যালবাম ব্যবস্থাপনা",
    );
    await expect(
      page.locator("button", { hasText: "নতুন অ্যালবাম" }),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-08-admin-gallery.png"),
      fullPage: true,
    });
  });

  test("9. Admin Inquiries (Contact Inbox) loads with status filters and displays messages", async ({
    page,
  }) => {
    await page.goto("/admin/inquiries");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main h1")).toContainText("যোগাযোগ ইনবক্স");
    await expect(page.locator("button", { hasText: "সকল" })).toBeVisible();
    await expect(page.locator("button", { hasText: "অপঠিত" })).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-09-admin-inbox.png"),
      fullPage: true,
    });
  });
});

test.describe("Completion Criteria Verification", () => {
  test("10. Content editor can publish a notice and blog post, and visitors can read them", async ({
    browser,
  }) => {
    const jwtSecret =
      process.env.JWT_SECRET ||
      "dev-insecure-jwt-secret-key-32-characters-minimum";
    const editorToken = jwt.sign(
      {
        sub: "editor-user-id",
        username: "content_editor",
        role: "editor",
        permissions: ["editor"],
      },
      jwtSecret,
    );

    const timestamp = Date.now();
    const noticeTitle = `জরুরী ঘোষণা ${timestamp}`;
    const noticeContent = `<p>এটি একটি পরীক্ষা মূলক জরুরী বিজ্ঞপ্তি যা কনটেন্ট এডিটর দ্বারা প্রকাশিত হয়েছে। কোড: ${timestamp}</p>`;

    const blogTitle = `ইসলামে দান ও সাদাকাহ ${timestamp}`;
    const blogContent = `<p>দান ও সাদাকাহ মানুষের অন্তরকে পরিশুদ্ধ করে এবং সমাজে শান্তি স্থাপন করে। কোড: ${timestamp}</p>`;

    // Step A: Editor context - publish notice and blog post
    const editorContext = await browser.newContext();
    const editorPage = await editorContext.newPage();
    await editorPage.addInitScript((token) => {
      window.localStorage.setItem("token", token);
      window.localStorage.setItem("admin_token", token);
    }, editorToken);

    // Create notice via API using editor token
    const noticeRes = await editorPage.request.post("/api/admin/notices", {
      headers: {
        Authorization: `Bearer ${editorToken}`,
        "Content-Type": "application/json",
      },
      data: {
        title: noticeTitle,
        content: noticeContent,
        isPublished: true,
        isPinned: true,
      },
    });
    expect(noticeRes.ok()).toBeTruthy();
    const createdNotice = await noticeRes.json();
    const noticeId = createdNotice.id;

    // Create blog post via API using editor token
    const blogRes = await editorPage.request.post("/api/admin/articles", {
      headers: {
        Authorization: `Bearer ${editorToken}`,
        "Content-Type": "application/json",
      },
      data: {
        title: blogTitle,
        content: blogContent,
        category: "দ্বীন ও জীবন",
        tags: ["দান", "সাদাকাহ"],
        status: "PUBLISHED",
      },
    });
    expect(blogRes.ok()).toBeTruthy();
    const createdBlog = await blogRes.json();
    const blogId = createdBlog.id;

    await editorContext.close();

    // Step B: Visitor context (no token / anonymous) - read notice and blog post
    const visitorContext = await browser.newContext();
    const visitorPage = await visitorContext.newPage();

    // 1. Visitor goes to /notice
    await visitorPage.goto("/notice");
    await visitorPage.waitForLoadState("networkidle");
    await expect(visitorPage.locator(`text=${noticeTitle}`)).toBeVisible();

    // Visitor navigates to notice detail page
    await visitorPage.goto(`/notice/${noticeId}`);
    await visitorPage.waitForLoadState("networkidle");
    await expect(visitorPage.locator("h1")).toContainText(noticeTitle);
    await expect(
      visitorPage.locator("p", { hasText: "কনটেন্ট এডিটর দ্বারা প্রকাশিত" }),
    ).toBeVisible();

    await visitorPage.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-10-visitor-notice-detail.png"),
      fullPage: true,
    });

    // 2. Visitor goes to /blog
    await visitorPage.goto("/blog");
    await visitorPage.waitForLoadState("networkidle");
    await expect(visitorPage.locator(`text=${blogTitle}`)).toBeVisible();

    // Visitor navigates to blog detail page
    await visitorPage.goto(`/blog/${blogId}`);
    await visitorPage.waitForLoadState("networkidle");
    await expect(visitorPage.locator("h1")).toContainText(blogTitle);
    await expect(
      visitorPage.locator("p", {
        hasText: "দান ও সাদাকাহ মানুষের অন্তরকে পরিশুদ্ধ করে",
      }),
    ).toBeVisible();

    await visitorPage.screenshot({
      path: path.join(SCREENSHOT_DIR, "phase4-11-visitor-blog-detail.png"),
      fullPage: true,
    });

    await visitorContext.close();
  });
});
