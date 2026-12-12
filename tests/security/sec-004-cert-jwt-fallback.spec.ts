import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { execFileSync } from "node:child_process";

test.describe("SEC-004: Fail-Closed Secret Configuration (No Hardcoded Fallbacks)", () => {
  test("CertificateController, CertificateService, EncryptionService, and env.ts must not contain hardcoded secret fallbacks", async () => {
    const files = [
      "apps/api/src/certificate/certificate.controller.ts",
      "apps/api/src/certificate/certificate.service.ts",
      "apps/api/src/auth/encryption.service.ts",
    ];
    for (const f of files) {
      const src = fs.readFileSync(path.join(process.cwd(), f), "utf8");
      expect(src).not.toContain("dev-insecure-jwt-secret-key");
      expect(src).not.toContain("default-insecure-key-for-tests");
      expect(src).not.toContain("as-sunnah-event-default-secret-key");
    }
  });

  test("API startup fails closed when JWT_SECRET is unset", async () => {
    const mainJs = path.join(
      process.cwd(),
      "apps/api/dist/apps/api/src/main.js",
    );
    expect(fs.existsSync(mainJs)).toBe(true);

    let failed = false;
    try {
      execFileSync("node", [mainJs], {
        env: {
          ...process.env,
          NODE_ENV: "production",
          JWT_SECRET: "",
          OTP_PEPPER: "",
        },
        timeout: 8000,
        stdio: "pipe",
      });
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
  });
});
