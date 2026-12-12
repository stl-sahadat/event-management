import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const TEST_EVENT_ID = "frontend-defects-test-event";

test.beforeAll(async () => {
  // Ensure an active event with deadline exists for detail page & countdown testing
  await prisma.event.upsert({
    where: { id: TEST_EVENT_ID },
    create: {
      id: TEST_EVENT_ID,
      title: "Frontend Verification Workshop 2026",
      type: "কর্মশালা",
      objective: "Hydration and Test ID verification event",
      scheduleStart: new Date(Date.now() + 86400000 * 3),
      scheduleEnd: new Date(Date.now() + 86400000 * 4),
      venue: "আস-সুন্নাহ মিলনায়তন, ঢাকা",
      duration: "১ দিন",
      eligibility: "সকল নিবন্ধিত সদস্য",
      content: "ফ্রন্টএন্ড যাচাই ও অডিট কার্যসম্পাদন",
      seats: 50,
      applicationWindowStart: new Date(Date.now() - 86400000),
      applicationWindowEnd: new Date(Date.now() + 86400000 * 2),
      instructions: "যথাযথ প্রস্তুতি নিয়ে অংশগ্রহণ করুন",
      state: "APPLICATIONS_OPEN",
    },
    update: {
      title: "Frontend Verification Workshop 2026",
      type: "কর্মশালা",
      objective: "Hydration and Test ID verification event",
      scheduleStart: new Date(Date.now() + 86400000 * 3),
      scheduleEnd: new Date(Date.now() + 86400000 * 4),
      venue: "আস-সুন্নাহ মিলনায়তন, ঢাকা",
      duration: "১ দিন",
      eligibility: "সকল নিবন্ধিত সদস্য",
      content: "ফ্রন্টএন্ড যাচাই ও অডিট কার্যসম্পাদন",
      seats: 50,
      applicationWindowStart: new Date(Date.now() - 86400000),
      applicationWindowEnd: new Date(Date.now() + 86400000 * 2),
      instructions: "যথাযথ প্রস্তুতি নিয়ে অংশগ্রহণ করুন",
      state: "APPLICATIONS_OPEN",
    },
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
  await pool.end();
});

test.describe("QA-001: Required 12 data-testid Attributes Source Verification", () => {
  test("fails if any of the 12 testids is missing from the source files", () => {
    const rootDir = path.resolve(__dirname, "..");

    const expectedAttributes: Record<string, string[]> = {
      "app/[locale]/events/[id]/page.tsx": [
        "stat-seats",
        "stat-invited",
        "stat-checked-in",
        "stat-remaining",
        "stat-occupancy",
        "disabled-apply-btn",
        "deadline-countdown",
      ],
      "app/[locale]/events/page.tsx": ["event-card-${event.id}"],
      "app/admin/events/[id]/page.tsx": [
        "tab-analytics",
        "tab-exports",
        "tab-inquiries",
      ],
      "app/[locale]/page.tsx": ["hero-countdown"],
    };

    const missingItems: string[] = [];

    for (const [relPath, testIds] of Object.entries(expectedAttributes)) {
      const fullPath = path.join(rootDir, relPath);
      expect(fs.existsSync(fullPath), `File must exist: ${relPath}`).toBe(true);
      const content = fs.readFileSync(fullPath, "utf-8");

      for (const id of testIds) {
        if (!content.includes(id)) {
          missingItems.push(`${relPath} is missing testid: "${id}"`);
        }
      }
    }

    expect(
      missingItems,
      `Missing testid attributes found:\n${missingItems.join("\n")}`,
    ).toEqual([]);
  });
});

test.describe("BUG-001: Hydration and Console Zero Errors Verification", () => {
  const viewports = [
    { name: "desktop-1440", width: 1440, height: 900 },
    { name: "mobile-390", width: 390, height: 844 },
  ];

  const routes = [
    { name: "Home", path: "/bn" },
    { name: "Events List", path: "/bn/events" },
    { name: "Event Detail", path: `/bn/events/${TEST_EVENT_ID}` },
  ];

  for (const vp of viewports) {
    for (const r of routes) {
      test(`loads ${r.name} at ${vp.width}x${vp.height} with zero console errors or hydration warnings`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });

        const consoleErrors: string[] = [];
        const hydrationWarnings: string[] = [];

        page.on("console", (msg) => {
          const text = msg.text();
          if (msg.type() === "error") {
            consoleErrors.push(text);
          }
          if (
            /hydration|react error #418|did not match|server-rendered/i.test(
              text,
            )
          ) {
            hydrationWarnings.push(text);
          }
        });

        page.on("pageerror", (err) => {
          consoleErrors.push(`Uncaught exception: ${err.message}`);
        });

        const res = await page.goto(r.path, { waitUntil: "domcontentloaded" });
        expect(res?.status(), `Response status for ${r.path}`).toBeLessThan(
          400,
        );

        await page.waitForLoadState("networkidle");

        expect(
          hydrationWarnings,
          `Hydration warnings detected on ${r.path} (${vp.name}):\n${hydrationWarnings.join("\n")}`,
        ).toEqual([]);

        expect(
          consoleErrors,
          `Console errors detected on ${r.path} (${vp.name}):\n${consoleErrors.join("\n")}`,
        ).toEqual([]);
      });
    }
  }
});
