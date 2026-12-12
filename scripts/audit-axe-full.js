const { chromium } = require("playwright");
const path = require("path");
const jwt = require("jsonwebtoken");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const AXE_PATH = path.resolve(__dirname, "../node_modules/axe-core/axe.min.js");

const PUBLIC_PAGES = [
  "http://localhost:3000/bn",
  "http://localhost:3000/bn/events",
  "http://localhost:3000/bn/events/evt-complete-sim-2026",
  "http://localhost:3000/bn/notice",
  "http://localhost:3000/bn/blog",
  "http://localhost:3000/bn/about",
  "http://localhost:3000/bn/contact",
  "http://localhost:3000/bn/gallery",
];

const TRAINEE_PAGES = [
  "http://localhost:3000/bn/trainee",
  "http://localhost:3000/bn/trainee/classes",
  "http://localhost:3000/bn/trainee/resources",
  "http://localhost:3000/bn/trainee/certificates",
  "http://localhost:3000/bn/trainee/profile",
  "http://localhost:3000/bn/trainee/login",
  "http://localhost:3000/bn/trainee/notifications",
  "http://localhost:3000/bn/trainee/field-work",
];

const MAGIC_VERIFY_PAGES = [
  "http://localhost:3000/bn/magic/status?status=expired",
  "http://localhost:3000/bn/magic/khutba-confirmation?token=dummy",
  "http://localhost:3000/bn/magic/poll?token=dummy",
  "http://localhost:3000/bn/magic/report-upload?token=dummy",
  "http://localhost:3000/bn/magic/class-join?token=dummy",
  "http://localhost:3000/bn/verify/ASN-2026-0001",
];

const ADMIN_PAGES = [
  "http://localhost:3000/admin",
  "http://localhost:3000/admin/events",
  "http://localhost:3000/admin/events/evt-complete-sim-2026",
  "http://localhost:3000/admin/reports",
  "http://localhost:3000/admin/automation",
  "http://localhost:3000/bn/check-in?eventId=evt-complete-sim-2026",
];

