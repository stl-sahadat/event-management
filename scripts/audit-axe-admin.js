const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const AXE_PATH = path.resolve(__dirname, "../node_modules/axe-core/axe.min.js");

const PAGES = [
  "http://localhost:3000/admin",
  "http://localhost:3000/admin/events",
  "http://localhost:3000/admin/events/evt-complete-sim-2026",
  "http://localhost:3000/admin/layer3",
  "http://localhost:3000/admin/reports",
  "http://localhost:3000/admin/automation",
  "http://localhost:3000/admin/users",
  "http://localhost:3000/admin/ratings",
  "http://localhost:3000/admin/retention",
  "http://localhost:3000/bn/check-in?eventId=evt-complete-sim-2026",
];

async function run() {
  const secret =
    process.env.JWT_SECRET ||
    "dev-insecure-jwt-secret-key-32-characters-minimum";
  const token = jwt.sign(
    {
      sub: "ea47430e-5272-4c65-9b40-f6d45c88598f",
      email: "admin@assunnah.org",
      role: "super_admin",
      permissions: [
        "admin",
        "super_admin",
        "event_manager",
        "certificate_manager",
        "EXPORT_SENSITIVE",
        "rating.view",
        "retention.view",
      ],
    },
    secret,
    { expiresIn: "2h" },
  );

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });

  await context.addCookies([
    {
      name: "admin_token",
      value: token,
      domain: "localhost",
      path: "/",
    },
  ]);

  const page = await context.newPage();
  await page.addInitScript((t) => {
    localStorage.setItem("token", t);
    localStorage.setItem("admin_token", t);
    localStorage.setItem("volunteer_token", t);
  }, token);

  let totalSeriousViolations = 0;

  for (const url of PAGES) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
      await page.waitForTimeout(1000);
      await page.addScriptTag({ path: AXE_PATH });

      const results = await page.evaluate(async () => {
        // @ts-ignore
        return await axe.run({
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa"],
          },
        });
      });

      const seriousOrCritical = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );

      console.log(
        `[AXE AUDIT] ${url} -> Violations: ${results.violations.length} total, ${seriousOrCritical.length} serious/critical`,
      );

      if (seriousOrCritical.length > 0) {
        totalSeriousViolations += seriousOrCritical.length;
        seriousOrCritical.forEach((v) => {
          console.warn(`  - [${v.impact.toUpperCase()}] ${v.id}: ${v.help}`);
          v.nodes.forEach((n) =>
            console.warn(`      Target: ${n.target.join(", ")}`),
          );
        });
      }
    } catch (e) {
      console.error(`Error auditing ${url}:`, e.message);
    }
  }

  await browser.close();
  console.log(
    `\n=== AXE AUDIT COMPLETE: ${totalSeriousViolations} serious/critical violations ===`,
  );
  if (totalSeriousViolations > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
