// Module: Environment Configuration & Startup Validation
// Purpose: Validate required environment variables at API startup using Zod and central production validator
// Key Features: Fail-fast validation, environment schema enforcement, production safeguards

import { z } from "zod";
import * as dotenv from "dotenv";
import * as path from "path";
import { validateProductionEnvironment } from "@as-sunnah/shared";

// Load environment variables from workspace root or current directory
dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });
dotenv.config();

export const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z
    .string({ message: "DATABASE_URL environment variable is required" })
    .min(1, "DATABASE_URL cannot be empty"),
  JWT_SECRET: z
    .string({ message: "JWT_SECRET environment variable is required" })
    .min(1, "JWT_SECRET cannot be empty"),
  RESOURCE_SIGNING_SECRET: z.string().optional(),
  OTP_PEPPER: z
    .string({ message: "OTP_PEPPER environment variable is required" })
    .min(16, "OTP_PEPPER must be at least 16 characters")
    .default("dev-insecure-otp-pepper-secret-key-32-chars"),
  TOTP_ENCRYPTION_KEY: z.string().optional(),
  ADMIN_TOTP_ENCRYPTION_KEY: z.string().optional(),
  SESSION_SECRET: z.string().optional(),
  COOKIE_SECRET: z.string().optional(),
  COOKIE_SECURE: z.string().optional().default("false"),
  ALLOW_LOCAL_STORAGE: z.string().optional().default("false"),
  STORAGE_VOLUME_MOUNTED: z.string().optional().default("true"),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  S3_ENDPOINT: z.string().optional(),
  S3_PUBLIC_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional().default("us-east-1"),
  S3_BUCKET: z.string().optional().default("assunnah-uploads"),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.string().optional().default("true"),
  REDIS_URL: z.string().optional(),
  REDIS_HOST: z.string().default("127.0.0.1"),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  APP_URL: z.string().default("http://localhost:3000"),
  WEB_URL: z.string().default("http://localhost:3000"),
  SHORT_LINK_BASE_URL: z.string().default("https://as-sunnah.org/l"),
  STORAGE_DIR: z.string().default("uploads"),
  CHROME_BIN: z.string().optional(),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: z.string().optional().default("false"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default("no-reply@example.com"),
  ALLOWED_EMAIL_LIST: z.string().optional(),
  TZ: z.string().default("Asia/Dhaka"),
  ENABLE_CAPTCHA: z.string().optional().default("false"),
  CAPTCHA_SECRET_KEY: z.string().optional(),
  CORS_ORIGINS: z.string().optional(),
  SSL_WIRELESS_API_TOKEN: z.string().optional(),
  SSL_WIRELESS_SID: z.string().optional(),
  SSL_WIRELESS_BASE_URL: z.string().default("https://smsplus.sslwireless.com"),
  SSL_WIRELESS_CALLBACK_SECRET: z.string().optional(),
  ALLOWED_MOBILE_LIST: z.string().optional(),
  ALLOWED_SMS_LIST: z.string().optional(),
  SSL_WIRELESS_MOCK_MODE: z.string().optional().default("false"),
  SMS_COST_PER_SEGMENT: z.coerce.number().optional().default(0.35),
  ENABLE_PAYMENTS: z.string().optional().default("false"),
  ENABLE_DISTRICT_CIRCULARS: z.string().optional().default("false"),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(
  customEnv?: Record<string, string | undefined>,
): Env {
  const envToValidate = customEnv || process.env;
  const result = envSchema.safeParse(envToValidate);

  if (!result.success) {
    const errorDetails = result.error.issues
      .map((issue) => `  ✖ ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");

    const message = [
      "================================================================================",
      "[ERROR] API STARTUP FAILED: ENVIRONMENT CONFIGURATION ERROR",
      "================================================================================",
      "The following environment variables are missing or invalid:",
      errorDetails,
      "",
      "Please set the required variables in your .env file or environment.",
      "Refer to .env.example for required configuration variables.",
      "================================================================================",
    ].join("\n");

    console.error(message);
    throw new Error(
      `API startup failed due to environment validation errors:\n${errorDetails}`,
    );
  }

  // Production-specific safeguards enforced by central validator
  if (result.data.NODE_ENV === "production") {
    validateProductionEnvironment(
      envToValidate as Record<string, string | undefined>,
      { context: "api", throwOnError: true },
    );
  }

  return result.data;
}

// Automatically validate on module import unless running in a test suite
if (process.env.NODE_ENV !== "test") {
  validateEnv();
}