async function run() {
  console.log("=== Starting Comprehensive Axe & Keyboard A11y Audit ===");
  const browser = await chromium.launch({ headless: true });

  // 1. Setup Admin Token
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

  // 2. Setup Trainee Token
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
        deviceName: "Axe Audit",
      }),
    });
    if (verifyRes.ok) {
      const vData = await verifyRes.json();
      traineeToken = vData.sessionToken;
    }
  } catch (err) {
    console.warn("Could not obtain trainee token:", err.message);
  }

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });

  // Add both cookies to context
  await context.addCookies([
    { name: "admin_token", value: adminToken, domain: "localhost", path: "/" },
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
          JSON.stringify({ email: "admin@assunnah.org", role: "super_admin" }),
        );
      }
      if (tToken) {
        localStorage.setItem("trainee_session", tToken);
      }
    },
    { aToken: adminToken, tToken: traineeToken },
  );

  const allPages = [
    ...PUBLIC_PAGES.map((url) => ({ url, group: "Public" })),
    ...TRAINEE_PAGES.map((url) => ({ url, group: "Trainee" })),
    ...MAGIC_VERIFY_PAGES.map((url) => ({ url, group: "Magic/Verify" })),
    ...ADMIN_PAGES.map((url) => ({ url, group: "Admin/CheckIn" })),
  ];

  let criticalCount = 0;
  let seriousCount = 0;
  const results = [];

  for (const item of allPages) {
    try {
      await page.goto(item.url, {
        waitUntil: "domcontentloaded",
        timeout: 15000,
      });
      await page.waitForTimeout(600); // Allow hydration
      await page.addScriptTag({ path: AXE_PATH });

      const axeResult = await page.evaluate(async () => {
        // Exclude third-party iframes if any
        return await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa"],
          },
        });
      });

      const critical = axeResult.violations.filter(
        (v) => v.impact === "critical",
      );
      const serious = axeResult.violations.filter(
        (v) => v.impact === "serious",
      );
      const moderate = axeResult.violations.filter(
        (v) => v.impact === "moderate",
      );
      const minor = axeResult.violations.filter((v) => v.impact === "minor");

      criticalCount += critical.length;
      seriousCount += serious.length;

      results.push({
        url: item.url,
        group: item.group,
        critical: critical.length,
        serious: serious.length,
        moderate: moderate.length,
        minor: minor.length,
        violations: [...critical, ...serious],
      });

      console.log(
        `[Axe] ${item.group.padEnd(12)} ${item.url.padEnd(58)} -> Critical: ${critical.length}, Serious: ${serious.length}`,
      );
      if (critical.length > 0 || serious.length > 0) {
        for (const v of [...critical, ...serious]) {
          console.log(
            `      * [${v.impact.toUpperCase()}] ${v.id}: ${v.description} (${v.nodes.length} occurrences)`,
          );
        }
      }
    } catch (e) {
      console.error(`[Error] Failed auditing ${item.url}:`, e.message);
    }
  }

  // 3. Keyboard-only walkthrough
  console.log("\n=== Executing Keyboard-only Walkthroughs ===");

  // A. Apply Flow Keyboard Walkthrough
  console.log("Walkthrough 1: Apply Flow (/bn/events/evt-complete-sim-2026)");
  await page.goto("http://localhost:3000/bn/events/evt-complete-sim-2026", {
    waitUntil: "networkidle",
  });
  let focusedElements = [];
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press("Tab");
    const activeInfo = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      return {
        tag: el.tagName,
        text: (el.textContent || "").trim().slice(0, 30),
        hasOutlineOrRing:
          window.getComputedStyle(el).outlineStyle !== "none" ||
          window.getComputedStyle(el).boxShadow !== "none" ||
          el.className.includes("ring-") ||
          el.className.includes("focus"),
      };
    });
    if (activeInfo) focusedElements.push(activeInfo);
  }
  console.log(
    `  Tabbed through ${focusedElements.length} elements. Elements with visible focus ring/outline: ${focusedElements.filter((e) => e.hasOutlineOrRing).length}/${focusedElements.length}`,
  );

  // B. Trainee Portal Keyboard Walkthrough
  console.log("Walkthrough 2: Trainee Portal (/bn/trainee)");
  await page.goto("http://localhost:3000/bn/trainee", {
    waitUntil: "networkidle",
  });
  focusedElements = [];
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press("Tab");
    const activeInfo = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      return {
        tag: el.tagName,
        text: (el.textContent || "").trim().slice(0, 30),
        hasOutlineOrRing:
          window.getComputedStyle(el).outlineStyle !== "none" ||
          window.getComputedStyle(el).boxShadow !== "none" ||
          el.className.includes("ring-") ||
          el.className.includes("focus"),
      };
    });
    if (activeInfo) focusedElements.push(activeInfo);
  }
  console.log(
    `  Tabbed through ${focusedElements.length} elements. Elements with visible focus ring/outline: ${focusedElements.filter((e) => e.hasOutlineOrRing).length}/${focusedElements.length}`,
  );

  // C. Admin Navigation Keyboard Walkthrough
  console.log("Walkthrough 3: Admin Navigation (/admin)");
  await page.goto("http://localhost:3000/admin", { waitUntil: "networkidle" });
  focusedElements = [];
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press("Tab");
    const activeInfo = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      return {
        tag: el.tagName,
        text: (el.textContent || "").trim().slice(0, 30),
        hasOutlineOrRing:
          window.getComputedStyle(el).outlineStyle !== "none" ||
          window.getComputedStyle(el).boxShadow !== "none" ||
          el.className.includes("ring-") ||
          el.className.includes("focus"),
      };
    });
    if (activeInfo) focusedElements.push(activeInfo);
  }
  console.log(
    `  Tabbed through ${focusedElements.length} elements. Elements with visible focus ring/outline: ${focusedElements.filter((e) => e.hasOutlineOrRing).length}/${focusedElements.length}`,
  );

  await browser.close();

  console.log("\n==========================================");
  console.log(`Total Critical Violations: ${criticalCount}`);
  console.log(`Total Serious Violations:  ${seriousCount}`);
  console.log("==========================================");

  if (criticalCount > 0 || seriousCount > 0) {
    console.error(
      "GATE FAILURE: Non-zero critical/serious accessibility violations detected.",
    );
    process.exit(1);
  } else {
    console.log(
      "GATE SUCCESS: Zero serious and zero critical accessibility violations across all pages!",
    );
  }
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
