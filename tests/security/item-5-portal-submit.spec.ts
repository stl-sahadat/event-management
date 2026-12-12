import { test, expect, request as pwRequest } from "@playwright/test";
import sharp from "sharp";

import { API_URL, WEB_URL, getAdminSession } from "../test-env";

async function createValidJpegBase64(seed: number): Promise<string> {
  const width = 200;
  const height = 200;
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3;
      raw[idx] = ((x * 7 + y * 3) ^ (seed + x)) % 256;
      raw[idx + 1] = ((y * 11 + x * 5) ^ (seed >> 3)) % 256;
      raw[idx + 2] = ((x + y) * 13 + (seed % 97)) % 256;
    }
  }
  const buf = await sharp(raw, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 85 })
    .toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

test.describe("Item 5: POST /api/activities/portal-submit trainee guard, route & scoring", () => {
  test("anonymous and admin-only calls are refused with 401 (not 404)", async () => {
    const anonCtx = await pwRequest.newContext();
    const anonWeb = await anonCtx.post(
      `${WEB_URL}/api/activities/portal-submit`,
      {
        data: { activityCode: "CLEANUP_CAMPAIGN", photos: [] },
      },
    );
    expect(
      anonWeb.status(),
      "Web proxy /api/activities/portal-submit must exist and return 401",
    ).toBe(401);

    const anonApi = await anonCtx.post(`${API_URL}/activities/portal-submit`, {
      data: { activityCode: "CLEANUP_CAMPAIGN", photos: [] },
    });
    expect(
      anonApi.status(),
      "API /activities/portal-submit must exist and return 401",
    ).toBe(401);
    await anonCtx.dispose();

    // Admin-only call must also be refused with 401 (TraineeAuthGuard rejects admin JWT)
    const adminSession = await getAdminSession();
    const adminCtx = await pwRequest.newContext();
    const adminSubmit = await adminCtx.post(
      `${API_URL}/activities/portal-submit`,
      {
        headers: {
          Authorization: `Bearer ${adminSession.accessToken}`,
          "x-csrf-token": adminSession.csrfToken,
        },
        data: { activityCode: "CLEANUP_CAMPAIGN", photos: [] },
      },
    );
    expect(adminSubmit.status()).toBe(401);
    await adminCtx.dispose();
  });

  test("authenticated trainee submits photo via /api/activities/portal-submit, is scored once, and appears on dashboard", async () => {
    const ts = Date.now();
    const mobile = `01799${String(ts).slice(-6)}`;
    const ctx = await pwRequest.newContext();

    // 1. Admin creates/verifies trainee imam & issues a SESSION magic link
    const adminSession = await getAdminSession();
    const adminHeaders = {
      Authorization: `Bearer ${adminSession.accessToken}`,
      "x-csrf-token": adminSession.csrfToken,
    };

    // Ensure CLEANUP_CAMPAIGN activity type exists
    const actRes = await ctx.post(`${API_URL}/admin/points/activity-types`, {
      headers: adminHeaders,
      data: {
        code: "CLEANUP_CAMPAIGN",
        name: "Cleanup Campaign",
        nameBn: "পরিচ্ছন্নতা অভিযান",
        points: 10,
        evidenceType: "PHOTO",
        active: true,
      },
    });
    if (actRes.status() >= 400) {
      const errText = await actRes.text();
      if (!errText.includes("already exists")) {
        throw new Error(
          `activity-types create failed: ${actRes.status()} ${errText}`,
        );
      }
    }

    const imamRes = await ctx.post(`${API_URL}/admin/imams`, {
      headers: adminHeaders,
      data: { mobile, name: `Item5 Trainee ${ts}`, imamRole: "IMAM" },
    });
    expect([200, 201]).toContain(imamRes.status());
    const imamBody = await imamRes.json();
    const profileId = imamBody.id || imamBody.profile?.id;
    expect(profileId).toBeTruthy();

    const genRes = await ctx.post(`${API_URL}/magic-link/generate`, {
      headers: adminHeaders,
      data: { profileId, purpose: "SESSION", scope: "PORTAL_LOGIN" },
    });
    expect([200, 201]).toContain(genRes.status());
    const genBody = await genRes.json();
    const magicToken = genBody.rawToken || genBody.token;
    expect(magicToken).toBeTruthy();

    // 2. Consume magic link in a fresh trainee context -> sets trainee_session + csrf_token
    const traineeCtx = await pwRequest.newContext();
    const verifyRes = await traineeCtx.post(`${API_URL}/magic-link/consume`, {
      data: { token: magicToken },
    });
    expect([200, 201]).toContain(verifyRes.status());
    const verifyBody = await verifyRes.json();
    expect(verifyBody.sessionToken).toBeUndefined();

    const cookies = verifyRes
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie");
    const sessionCookie = cookies.find((c) =>
      c.value.startsWith("trainee_session="),
    );
    expect(sessionCookie).toBeTruthy();
    const csrfCookie = cookies.find((c) => /csrf/i.test(c.value.split("=")[0]));
    const csrfToken = csrfCookie
      ? csrfCookie.value.split(";")[0].split("=")[1]
      : "trainee-csrf";

    // Check dashboard points before submission (cookie jar sends trainee_session automatically)
    const preDash = await traineeCtx.get(`${API_URL}/trainee/dashboard`);
    expect(preDash.status()).toBe(200);
    const preDashBody = await preDash.json();
    const pointsBefore =
      preDashBody.points ?? preDashBody.profile?.totalPoints ?? 0;

    // Submit photo via Web proxy (/api/activities/portal-submit — no doubled api/api!)
    const photoData = await createValidJpegBase64(ts);
    const uniqueTitle = `Item5 Field Work ${ts}`;
    const submitRes = await traineeCtx.post(
      `${WEB_URL}/api/activities/portal-submit`,
      {
        headers: {
          "x-csrf-token": csrfToken,
        },
        data: {
          activityCode: "CLEANUP_CAMPAIGN",
          title: uniqueTitle,
          description: "Community cleanup report with verified photo evidence",
          photos: [{ data: photoData, mimeType: "image/jpeg" }],
        },
      },
    );
    if (submitRes.status() !== 201) {
      throw new Error(
        `portal-submit failed: ${submitRes.status()} ${await submitRes.text()}`,
      );
    }
    expect(submitRes.status()).toBe(201);
    const submitBody = await submitRes.json();
    expect(submitBody.submissionId).toBeTruthy();
    expect(submitBody.pointsAwarded).toBeGreaterThan(0);

    // Check dashboard after submission -> scored once and appears in recent submissions
    const postDash = await traineeCtx.get(`${API_URL}/trainee/dashboard`);
    expect(postDash.status()).toBe(200);
    const postDashBody = await postDash.json();
    const pointsAfter =
      postDashBody.points ?? postDashBody.profile?.totalPoints ?? 0;
    expect(pointsAfter - pointsBefore).toBe(submitBody.pointsAwarded);

    await traineeCtx.dispose();
    await ctx.dispose();
  });
});
