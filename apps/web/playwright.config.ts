import { defineConfig, devices } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";
import { fileURLToPath } from "url";

import { API_PORT, API_URL, WEB_PORT, WEB_URL } from "../../tests/test-env";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config();

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: WEB_URL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer:
    process.env.NO_SERVER === "true" || process.env.NO_SERVER === "1"
      ? undefined
      : [
          {
            command: "npx ts-node apps/api/src/main.ts",
            url: `${API_URL}/notices`,
            reuseExistingServer: true,
            timeout: 120000,
            cwd: path.resolve(__dirname, "../.."),
            env: {
              PORT: String(API_PORT),
            },
          },
          {
            command: "npm run dev",
            url: `${WEB_URL}/bn`,
            reuseExistingServer: true,
            timeout: 120000,
            env: {
              PORT: String(WEB_PORT),
            },
          },
        ],
});
