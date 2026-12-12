const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  "../docs/design/screenshots/admin-before",
);
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

const VIEWPORTS = [
  { width: 768, height: 1024, label: "768" },
  { width: 1440, height: 900, label: "1440" },
];

const PAGES = [
  { path: "/admin", name: "admin-dashboard" },
  { path: "/admin/events", name: "admin-events" },
  { path: "/admin/events/evt-complete-sim-2026", name: "admin-event-manage" },
  { path: "/admin/layer3", name: "admin-layer3-command" },
  { path: "/admin/reports", name: "admin-reports" },
  { path: "/admin/automation", name: "admin-automation" },
  {
    path: "/bn/check-in?eventId=evt-complete-sim-2026",
    name: "check-in-portal",
  },
];

async function capture() {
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
      ],
    },
    secret,
    { expiresIn: "2h" },
  );

  const browser = await chromium.launch({ headless: true });

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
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

    for (const p of PAGES) {
      const url = `http://localhost:3000${p.path}`;
      console.log(`Navigating to ${url} at ${vp.width}px...`);
      try {
        await page.goto(url, { waitUntil: "networkidle", timeout: 15000 });
        await page.waitForTimeout(1000);
        const screenshotPath = path.join(
          SCREENSHOT_DIR,
          `${p.name}-${vp.label}.png`,
        );
        await page.screenshot({ path: screenshotPath, fullPage: true });
        console.log(`Saved screenshot: ${screenshotPath}`);
      } catch (err) {
        console.error(
          `Failed to capture ${url} at ${vp.width}px:`,
          err.message,
        );
      }
    }

    await context.close();
  }

  await browser.close();
  console.log("All admin before screenshots captured successfully!");
}

capture().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
