const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const AXE_PATH = path.resolve(__dirname, "../node_modules/axe-core/axe.min.js");

const PAGES = [
  "http://localhost:3000/bn/trainee",
  "http://localhost:3000/bn/trainee/classes",
  "http://localhost:3000/bn/trainee/resources",
  "http://localhost:3000/bn/trainee/certificates",
  "http://localhost:3000/bn/trainee/profile",
  "http://localhost:3000/bn/trainee/login",
  "http://localhost:3000/bn/magic/status?status=expired",
  "http://localhost:3000/bn/magic/khutba-confirmation?token=dummy",
  "http://localhost:3000/bn/magic/poll?token=dummy",
  "http://localhost:3000/bn/magic/report-upload?token=dummy",
];

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
  });
  const page = await context.newPage();

  // Obtain session token for trainee pages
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
        deviceName: "Audit",
      }),
    });
    if (verifyRes.ok) {
      const vData = await verifyRes.json();
      await context.addCookies([
        {
          name: "trainee_session",
          value: vData.sessionToken,
          domain: "localhost",
          path: "/",
        },
      ]);
    }
  } catch {}

  let totalSeriousViolations = 0;

  for (const url of PAGES) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded" });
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

run();
