import { test, expect } from "@playwright/test";
import * as fs from "fs";
import { createRequire } from "module";

const require = createRequire(import.meta.url);

interface AxeNode {
  target: string[];
}

interface AxeViolation {
  id: string;
  impact: string;
  help: string;
  nodes: AxeNode[];
}

interface AxeResults {
  violations: AxeViolation[];
}

declare global {
  interface Window {
    axe: {
      run: (element: Document, options: unknown) => Promise<AxeResults>;
    };
  }
}

const KEY_PAGES = [
  { name: "Home", path: "/bn" },
  { name: "Events", path: "/bn/events" },
  { name: "Event Detail", path: "/bn/events/frontend-defects-test-event" },
  { name: "Notice", path: "/bn/notice" },
  { name: "Blog", path: "/bn/blog" },
  { name: "Contact", path: "/bn/contact" },
  { name: "Trainee Portal", path: "/bn/trainee/login" },
  { name: "Admin", path: "/admin/login" },
];

test.describe("A11Y-001: Accessibility & Contrast Audit Suite", () => {
  test("1. Axe-core accessibility scan on key pages (zero serious or critical issues)", async ({
    page,
  }) => {
    const axeSource = fs.readFileSync(
      require.resolve("axe-core/axe.min.js"),
      "utf-8",
    );

    for (const route of KEY_PAGES) {
      await page.goto(route.path, { waitUntil: "networkidle" });
      await page.evaluate(axeSource);

      const results = await page.evaluate(async (): Promise<AxeResults> => {
        return await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
        });
      });

      const seriousOrCritical = results.violations.filter(
        (v: AxeViolation) => v.impact === "serious" || v.impact === "critical",
      );

      if (seriousOrCritical.length > 0) {
        console.error(
          `Violations on ${route.name} (${route.path}):`,
          seriousOrCritical.map((v: AxeViolation) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            nodes: v.nodes.map((n: AxeNode) => n.target),
          })),
        );
      }

      expect(
        seriousOrCritical.length,
        `Page ${route.name} (${route.path}) must have 0 serious or critical accessibility violations`,
      ).toBe(0);
    }
  });

  test("2. Nav links WCAG AA contrast ratio test (>= 4.5:1)", async ({
    page,
  }) => {
    const viewports = [
      { name: "desktop", width: 1440, height: 900 },
      { name: "mobile", width: 360, height: 800 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/bn", { waitUntil: "networkidle" });

      if (vp.name === "mobile") {
        // Open mobile drawer to inspect nav links if hamburger button exists
        const menuBtn = page.locator(
          "button[aria-label*='মেনু'], header button",
        );
        if (await menuBtn.first().isVisible()) {
          await menuBtn.first().click();
          await page.waitForTimeout(300);
        }
      }

      const navResults = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

        function parse(colorStr: string): [number, number, number, number] {
          if (
            !colorStr ||
            colorStr === "transparent" ||
            colorStr === "rgba(0, 0, 0, 0)"
          ) {
            return [0, 0, 0, 0];
          }
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = "rgba(0,0,0,0)";
          ctx.fillStyle = colorStr;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
          return [r, g, b, a / 255];
        }

        function composite(
          fg: [number, number, number, number],
          bg: [number, number, number],
        ): [number, number, number] {
          const a = fg[3] !== undefined ? fg[3] : 1;
          if (a >= 1) return [fg[0], fg[1], fg[2]];
          return [
            Math.round(fg[0] * a + bg[0] * (1 - a)),
            Math.round(fg[1] * a + bg[1] * (1 - a)),
            Math.round(fg[2] * a + bg[2] * (1 - a)),
          ];
        }

        function getLuminance(r: number, g: number, b: number): number {
          const [rs, gs, bs] = [r, g, b].map((c) => {
            const sc = c / 255;
            return sc <= 0.03928
              ? sc / 12.92
              : Math.pow((sc + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
        }

        function getContrast(
          rgb1: [number, number, number],
          rgb2: [number, number, number],
        ): number {
          const l1 = getLuminance(rgb1[0], rgb1[1], rgb1[2]);
          const l2 = getLuminance(rgb2[0], rgb2[1], rgb2[2]);
          const bright = Math.max(l1, l2);
          const dark = Math.min(l1, l2);
          return (bright + 0.05) / (dark + 0.05);
        }

        function getEffectiveBg(el: HTMLElement): [number, number, number] {
          let curr: HTMLElement | null = el;
          const layers: Array<[number, number, number, number]> = [];
          while (curr && curr.nodeType === Node.ELEMENT_NODE) {
            const s = window.getComputedStyle(curr);
            const parsed = parse(s.backgroundColor);
            if (parsed[3] > 0) {
              layers.push(parsed);
              if (parsed[3] >= 1) break;
            }
            curr = curr.parentElement;
          }
          let base: [number, number, number] = [255, 255, 255]; // default page white
          for (let i = layers.length - 1; i >= 0; i--) {
            base = composite(layers[i], base);
          }
          return base;
        }

        const navLinks = Array.from(
          document.querySelectorAll(
            "header a, nav a, [role='navigation'] a, aside a",
          ),
        ) as HTMLElement[];

        const out: Array<{ text: string; ratio: number; pass: boolean }> = [];
        for (const link of navLinks) {
          const text = (link.innerText || link.textContent || "").trim();
          if (!text) continue;
          const s = window.getComputedStyle(link);
          if (
            s.display === "none" ||
            s.visibility === "hidden" ||
            s.opacity === "0"
          )
            continue;
          const rect = link.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;

          const fg = parse(s.color);
          const bg = getEffectiveBg(link);
          const finalFg = composite(fg, bg);
          const ratio = parseFloat(getContrast(finalFg, bg).toFixed(2));
          const fontSize = parseFloat(s.fontSize) || 16;
          const fontWeight = parseInt(s.fontWeight, 10) || 400;
          const isLarge =
            fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
          const threshold = isLarge ? 3.0 : 4.5;

          out.push({
            text: text.slice(0, 25),
            ratio,
            pass: ratio >= threshold,
          });
        }
        return out;
      });

      console.log(
        `Nav links tested on ${vp.name} (${vp.width}px): ${navResults.length}`,
      );
      const failures = navResults.filter((n) => !n.pass);
      if (failures.length > 0) {
        console.error(`Nav contrast failures on ${vp.name}:`, failures);
      }
      expect(
        failures.length,
        `All nav links on ${vp.name} must meet WCAG AA contrast`,
      ).toBe(0);
    }
  });
});
