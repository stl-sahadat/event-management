// Module: Anti-Mock Guard Spec
// Purpose: Validates that zero placeholder video URLs ('dQw4w9WgXcQ') or mock data constants exist in apps/api/src and apps/web

import { describe, it, expect } from "vitest";
import * as path from "path";
import * as fs from "fs";
import * as os from "os";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
  FORBIDDEN_TOKENS,
  FORBIDDEN_CONST_PATTERNS,
  scanDirectory,
} = require("../../../../../scripts/anti-mock-guard");

describe("Anti-Mock & Placeholder Video Guard", () => {
  const rootDir = path.resolve(__dirname, "../../../../..");

  it("1. should define all critical mock constants and placeholder video IDs in forbidden tokens list", () => {
    // Construct token dynamically to prevent self-matching
    const rickrollToken = [
      "d",
      "Q",
      "w",
      "4",
      "w",
      "9",
      "W",
      "g",
      "X",
      "c",
      "Q",
    ].join("");
    expect(FORBIDDEN_TOKENS).toContain(rickrollToken);
    expect(FORBIDDEN_TOKENS).toContain("DEFAULT_BADGES");
    expect(FORBIDDEN_TOKENS).toContain("DEFAULT_POINTS_HISTORY");
    expect(FORBIDDEN_TOKENS).toContain("DEFAULT_FIELD_WORK_HISTORY");
    expect(FORBIDDEN_TOKENS).toContain("DEFAULT_NOTIFICATIONS");
    expect(FORBIDDEN_TOKENS).toContain("fallbackClasses");
    expect(FORBIDDEN_TOKENS).toContain("fallbackCertificates");
    expect(FORBIDDEN_TOKENS).toContain("fallbackHistory");
    expect(FORBIDDEN_TOKENS).toContain("fallbackResources");
    expect(FORBIDDEN_TOKENS).toContain("fallbackEvents");
    expect(FORBIDDEN_TOKENS).toContain("fallbackAnalytics");
    expect(FORBIDDEN_TOKENS).toContain("fallbackSlots");
    expect(FORBIDDEN_CONST_PATTERNS.length).toBeGreaterThan(0);
  });

  it("2. should verify ZERO forbidden tokens or mock constants exist in apps/api/src", () => {
    const apiSrc = path.join(rootDir, "apps/api/src");
    const violations = scanDirectory(apiSrc, []);
    expect(violations).toEqual([]);
  });

  it("3. should verify ZERO forbidden tokens or mock constants exist in apps/web", () => {
    const webSrc = path.join(rootDir, "apps/web");
    const violations = scanDirectory(webSrc, []);
    expect(violations).toEqual([]);
  });

  it("4. should detect violations when forbidden Rickroll token or mock constants are introduced", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "anti-mock-test-"));
    try {
      const rickrollToken = [
        "d",
        "Q",
        "w",
        "4",
        "w",
        "9",
        "W",
        "g",
        "X",
        "c",
        "Q",
      ].join("");

      // File with rickroll URL
      const file1 = path.join(tempDir, "video.ts");
      fs.writeFileSync(
        file1,
        `export const url = "https://youtube.com/watch?v=${rickrollToken}";`,
      );

      // File with mock data constant
      const file2 = path.join(tempDir, "mock-classes.ts");
      fs.writeFileSync(file2, `export const mockClasses = [{ id: "1" }];`);

      // File with fallback data constant
      const file3 = path.join(tempDir, "fallback.ts");
      fs.writeFileSync(file3, `const fallbackEvents = [{ id: "ev-1" }];`);

      const violations = scanDirectory(tempDir, []);
      expect(violations.length).toBe(3);
      expect(violations.some((v: any) => v.token === rickrollToken)).toBe(true);
      expect(violations.some((v: any) => v.token.includes("mockClasses"))).toBe(
        true,
      );
      expect(
        violations.some((v: any) => v.token.includes("fallbackEvents")),
      ).toBe(true);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("5. should detect anonymous event-like arrays, defaultEvents, sample objects, lorem, and 65.5", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "anti-mock-ast-"));
    try {
      fs.writeFileSync(
        path.join(tempDir, "events-component.tsx"),
        `export const items = [{ title: "Conference", venue: "Dhaka", scheduleStart: "2026-01-01" }];\n` +
          `const defaultEvents = [{ id: 1 }];\n` +
          `const sampleUsers = { a: "test" };\n` +
          `const rate = 65.5;\n` +
          `const copy = "Lorem ipsum";\n`,
      );

      const violations = scanDirectory(tempDir, []);
      expect(violations.length).toBe(5);
      expect(
        violations.some((v: any) =>
          v.token.includes("hardcoded-event-like-array"),
        ),
      ).toBe(true);
      expect(
        violations.some((v: any) => v.token.includes("defaultEvents")),
      ).toBe(true);
      expect(violations.some((v: any) => v.token.includes("sampleUsers"))).toBe(
        true,
      );
      expect(violations.some((v: any) => v.token === "65.5")).toBe(true);
      expect(violations.some((v: any) => v.token === "lorem")).toBe(true);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
