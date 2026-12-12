const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

async function capture() {
  const outputDir = path.join(
    process.cwd(),
    "docs/design/screenshots/events-before",
  );
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const viewports = [
    { width: 360, height: 800, name: "360" },
    { width: 768, height: 1024, name: "768" },
    { width: 1440, height: 900, name: "1440" },
  ];

  const routes = [
    { path: "/bn/events", name: "events-list" },
    { path: "/bn/events/calendar", name: "events-calendar" },
    { path: "/bn/events/phase4-active-event", name: "event-detail" },
    { path: "/bn/events/archive", name: "events-archive" },
  ];

  for (const route of routes) {
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const url = `http://localhost:3000${route.path}`;
      console.log(`Navigating to ${url} at ${vp.width}px...`);
      try {
        await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
        await page.waitForTimeout(1000);
        const filepath = path.join(outputDir, `${route.name}-${vp.name}.png`);
        await page.screenshot({ path: filepath, fullPage: true });
        console.log(`Saved screenshot: ${filepath}`);
      } catch (err) {
        console.error(
          `Failed to capture ${url} at ${vp.width}px:`,
          err.message,
        );
      }
    }
  }

  await browser.close();
  console.log("All events-before screenshots captured successfully!");
}

capture().catch((err) => {
  console.error("Capture failed:", err);
  process.exit(1);
});
