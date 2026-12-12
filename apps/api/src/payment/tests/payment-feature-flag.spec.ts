// Test: Payment Feature Flag Isolation (ENABLE_PAYMENTS)
// Purpose: Verify that PaymentModule, payment routes, and payment webhooks are NOT loaded
//          or reachable at all when ENABLE_PAYMENTS is false/unset (default), and load only
//          when ENABLE_PAYMENTS === "true".

import { describe, it, expect, afterEach, vi } from "vitest";
import { Test } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";
import { validateEnv } from "../../config/env";

describe("ENABLE_PAYMENTS feature flag isolation", () => {
  const originalEnablePayments = process.env.ENABLE_PAYMENTS;
  let activeApp: INestApplication | null = null;

  afterEach(async () => {
    if (activeApp) {
      await activeApp.close();
      activeApp = null;
    }
    if (originalEnablePayments === undefined) {
      delete process.env.ENABLE_PAYMENTS;
    } else {
      process.env.ENABLE_PAYMENTS = originalEnablePayments;
    }
    vi.resetModules();
  });

  it("defaults ENABLE_PAYMENTS to 'false' in validateEnv", () => {
    const env = validateEnv({
      NODE_ENV: "development",
      DATABASE_URL:
        "postgresql://postgres:postgres@localhost:5432/event_management",
      JWT_SECRET: "super-secure-jwt-secret-for-development-mode",
    });
    expect(env.ENABLE_PAYMENTS).toBe("false");
  });

  it("isPaymentsEnabled returns true ONLY for strict string 'true'", async () => {
    vi.resetModules();
    const { isPaymentsEnabled } = await import("../../app.module");
    expect(isPaymentsEnabled({})).toBe(false);
    expect(isPaymentsEnabled({ ENABLE_PAYMENTS: undefined })).toBe(false);
    expect(isPaymentsEnabled({ ENABLE_PAYMENTS: "false" })).toBe(false);
    expect(isPaymentsEnabled({ ENABLE_PAYMENTS: "1" })).toBe(false);
    expect(isPaymentsEnabled({ ENABLE_PAYMENTS: "TRUE" })).toBe(false);
    expect(isPaymentsEnabled({ ENABLE_PAYMENTS: "true" })).toBe(true);
  });

  it("does NOT load PaymentModule or expose payment routes/webhooks when ENABLE_PAYMENTS is unset/false", async () => {
    delete process.env.ENABLE_PAYMENTS;
    vi.resetModules();

    const { AppModule } = await import("../../app.module");
    const { PaymentModule } = await import("../payment.module");
    const { PaymentController } = await import("../payment.controller");
    const { AdminPaymentController } =
      await import("../admin-payment.controller");

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const modulesContainer = moduleRef.get(ModulesContainer);
    const loadedModuleMetatypes = Array.from(modulesContainer.values()).map(
      (m) => m.metatype,
    );
    const loadedControllers = Array.from(modulesContainer.values()).flatMap(
      (m) => Array.from(m.controllers.values()).map((c) => c.metatype),
    );

    expect(loadedModuleMetatypes).not.toContain(PaymentModule);
    expect(loadedControllers).not.toContain(PaymentController);
    expect(loadedControllers).not.toContain(AdminPaymentController);

    activeApp = moduleRef.createNestApplication();
    await activeApp.init();
    await activeApp.listen(0);
    const baseUrl = await activeApp.getUrl();

    const endpoints: Array<{ method: string; path: string }> = [
      { method: "POST", path: "/payments/initiate" },
      { method: "GET", path: "/payments/callback" },
      { method: "POST", path: "/payments/callback" },
      { method: "POST", path: "/payments/webhook" },
      { method: "GET", path: "/payments/status/tx-123" },
      { method: "GET", path: "/admin/payments" },
      { method: "GET", path: "/admin/payments/reconciliation" },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, { method: ep.method });
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.message).toContain(`Cannot ${ep.method}`);
    }
  });

  it("loads PaymentModule and registers payment controllers ONLY when ENABLE_PAYMENTS === 'true'", async () => {
    process.env.ENABLE_PAYMENTS = "true";
    vi.resetModules();

    const { AppModule } = await import("../../app.module");
    const { PaymentModule } = await import("../payment.module");
    const { PaymentController } = await import("../payment.controller");
    const { AdminPaymentController } =
      await import("../admin-payment.controller");

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const modulesContainer = moduleRef.get(ModulesContainer);
    const loadedModuleMetatypes = Array.from(modulesContainer.values()).map(
      (m) => m.metatype,
    );
    const loadedControllers = Array.from(modulesContainer.values()).flatMap(
      (m) => Array.from(m.controllers.values()).map((c) => c.metatype),
    );

    expect(loadedModuleMetatypes).toContain(PaymentModule);
    expect(loadedControllers).toContain(PaymentController);
    expect(loadedControllers).toContain(AdminPaymentController);

    activeApp = moduleRef.createNestApplication();
    await activeApp.init();
    await activeApp.listen(0);
    const baseUrl = await activeApp.getUrl();

    // Protected admin payment endpoint returns 401 (loaded & guarded), NOT 404 Cannot GET
    const adminRes = await fetch(`${baseUrl}/admin/payments`);
    expect(adminRes.status).toBe(401);
  });
});
