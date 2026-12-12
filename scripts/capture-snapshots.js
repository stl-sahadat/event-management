const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const OUTPUT_DIR = path.resolve(__dirname, "../docs/design/snapshots");
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const PAGES = [
  { name: "home", url: "http://localhost:3000/bn" },
  { name: "events", url: "http://localhost:3000/bn/events" },
  {
    name: "event-detail",
    url: "http://localhost:3000/bn/events/evt-complete-sim-2026",
  },
  { name: "notice", url: "http://localhost:3000/bn/notice" },
  { name: "blog", url: "http://localhost:3000/bn/blog" },
  { name: "trainee-portal", url: "http://localhost:3000/bn/trainee" },
  { name: "admin-dashboard", url: "http://localhost:3000/admin" },
  {
    name: "check-in",
    url: "http://localhost:3000/bn/check-in?eventId=evt-complete-sim-2026",
  },
];

const VIEWPORTS = [
  { label: "360", width: 360, height: 740 },
  { label: "1440", width: 1440, height: 900 },
];

async function capture() {
  console.log("=== Capturing Visual Regression Snapshots (360px & 1440px) ===");
  const browser = await chromium.launch({ headless: true });

  const secret =
    process.env.JWT_SECRET ||
    "dev-insecure-jwt-secret-key-32-characters-minimum";
  const adminToken = jwt.sign(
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

  let traineeToken = "";
  try {
    const res = await fetch("http://localhost:3001/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile: "+880170000029", purpose: "AUTH" }),
    });
    const data = await res.json();
    const verifyRes = await fetch("http://localhost:3001/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mobile: "+880170000029",
        code: data.debugCode || "123456",
        purpose: "AUTH",
        deviceName: "Snapshots",
      }),
    });
    if (verifyRes.ok) {
      const vData = await verifyRes.json();
      traineeToken = vData.sessionToken;
    }
  } catch (err) {
    console.warn("Trainee session setup note:", err.message);
  }

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
    });

    await context.addCookies([
      {
        name: "admin_token",
        value: adminToken,
        domain: "localhost",
        path: "/",
      },
      ...(traineeToken
        ? [
            {
              name: "trainee_session",
              value: traineeToken,
              domain: "localhost",
              path: "/",
            },
          ]
        : []),
    ]);

    const page = await context.newPage();
    await page.addInitScript(
      ({ aToken, tToken }) => {
        if (aToken) {
          localStorage.setItem("admin_token", aToken);
          localStorage.setItem("token", aToken);
          localStorage.setItem(
            "user",
            JSON.stringify({
              email: "admin@assunnah.org",
              role: "super_admin",
            }),
          );
        }
        if (tToken) {
          localStorage.setItem("trainee_session", tToken);
        }
      },
      { aToken: adminToken, tToken: traineeToken },
    );

    for (const p of PAGES) {
      const filename = `${p.name}-${vp.label}.png`;
      const filepath = path.join(OUTPUT_DIR, filename);

      try {
        await page.goto(p.url, { waitUntil: "networkidle", timeout: 15000 });
        await page.waitForTimeout(600); // Allow animations & layout to settle
        await page.screenshot({ path: filepath, fullPage: true });
        console.log(`[Snapshot] Saved: ${filename} (${vp.width}x${vp.height})`);
      } catch (err) {
        console.error(
          `[Error] Failed snapshot for ${p.name} at ${vp.label}px:`,
          err.message,
        );
      }
    }

    await context.close();
  }

  await browser.close();
  console.log("=== Visual Regression Snapshots Complete ===");
}

capture().catch((err) => {
  console.error("Fatal capture error:", err);
  process.exit(1);
});
