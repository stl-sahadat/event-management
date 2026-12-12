// Module: Web Environment Configuration & Startup Validation
// Purpose: Validate required frontend environment variables at Next.js startup using Zod and central production validator
// Key Features: Fail-fast validation, production safeguards

import fs from "fs";
import path from "path";
import { z } from "zod";
import { validateProductionEnvironment } from "@as-sunnah/shared";

export const webEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  NEXT_PUBLIC_API_URL: z.string().optional(),
  API_URL: z.string().optional(),
});

export type WebEnv = z.infer<typeof webEnvSchema>;

// Fallback to monorepo root .env if running from apps/web workspace
if (!process.env.NEXT_PUBLIC_API_URL && !process.env.API_URL) {
  try {
    const rootEnvPath = path.resolve(__dirname, "../../../.env");
    if (fs.existsSync(rootEnvPath)) {
      const content = fs.readFileSync(rootEnvPath, "utf8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith("#")) {
          const eqIdx = trimmed.indexOf("=");
          if (eqIdx > 0) {
            const key = trimmed.slice(0, eqIdx).trim();
            const val = trimmed
              .slice(eqIdx + 1)
              .trim()
              .replace(/^["']|["']$/g, "");
            if (!process.env[key]) {
              process.env[key] = val;
            }
          }
        }
      }
    }
  } catch {}
}

export function validateWebEnv(
  customEnv?: Record<string, string | undefined>,
): WebEnv {
  const envToValidate = customEnv || process.env;
  const result = webEnvSchema.safeParse(envToValidate);

  if (!result.success) {
    const errorDetails = result.error.issues
      .map((issue) => `  ✖ ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    const message = [
      "================================================================================",
      "[ERROR] WEB STARTUP FAILED: ENVIRONMENT CONFIGURATION ERROR",
      "================================================================================",
      errorDetails,
      "================================================================================",
    ].join("\n");
    console.error(message);
    throw new Error(
      `Web startup failed due to environment validation errors:\n${errorDetails}`,
    );
  }

  // Refuse to start in production if required variables are missing or invalid
  if (result.data.NODE_ENV === "production") {
    validateProductionEnvironment(
      envToValidate as Record<string, string | undefined>,
      { context: "web", throwOnError: true },
    );
  }

  return result.data;
}

// Automatically validate on module import unless in test mode
if (process.env.NODE_ENV !== "test") {
  validateWebEnv();
}
