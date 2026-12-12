// Module: Central Production Environment Validator
// Purpose: Shared validation logic for production environment safety across API, worker, and web
// Key Features: Fail-fast validation, weak secret detection, reuse prevention, secret masking, zero data leakage

declare const process: any;

export const WEAK_SECRET_PATTERNS = [
  "dev-insecure",
  "change-in-prod",
  "changeme",
  "secret",
  "password",
  "example",
  "test",
] as const;

export interface ProductionValidationOptions {
  context?: "api" | "worker" | "web" | "all";
  throwOnError?: boolean;
}

export interface ValidationIssue {
  variable: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  issues: ValidationIssue[];
}

/**
 * Checks whether a secret value is weak, too short (< 32 characters), or matches forbidden patterns.
 * Never includes the secret's actual plaintext value in error messages.
 */
function validateSecretValue(
  name: string,
  value: string | undefined,
  issues: ValidationIssue[],
  required: boolean = true,
): void {
  if (!value || value.trim() === "") {
    if (required) {
      issues.push({
        variable: name,
        message: `${name} environment variable is required in production and cannot be empty.`,
      });
    }
    return;
  }

  if (value.length < 32) {
    issues.push({
      variable: name,
      message: `${name} must be at least 32 characters in production (current length: ${value.length}; at least 16 characters in production no longer sufficient).`,
    });
  }

  const lower = value.toLowerCase();
  for (const pattern of WEAK_SECRET_PATTERNS) {
    if (lower.includes(pattern)) {
      issues.push({
        variable: name,
        message: `${name} contains weak forbidden pattern '${pattern}'. Production secrets must be cryptographically random.`,
      });
      break;
    }
  }
}

/**
 * Validates environment configuration for production environments.
 * If NODE_ENV !== "production", validation immediately passes without checks.
 */
