import { defineConfig } from "@playwright/test";
import { WEB_URL } from "../test-env";

export default defineConfig({
  testDir: ".",
  globalSetup: "./global-setup.ts",
  timeout: 30000,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: WEB_URL,
  },
  projects: [
    {
      name: "security-core",
      testIgnore: [
        "**/medium-checks.spec.ts",
        "**/sec-003-magic-rate-limit.spec.ts",
      ],
    },
    {
      name: "security-rate-limits",
      testMatch: [
        "**/medium-checks.spec.ts",
        "**/sec-003-magic-rate-limit.spec.ts",
      ],
      dependencies: ["security-core"],
    },
  ],
});
