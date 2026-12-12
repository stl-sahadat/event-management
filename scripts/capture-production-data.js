const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const ARTIFACT_DIR =
  "/home/mahmud-hasan/.gemini/antigravity/brain/142e9e11-adfc-4049-bf98-8c5f9779c243";

async function main() {
  const browser = await chromium.launch({ headless: true });

  const secret =
    process.env.JWT_SECRET ||
    "dev-insecure-jwt-secret-key-32-characters-minimum";
  const adminToken = jwt.sign(
    {
      sub: "ea47430e-5272-4c65-9b40-f6d45c88598f",
      email: "admin@assunnah.org",
      role: "super_admin",
      permissions: ["admin", "super_admin", "EXPORT_SENSITIVE"],
    },
    secret,
    { expiresIn: "1h" },
  );

  // 1. Desktop 1440px
  const context1440 = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  await context1440.addCookies([
    {
      name: "admin_token",
      value: adminToken,
      domain: "localhost",
      path: "/",
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    },
  ]);

  const page1440 = await context1440.newPage();
  await page1440.goto("http://localhost:3000/admin/production-data", {
    waitUntil: "networkidle",
  });
  await page1440.waitForTimeout(1000);
  const out1440 = path.join(ARTIFACT_DIR, "production-data-1440.png");
  await page1440.screenshot({ path: out1440, fullPage: true });
  console.log("Captured 1440px to:", out1440);

  // 2. Mobile 360px
  const context360 = await browser.newContext({
    viewport: { width: 360, height: 740 },
  });
  await context360.addCookies([
    {
      name: "admin_token",
      value: adminToken,
      domain: "localhost",
      path: "/",
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    },
  ]);

  const page360 = await context360.newPage();
  await page360.goto("http://localhost:3000/admin/production-data", {
    waitUntil: "networkidle",
  });
  await page360.waitForTimeout(1000);
  const out360 = path.join(ARTIFACT_DIR, "production-data-360.png");
  await page360.screenshot({ path: out360, fullPage: true });
  console.log("Captured 360px to:", out360);

  await browser.close();
}

main().catch((err) => {
  console.error("Capture failed:", err);
  process.exit(1);
});
