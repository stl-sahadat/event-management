import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import { execSync } from "child_process";
import { describe, it, expect } from "vitest";

describe("DB-001: Database Migration Baseline & Integrity Regression Test", () => {
  const findRootDir = () => {
    let cur = process.cwd();
    for (let i = 0; i < 4; i++) {
      if (existsSync(resolve(cur, "prisma/schema.prisma"))) {
        return cur;
      }
      cur = resolve(cur, "..");
    }
    return process.cwd();
  };

  const rootDir = findRootDir();
  const migrationsDir = resolve(rootDir, "prisma/migrations");
  const lockFilePath = resolve(migrationsDir, "migration_lock.toml");
  const initMigrationDir = resolve(migrationsDir, "0_init");
  const initSqlPath = resolve(initMigrationDir, "migration.sql");
  const schemaPath = resolve(rootDir, "prisma/schema.prisma");

  it("must contain prisma/migrations/migration_lock.toml specifying postgresql provider", () => {
    expect(existsSync(lockFilePath)).toBe(true);
    const lockContent = readFileSync(lockFilePath, "utf8");
    expect(lockContent).toMatch(/provider\s*=\s*["']postgresql["']/);
  });

  it("must contain baseline migration 0_init/migration.sql creating foundational tables", () => {
    expect(existsSync(initSqlPath)).toBe(true);
    const sqlContent = readFileSync(initSqlPath, "utf8");
    expect(sqlContent).toContain('CREATE TABLE "AdminUser"');
    expect(sqlContent).toContain('CREATE TABLE "Profile"');
    expect(sqlContent).toContain('CREATE TABLE "Event"');
    expect(sqlContent).toContain('CREATE TABLE "FormSubmission"');
  });

  it(
    "prisma migrate diff must report ZERO drift between prisma/migrations and prisma/schema.prisma",
    { timeout: 30000 },
    () => {
      const shadowUrl =
        process.env.SHADOW_DATABASE_URL ||
        "postgresql://user:password@localhost:5432/event_management_shadow?schema=public";
      const diffCmd = `npx @prisma/prisma7 migrate diff --exit-code --from-migrations "${migrationsDir}" --to-schema "${schemaPath}"`;
      let exitCode = 0;
      try {
        execSync(diffCmd, {
          cwd: rootDir,
          stdio: "pipe",
          env: {
            ...process.env,
            SHADOW_DATABASE_URL: shadowUrl,
          },
        });
      } catch (err: any) {
        exitCode = err.status ?? 1;
      }
      expect(exitCode).toBe(0);
    },
  );
});
