const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  "../docs/design/screenshots/trainee-before",
);
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

const VIEWPORTS = [
  { width: 360, height: 800, label: "360" },
  { width: 768, height: 1024, label: "768" },
  { width: 1440, height: 900, label: "1440" },
];

const PAGES = [
  { path: "/bn/trainee", name: "trainee-dashboard" },
  { path: "/bn/trainee/classes", name: "trainee-classes" },
  { path: "/bn/trainee/resources", name: "trainee-resources" },
  { path: "/bn/trainee/certificates", name: "trainee-certificates" },
  { path: "/bn/trainee/profile", name: "trainee-profile" },
  { path: "/bn/trainee/login", name: "trainee-login" },
  { path: "/bn/magic/status?status=expired", name: "magic-status-expired" },
];

async function capture() {
  // Obtain session token
  let token = "";
  try {
    const verifyRes = await fetch("http://localhost:3001/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mobile: "+880170000029",
        code: "123456",
        purpose: "AUTH",
        deviceName: "Screenshot Agent",
      }),
    });
    if (verifyRes.ok) {
      const data = await verifyRes.json();
      token = data.sessionToken;
    }
  } catch {}

  const browser = await chromium.launch({ headless: true });
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
    });
    if (token) {
      await context.addCookies([
        {
          name: "trainee_session",
          value: token,
          domain: "localhost",
          path: "/",
        },
      ]);
    }
    const page = await context.newPage();
    if (token) {
      await page.addInitScript((t) => {
        localStorage.setItem("trainee_session_token", t);
        localStorage.setItem("consent", "accepted");
      }, token);
    }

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
  console.log("All trainee before screenshots captured successfully!");
}

capture().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
