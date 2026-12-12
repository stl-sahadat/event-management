// Module: Process-Level Startup Boot Tests
// Purpose: Verify process-level non-zero exit when booted with NODE_ENV=production and weak secrets
// Key Features: Child process spawn, non-zero exit code assertion, stderr validation without secret leaks

import { describe, it, expect } from "vitest";
import { spawnSync } from "child_process";
import * as path from "path";
import * as fs from "fs";

describe("SEC-001 Process-Level Boot Validation", () => {
  const rootDir = path.resolve(__dirname, "../../../../../");

  it("should exit non-zero when booted with NODE_ENV=production and weak dev secret", () => {
    const weakSecret = "dev-insecure-jwt-secret-key-32-characters-minimum";

    // Verify whether compiled API dist or shared dist exists
    const apiDistPath = path.resolve(
      rootDir,
      "apps/api/dist/apps/api/src/config/env.js",
    );
    let bootCommand: { bin: string; args: string[] };

    if (fs.existsSync(apiDistPath)) {
      bootCommand = {
        bin: "node",
        args: ["-e", `require('${apiDistPath}').validateEnv()`],
      };
    } else {
      bootCommand = {
        bin: "node",
        args: [
          "-e",
          `const { validateProductionConfig } = require('${path.resolve(rootDir, "packages/shared")}'); validateProductionConfig(process.env);`,
        ],
      };
    }

    const result = spawnSync(bootCommand.bin, bootCommand.args, {
      cwd: rootDir,
      env: {
        ...process.env,
        NODE_ENV: "production",
        JWT_SECRET: weakSecret,
        DATABASE_URL:
          "postgresql://prod_user:prod_pass@db.internal:5432/event_management",
        OTP_PEPPER: "valid-otp-pepper-random-prod-key-32ch!",
        RESOURCE_SIGNING_SECRET: "valid-resource-signing-random-prod-32ch!",
        TOTP_ENCRYPTION_KEY: "valid-totp-encryption-random-prod-32ch!",
        SESSION_SECRET: "valid-session-secret-random-prod-32ch!",
        REDIS_HOST: "redis.internal",
        SMTP_HOST: "smtp.sendgrid.net",
        CORS_ORIGINS: "https://events.as-sunnah.org",
        COOKIE_SECURE: "true",
        ALLOW_LOCAL_STORAGE: "true",
        SSL_WIRELESS_MOCK_MODE: "false",
        SSL_WIRELESS_API_TOKEN: "valid-token",
        SSL_WIRELESS_SID: "AsSunnah",
        WEB_URL: "https://events.as-sunnah.org",
        APP_URL: "https://events.as-sunnah.org",
      },
      encoding: "utf8",
    });

    // Assert that the process refused to start with a non-zero exit code
    expect(result.status).not.toBe(0);

    const output = (result.stderr || "") + (result.stdout || "");
    // Assert descriptive error output
    expect(output).toMatch(
      /API startup refused in production|PRODUCTION SECURITY SAFEGUARDS|weak pattern/i,
    );

    // CRITICAL: Ensure raw secret is NEVER printed to stdout or stderr
    expect(result.stdout || "").not.toContain(weakSecret);
    expect(result.stderr || "").not.toContain(weakSecret);
  });
});
