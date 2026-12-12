import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.spec.ts", "../../spikes/**/*.spec.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL:
        process.env.DATABASE_URL ||
        "postgresql://user:password@localhost:5432/event_management_test?schema=public",
      SHADOW_DATABASE_URL:
        process.env.SHADOW_DATABASE_URL ||
        "postgresql://user:password@localhost:5432/event_management_shadow?schema=public",
      REDIS_HOST: process.env.REDIS_HOST || "127.0.0.1",
      REDIS_PORT: process.env.REDIS_PORT || "6379",
      REDIS_PASSWORD: process.env.REDIS_PASSWORD || "dev-local-redis-pass",
      JWT_SECRET: "test-jwt-secret-min-32-chars-vitest-auth-testing",
      RESOURCE_SIGNING_SECRET:
        "test-resource-signing-secret-for-vitest-testing",
      STORAGE_DIR: "/tmp/event_test_storage",
      ENABLE_DEBUG_OTP: "true",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "json-summary", "html"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.spec.ts",
        "src/**/tests/**",
        "src/main.ts",
        "src/worker.ts",
      ],
    },
  },
  esbuild: {
    tsconfigRaw: {
      compilerOptions: {
        experimentalDecorators: true,
      },
    },
  },
});
