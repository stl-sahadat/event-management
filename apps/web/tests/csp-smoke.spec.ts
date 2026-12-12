import { test, expect } from "@playwright/test";
import { getCspHeaderString } from "../lib/csp";

declare global {
  interface Window {
    __cspViolations?: string[];
  }
}

test.describe("SEC-003: Content Security Policy (CSP) Hardening & Smoke Test", () => {
  test("1. Production CSP Header Rules Verification", async () => {
    const prodCsp = getCspHeaderString({
      nodeEnv: "production",
      apiOrigin: "https://api.as-sunnah-foundation.org",
    });

    // 1. connect-src: remove localhost and 127.0.0.1
    const connectSrcMatch = prodCsp.match(/connect-src\s+([^;]+)/);
    expect(connectSrcMatch).toBeTruthy();
    const connectSrc = connectSrcMatch ? connectSrcMatch[1] : "";

    expect(connectSrc).not.toContain("localhost");
    expect(connectSrc).not.toContain("127.0.0.1");

    // 2. connect-src: remove wildcard schemes (https:, ws:, wss:)
    expect(connectSrc).not.toMatch(/\bhttps:\b/);
    expect(connectSrc).not.toMatch(/\bws:\b/);
    expect(connectSrc).not.toMatch(/\bwss:\b/);

    // 3. connect-src: allow 'self' and real API origin only
    expect(connectSrc).toContain("'self'");
    expect(connectSrc).toContain("https://api.as-sunnah-foundation.org");

    // 4. script-src: remove 'unsafe-eval' and 'unsafe-inline' in production, support nonce
    const prodCspWithNonce = getCspHeaderString({
      nodeEnv: "production",
      apiOrigin: "https://api.as-sunnah-foundation.org",
      nonce: "test-nonce-123",
    });
    const scriptSrcMatch = prodCspWithNonce.match(/script-src\s+([^;]+)/);
    expect(scriptSrcMatch).toBeTruthy();
    const scriptSrc = scriptSrcMatch ? scriptSrcMatch[1] : "";
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).toContain("'nonce-test-nonce-123'");

    // 5. Keep working: fonts, images, maps (click-to-load) and PWA
    expect(prodCsp).toContain(
      "font-src 'self' https://fonts.gstatic.com data:",
    );
    expect(prodCsp).toContain("https://fonts.googleapis.com");
    expect(prodCsp).toContain("frame-src 'self' https://www.google.com");
    expect(prodCsp).toContain("worker-src 'self' blob:");
    expect(prodCsp).toContain("manifest-src 'self'");
    expect(prodCsp).toContain("img-src 'self' data: blob: https:");

    // 6. When in development mode, verify dev tools origins are permitted
    const devCsp = getCspHeaderString({
      nodeEnv: "development",
      apiOrigin: "http://localhost:3001",
    });
    expect(devCsp).toContain("http://localhost:3001");
    expect(devCsp).toContain("'unsafe-eval'");
    expect(devCsp).toContain("ws:");
  });

  test("2. Production Response Headers on Running App", async ({ request }) => {
    const res = await request.get("/bn");
    expect(res.ok()).toBe(true);

    const headers = res.headers();
    const csp = headers["content-security-policy"];
    expect(csp).toBeDefined();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  test("2. Browser Smoke Test: Zero CSP Violations on Home (/bn)", async ({
    page,
  }) => {
    const cspViolations: string[] = [];

    // Track security policy violations in the browser
    await page.addInitScript(() => {
      window.addEventListener(
        "securitypolicyviolation",
        (e: SecurityPolicyViolationEvent) => {
          const detail = `CSP Violation: blockedURI=${e.blockedURI}, violatedDirective=${e.violatedDirective}, originalPolicy=${e.originalPolicy}`;
          window.__cspViolations = window.__cspViolations || [];
          window.__cspViolations.push(detail);
        },
      );
    });

    page.on("console", (msg) => {
      const text = msg.text();
      if (
        text.includes("Content-Security-Policy") ||
        text.includes("violates the following Content Security Policy") ||
        text.includes("Refused to")
      ) {
        cspViolations.push(text);
      }
    });

    await page.goto("/bn", { waitUntil: "networkidle" });
    await expect(page).toHaveTitle(/আস্-সুন্নাহ/);

    const inPageViolations = await page.evaluate(
      () => window.__cspViolations || [],
    );
    expect(cspViolations).toEqual([]);
    expect(inPageViolations).toEqual([]);
  });

  test("3. Browser Smoke Test: Zero CSP Violations on Events & Apply (/bn/events)", async ({
    page,
  }) => {
    const cspViolations: string[] = [];

    await page.addInitScript(() => {
      window.addEventListener(
        "securitypolicyviolation",
        (e: SecurityPolicyViolationEvent) => {
          const detail = `CSP Violation: blockedURI=${e.blockedURI}, violatedDirective=${e.violatedDirective}`;
          window.__cspViolations = window.__cspViolations || [];
          window.__cspViolations.push(detail);
        },
      );
    });

    page.on("console", (msg) => {
      const text = msg.text();
      if (
        text.includes("Content-Security-Policy") ||
        text.includes("violates the following Content Security Policy") ||
        text.includes("Refused to")
      ) {
        cspViolations.push(text);
      }
    });

    await page.goto("/bn/events", { waitUntil: "networkidle" });
    await expect(page.getByText("প্রশিক্ষণ ও ইভেন্টস").first()).toBeVisible();

    const inPageViolations = await page.evaluate(
      () => window.__cspViolations || [],
    );
    expect(cspViolations).toEqual([]);
    expect(inPageViolations).toEqual([]);
  });

  test("4. Browser Smoke Test: Zero CSP Violations on Trainee Portal Login (/bn/trainee)", async ({
    page,
  }) => {
    const cspViolations: string[] = [];

    await page.addInitScript(() => {
      window.addEventListener(
        "securitypolicyviolation",
        (e: SecurityPolicyViolationEvent) => {
          const detail = `CSP Violation: blockedURI=${e.blockedURI}, violatedDirective=${e.violatedDirective}`;
          window.__cspViolations = window.__cspViolations || [];
          window.__cspViolations.push(detail);
        },
      );
    });

    page.on("console", (msg) => {
      const text = msg.text();
      if (
        text.includes("Content-Security-Policy") ||
        text.includes("violates the following Content Security Policy") ||
        text.includes("Refused to")
      ) {
        cspViolations.push(text);
      }
    });

    await page.goto("/bn/trainee", { waitUntil: "networkidle" });

    const inPageViolations = await page.evaluate(
      () => window.__cspViolations || [],
    );
    expect(cspViolations).toEqual([]);
    expect(inPageViolations).toEqual([]);
  });
});
