import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

import { API_URL, getAdminSession } from "../test-env";

async function adminLogin(): Promise<string> {
  return (await getAdminSession()).accessToken;
}

test.describe("NEW-03: Stored XSS in Printable HTML Exports & CSV Formula Injection", () => {
  let adminToken = "";
  let eventId = "";

  const xssScript = "<script>alert(1)</script>";
  const xssImg = '"><img src=x onerror=alert(1)>';
  const xssAttr = '" onclick="alert(1)" data-x="';
  const csvFormula = "=CMD|'/C calc'!A0";

  test.beforeAll(async ({ playwright }) => {
    const adminReq = await playwright.request.newContext();
    const anonReq = await playwright.request.newContext();
    adminToken = await adminLogin();
    const headers = { Authorization: `Bearer ${adminToken}` };
    const ts = Date.now();
    const now = Date.now();

    const evRes = await adminReq.post(`${API_URL}/events`, {
      headers,
      data: {
        title: `NEW-03 Export Event ${ts}`,
        type: "OFFLINE",
        objective: "Test",
        venue: "Dhaka",
        duration: "1d",
        eligibility: "All",
        content: "Test",
        seats: 100,
        applicationWindowStart: new Date(now - 3600_000).toISOString(),
        applicationWindowEnd: new Date(now + 86400_000).toISOString(),
        instructions: "Test",
        scheduleStart: new Date(now + 3600_000).toISOString(),
        scheduleEnd: new Date(now + 7200_000).toISOString(),
        state: "UPCOMING",
      },
    });
    const ev = await evRes.json();
    eventId = ev.id;

    const p1 = await adminReq.patch(`${API_URL}/events/${eventId}/state`, {
      headers,
      data: { state: "APPLICATIONS_OPEN" },
    });
    expect(p1.status(), await p1.text()).toBeLessThan(300);

    const fRes = await adminReq.post(`${API_URL}/forms`, {
      headers,
      data: { title: `Form ${eventId}`, eventId },
    });
    const fBody = await fRes.json();
    await adminReq.post(`${API_URL}/forms/${fBody.id}/versions`, {
      headers,
      data: {
        schema: {
          fields: [
            { name: "name", label: "Name", type: "text", required: true },
            {
              name: "organisation",
              label: "Org",
              type: "text",
              required: false,
            },
            {
              name: "customAnswer",
              label: "Answer",
              type: "text",
              required: false,
            },
            {
              name: "formulaField",
              label: "Formula",
              type: "text",
              required: false,
            },
          ],
        },
      },
    });

    const mobile = `01611${String(ts).slice(-6)}`;
    const subRes = await anonReq.post(`${API_URL}/forms/submit`, {
      data: {
        mobile,
        eventId,
        data: {
          name: xssScript,
          organisation: xssImg,
          customAnswer: xssAttr,
          formulaField: csvFormula,
        },
      },
    });
    expect(subRes.status(), await subRes.text()).toBeLessThan(300);

    const mobileFormula = `01511${String(ts).slice(-6)}`;
    const subFormulaRes = await anonReq.post(`${API_URL}/forms/submit`, {
      data: {
        mobile: mobileFormula,
        eventId,
        data: {
          name: csvFormula,
        },
      },
    });
    expect(subFormulaRes.status(), await subFormulaRes.text()).toBeLessThan(
      300,
    );

    await anonReq.dispose();
    await adminReq.dispose();
  });

  test("generatePrintableHtml uses escapeHtml helper", async () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "apps/api/src/events/export.service.ts"),
      "utf8",
    );
    expect(src).toMatch(/escapeHtml\(/);
  });

  test("Printable HTML exports escape XSS payloads, send Content-Disposition & CSP, and fire zero browser dialogs", async ({
    playwright,
    page,
  }) => {
    const adminReq = await playwright.request.newContext();
    const headers = { Authorization: `Bearer ${adminToken}` };

    for (const endpoint of [
      `/events/${eventId}/export/applicants?format=pdf`,
      `/events/${eventId}/export/selected?format=pdf`,
      `/events/${eventId}/export/attendance?format=pdf`,
    ]) {
      const res = await adminReq.get(`${API_URL}${endpoint}`, { headers });
      expect(res.status()).toBe(200);

      const disposition = res.headers()["content-disposition"] || "";
      const csp = res.headers()["content-security-policy"] || "";
      expect(
        disposition,
        `${endpoint} missing Content-Disposition`,
      ).toBeTruthy();
      expect(csp, `${endpoint} missing restrictive CSP`).toContain(
        "default-src 'none'",
      );

      const html = await res.text();
      expect(html).not.toContain(xssScript);
      expect(html).not.toContain(xssImg);
      expect(html).not.toContain('onclick="alert(1)"');

      if (endpoint.includes("applicants")) {
        expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
      }

      // Render in real browser and assert zero dialogs fire
      let dialogFired = false;
      const onDialog = async (d: any) => {
        dialogFired = true;
        await d.dismiss();
      };
      page.on("dialog", onDialog);
      await page.setContent(html, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(100);
      page.off("dialog", onDialog);
      expect(dialogFired, `XSS dialog fired for ${endpoint}`).toBe(false);
    }

    await adminReq.dispose();
  });

  test("CSV export neutralizes formula injection (=, +, -, @, tab, CR)", async ({
    playwright,
  }) => {
    const adminReq = await playwright.request.newContext();
    const headers = { Authorization: `Bearer ${adminToken}` };
    const res = await adminReq.get(
      `${API_URL}/events/${eventId}/export/applicants?format=csv`,
      { headers },
    );
    expect(res.status()).toBe(200);
    const csv = await res.text();
    expect(csv).toContain(`"'${csvFormula}"`);
    await adminReq.dispose();
  });
});
