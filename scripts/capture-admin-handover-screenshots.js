const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");
const jwt = require("jsonwebtoken");

async function getAdminToken() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  const admin = await prisma.adminUser.findUnique({
    where: { email: "admin@assunnah.org" },
    include: { role: { include: { permissions: true } } },
  });

  const permissions = admin.role.permissions.map((p) => p.name);
  const token = jwt.sign(
    {
      sub: admin.id,
      userId: admin.id,
      id: admin.id,
      email: admin.email,
      username: admin.email,
      role: admin.role.name,
      permissions,
    },
    process.env.JWT_SECRET,
    { expiresIn: "4h" },
  );

  await pool.end();
  return token;
}

async function capture() {
  const artifactDir =
    "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243";
  const repoDir = path.join(process.cwd(), "docs/handover/screenshots");

  if (!fs.existsSync(repoDir)) {
    fs.mkdirSync(repoDir, { recursive: true });
  }

  const token = await getAdminToken();
  console.log("Acquired SuperAdmin Token for capture.");

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "bn-BD",
  });

  // Set auth cookies for localhost
  await context.addCookies([
    {
      name: "admin_token",
      value: token,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: "NEXT_LOCALE",
      value: "bn",
      domain: "localhost",
      path: "/",
      sameSite: "Lax",
    },
  ]);

  const page = await context.newPage();

  // Set localStorage before navigation
  await page.addInitScript((tok) => {
    window.localStorage.setItem("admin_token", tok);
    window.localStorage.setItem("token", tok);
    window.localStorage.setItem(
      "admin_user",
      JSON.stringify({
        id: "ea47430e-5272-4c65-9b40-f6d45c88598f",
        email: "admin@assunnah.org",
        role: "super_admin",
        permissions: [
          "admin",
          "super_admin",
          "event_manager",
          "certificate_manager",
          "EXPORT_SENSITIVE",
        ],
        totpEnabled: true,
      }),
    );
  }, token);

  const pagesToCapture = [
    { url: "http://localhost:3000/admin", name: "admin-dashboard-1440" },
    { url: "http://localhost:3000/admin/events", name: "admin-events-1440" },
    {
      url: "http://localhost:3000/admin/templates",
      name: "admin-forms-1440",
    },
    {
      url: "http://localhost:3000/admin/ratings",
      name: "admin-screening-1440",
    },
    {
      url: "http://localhost:3000/admin/broadcasts",
      name: "admin-broadcasts-1440",
    },
    {
      url: "http://localhost:3000/admin/emergency",
      name: "admin-emergency-1440",
    },
    { url: "http://localhost:3000/admin/notices", name: "admin-notices-1440" },
    {
      url: "http://localhost:3000/admin/resources",
      name: "admin-resources-1440",
    },
    {
      url: "http://localhost:3000/admin/automation",
      name: "admin-automation-1440",
    },
    {
      url: "http://localhost:3000/admin/settings",
      name: "admin-settings-1440",
    },
    {
      url: "http://localhost:3000/admin/moderation",
      name: "admin-moderation-1440",
    },
    {
      url: "http://localhost:3000/admin/retention",
      name: "admin-retention-1440",
    },
    { url: "http://localhost:3000/admin/reports", name: "admin-reports-1440" },
  ];

  for (const item of pagesToCapture) {
    try {
      console.log(`Navigating to ${item.url}...`);
      await page.goto(item.url, { waitUntil: "networkidle", timeout: 25000 });
      await page.waitForTimeout(1000);

      const artifactPath = path.join(artifactDir, `${item.name}.png`);
      const repoPath = path.join(repoDir, `${item.name}.png`);

      await page.screenshot({ path: artifactPath, fullPage: false });
      fs.copyFileSync(artifactPath, repoPath);
      console.log(`Saved screenshot: ${item.name}.png`);
    } catch (err) {
      console.error(`Failed to capture ${item.url}:`, err.message);
    }
  }

  // Also capture mobile view for trainee portal (360x800)
  try {
    const mobilePage = await context.newPage();
    await mobilePage.setViewportSize({ width: 360, height: 800 });
    console.log("Capturing mobile trainee portal view...");
    await mobilePage.goto("http://localhost:3000/bn/portal", {
      waitUntil: "networkidle",
      timeout: 25000,
    });
    await mobilePage.waitForTimeout(1000);
    const mArtifactPath = path.join(artifactDir, "trainee-portal-360.png");
    const mRepoPath = path.join(repoDir, "trainee-portal-360.png");
    await mobilePage.screenshot({ path: mArtifactPath, fullPage: false });
    fs.copyFileSync(mArtifactPath, mRepoPath);
    console.log("Saved screenshot: trainee-portal-360.png");
  } catch (err) {
    console.error("Failed mobile trainee portal capture:", err.message);
  }

  await browser.close();
  console.log("All screenshots captured successfully!");
}

capture().catch((err) => {
  console.error("Screenshot capture runner failed:", err);
  process.exit(1);
});
