const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

async function capture() {
  const outputDir = path.join(process.cwd(), "docs/design/screenshots/tokens");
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

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    console.log(
      `Navigating to http://localhost:3000/bn/design-system/tokens at ${vp.width}px...`,
    );
    await page.goto("http://localhost:3000/bn/design-system/tokens", {
      waitUntil: "networkidle",
      timeout: 30000,
    });
    await page.waitForTimeout(1000);

    const filepath = path.join(outputDir, `tokens-${vp.name}.png`);
    await page.screenshot({ path: filepath, fullPage: true });
    console.log(`Saved screenshot: ${filepath}`);
  }

  await browser.close();
  console.log("All tokens screenshots captured successfully!");
}

capture().catch((err) => {
  console.error("Capture failed:", err);
  process.exit(1);
});
