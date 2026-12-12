const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const axeCore = require("axe-core");

async function run() {
  const outputDir = path.join(
    process.cwd(),
    "docs/design/screenshots/components",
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

  console.log("Capturing visual snapshots of /design-system...");

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("http://localhost:3000/bn/design-system", {
      waitUntil: "networkidle",
      timeout: 30000,
    });
    await page.waitForTimeout(1000);

    const filepath = path.join(outputDir, `components-${vp.name}.png`);
    await page.screenshot({ path: filepath, fullPage: true });
    console.log(`Saved screenshot: ${filepath}`);
  }

  // Accessibility Audit with axe-core
  console.log("\nRunning axe-core accessibility audit on /design-system...");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("http://localhost:3000/bn/design-system", {
    waitUntil: "networkidle",
    timeout: 30000,
  });

  // Inject axe-core
  await page.evaluate(axeCore.source);

  // Run axe
  const axeResults = await page.evaluate(async () => {
    return await window.axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      },
    });
  });

  const seriousOrCritical = axeResults.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );

  console.log(`\n--- Axe Accessibility Results ---`);
  console.log(`Total Passes: ${axeResults.passes.length}`);
  console.log(`Total Inapplicable: ${axeResults.inapplicable.length}`);
  console.log(`Total Violations: ${axeResults.violations.length}`);
  console.log(`Serious / Critical Violations: ${seriousOrCritical.length}`);

  if (seriousOrCritical.length > 0) {
    console.error("Violations detected:");
    seriousOrCritical.forEach((v) => {
      console.error(`- [${v.impact.toUpperCase()}] ${v.id}: ${v.description}`);
      v.nodes.forEach((n) => console.error(`  Target: ${n.target.join(", ")}`));
    });
    await browser.close();
    process.exit(1);
  }

  console.log("✓ Zero serious/critical accessibility issues! Audit passed.");
  await browser.close();
}

run().catch((err) => {
  console.error("Test script failed:", err);
  process.exit(1);
});
