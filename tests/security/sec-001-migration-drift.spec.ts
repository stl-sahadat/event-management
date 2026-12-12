import { test, expect } from "@playwright/test";

import { API_URL, SHADOW_TEST_DB_URL, TEST_DB_URL } from "../test-env";

test.describe("SEC-001: Migration Drift & P2022 Profile Queries", () => {
  test("POST /otp/request must not return 500 on migrate-deploy database", async ({
    request,
  }) => {
    const res = await request.post(`${API_URL}/otp/request`, {
      data: { mobile: "+8801711000001" },
    });
    expect(res.status()).not.toBe(500);
  });

  test("prisma7 migrate diff must report zero drift on migrate-deploy database", async () => {
    const { execSync } = require("node:child_process");
    let exitCode = 0;
    try {
      execSync(
        "npx prisma7 migrate diff --exit-code --from-migrations prisma/migrations --to-schema prisma/schema.prisma",
        {
          stdio: "pipe",
          env: {
            ...process.env,
            DATABASE_URL: TEST_DB_URL,
            SHADOW_DATABASE_URL: SHADOW_TEST_DB_URL,
          },
        },
      );
    } catch (err: any) {
      exitCode = err.status || 1;
    }
    expect(exitCode).toBe(0);
  });

  test("prisma7 migrate diff fails non-zero when schema.prisma drifts without a migration", async () => {
    const { execSync } = require("node:child_process");
    const fs = require("node:fs");
    const os = require("node:os");
    const path = require("node:path");

    const tmpSchema = path.join(
      os.tmpdir(),
      `schema-drift-${Date.now()}.prisma`,
    );
    const baseSchema = fs.readFileSync("prisma/schema.prisma", "utf8");
    fs.writeFileSync(
      tmpSchema,
      baseSchema.replace(
        "model AdminUser {",
        "model AdminUser {\n  unmigratedDriftProbe String?",
      ),
    );

    let exitCode = 0;
    try {
      execSync(
        `npx prisma7 migrate diff --exit-code --from-migrations prisma/migrations --to-schema "${tmpSchema}"`,
        {
          stdio: "pipe",
          env: {
            ...process.env,
            DATABASE_URL: TEST_DB_URL,
            SHADOW_DATABASE_URL: SHADOW_TEST_DB_URL,
          },
        },
      );
    } catch (err: any) {
      exitCode = err.status || 1;
    } finally {
      if (fs.existsSync(tmpSchema)) fs.unlinkSync(tmpSchema);
    }
    expect(exitCode).not.toBe(0);
  });
});
