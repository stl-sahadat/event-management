import { test, expect } from "@playwright/test";

import { API_URL, getAdminSession } from "../test-env";

async function getAdminHeaders() {
  return (await getAdminSession()).authHeaders;
}

test.describe("Item 3: Newsletter double opt-in, rate limit, CAPTCHA, admin list & CSV export", () => {
  test("POST /newsletter stores PENDING, supports confirm & unsubscribe, and admin can list & export", async ({
    request,
  }) => {
    const uniqueEmail = `nl-${Date.now()}@example.com`;

    // 1. Subscribe
    const subRes = await request.post(`${API_URL}/newsletter`, {
      headers: { "x-forwarded-for": `198.51.100.${(Date.now() % 200) + 1}` },
      data: { email: uniqueEmail },
    });
    expect(subRes.status()).toBe(201);
    const subBody = await subRes.json();
    expect(subBody.status).toBe("PENDING");

    // 2. Admin can see subscriber as PENDING
    const adminHeaders = await getAdminHeaders();
    const listRes = await request.get(
      `${API_URL}/admin/newsletter/subscribers`,
      {
        headers: adminHeaders,
      },
    );
    expect(listRes.status()).toBe(200);
    const listBody = await listRes.json();
    const found = (listBody.items || listBody).find(
      (s: any) => s.email === uniqueEmail,
    );
    expect(found).toBeTruthy();
    expect(found.status).toBe("PENDING");

    // 3. Confirm & Unsubscribe (using dev/test tokens returned only in non-prod or from response)
    expect(subBody.confirmToken).toBeTruthy();
    expect(subBody.unsubscribeToken).toBeTruthy();

    const confirmRes = await request.get(
      `${API_URL}/newsletter/confirm?token=${encodeURIComponent(subBody.confirmToken)}`,
    );
    expect(confirmRes.status()).toBe(200);
    const confirmBody = await confirmRes.json();
    expect(confirmBody.status).toBe("CONFIRMED");

    // 4. Export CSV (admin only, formula-safe)
    const exportRes = await request.get(
      `${API_URL}/admin/newsletter/subscribers/export`,
      {
        headers: adminHeaders,
      },
    );
    expect(exportRes.status()).toBe(200);
    expect(exportRes.headers()["content-type"]).toContain("text/csv");
    const csv = await exportRes.text();
    expect(csv).toContain(uniqueEmail);
    expect(csv).toContain("CONFIRMED");

    // 5. Unsubscribe
    const unsubRes = await request.get(
      `${API_URL}/newsletter/unsubscribe?token=${encodeURIComponent(subBody.unsubscribeToken)}`,
    );
    expect(unsubRes.status()).toBe(200);
    const unsubBody = await unsubRes.json();
    expect(unsubBody.status).toBe("UNSUBSCRIBED");

    // 6. Anonymous access to admin subscribers is refused (fresh context with no cookies)
    const { request: pwRequest } = await import("@playwright/test");
    const anonCtx = await pwRequest.newContext();
    const anonList = await anonCtx.get(
      `${API_URL}/admin/newsletter/subscribers`,
    );
    expect([401, 403]).toContain(anonList.status());
    await anonCtx.dispose();
  });

  test("POST /newsletter enforces rate limiting (429)", async ({ request }) => {
    const rlIp = `198.51.101.${(Date.now() % 200) + 1}`;
    let got429 = false;
    for (let i = 0; i < 15; i++) {
      const res = await request.post(`${API_URL}/newsletter`, {
        headers: { "x-forwarded-for": rlIp },
        data: { email: `rl-${Date.now()}-${i}@example.com` },
      });
      if (res.status() === 429) {
        got429 = true;
        break;
      }
    }
    expect(
      got429,
      "Expected 429 Too Many Requests on repeated /newsletter calls",
    ).toBe(true);
  });
});
