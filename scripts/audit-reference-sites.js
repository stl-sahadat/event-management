const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const OUTPUT_DIR = path.join(process.cwd(), "docs/design/reference");
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const VIEWPORTS = [
  { name: "360", width: 360, height: 800 },
  { name: "768", width: 768, height: 1024 },
  { name: "1440", width: 1440, height: 900 },
];

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });

  const auditResults = {
    siteA: { url: "https://madrasatussunnah.org/", pages: {}, metrics: {} },
    siteB: { url: "https://assunnahfoundation.org/", pages: {}, metrics: {} },
  };

  console.log("Starting Reference Site Audit...");

  // Helper to audit a single page
  async function auditPage(siteKey, pageLabel, url) {
    console.log(`Auditing [${siteKey}] ${pageLabel}: ${url}`);
    const pageData = {
      url,
      label: pageLabel,
      screenshots: {},
      network: {
        jsWeight: 0,
        cssWeight: 0,
        imgWeight: 0,
        fontWeight: 0,
        otherWeight: 0,
        totalRequests: 0,
        webpCount: 0,
        imgCount: 0,
      },
      computedStyles: {},
      animations: {},
      libraries: [],
      structure: [],
    };

    const page = await context.newPage();

    // Track network resources
    page.on("response", async (response) => {
      try {
        const req = response.request();
        const resourceType = req.resourceType();
        const headers = response.headers();
        const contentLength = parseInt(headers["content-length"] || "0", 10);
        pageData.network.totalRequests += 1;

        if (resourceType === "script")
          pageData.network.jsWeight += contentLength;
        else if (resourceType === "stylesheet")
          pageData.network.cssWeight += contentLength;
        else if (resourceType === "image") {
          pageData.network.imgWeight += contentLength;
          pageData.network.imgCount += 1;
          const ct = headers["content-type"] || "";
          if (ct.includes("webp") || req.url().endsWith(".webp"))
            pageData.network.webpCount += 1;
        } else if (resourceType === "font")
          pageData.network.fontWeight += contentLength;
        else pageData.network.otherWeight += contentLength;
      } catch (e) {}
    });

    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 45000 });
      await page.waitForTimeout(2500); // Wait for client rendering / animations
    } catch (err) {
      console.warn(
        `Initial goto for ${url} timed out or failed: ${err.message}. Trying domcontentloaded...`,
      );
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
        await page.waitForTimeout(3000);
      } catch (err2) {
        console.error(`Failed to load ${url}: ${err2.message}`);
        await page.close();
        return;
      }
    }

    // Inspect DOM & Computed Styles
    try {
      const evaluation = await page.evaluate(() => {
        // 1. Typography
        const getStyle = (selector) => {
          const el = document.querySelector(selector);
          if (!el) return null;
          const s = window.getComputedStyle(el);
          return {
            fontFamily: s.fontFamily,
            fontSize: s.fontSize,
            fontWeight: s.fontWeight,
            lineHeight: s.lineHeight,
            color: s.color,
          };
        };

        const typography = {
          body: getStyle("body"),
          h1: getStyle("h1"),
          h2: getStyle("h2"),
          h3: getStyle("h3"),
          navLink: getStyle("nav a, header a"),
          button: getStyle('button, .btn, a.btn, [role="button"]'),
        };

        // 2. Colors & Palette
        const colorSet = new Set();
        const bgSet = new Set();
        const borderSet = new Set();
        const allElements = document.querySelectorAll("*");
        for (let i = 0; i < Math.min(allElements.length, 500); i++) {
          const s = window.getComputedStyle(allElements[i]);
          if (s.color && s.color !== "rgba(0, 0, 0, 0)") colorSet.add(s.color);
          if (
            s.backgroundColor &&
            s.backgroundColor !== "rgba(0, 0, 0, 0)" &&
            s.backgroundColor !== "transparent"
          )
            bgSet.add(s.backgroundColor);
          if (
            s.borderColor &&
            s.borderColor !== "rgba(0, 0, 0, 0)" &&
            s.borderWidth !== "0px"
          )
            borderSet.add(s.borderColor);
        }

        // 3. Layout System
        const container = document.querySelector(
          '.container, [class*="container"], [class*="wrapper"], main > div',
        );
        const containerWidth = container
          ? window.getComputedStyle(container).maxWidth
          : "unknown";

        // 4. Detected Libraries
        const libs = [];
        if (window.AOS) libs.push("AOS");
        if (window.gsap || window.TweenMax) libs.push("GSAP");
        if (window.Swiper || document.querySelector(".swiper"))
          libs.push("Swiper");
        if (window.jQuery) libs.push("jQuery");
        if (window.bootstrap) libs.push("Bootstrap");
        if (document.querySelector('[data-framer-name], [class*="framer"]'))
          libs.push("Framer Motion");
        if (window.lottie || document.querySelector("lottie-player"))
          libs.push("Lottie");

        // 5. Animation & Keyframes
        const keyframesFound = [];
        const transitionsFound = [];
        try {
          for (const sheet of document.styleSheets) {
            try {
              for (const rule of sheet.cssRules || []) {
                if (rule.type === CSSRule.KEYFRAMES_RULE) {
                  keyframesFound.push(rule.name);
                } else if (rule.style && rule.style.transition) {
                  transitionsFound.push(rule.style.transition);
                }
              }
            } catch (e) {}
          }
        } catch (e) {}

        // 6. Navigation Behaviour
        const header = document.querySelector('header, [role="banner"], nav');
        const headerPos = header
          ? window.getComputedStyle(header).position
          : "static";
        const hasTopBar = Boolean(
          document.querySelector(
            '.top-bar, .topbar, [class*="top-bar"], [class*="topbar"], header > div:first-child',
          ),
        );

        // 7. Structural Sections
        const sections = Array.from(
          document.querySelectorAll(
            "main > section, body > section, #__next > main > div, #root > div > section, main > div > section",
          ),
        ).map((s) => {
          const heading =
            s.querySelector("h1, h2, h3, h4")?.textContent?.trim() || "";
          const cls = s.className || "";
          const tag = s.tagName.toLowerCase();
          return {
            tag,
            heading: heading.slice(0, 50),
            className: cls.slice(0, 50),
          };
        });

        return {
          typography,
          colors: Array.from(colorSet).slice(0, 15),
          backgrounds: Array.from(bgSet).slice(0, 15),
          borders: Array.from(borderSet).slice(0, 10),
          containerWidth,
          libs,
          keyframes: keyframesFound.slice(0, 20),
          transitions: Array.from(new Set(transitionsFound)).slice(0, 15),
          headerPos,
          hasTopBar,
          sections: sections.slice(0, 20),
        };
      });

      pageData.computedStyles = evaluation;
    } catch (err) {
      console.warn(`Evaluation error on ${url}: ${err.message}`);
    }

    // Capture screenshots across 360, 768, 1440
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(1000);
      const filename = `${siteKey}_${pageLabel}_${vp.name}px.png`
        .toLowerCase()
        .replace(/[^a-z0-9_.]/g, "_");
      const filepath = path.join(OUTPUT_DIR, filename);
      try {
        await page.screenshot({ path: filepath, fullPage: true });
        pageData.screenshots[vp.name] = filename;
        console.log(`Saved screenshot: ${filename}`);
      } catch (err) {
        console.error(`Screenshot failed for ${filename}: ${err.message}`);
      }
    }

    auditResults[siteKey].pages[pageLabel] = pageData;
    await page.close();
  }

  // A. Madrasat us-Sunnah URLs
  // Home, Contact, Notice list, Notice detail, Content page (e.g. about or curriculum)
  await auditPage("siteA", "home", "https://madrasatussunnah.org/");
  await auditPage("siteA", "contact", "https://madrasatussunnah.org/contact");
  await auditPage("siteA", "notices", "https://madrasatussunnah.org/notices");
  await auditPage(
    "siteA",
    "notice_detail",
    "https://madrasatussunnah.org/notice/1",
  );
  await auditPage("siteA", "about", "https://madrasatussunnah.org/about");

  // B. As-Sunnah Foundation URLs
  // Home, Contact, Projects/Flood, Detail page
  await auditPage("siteB", "home", "https://assunnahfoundation.org/");
  await auditPage("siteB", "contact", "https://assunnahfoundation.org/contact");
  await auditPage(
    "siteB",
    "donate_flood",
    "https://assunnahfoundation.org/donate/flood",
  );
  await auditPage(
    "siteB",
    "activities",
    "https://assunnahfoundation.org/activities",
  );
  await auditPage(
    "siteB",
    "activity_detail",
    "https://assunnahfoundation.org/activities/tree-plantation-program",
  );

  // Write JSON data
  fs.writeFileSync(
    path.join(OUTPUT_DIR, "raw_audit_data.json"),
    JSON.stringify(auditResults, null, 2),
  );
  console.log(
    "Reference audit capture completed! Data written to docs/design/reference/raw_audit_data.json",
  );

  await browser.close();
}

run().catch((err) => {
  console.error("Audit script fatal error:", err);
  process.exit(1);
});
