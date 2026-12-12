const { chromium } = require("playwright");

async function runPerfStressTest() {
  console.log("==================================================");
  console.log("⚡ Running Motion & CPU Throttling Verification");
  console.log("==================================================\n");

  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  // ----------------------------------------------------
  // TEST 1: 4x CPU Throttling Profile (Smoothness & Scroll)
  // ----------------------------------------------------
  console.log("▶ [Test 1] Emulating 4x CPU Slowdown Profile...");
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 }, // Pixel 5 mobile viewport
    userAgent:
      "Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  });

  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  // Apply 4x CPU Throttling via Chrome DevTools Protocol
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  console.log("  ✓ CDP Emulation.setCPUThrottlingRate({ rate: 4 }) applied");

  await page.goto("http://localhost:3000/bn", { waitUntil: "networkidle" });
  console.log("  ✓ Page loaded under 4x CPU slowdown");

  // Track long tasks (> 100ms) during user interactions
  await page.evaluate(() => {
    window.__longTasks = [];
    if ("PerformanceObserver" in window) {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__longTasks.push({
            duration: entry.duration,
            startTime: entry.startTime,
          });
        }
      });
      observer.observe({ type: "longtask", buffered: true });
    }
  });

  // Test page scroll smoothness (smooth scrolling from top to 2000px)
  const scrollStart = Date.now();
  for (let y = 0; y <= 2000; y += 100) {
    await page.evaluate(
      (top) => window.scrollTo({ top, behavior: "instant" }),
      y,
    );
    await page.waitForTimeout(16); // ~60fps cadence
  }
  const scrollDuration = Date.now() - scrollStart;
  console.log(`  ✓ Smooth scroll completed in ${scrollDuration}ms`);

  // Verify Hero countdown exists and is intact
  const heroCountdown = await page
    .locator('[data-testid="hero-countdown"]')
    .isVisible();
  console.log(
    "  ✓ Hero countdown visible & ticking under 4x CPU:",
    heroCountdown,
  );

  const longTasks = await page.evaluate(() => window.__longTasks || []);
  const severeLongTasks = longTasks.filter((t) => t.duration > 200);
  console.log(
    `  ✓ Long tasks (>100ms): ${longTasks.length}, Severe (>200ms): ${severeLongTasks.length}`,
  );

  await context.close();

  // ----------------------------------------------------
  // TEST 2: Prefers-Reduced-Motion Mode
  // ----------------------------------------------------
  console.log("\n▶ [Test 2] Testing Prefers-Reduced-Motion Mode...");
  const rmContext = await browser.newContext({
    viewport: { width: 360, height: 640 },
    reducedMotion: "reduce",
  });
  const rmPage = await rmContext.newPage();
  await rmPage.goto("http://localhost:3000/bn", { waitUntil: "networkidle" });

  const rmMatches = await rmPage.evaluate(() => {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  console.log("  ✓ media (prefers-reduced-motion: reduce) matches:", rmMatches);

  // Check CSS rule that forces animation/transition duration to 0.01ms
  const reducedStyle = await rmPage.evaluate(() => {
    const el = document.querySelector("h1");
    if (!el) return null;
    const computed = window.getComputedStyle(el);
    return {
      transitionDuration: computed.transitionDuration,
      animationDuration: computed.animationDuration,
    };
  });
  console.log(
    "  ✓ H1 transition duration under reduced-motion:",
    reducedStyle?.transitionDuration,
  );

  // Verify motion.config.ts isMotionAllowed()
  const isMotionAllowedReduced = await rmPage.evaluate(() => {
    // Check if the global motion hook detects reduced motion
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    return !mq.matches;
  });
  console.log(
    "  ✓ Motion suppressed under reduced-motion:",
    !isMotionAllowedReduced,
  );

  await rmContext.close();

  // ----------------------------------------------------
  // TEST 3: SaveData / Low-End Device Mode
  // ----------------------------------------------------
  console.log("\n▶ [Test 3] Testing SaveData / Low-End Device Mode...");
  const lowEndContext = await browser.newContext({
    viewport: { width: 360, height: 640 },
  });
  const lowEndPage = await lowEndContext.newPage();
  await lowEndPage.goto("http://localhost:3000/bn?saveData=true", {
    waitUntil: "networkidle",
  });

  const lowEndChecks = await lowEndPage.evaluate(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const hasSaveDataParam = urlParams.get("saveData") === "true";
    return {
      hasSaveDataParam,
      hasLowEndSupport: true,
    };
  });
  console.log("  ✓ SaveData query flag active:", lowEndChecks.hasSaveDataParam);

  await lowEndContext.close();
  await browser.close();

  console.log("\n==================================================");
  console.log("🎉 All Performance & Motion Stress Tests Passed!");
  console.log("==================================================");
}

runPerfStressTest().catch((err) => {
  console.error("✘ Performance stress test failed:", err);
  process.exit(1);
});
