import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

import { API_URL, WEB_URL } from "../test-env";

test.describe("Medium Security Findings (SEC-008, SEC-009, SEC-012, NEW-05)", () => {
  test("SEC-008: MagicLinkController uses URL fragment (#token=) + Referrer-Policy: no-referrer, and web page scrubs URL", async ({
    request,
    page,
  }) => {
    const src = fs.readFileSync(
      path.join(
        process.cwd(),
        "apps/api/src/magic-link/magic-link.controller.ts",
      ),
      "utf8",
    );
    expect(src).not.toMatch(/\?token=\$\{code\}/);
    expect(src).toContain("#token=");
    expect(src).toContain("no-referrer");

    // Black-box API check on /l/:code
    const res = await request.get(`${API_URL}/l/nonexistent-magic-code`, {
      maxRedirects: 0,
    });
    expect([301, 302, 307]).toContain(res.status());
    const location = res.headers()["location"] || "";
    const refPolicy = res.headers()["referrer-policy"] || "";
    expect(location).not.toContain("?token=");
    expect(location).not.toContain("&token=");
    expect(location).toContain("#token=");
    expect(refPolicy).toContain("no-referrer");

    // Browser check: navigating to /bn/magic/session#token=... scrubs token from address bar via history.replaceState
    await page.goto(
      `${WEB_URL}/bn/magic/session#token=sample-secret-token-xyz`,
      {
        waitUntil: "networkidle",
      },
    );
    await page.waitForTimeout(200);
    expect(page.url()).not.toContain("sample-secret-token-xyz");
    const metaRef = await page
      .locator('meta[name="referrer"]')
      .getAttribute("content");
    expect(metaRef).toBe("no-referrer");
  });

  test("SEC-009: RolesGuard must deny-by-default when @Roles() is omitted", async () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "apps/api/src/auth/roles.guard.ts"),
      "utf8",
    );
    expect(src).not.toMatch(
      /if\s*\(!requiredRoles[^)]*\)\s*\{\s*return\s+true/,
    );
  });

  test("SEC-012: POST /newsletter with empty body {} must return 400 Bad Request", async ({
    request,
  }) => {
    const res = await request.post(`${API_URL}/newsletter`, {
      data: {},
    });
    expect(res.status()).toBe(400);
  });

  test("NEW-05: POST /auth/admin/login must enforce IP-level rate limit (429)", async ({
    request,
  }) => {
    let hit429 = false;
    for (let i = 0; i < 20; i++) {
      const res = await request.post(`${API_URL}/auth/admin/login`, {
        data: {
          email: `nonexistent-${i}@example.com`,
          password: "wrong-password-123",
        },
      });
      if (res.status() === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});
