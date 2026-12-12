const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const REPORTS_DIR = path.resolve(
  __dirname,
  "../docs/design/lighthouse-reports",
);
if (!fs.existsSync(REPORTS_DIR)) {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

const Redis = require("ioredis");

async function clearThrottle(mobile) {
  try {
    const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");
    await redis.del(`otp:cooldown:${mobile}`);
    await redis.del(`otp:cooldown:${mobile.replace("+88", "")}`);
    await redis.del(`otp:cooldown:recovery:${mobile}`);
    const keys = await redis.keys("magic_link:failed_ip:*");
    for (const k of keys) await redis.del(k);
    await redis.disconnect();
  } catch {}
}

async function getTraineeToken() {
  const mobile = "+880170000029";
  await clearThrottle(mobile);

  const reqRes = await fetch("http://localhost:3001/otp/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mobile, purpose: "AUTH" }),
  });
  const reqData = await reqRes.json();
  const verifyRes = await fetch("http://localhost:3001/otp/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mobile,
      code: reqData.debugCode || "123456",
      purpose: "AUTH",
      deviceName: "Lighthouse Auditor",
    }),
  });
  const vData = await verifyRes.json();
  return vData.sessionToken;
}

const PAGES = [
  { name: "Home", path: "/bn", slug: "home" },
  { name: "Events", path: "/bn/events", slug: "events" },
  {
    name: "Event Detail",
    path: "/bn/events/evt-complete-sim-2026",
    slug: "event-detail",
  },
  { name: "Notice", path: "/bn/notice", slug: "notice" },
  { name: "Blog", path: "/bn/blog", slug: "blog" },
  {
    name: "Portal Home",
    path: "/bn/trainee",
    slug: "portal-home",
    requiresAuth: true,
  },
];

async function runAudit() {
  console.log("==================================================");
  console.log("🚀 Starting Lighthouse Mobile Audits (6 Pages)");
  console.log("==================================================\n");

  const traineeToken = await getTraineeToken();
  console.log("✓ Trainee session token acquired:", traineeToken ? "YES" : "NO");

  const results = [];

  for (const page of PAGES) {
    const url = `http://localhost:3000${page.path}`;
    const reportFile = path.join(REPORTS_DIR, `${page.slug}.json`);
    console.log(`\n▶ Auditing ${page.name} (${url})...`);

    let extraHeadersArg = "";
    if (page.requiresAuth) {
      extraHeadersArg = `--extra-headers="{\\"Cookie\\":\\"trainee_session=${traineeToken}; NEXT_LOCALE=bn\\"}"`;
    }

    const cmd = `lighthouse "${url}" --chrome-flags="--headless=new --no-sandbox --disable-dev-shm-usage" --output=json --output-path="${reportFile}" --only-categories=performance,accessibility,best-practices,seo ${extraHeadersArg}`;

    try {
      execSync(cmd, { stdio: "ignore", timeout: 90000 });
      const raw = JSON.parse(fs.readFileSync(reportFile, "utf8"));
      const cats = raw.categories;
      const audits = raw.audits;

      // Calculate asset transfer sizes
      const networkItems = audits["network-requests"]?.details?.items || [];
      let jsBytes = 0,
        cssBytes = 0,
        fontBytes = 0,
        imgBytes = 0,
        totalBytes = 0;

      for (const item of networkItems) {
        totalBytes += item.transferSize || 0;
        if (item.resourceType === "Script") jsBytes += item.transferSize || 0;
        else if (item.resourceType === "Stylesheet")
          cssBytes += item.transferSize || 0;
        else if (item.resourceType === "Font")
          fontBytes += item.transferSize || 0;
        else if (item.resourceType === "Image")
          imgBytes += item.transferSize || 0;
      }

      const res = {
        name: page.name,
        path: page.path,
        perf: Math.round((cats.performance?.score || 0) * 100),
        a11y: Math.round((cats.accessibility?.score || 0) * 100),
        bp: Math.round((cats["best-practices"]?.score || 0) * 100),
        seo: Math.round((cats.seo?.score || 0) * 100),
        cls: audits["cumulative-layout-shift"]?.numericValue || 0,
        lcp: (audits["largest-contentful-paint"]?.numericValue || 0) / 1000,
        tbt: audits["total-blocking-time"]?.numericValue || 0,
        inp: audits["interaction-to-next-paint"]?.numericValue || 0,
        jsKb: jsBytes / 1024,
        cssKb: cssBytes / 1024,
        fontKb: fontBytes / 1024,
        imgKb: imgBytes / 1024,
        totalKb: totalBytes / 1024,
      };

      results.push(res);
      console.log(
        `  ✓ ${page.name} Scores: Perf=${res.perf}, A11y=${res.a11y}, BP=${res.bp}, SEO=${res.seo} | CLS=${res.cls.toFixed(3)}, LCP=${res.lcp.toFixed(2)}s, TBT=${res.tbt.toFixed(0)}ms`,
      );
    } catch (err) {
      console.error(`  ✘ Failed to audit ${page.name}:`, err.message);
    }
  }

  console.log("\n==================================================");
  console.log("📊 Summary Table:");
  console.log("==================================================");
  console.table(
    results.map((r) => ({
      Page: r.name,
      Perf: r.perf,
      A11y: r.a11y,
      BP: r.bp,
      SEO: r.seo,
      CLS: r.cls.toFixed(3),
      LCP: `${r.lcp.toFixed(2)}s`,
      TBT: `${r.tbt.toFixed(0)}ms`,
      "JS (KB)": r.jsKb.toFixed(1),
      "CSS (KB)": r.cssKb.toFixed(1),
      "Font (KB)": r.fontKb.toFixed(1),
      "Img (KB)": r.imgKb.toFixed(1),
      "Total (KB)": r.totalKb.toFixed(1),
    })),
  );

  fs.writeFileSync(
    path.join(REPORTS_DIR, "summary.json"),
    JSON.stringify(results, null, 2),
    "utf8",
  );
}

runAudit().catch(console.error);