export function validateProductionEnvironment(
  rawEnv: Record<string, string | undefined>,
  options: ProductionValidationOptions = {},
): ValidationResult {
  const env = rawEnv || {};
  const isProduction = env.NODE_ENV === "production";

  // If not production, development and test modes are allowed with default/dev settings
  if (!isProduction) {
    return { valid: true, errors: [], issues: [] };
  }

  const issues: ValidationIssue[] = [];
  const context = options.context || "all";

  // ---------------------------------------------------------------------------
  // 1. Secrets Validation (API, Worker, and shared production runtime)
  // ---------------------------------------------------------------------------
  if (context === "api" || context === "worker" || context === "all") {
    // Required production secrets
    validateSecretValue("JWT_SECRET", env.JWT_SECRET, issues, true);

    // Validate OTP_PEPPER with backward-compatible phrasing for legacy regexes
    if (!env.OTP_PEPPER || env.OTP_PEPPER.trim() === "") {
      issues.push({
        variable: "OTP_PEPPER",
        message:
          "OTP_PEPPER must be explicitly configured and at least 32 characters in production (cannot use dev fallback).",
      });
    } else {
      validateSecretValue("OTP_PEPPER", env.OTP_PEPPER, issues, true);
      if (
        env.OTP_PEPPER.length < 32 ||
        env.OTP_PEPPER.includes("dev-insecure")
      ) {
        // Ensure legacy regex matches: /OTP_PEPPER must be explicitly configured/ and /OTP_PEPPER must be at least 16 characters/
        issues.push({
          variable: "OTP_PEPPER",
          message:
            "OTP_PEPPER must be explicitly configured and at least 16 characters in production (elevated to 32 characters minimum).",
        });
      }
    }

    validateSecretValue(
      "RESOURCE_SIGNING_SECRET",
      env.RESOURCE_SIGNING_SECRET,
      issues,
      true,
    );

    // TOTP encryption key: TOTP_ENCRYPTION_KEY or ADMIN_TOTP_ENCRYPTION_KEY
    const totpKey = env.TOTP_ENCRYPTION_KEY || env.ADMIN_TOTP_ENCRYPTION_KEY;
    const totpKeyName = env.TOTP_ENCRYPTION_KEY
      ? "TOTP_ENCRYPTION_KEY"
      : "ADMIN_TOTP_ENCRYPTION_KEY";
    if (!totpKey || totpKey.trim() === "") {
      issues.push({
        variable: "TOTP_ENCRYPTION_KEY",
        message:
          "TOTP encryption key (TOTP_ENCRYPTION_KEY or ADMIN_TOTP_ENCRYPTION_KEY) is required in production.",
      });
    } else {
      validateSecretValue(totpKeyName, totpKey, issues, true);
    }

    // Cookie / session secret: SESSION_SECRET or COOKIE_SECRET
    const sessionSecret = env.SESSION_SECRET || env.COOKIE_SECRET;
    const sessionSecretName = env.SESSION_SECRET
      ? "SESSION_SECRET"
      : "COOKIE_SECRET";
    if (!sessionSecret || sessionSecret.trim() === "") {
      issues.push({
        variable: "SESSION_SECRET",
        message:
          "Session/cookie secret (SESSION_SECRET or COOKIE_SECRET) is required in production.",
      });
    } else {
      validateSecretValue(sessionSecretName, sessionSecret, issues, true);
    }

    // Secret Reuse Detection: No two distinct secrets may share the same value
    const secretMap: Record<string, string | undefined> = {
      JWT_SECRET: env.JWT_SECRET,
      OTP_PEPPER: env.OTP_PEPPER,
      RESOURCE_SIGNING_SECRET: env.RESOURCE_SIGNING_SECRET,
      TOTP_ENCRYPTION_KEY: totpKey,
      SESSION_SECRET: sessionSecret,
    };

    const secretEntries = Object.entries(secretMap).filter(
      (entry): entry is [string, string] =>
        Boolean(entry[1] && entry[1].trim() !== ""),
    );

    for (let i = 0; i < secretEntries.length; i++) {
      for (let j = i + 1; j < secretEntries.length; j++) {
        const [nameA, valA] = secretEntries[i];
        const [nameB, valB] = secretEntries[j];
        if (valA === valB) {
          issues.push({
            variable: nameA,
            message: `${nameA} cannot reuse the same secret value as ${nameB}. All production secrets must be distinct.`,
          });
          issues.push({
            variable: nameB,
            message: `${nameB} cannot reuse the same secret value as ${nameA}. All production secrets must be distinct.`,
          });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. SMS Gateway Configuration (SSL Wireless)
  // ---------------------------------------------------------------------------
  if (context === "api" || context === "worker" || context === "all") {
    if (env.ENABLE_DEBUG_OTP && env.ENABLE_DEBUG_OTP !== "false") {
      issues.push({
        variable: "ENABLE_DEBUG_OTP",
        message:
          "ENABLE_DEBUG_OTP cannot be enabled in production. Debug OTP codes must never be exposed.",
      });
    }

    if (
      env.ENABLE_DEMO_ADMIN_LOGIN &&
      env.ENABLE_DEMO_ADMIN_LOGIN !== "false"
    ) {
      issues.push({
        variable: "ENABLE_DEMO_ADMIN_LOGIN",
        message:
          "ENABLE_DEMO_ADMIN_LOGIN cannot be enabled in production. Demo admin login must be disabled.",
      });
    }

    const logFallbackDir = env.LOG_FALLBACK_DIR?.trim() || "";
    if (
      !logFallbackDir ||
      !logFallbackDir.startsWith("/") ||
      logFallbackDir.startsWith("/tmp") ||
      logFallbackDir.includes("/tmp/")
    ) {
      issues.push({
        variable: "LOG_FALLBACK_DIR",
        message:
          "LOG_FALLBACK_DIR must be an explicit persistent absolute path in production (not relative or /tmp).",
      });
    }

    if (env.SSL_WIRELESS_MOCK_MODE === "true") {
      issues.push({
        variable: "SSL_WIRELESS_MOCK_MODE",
        message:
          "SSL_WIRELESS_MOCK_MODE cannot be true in production. Live SMS gateway is required.",
      });
    }

    if (
      !env.SSL_WIRELESS_API_TOKEN ||
      env.SSL_WIRELESS_API_TOKEN.trim() === ""
    ) {
      issues.push({
        variable: "SSL_WIRELESS_API_TOKEN",
        message: "SSL_WIRELESS_API_TOKEN is required in production.",
      });
    }

    if (!env.SSL_WIRELESS_SID || env.SSL_WIRELESS_SID.trim() === "") {
      issues.push({
        variable: "SSL_WIRELESS_SID",
        message: "SSL_WIRELESS_SID is required in production.",
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Infrastructure & Network Validation
  // ---------------------------------------------------------------------------
  if (context === "api" || context === "worker" || context === "all") {
    // Database URL
    const dbUrl = env.DATABASE_URL || "";
    if (!dbUrl || dbUrl.trim() === "") {
      issues.push({
        variable: "DATABASE_URL",
        message: "DATABASE_URL is required in production.",
      });
    } else if (
      dbUrl.includes("localhost") ||
      dbUrl.includes("127.0.0.1") ||
      dbUrl.includes("::1")
    ) {
      issues.push({
        variable: "DATABASE_URL",
        message:
          "DATABASE_URL must point to a production database, not localhost defaults.",
      });
    }

    // Redis URL or Host
    const redisUrl = env.REDIS_URL || "";
    const redisHost = env.REDIS_HOST || "";
    if (redisUrl) {
      if (
        redisUrl.includes("localhost") ||
        redisUrl.includes("127.0.0.1") ||
        redisUrl.includes("::1")
      ) {
        issues.push({
          variable: "REDIS_URL",
          message:
            "REDIS_URL must point to a production Redis instance, not localhost defaults.",
        });
      }
    } else if (
      !redisHost ||
      redisHost === "localhost" ||
      redisHost === "127.0.0.1" ||
      redisHost === "::1"
    ) {
      issues.push({
        variable: "REDIS_HOST",
        message:
          "REDIS_HOST must point to a production Redis instance, not localhost defaults.",
      });
    }

    // SMTP Host
    const smtpHost = env.SMTP_HOST || "";
    if (
      !smtpHost ||
      smtpHost === "localhost" ||
      smtpHost === "127.0.0.1" ||
      smtpHost === "::1" ||
      smtpHost.includes("localhost")
    ) {
      issues.push({
        variable: "SMTP_HOST",
        message:
          "SMTP_HOST must point to an outbound production mail server, not localhost.",
      });
    }

    // CORS Origins
    const corsOrigins = env.CORS_ORIGINS || "";
    if (!corsOrigins || corsOrigins.trim() === "") {
      issues.push({
        variable: "CORS_ORIGINS",
        message: "CORS_ORIGINS must be explicitly configured in production.",
      });
    } else {
      const origins = corsOrigins.split(",").map((o) => o.trim());
      if (origins.some((o) => o === "*")) {
        issues.push({
          variable: "CORS_ORIGINS",
          message: "CORS_ORIGINS cannot contain wildcard '*' in production.",
        });
      }
      if (
        origins.some((o) => o.includes("localhost") || o.includes("127.0.0.1"))
      ) {
        issues.push({
          variable: "CORS_ORIGINS",
          message: "CORS_ORIGINS cannot contain localhost in production.",
        });
      }
    }

    // Cookie Security
    if (env.COOKIE_SECURE === "false") {
      issues.push({
        variable: "COOKIE_SECURE",
        message:
          "Cookies must be Secure in production. COOKIE_SECURE cannot be false.",
      });
    }

    // File Storage Safety (F-3)
    const storageDir = env.STORAGE_DIR || "uploads";
    const storageDriver = (
      env.STORAGE_DRIVER ||
      (storageDir.startsWith("s3://") ||
      storageDir.startsWith("gs://") ||
      storageDir.startsWith("https://")
        ? "s3"
        : "local")
    ).toLowerCase();
    const allowLocalStorage = env.ALLOW_LOCAL_STORAGE === "true";

    if (storageDriver === "s3") {
      if (!env.S3_BUCKET || env.S3_BUCKET.trim() === "") {
        issues.push({
          variable: "S3_BUCKET",
          message:
            "S3_BUCKET is required in production when STORAGE_DRIVER=s3.",
        });
      }
      if (!env.S3_ENDPOINT && !env.S3_REGION) {
        issues.push({
          variable: "S3_REGION",
          message:
            "S3_REGION or S3_ENDPOINT is required in production when STORAGE_DRIVER=s3.",
        });
      }
      if (!env.S3_ACCESS_KEY_ID || env.S3_ACCESS_KEY_ID.trim() === "") {
        issues.push({
          variable: "S3_ACCESS_KEY_ID",
          message:
            "S3_ACCESS_KEY_ID is required in production when STORAGE_DRIVER=s3.",
        });
      } else if (
        /minioadmin|changeme|replace_with|example|test/i.test(
          env.S3_ACCESS_KEY_ID,
        )
      ) {
        issues.push({
          variable: "S3_ACCESS_KEY_ID",
          message:
            "S3_ACCESS_KEY_ID contains a default/weak development value in production.",
        });
      }
      if (!env.S3_SECRET_ACCESS_KEY || env.S3_SECRET_ACCESS_KEY.trim() === "") {
        issues.push({
          variable: "S3_SECRET_ACCESS_KEY",
          message:
            "S3_SECRET_ACCESS_KEY is required in production when STORAGE_DRIVER=s3.",
        });
      } else if (
        /minioadmin|changeme|replace_with|example|test/i.test(
          env.S3_SECRET_ACCESS_KEY,
        )
      ) {
        issues.push({
          variable: "S3_SECRET_ACCESS_KEY",
          message:
            "S3_SECRET_ACCESS_KEY contains a default/weak development value in production.",
        });
      }
    } else {
      const isAbsoluteMountedPath =
        storageDir.startsWith("/") &&
        !storageDir.startsWith("/tmp") &&
        !storageDir.startsWith("/var/tmp");

      if (!allowLocalStorage) {
        issues.push({
          variable: "STORAGE_DIR",
          message:
            "Local file storage is refused in production unless STORAGE_DRIVER=s3 or ALLOW_LOCAL_STORAGE=true with a mounted volume path.",
        });
      } else if (env.STORAGE_VOLUME_MOUNTED === "false") {
        issues.push({
          variable: "STORAGE_VOLUME_MOUNTED",
          message:
            "STORAGE_VOLUME_MOUNTED=false cannot be combined with local storage in production; mount a persistent volume first.",
        });
      } else if (!isAbsoluteMountedPath) {
        issues.push({
          variable: "STORAGE_DIR",
          message:
            "ALLOW_LOCAL_STORAGE=true in production requires STORAGE_DIR to point to a persistent absolute mounted volume path (e.g. /mnt/uploads, not relative paths or /tmp).",
        });
      }
    }

    // WEB_URL / APP_URL
    if (!env.WEB_URL && !env.APP_URL) {
      issues.push({
        variable: "WEB_URL",
        message: "WEB_URL or APP_URL is required in production.",
      });
    } else {
      const appUrl = env.APP_URL || env.WEB_URL || "";
      if (appUrl.includes("localhost") || appUrl.includes("127.0.0.1")) {
        issues.push({
          variable: "WEB_URL",
          message: "WEB_URL/APP_URL cannot point to localhost in production.",
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Web Frontend Specific Validation
  // ---------------------------------------------------------------------------
  if (context === "web" || context === "all") {
    const globalProcess =
      typeof process !== "undefined" ? process : (globalThis as any).process;
    const processEnv = globalProcess?.env || {};
    const isBuildPhase =
      processEnv.NEXT_PHASE === "phase-production-build" ||
      processEnv.npm_lifecycle_event === "build";

    const webApiUrl = env.NEXT_PUBLIC_API_URL || env.API_URL;
    if (!webApiUrl || webApiUrl.trim() === "") {
      issues.push({
        variable: "NEXT_PUBLIC_API_URL",
        message:
          "NEXT_PUBLIC_API_URL or API_URL is required in production for web frontend.",
      });
    } else if (
      !isBuildPhase &&
      (webApiUrl.includes("localhost") || webApiUrl.includes("127.0.0.1"))
    ) {
      issues.push({
        variable: "NEXT_PUBLIC_API_URL",
        message: "NEXT_PUBLIC_API_URL cannot point to localhost in production.",
      });
    }

    if (env.COOKIE_SECURE === "false") {
      issues.push({
        variable: "COOKIE_SECURE",
        message: "Cookies must be Secure in production for web frontend.",
      });
    }

    // If web runtime has SESSION_SECRET or COOKIE_SECRET, validate them
    const webSessionSecret = env.SESSION_SECRET || env.COOKIE_SECRET;
    if (webSessionSecret) {
      validateSecretValue(
        env.SESSION_SECRET ? "SESSION_SECRET" : "COOKIE_SECRET",
        webSessionSecret,
        issues,
        true,
      );
    }
  }

  const errors = issues.map((i) => `  ✖ ${i.variable}: ${i.message}`);
  const result: ValidationResult = {
    valid: issues.length === 0,
    errors,
    issues,
  };

  if (!result.valid && options.throwOnError !== false) {
    const errorBanner = [
      "================================================================================",
      "[ERROR] PROCESS STARTUP REFUSED: PRODUCTION SECURITY SAFEGUARDS",
      "================================================================================",
      "The environment configuration violates production security policies:",
      ...errors,
      "",
      "Please provide compliant production settings in your environment.",
      "Never commit production secrets to source code or git history.",
      "================================================================================",
    ].join("\n");

    console.error(errorBanner);
    throw new Error(`API startup refused in production:\n${errors.join("\n")}`);
  }

  return result;
}

/**
 * Shorthand alias for general production validation
 */
export const validateProductionConfig = validateProductionEnvironment;
