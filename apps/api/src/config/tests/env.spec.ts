// Module: Environment Configuration Tests
// Purpose: Verify fail-fast startup validation for required environment variables and production safeguards

import { describe, it, expect } from "vitest";
import { validateEnv } from "../env";

describe("validateEnv startup validation", () => {
  const validBaseEnv = {
    NODE_ENV: "development",
    DATABASE_URL:
      "postgresql://postgres:postgres@localhost:5432/event_management",
    JWT_SECRET: "super-secure-jwt-secret-for-development-mode",
    PORT: "3001",
  };

  it("should pass validation when all required variables are provided", () => {
    const env = validateEnv(validBaseEnv);
    expect(env.DATABASE_URL).toBe(validBaseEnv.DATABASE_URL);
    expect(env.JWT_SECRET).toBe(validBaseEnv.JWT_SECRET);
    expect(env.PORT).toBe(3001);
    expect(env.NODE_ENV).toBe("development");
  });

  it("should fail fast when DATABASE_URL is missing", () => {
    const invalidEnv = { ...validBaseEnv, DATABASE_URL: "" };
    expect(() => validateEnv(invalidEnv)).toThrow(/DATABASE_URL/);
  });

  it("should fail fast when JWT_SECRET is missing", () => {
    const invalidEnv = { ...validBaseEnv, JWT_SECRET: "" };
    expect(() => validateEnv(invalidEnv)).toThrow(/JWT_SECRET/);
  });

  it("should refuse to start in production if JWT_SECRET is shorter than 16 characters", () => {
    const prodEnv = {
      NODE_ENV: "production",
      DATABASE_URL:
        "postgresql://prod_user:strong_pass@db.internal:5432/event_management",
      JWT_SECRET: "short",
      OTP_PEPPER: "super-secure-production-otp-pepper-key-32-chars",
      WEB_URL: "https://events.as-sunnah.org",
    };
    expect(() => validateEnv(prodEnv)).toThrow(
      /at least 16 characters in production/,
    );
  });

  it("should refuse to start in production if DATABASE_URL points to localhost", () => {
    const prodEnv = {
      NODE_ENV: "production",
      DATABASE_URL:
        "postgresql://postgres:postgres@localhost:5432/event_management",
      JWT_SECRET: "super-secure-production-jwt-secret-key-32-chars",
      OTP_PEPPER: "super-secure-production-otp-pepper-key-32-chars",
      WEB_URL: "https://events.as-sunnah.org",
    };
    expect(() => validateEnv(prodEnv)).toThrow(
      /must point to a production database, not localhost/,
    );
  });

  it("should refuse to start in production if WEB_URL and APP_URL are missing", () => {
    const prodEnv = {
      NODE_ENV: "production",
      DATABASE_URL:
        "postgresql://prod_user:strong_pass@db.internal:5432/event_management",
      JWT_SECRET: "super-secure-production-jwt-secret-key-32-chars",
      OTP_PEPPER: "super-secure-production-otp-pepper-key-32-chars",
    };
    expect(() => validateEnv(prodEnv)).toThrow(
      /WEB_URL or APP_URL is required in production/,
    );
  });

  it("should refuse to start in production if OTP_PEPPER is shorter than 16 characters or missing/dev default", () => {
    const prodEnv = {
      NODE_ENV: "production",
      DATABASE_URL:
        "postgresql://prod_user:strong_pass@db.internal:5432/event_management",
      JWT_SECRET: "super-secure-production-jwt-secret-key-32-chars",
      OTP_PEPPER: "short",
      WEB_URL: "https://events.as-sunnah.org",
    };
    expect(() => validateEnv(prodEnv)).toThrow(
      /OTP_PEPPER must be at least 16 characters/,
    );

    const prodEnvWithoutPepper = {
      NODE_ENV: "production",
      DATABASE_URL:
        "postgresql://prod_user:strong_pass@db.internal:5432/event_management",
      JWT_SECRET: "super-secure-production-jwt-secret-key-32-chars",
      WEB_URL: "https://events.as-sunnah.org",
    };
    expect(() => validateEnv(prodEnvWithoutPepper)).toThrow(
      /OTP_PEPPER must be explicitly configured/,
    );

    const prodEnvWithDevDefault = {
      ...prodEnv,
      OTP_PEPPER: "dev-insecure-otp-pepper-secret-key-32-chars",
    };
    expect(() => validateEnv(prodEnvWithDevDefault)).toThrow(
      /OTP_PEPPER must be explicitly configured/,
    );
  });

  it("should pass in production when all production requirements are satisfied", () => {
    const prodEnv = {
      NODE_ENV: "production",
      DATABASE_URL:
        "postgresql://prod_user:strong_pass@db.internal:5432/event_management",
      JWT_SECRET: "super-unique-production-jwt-signing-key-32ch!",
      OTP_PEPPER: "super-unique-production-otp-pepper-key-32-ch!",
      RESOURCE_SIGNING_SECRET: "super-unique-production-resource-key-32-chars!",
      TOTP_ENCRYPTION_KEY: "super-unique-production-totp-key-32-characters!",
      SESSION_SECRET: "super-unique-production-session-key-32-chars!",
      REDIS_HOST: "redis.internal",
      SMTP_HOST: "smtp.sendgrid.net",
      CORS_ORIGINS: "https://events.as-sunnah.org",
      COOKIE_SECURE: "true",
      ALLOW_LOCAL_STORAGE: "true",
      STORAGE_DIR: "/mnt/persistent-uploads",
      LOG_FALLBACK_DIR: "/mnt/persistent-logs",
      SSL_WIRELESS_MOCK_MODE: "false",
      SSL_WIRELESS_API_TOKEN: "valid-api-token",
      SSL_WIRELESS_SID: "AsSunnah",
      WEB_URL: "https://events.as-sunnah.org",
      APP_URL: "https://events.as-sunnah.org",
    };
    const env = validateEnv(prodEnv);
    expect(env.NODE_ENV).toBe("production");
    expect(env.OTP_PEPPER).toBe(prodEnv.OTP_PEPPER);
  });
});
