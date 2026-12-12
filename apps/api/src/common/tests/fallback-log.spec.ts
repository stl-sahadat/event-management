import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  appendDurableFallbackLog,
  maskMobileNumber,
  resolveLogFallbackDir,
} from "../utils/retry.util";
import { validateProductionEnvironment } from "../../../../../packages/shared/src/env.validator";

describe("ITEM C: Durable Fallback Logs Hardening", () => {
  const origEnv = { ...process.env };
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "fallback-log-test-"));
  });

  afterEach(() => {
    process.env = { ...origEnv };
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("defaults LOG_FALLBACK_DIR to os.tmpdir() outside repo in tests and honors explicit LOG_FALLBACK_DIR", () => {
    delete process.env.LOG_FALLBACK_DIR;
    process.env.NODE_ENV = "test";
    const defaultDir = resolveLogFallbackDir();
    expect(defaultDir.startsWith(os.tmpdir())).toBe(true);
    expect(defaultDir.startsWith(process.cwd())).toBe(false);

    process.env.LOG_FALLBACK_DIR = tempDir;
    expect(resolveLogFallbackDir()).toBe(path.resolve(tempDir));
  });

  it("writes files with mode 0600, masks mobile numbers, and strips OTP codes and tokens", () => {
    process.env.LOG_FALLBACK_DIR = tempDir;
    appendDurableFallbackLog("otp-audit-fallback.jsonl", {
      mobile: "+8801712345678",
      action: "OTP_SENT",
      code: "123456",
      debugCode: "123456",
      token: "secret-magic-token",
      tokenHash: "abc123hash",
      sessionToken: "secret-session",
      details: {
        phone: "01812345678",
        otp: "654321",
      },
    });

    const filePath = path.join(tempDir, "otp-audit-fallback.jsonl");
    expect(fs.existsSync(filePath)).toBe(true);
    const mode = fs.statSync(filePath).mode & 0o777;
    expect(mode).toBe(0o600);

    const content = fs.readFileSync(filePath, "utf8");
    expect(content).toContain("+8801*****678");
    expect(content).toContain("018*****678");
    expect(content).not.toContain("+8801712345678");
    expect(content).not.toContain("01812345678");
    expect(content).not.toContain("123456");
    expect(content).not.toContain("654321");
    expect(content).not.toContain("secret-magic-token");
    expect(content).not.toContain("abc123hash");
    expect(content).not.toContain("secret-session");
  });

  it("rotates fallback log file when LOG_FALLBACK_MAX_BYTES is exceeded", () => {
    process.env.LOG_FALLBACK_DIR = tempDir;
    process.env.LOG_FALLBACK_MAX_BYTES = "80";

    appendDurableFallbackLog("audit-fallback.jsonl", {
      actorId: "admin-1",
      action: "FIRST_EVENT",
      details: { note: "first payload exceeding 80 bytes easily" },
    });
    appendDurableFallbackLog("audit-fallback.jsonl", {
      actorId: "admin-2",
      action: "SECOND_EVENT",
      details: { note: "second payload after rotation" },
    });

    const files = fs.readdirSync(tempDir);
    expect(files.some((f) => f === "audit-fallback.jsonl")).toBe(true);
    expect(
      files.some(
        (f) => f.startsWith("audit-fallback.jsonl.") && f.endsWith(".1"),
      ),
    ).toBe(true);
  });

  it("production validator requires explicit persistent LOG_FALLBACK_DIR (rejects missing or /tmp)", () => {
    expect(() =>
      validateProductionEnvironment(
        {
          NODE_ENV: "production",
          LOG_FALLBACK_DIR: "/tmp/logs",
        },
        { context: "api" },
      ),
    ).toThrow(/LOG_FALLBACK_DIR/);

    expect(() =>
      validateProductionEnvironment(
        {
          NODE_ENV: "production",
        },
        { context: "api" },
      ),
    ).toThrow(/LOG_FALLBACK_DIR/);
  });

  it("maskMobileNumber masks standard BD and generic numbers", () => {
    expect(maskMobileNumber("+8801712345678")).toBe("+8801*****678");
    expect(maskMobileNumber("01712345678")).toBe("017*****678");
  });
});
