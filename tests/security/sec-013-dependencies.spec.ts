import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { execSync } from "node:child_process";

test.describe("SEC-013: Dependency Risk & Pre-release Inventory", () => {
  test("docs/DEPENDENCY_RISK.md documents npm audit findings and all pre-release packages", () => {
    const riskDocPath = path.join(process.cwd(), "docs/DEPENDENCY_RISK.md");
    expect(
      fs.existsSync(riskDocPath),
      "docs/DEPENDENCY_RISK.md must exist",
    ).toBe(true);

    const content = fs.readFileSync(riskDocPath, "utf8");
    expect(content).toContain("@prisma/orm-postgres");
    expect(content).toContain("8.0.0-rc.24");
    expect(content).toContain("prisma");
    expect(content).toContain("8.0.0-rc.34");
    expect(content).toContain("@opennextjs/cloudflare");
    expect(content).toContain("workbox-webpack-plugin");
    expect(content).toContain("jest");
    expect(content.toLowerCase()).toContain("upgrade plan");
  });

  test("production dependencies have zero high or critical npm audit vulnerabilities", () => {
    let auditJson: any;
    try {
      const raw = execSync("npm audit --omit=dev --json", { encoding: "utf8" });
      auditJson = JSON.parse(raw);
    } catch (err: any) {
      auditJson = JSON.parse(err.stdout || "{}");
    }
    const vulns = auditJson?.metadata?.vulnerabilities || {};
    expect(vulns.critical ?? 0).toBe(0);
    expect(vulns.high ?? 0).toBe(0);
  });
});
