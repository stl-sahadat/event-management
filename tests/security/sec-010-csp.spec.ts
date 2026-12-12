import { test, expect } from "@playwright/test";

import { WEB_URL } from "../test-env";

test.describe("SEC-010: Strict CSP (Nonce-based script-src) & No X-Powered-By", () => {
  test("Response headers must omit X-Powered-By and enforce nonce-based script-src without unsafe-inline or unsafe-eval", async ({
    request,
  }) => {
    const res = await request.get(`${WEB_URL}/bn`);
    expect(res.status()).toBe(200);

    const headers = res.headers();
    expect(headers["x-powered-by"]).toBeUndefined();

    const csp = headers["content-security-policy"] || "";
    const scriptSrc = csp.match(/script-src\s+([^;]+)/)?.[1] || "";
    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9+/=_-]+'/);
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  test("Bangla public pages render with zero CSP violations in console", async ({
    page,
  }) => {
    const violations: string[] = [];
    page.on("console", (msg) => {
      if (
        msg.type() === "error" &&
        msg.text().toLowerCase().includes("content security policy")
      ) {
        violations.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      if (err.message.toLowerCase().includes("content security policy")) {
        violations.push(err.message);
      }
    });

    for (const p of [
      "/bn",
      "/bn/events",
      "/bn/notice",
      "/bn/blog",
      "/bn/resources",
    ]) {
      await page.goto(`${WEB_URL}${p}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(300);
    }

    expect(violations).toEqual([]);
  });
});
