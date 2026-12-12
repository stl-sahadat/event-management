// Regression Test: ARCH-001 Shared Package CommonJS Compilation and Node Runtime Resolution
// Purpose: Verify packages/shared builds to CommonJS JavaScript and type declarations in dist/,
//          allowing plain Node.js to require @as-sunnah/shared without ts-node or syntax crashes.

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";

describe("ARCH-001: packages/shared compilation & Node runtime resolution", () => {
  const rootDir = path.resolve(__dirname, "../../../../");
  const sharedPkgJsonPath = path.join(rootDir, "packages/shared/package.json");
  const sharedDistIndexPath = path.join(
    rootDir,
    "packages/shared/dist/index.js",
  );
  const sharedDistTypesPath = path.join(
    rootDir,
    "packages/shared/dist/index.d.ts",
  );

  it("should configure packages/shared with dist/ entrypoints instead of raw src/index.ts", () => {
    const raw = fs.readFileSync(sharedPkgJsonPath, "utf-8");
    const pkg = JSON.parse(raw);

    expect(pkg.main).toBe("dist/index.js");
    expect(pkg.types).toBe("dist/index.d.ts");
    expect(pkg.scripts?.build).toBeDefined();
    expect(pkg.main).not.toContain(".ts");
  });

  it("should output valid CommonJS JavaScript and declaration files in dist/", () => {
    expect(fs.existsSync(sharedDistIndexPath)).toBe(true);
    expect(fs.existsSync(sharedDistTypesPath)).toBe(true);

    const compiledJs = fs.readFileSync(sharedDistIndexPath, "utf-8");
    // CommonJS emitted code must not contain naked top-level ES module export statements
    expect(compiledJs).toContain("exports");
    expect(compiledJs).not.toMatch(/^export\s+/m);
  });

  it("should successfully require @as-sunnah/shared under plain Node without ts-node", () => {
    // Execute a plain Node child process requiring @as-sunnah/shared from repo root
    const stdout = execSync(
      `node -e "const s = require('@as-sunnah/shared'); console.log(typeof s.normalizeMobile);"`,
      { cwd: rootDir, encoding: "utf-8" },
    ).trim();

    expect(stdout).toBe("function");
  });
});
