const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  "../docs/design/screenshots/trainee",
);

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

const VIEWPORTS = [
  { name: "360", width: 360, height: 740 },
  { name: "768", width: 768, height: 1024 },
  { name: "1440", width: 1440, height: 900 },
];

const PAGES = [
  { name: "trainee-dashboard", path: "/bn/trainee" },
  { name: "trainee-classes", path: "/bn/trainee/classes" },
  { name: "trainee-resources", path: "/bn/trainee/resources" },
  { name: "trainee-certificates", path: "/bn/trainee/certificates" },
  { name: "trainee-profile", path: "/bn/trainee/profile" },
  { name: "trainee-login", path: "/bn/trainee/login" },
  { name: "magic-status-expired", path: "/bn/magic/status?status=expired" },
];

async function capture() {
  const browser = await chromium.launch({ headless: true });

  // Pre-seed an authenticated session token for trainee pages
  let sessionToken = "";
  try {
    const reqRes = await fetch("http://localhost:3001/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mobile: "+880170000029",
        purpose: "AUTH",
      }),
    });
    const reqData = await reqRes.json();
    const verifyRes = await fetch("http://localhost:3001/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mobile: "+880170000029",
        code: reqData.debugCode || "123456",
        purpose: "AUTH",
        deviceName: "Screenshot-Capture",
      }),
    });
    if (verifyRes.ok) {
      const vData = await verifyRes.json();
      sessionToken = vData.sessionToken;
    }
  } catch (err) {
    console.error("Failed to seed session token for screenshots:", err.message);
  }

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
    });

    if (sessionToken) {
      await context.addCookies([
        {
          name: "trainee_session",
          value: sessionToken,
          domain: "localhost",
          path: "/",
        },
      ]);
    }

    const page = await context.newPage();
    if (sessionToken) {
      await page.addInitScript((tok) => {
        localStorage.setItem("trainee_session_token", tok);
        localStorage.setItem("consent", "accepted");
      }, sessionToken);
    }

    for (const p of PAGES) {
      const url = `http://localhost:3000${p.path}`;
      console.log(`Navigating to ${url} at ${vp.width}px...`);

      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
        await page.waitForTimeout(1000);

        const filename = `${p.name}-${vp.name}.png`;
        const filePath = path.join(SCREENSHOT_DIR, filename);

        await page.screenshot({ path: filePath, fullPage: true });
        console.log(`Saved screenshot: ${filePath}`);
      } catch (e) {
        console.error(`Failed to capture ${p.name} at ${vp.name}:`, e.message);
      }
    }

    await context.close();
  }

  await browser.close();
  console.log("All trainee AFTER screenshots captured successfully!");
}

capture();
