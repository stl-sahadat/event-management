import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

describe("QA-001: 12 data-testid Attributes Source Verification", () => {
  it("fails if any of the 12 testids is missing from the source files", () => {
    const webRootDir = path.resolve(__dirname, "../../../web");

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
      const fullPath = path.join(webRootDir, relPath);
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
