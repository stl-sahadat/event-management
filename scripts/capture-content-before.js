const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  "../docs/design/screenshots/content-before",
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
  { path: "/bn/notice", name: "notice-list" },
  {
    path: "/bn/notice/7e204ab0-b05a-4766-bf68-930482386d02",
    name: "notice-detail",
  },
  { path: "/bn/blog", name: "blog-list" },
  {
    path: "/bn/blog/c8f10a15-8d20-46ae-8786-20c5078c6a2b",
    name: "blog-detail",
  },
  { path: "/bn/gallery", name: "gallery" },
  { path: "/bn/about", name: "about" },
  { path: "/bn/contact", name: "contact" },
];

async function capture() {
  const browser = await chromium.launch({ headless: true });
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
    });
    const page = await context.newPage();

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
  console.log("All content-before screenshots captured successfully!");
}

capture().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
