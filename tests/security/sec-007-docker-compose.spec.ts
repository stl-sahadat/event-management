import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

test.describe("SEC-007, SEC-014, SEC-015: Infrastructure Security", () => {
  test("SEC-007: docker-compose.yml & infra/docker-compose.yml bind DB/Redis to 127.0.0.1 and require Redis password", () => {
    for (const rel of ["docker-compose.yml", "infra/docker-compose.yml"]) {
      const compose = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(compose, `${rel} must bind postgres to 127.0.0.1`).toContain(
        "127.0.0.1:5432:5432",
      );
      expect(compose, `${rel} must bind redis to 127.0.0.1`).toContain(
        "127.0.0.1:6379:6379",
      );
      expect(compose, `${rel} must not bind 0.0.0.0`).not.toContain("0.0.0.0:");
      expect(compose, `${rel} must not publish bare 5432:5432`).not.toMatch(
        /^\s*-\s*["']?5432:5432["']?\s*$/m,
      );
      expect(compose, `${rel} must not publish bare 6379:6379`).not.toMatch(
        /^\s*-\s*["']?6379:6379["']?\s*$/m,
      );
      expect(compose, `${rel} must enable Redis --requirepass`).toMatch(
        /--requirepass/,
      );
    }
  });

  test("SEC-007: docker-compose.prod.yml does not publish Postgres/Redis ports and requires env credentials", () => {
    const prodPath = path.join(process.cwd(), "docker-compose.prod.yml");
    expect(fs.existsSync(prodPath)).toBe(true);
    const prod = fs.readFileSync(prodPath, "utf8");
    expect(prod).not.toMatch(/5432:5432/);
    expect(prod).not.toMatch(/6379:6379/);
    expect(prod).toMatch(/--requirepass/);
    expect(prod).toMatch(/\$\{POSTGRES_PASSWORD:\?/);
    expect(prod).toMatch(/\$\{REDIS_PASSWORD:\?/);
  });

  test("SEC-014: .github/workflows/ci.yml has top-level least-privilege permissions block", () => {
    const ci = fs.readFileSync(
      path.join(process.cwd(), ".github/workflows/ci.yml"),
      "utf8",
    );
    expect(ci).toMatch(/^permissions:\s*\n\s+contents:\s*read/m);
  });

  test("SEC-015: apps/web/wrangler.jsonc contains no hardcoded tunnel or private URL", () => {
    const wrangler = fs.readFileSync(
      path.join(process.cwd(), "apps/web/wrangler.jsonc"),
      "utf8",
    );
    expect(wrangler).not.toMatch(/trycloudflare\.com/i);
    expect(wrangler).not.toMatch(/ngrok\.io/i);
  });
});
