// Module: Production Environment Validation Matrix Tests
// Purpose: Verify strict fail-fast validation for all SEC-001 production security requirements
// Key Features: Table-driven unit tests covering secrets, SSL Wireless, DB, Redis, SMTP, CORS, cookies, storage

import { describe, it, expect } from "vitest";
import { validateEnv } from "../env";

describe("SEC-001 Production Environment Validator Matrix", () => {
  const validProductionConfig: Record<string, string> = {
    NODE_ENV: "production",
    DATABASE_URL:
      "postgresql://prod_user:aLongStrongDatabasePassword999@db.internal.net:5432/event_management",
    JWT_SECRET: "jwt-prod-signing-key-random-unique-length-above-32!",
    OTP_PEPPER: "otp-prod-pepper-hash-random-unique-length-above-32!",
    RESOURCE_SIGNING_SECRET:
      "res-prod-signing-key-random-unique-length-above-32!",
    TOTP_ENCRYPTION_KEY: "totp-prod-encrypt-key-random-unique-length-above-32!",
    SESSION_SECRET: "sess-prod-cookie-key-random-unique-length-above-32!",
    REDIS_HOST: "redis.internal.net",
    REDIS_PORT: "6379",
    WEB_URL: "https://events.as-sunnah.org",
    APP_URL: "https://events.as-sunnah.org",
    SHORT_LINK_BASE_URL: "https://as-sunnah.org/l",
    SMTP_HOST: "smtp.sendgrid.net",
    SMTP_PORT: "587",
    SMTP_SECURE: "true",
    SMTP_FROM: "no-reply@as-sunnah.org",
    CORS_ORIGINS: "https://events.as-sunnah.org,https://admin.as-sunnah.org",
    COOKIE_SECURE: "true",
    STORAGE_DIR: "/mnt/nfs/persistent/uploads",
    LOG_FALLBACK_DIR: "/mnt/nfs/persistent/logs",
    ALLOW_LOCAL_STORAGE: "true",
    SSL_WIRELESS_MOCK_MODE: "false",
    SSL_WIRELESS_API_TOKEN: "ssl-prod-live-api-token-998877",
    SSL_WIRELESS_SID: "AsSunnahLive",
  };

  it("should pass validation when full valid production configuration is provided", () => {
    const env = validateEnv(validProductionConfig);
    expect(env.NODE_ENV).toBe("production");
    expect(env.DATABASE_URL).toBe(validProductionConfig.DATABASE_URL);
  });

  // Table-driven test cases for invalid configurations
  const testCases: Array<{
    name: string;
    override: Partial<Record<string, string>>;
    deleteKeys?: string[];
    expectedErrorRegex: RegExp;
  }> = [
    // 1. JWT_SECRET
    {
      name: "JWT_SECRET is missing",
      override: { JWT_SECRET: "" },
      expectedErrorRegex: /JWT_SECRET/,
    },
    {
      name: "JWT_SECRET is shorter than 32 characters",
      override: { JWT_SECRET: "short-jwt-secret-under-32-chars" },
      expectedErrorRegex: /JWT_SECRET.*(32|length|characters)/i,
    },
    {
      name: "JWT_SECRET contains weak pattern dev-insecure",
      override: {
        JWT_SECRET: "dev-insecure-jwt-signing-key-over-32-characters-long",
      },
      expectedErrorRegex: /JWT_SECRET.*weak.*dev-insecure/i,
    },
    {
      name: "JWT_SECRET contains weak pattern change-in-prod",
      override: {
        JWT_SECRET: "change-in-prod-jwt-signing-key-over-32-characters-long",
      },
      expectedErrorRegex: /JWT_SECRET.*weak.*change-in-prod/i,
    },
    {
      name: "JWT_SECRET contains weak pattern changeme",
      override: {
        JWT_SECRET: "changeme-jwt-signing-key-over-32-characters-long",
      },
      expectedErrorRegex: /JWT_SECRET.*weak.*changeme/i,
    },
    {
      name: "JWT_SECRET contains weak pattern secret",
      override: {
        JWT_SECRET: "my-super-secret-jwt-signing-key-over-32-characters-long",
      },
      expectedErrorRegex: /JWT_SECRET.*weak.*secret/i,
    },
    {
      name: "JWT_SECRET contains weak pattern password",
      override: {
        JWT_SECRET:
          "my-strong-password-jwt-signing-key-over-32-characters-long",
      },
      expectedErrorRegex: /JWT_SECRET.*weak.*password/i,
    },
    {
      name: "JWT_SECRET contains weak pattern example",
      override: {
        JWT_SECRET: "an-example-jwt-signing-key-over-32-characters-long",
      },
      expectedErrorRegex: /JWT_SECRET.*weak.*example/i,
    },
    {
      name: "JWT_SECRET contains weak pattern test",
      override: {
        JWT_SECRET: "a-test-environment-jwt-signing-key-over-32-characters",
      },
      expectedErrorRegex: /JWT_SECRET.*weak.*test/i,
    },
    {
      name: "JWT_SECRET reuses value of OTP_PEPPER",
      override: { JWT_SECRET: validProductionConfig.OTP_PEPPER },
      expectedErrorRegex: /JWT_SECRET.*reuse/i,
    },

    // 2. OTP_PEPPER
    {
      name: "OTP_PEPPER is missing",
      override: { OTP_PEPPER: "" },
      expectedErrorRegex: /OTP_PEPPER/,
    },
    {
      name: "OTP_PEPPER is shorter than 32 characters",
      override: { OTP_PEPPER: "short-otp-pepper-under-32-chars" },
      expectedErrorRegex: /OTP_PEPPER.*(32|length|characters)/i,
    },
    {
      name: "OTP_PEPPER contains weak pattern dev-insecure",
      override: { OTP_PEPPER: "dev-insecure-otp-pepper-secret-key-32-chars" },
      expectedErrorRegex: /OTP_PEPPER.*weak.*dev-insecure/i,
    },
    {
      name: "OTP_PEPPER reuses value of RESOURCE_SIGNING_SECRET",
      override: { OTP_PEPPER: validProductionConfig.RESOURCE_SIGNING_SECRET },
      expectedErrorRegex: /OTP_PEPPER.*reuse/i,
    },

    // 3. RESOURCE_SIGNING_SECRET
    {
      name: "RESOURCE_SIGNING_SECRET is missing",
      override: { RESOURCE_SIGNING_SECRET: "" },
      expectedErrorRegex: /RESOURCE_SIGNING_SECRET/,
    },
    {
      name: "RESOURCE_SIGNING_SECRET is omitted in production (no longer optional)",
      override: {},
      deleteKeys: ["RESOURCE_SIGNING_SECRET"],
      expectedErrorRegex: /RESOURCE_SIGNING_SECRET/,
    },
    {
      name: "RESOURCE_SIGNING_SECRET is shorter than 32 characters",
      override: { RESOURCE_SIGNING_SECRET: "short-res-secret-under-32-chars" },
      expectedErrorRegex: /RESOURCE_SIGNING_SECRET.*(32|length|characters)/i,
    },
    {
      name: "RESOURCE_SIGNING_SECRET contains weak pattern secret",
      override: {
        RESOURCE_SIGNING_SECRET:
          "this-resource-secret-value-is-over-32-characters-long",
      },
      expectedErrorRegex: /RESOURCE_SIGNING_SECRET.*weak.*secret/i,
    },

    // 4. TOTP encryption key
    {
      name: "TOTP_ENCRYPTION_KEY is missing in production",
      override: {},
      deleteKeys: ["TOTP_ENCRYPTION_KEY", "ADMIN_TOTP_ENCRYPTION_KEY"],
      expectedErrorRegex: /TOTP.*(ENCRYPTION_KEY|key)/i,
    },
    {
      name: "TOTP_ENCRYPTION_KEY is shorter than 32 characters",
      override: { TOTP_ENCRYPTION_KEY: "short-totp-key-under-32-chars" },
      expectedErrorRegex: /TOTP.*(32|length|characters)/i,
    },
    {
      name: "TOTP_ENCRYPTION_KEY contains weak pattern changeme",
      override: {
        TOTP_ENCRYPTION_KEY: "changeme-totp-key-over-32-characters-long-now",
      },
      expectedErrorRegex: /TOTP.*weak.*changeme/i,
    },
    {
      name: "TOTP_ENCRYPTION_KEY reuses value of JWT_SECRET",
      override: { TOTP_ENCRYPTION_KEY: validProductionConfig.JWT_SECRET },
      expectedErrorRegex: /TOTP.*reuse/i,
    },

    // 5. Cookie / Session secret
    {
      name: "SESSION_SECRET is missing in production",
      override: {},
      deleteKeys: ["SESSION_SECRET", "COOKIE_SECRET"],
      expectedErrorRegex: /SESSION_SECRET|COOKIE_SECRET/i,
    },
    {
      name: "SESSION_SECRET is shorter than 32 characters",
      override: { SESSION_SECRET: "short-session-key-under-32-char" },
      expectedErrorRegex: /SESSION_SECRET.*(32|length|characters)/i,
    },
    {
      name: "SESSION_SECRET contains weak pattern test",
      override: {
        SESSION_SECRET: "testing-session-key-over-32-characters-long-now",
      },
      expectedErrorRegex: /SESSION_SECRET.*weak.*test/i,
    },
    {
      name: "SESSION_SECRET reuses value of OTP_PEPPER",
      override: { SESSION_SECRET: validProductionConfig.OTP_PEPPER },
      expectedErrorRegex: /SESSION_SECRET.*reuse/i,
    },

    // 6. SSL Wireless
    {
      name: "SSL_WIRELESS_MOCK_MODE is true in production",
      override: { SSL_WIRELESS_MOCK_MODE: "true" },
      expectedErrorRegex:
        /SSL_WIRELESS_MOCK_MODE.*(production|refuse|forbidden|false)/i,
    },
    {
      name: "SSL_WIRELESS_API_TOKEN is missing in production",
      override: { SSL_WIRELESS_API_TOKEN: "" },
      expectedErrorRegex: /SSL_WIRELESS_API_TOKEN/i,
    },
    {
      name: "SSL_WIRELESS_SID is missing in production",
      override: { SSL_WIRELESS_SID: "" },
      expectedErrorRegex: /SSL_WIRELESS_SID/i,
    },

    // 7. SMTP host localhost
    {
      name: "SMTP_HOST is localhost in production",
      override: { SMTP_HOST: "localhost" },
      expectedErrorRegex: /SMTP_HOST.*localhost/i,
    },
    {
      name: "SMTP_HOST is 127.0.0.1 in production",
      override: { SMTP_HOST: "127.0.0.1" },
      expectedErrorRegex: /SMTP_HOST.*localhost/i,
    },

    // 8. DATABASE_URL localhost defaults
    {
      name: "DATABASE_URL points to localhost in production",
      override: {
        DATABASE_URL:
          "postgresql://postgres:postgres@localhost:5432/event_management",
      },
      expectedErrorRegex: /DATABASE_URL.*localhost/i,
    },
    {
      name: "DATABASE_URL points to 127.0.0.1 in production",
      override: {
        DATABASE_URL:
          "postgresql://postgres:postgres@127.0.0.1:5432/event_management",
      },
      expectedErrorRegex: /DATABASE_URL.*localhost/i,
    },

    // 9. REDIS_URL or REDIS_HOST localhost defaults
    {
      name: "REDIS_HOST points to 127.0.0.1 in production",
      override: { REDIS_HOST: "127.0.0.1" },
      expectedErrorRegex: /REDIS.*localhost/i,
    },
    {
      name: "REDIS_HOST points to localhost in production",
      override: { REDIS_HOST: "localhost" },
      expectedErrorRegex: /REDIS.*localhost/i,
    },
    {
      name: "REDIS_URL points to localhost in production",
      override: { REDIS_HOST: "", REDIS_URL: "redis://localhost:6379" },
      expectedErrorRegex: /REDIS.*localhost/i,
    },

    // 10. CORS origins
    {
      name: "CORS_ORIGINS contains wildcard * in production",
      override: { CORS_ORIGINS: "*" },
      expectedErrorRegex: /CORS.*(wildcard|\*)/i,
    },
    {
      name: "CORS_ORIGINS contains wildcard * among valid origins in production",
      override: { CORS_ORIGINS: "https://events.as-sunnah.org, *" },
      expectedErrorRegex: /CORS.*(wildcard|\*)/i,
    },
    {
      name: "CORS_ORIGINS contains localhost in production",
      override: {
        CORS_ORIGINS: "https://events.as-sunnah.org, http://localhost:3000",
      },
      expectedErrorRegex: /CORS.*localhost/i,
    },
    {
      name: "CORS_ORIGINS contains 127.0.0.1 in production",
      override: { CORS_ORIGINS: "http://127.0.0.1:3000" },
      expectedErrorRegex: /CORS.*localhost/i,
    },

    // 11. Cookie security
    {
      name: "COOKIE_SECURE is false in production",
      override: { COOKIE_SECURE: "false" },
      expectedErrorRegex: /COOKIE_SECURE.*(Secure|true|production)/i,
    },

    // 12. Storage configuration
    {
      name: "STORAGE_DIR is non-persistent local path without ALLOW_LOCAL_STORAGE=true",
      override: { STORAGE_DIR: "uploads", ALLOW_LOCAL_STORAGE: "false" },
      expectedErrorRegex: /STORAGE.*ALLOW_LOCAL_STORAGE/i,
    },
    {
      name: "STORAGE_DIR is relative path without ALLOW_LOCAL_STORAGE flag set",
      override: { STORAGE_DIR: "./var/uploads" },
      deleteKeys: ["ALLOW_LOCAL_STORAGE"],
      expectedErrorRegex: /STORAGE.*ALLOW_LOCAL_STORAGE/i,
    },
  ];

  for (const tc of testCases) {
    it(`should refuse startup when ${tc.name}`, () => {
      const config: Record<string, string | undefined> = {
        ...validProductionConfig,
        ...tc.override,
      };
      if (tc.deleteKeys) {
        for (const k of tc.deleteKeys) {
          delete config[k];
        }
      }

      let thrownError: Error | null = null;
      try {
        validateEnv(config);
      } catch (err: any) {
        thrownError = err;
      }

      expect(
        thrownError,
        `Expected startup validation to throw for case: ${tc.name}`,
      ).not.toBeNull();
      expect(thrownError!.message).toMatch(tc.expectedErrorRegex);
    });
  }

  it("should NEVER print secret values in error messages or logs", () => {
    const sensitiveValue =
      "super-secret-unique-raw-payload-value-never-log-this-998877";
    const configWithSecret: Record<string, string> = {
      ...validProductionConfig,
      JWT_SECRET: sensitiveValue, // contains 'secret'
    };

    let thrownMessage = "";
    try {
      validateEnv(configWithSecret);
    } catch (err: any) {
      thrownMessage = err.message;
    }

    expect(thrownMessage).toContain("JWT_SECRET");
    expect(thrownMessage).not.toContain(sensitiveValue);
  });

  it("should preserve development and test behavior unchanged", () => {
    const devConfig = {
      NODE_ENV: "development",
      DATABASE_URL:
        "postgresql://postgres:postgres@localhost:5432/event_management",
      JWT_SECRET: "dev-jwt-secret",
      OTP_PEPPER: "dev-insecure-otp-pepper-secret-key-32-chars",
      PORT: "3001",
    };
    const parsedDev = validateEnv(devConfig);
    expect(parsedDev.NODE_ENV).toBe("development");

    const testConfig = {
      NODE_ENV: "test",
      DATABASE_URL:
        "postgresql://postgres:postgres@localhost:5432/event_management_test",
      JWT_SECRET: "test-secret",
      OTP_PEPPER: "test-pepper-16-chars",
      PORT: "3001",
    };
    const parsedTest = validateEnv(testConfig);
    expect(parsedTest.NODE_ENV).toBe("test");
  });

  describe("F-3 Production Storage Validation Rules", () => {
    it("should accept valid S3/R2 storage configuration in production without ALLOW_LOCAL_STORAGE", () => {
      const s3ProdConfig: Record<string, string> = {
        ...validProductionConfig,
        STORAGE_DRIVER: "s3",
        S3_ENDPOINT: "https://account123.r2.cloudflarestorage.com",
        S3_REGION: "auto",
        S3_BUCKET: "assunnah-prod-uploads",
        S3_ACCESS_KEY_ID: "R2KEY99A1B2C3D4E5F6G7H8",
        S3_SECRET_ACCESS_KEY: "r2_prod_access_98f3a1b7c4e2d6f890123456",
      };
      delete s3ProdConfig.ALLOW_LOCAL_STORAGE;

      const parsed = validateEnv(s3ProdConfig);
      expect(parsed.STORAGE_DRIVER).toBe("s3");
    });

    it("should refuse STORAGE_DRIVER=s3 when bucket or credentials are missing or placeholders", () => {
      expect(() =>
        validateEnv({
          ...validProductionConfig,
          STORAGE_DRIVER: "s3",
          S3_BUCKET: "assunnah-prod-uploads",
          S3_ACCESS_KEY_ID: "replace_with_s3_access_key_id",
          S3_SECRET_ACCESS_KEY: "r2_prod_access_98f3a1b7c4e2d6f890123456",
        }),
      ).toThrow(/S3_ACCESS_KEY_ID/);

      expect(() =>
        validateEnv({
          ...validProductionConfig,
          STORAGE_DRIVER: "s3",
          S3_BUCKET: "",
          S3_ACCESS_KEY_ID: "R2KEY99A1B2C3D4E5F6G7H8",
          S3_SECRET_ACCESS_KEY: "r2_prod_access_98f3a1b7c4e2d6f890123456",
        }),
      ).toThrow(/S3_BUCKET/);
    });

    it("should refuse STORAGE_DRIVER=local in production without ALLOW_LOCAL_STORAGE=true", () => {
      const localUnapproved: Record<string, string> = {
        ...validProductionConfig,
        STORAGE_DRIVER: "local",
        STORAGE_DIR: "/mnt/nfs/persistent/uploads",
        LOG_FALLBACK_DIR: "/mnt/nfs/persistent/logs",
      };
      delete localUnapproved.ALLOW_LOCAL_STORAGE;

      expect(() => validateEnv(localUnapproved)).toThrow(/ALLOW_LOCAL_STORAGE/);
    });

    it("should refuse ALLOW_LOCAL_STORAGE=true when STORAGE_DIR is relative or /tmp", () => {
      expect(() =>
        validateEnv({
          ...validProductionConfig,
          STORAGE_DRIVER: "local",
          ALLOW_LOCAL_STORAGE: "true",
          STORAGE_DIR: "uploads",
        }),
      ).toThrow(/STORAGE_DIR/);

      expect(() =>
        validateEnv({
          ...validProductionConfig,
          STORAGE_DRIVER: "local",
          ALLOW_LOCAL_STORAGE: "true",
          STORAGE_DIR: "/tmp/uploads",
        }),
      ).toThrow(/STORAGE_DIR/);
    });

    it("should refuse ALLOW_LOCAL_STORAGE=true when STORAGE_VOLUME_MOUNTED is explicitly false", () => {
      expect(() =>
        validateEnv({
          ...validProductionConfig,
          STORAGE_DRIVER: "local",
          ALLOW_LOCAL_STORAGE: "true",
          STORAGE_DIR: "/mnt/nfs/persistent/uploads",
          LOG_FALLBACK_DIR: "/mnt/nfs/persistent/logs",
          STORAGE_VOLUME_MOUNTED: "false",
        }),
      ).toThrow(/STORAGE_VOLUME_MOUNTED/);
    });
  });
});
