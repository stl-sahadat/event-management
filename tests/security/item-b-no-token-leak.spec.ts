import { test, expect, request as pwRequest } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as crypto from "node:crypto";
import { API_URL, TEST_DB_URL } from "../test-env";
import { validateProductionEnvironment } from "../../packages/shared/src/env.validator";

function deepContainsKey(root: unknown, forbiddenKeys: RegExp[]): string[] {
  const hits: string[] = [];
  const seen = new WeakSet<object>();
  const stack: Array<{ node: unknown; p: string }> = [{ node: root, p: "" }];
  while (stack.length > 0) {
    const { node, p } = stack.pop()!;
    if (!node || typeof node !== "object") continue;
    if (seen.has(node)) continue;
    seen.add(node);
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        stack.push({ node: node[i], p: `${p}[${i}]` });
      }
      continue;
    }
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      const nextP = p ? `${p}.${k}` : k;
      if (forbiddenKeys.some((rx) => rx.test(k))) {
        hits.push(nextP);
      }
      if (v && typeof v === "object") {
        stack.push({ node: v, p: nextP });
      }
    }
  }
  return hits;
}

test.describe("ITEM B: No tokens or debug data in responses", () => {
  let prisma: PrismaClient;
  const ts = Date.now();
  const mobile = `+88016${String(ts).slice(-8)}`;
  const profileId = `item-b-prof-${ts}`;

  test.beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: TEST_DB_URL }),
    });
    await prisma.profile.create({
      data: {
        id: profileId,
        name: "Item B Trainee",
        mobile,
        category: "USER",
        status: "ACTIVE",
        portal_enabled: true,
      },
    });
  });

  test.afterAll(async () => {
    if (!prisma) return;
    await prisma.deviceSession
      .deleteMany({ where: { profileId } })
      .catch(() => {});
    await prisma.magicLink.deleteMany({ where: { mobile } }).catch(() => {});
    await prisma.oTP.deleteMany({ where: { mobile } }).catch(() => {});
    await prisma.profile
      .deleteMany({ where: { id: profileId } })
      .catch(() => {});
    await prisma.$disconnect();
  });

  test("production validator refuses startup when ENABLE_DEBUG_OTP is set", () => {
    expect(() =>
      validateProductionEnvironment(
        {
          NODE_ENV: "production",
          ENABLE_DEBUG_OTP: "true",
        },
        { context: "api" },
      ),
    ).toThrow(/ENABLE_DEBUG_OTP/);
  });

  test("magic-link consume, inspect, and logout never leak sessionToken, x-trainee-session-token, or tokenHash", async () => {
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");

    await prisma.magicLink.create({
      data: {
        mobile,
        profileId,
        tokenHash,
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    const ctx = await pwRequest.newContext({ baseURL: API_URL });

    // 1. Inspect
    const inspectRes = await ctx.get(`/magic-link/inspect/${rawToken}`);
    expect(inspectRes.status()).toBe(200);
    const inspectBody = await inspectRes.json();
    expect(
      deepContainsKey(inspectBody, [
        /^sessionToken$/i,
        /^tokenHash$/i,
        /^debugCode$/i,
      ]),
    ).toEqual([]);
    expect(JSON.stringify(inspectBody)).not.toContain(tokenHash);
    expect(JSON.stringify(inspectBody)).not.toContain(rawToken);

    // 2. Consume -> HttpOnly cookie only, no sessionToken in body or header
    const consumeRes = await ctx.post("/magic-link/consume", {
      data: { token: rawToken, deviceId: `itemb-dev-${ts}` },
    });
    expect(consumeRes.status()).toBe(200);
    const consumeBody = await consumeRes.json();
    expect(
      deepContainsKey(consumeBody, [
        /^sessionToken$/i,
        /^tokenHash$/i,
        /^debugCode$/i,
        /^magicToken$/i,
      ]),
    ).toEqual([]);
    expect(consumeRes.headers()["x-trainee-session-token"]).toBeUndefined();

    const setCookies = consumeRes
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .map((h) => h.value);
    const sessionCookie = setCookies.find((c) =>
      c.startsWith("trainee_session="),
    );
    expect(sessionCookie).toBeTruthy();
    expect(sessionCookie).toMatch(/HttpOnly/i);
    expect(sessionCookie).toMatch(/SameSite=Lax/i);

    const csrfCookie = setCookies.find((c) =>
      c.startsWith("trainee_csrf_token="),
    );
    const csrfVal = csrfCookie ? csrfCookie.split(";")[0].split("=")[1] : "";
    expect(csrfVal).toBeTruthy();

    // 3. Logout
    const logoutRes = await ctx.post("/trainee/logout", {
      headers: { "x-csrf-token": csrfVal },
    });
    expect([200, 201]).toContain(logoutRes.status());
    const logoutBody = await logoutRes.json();
    expect(
      deepContainsKey(logoutBody, [/^sessionToken$/i, /^tokenHash$/i]),
    ).toEqual([]);

    await ctx.dispose();
  });
});
