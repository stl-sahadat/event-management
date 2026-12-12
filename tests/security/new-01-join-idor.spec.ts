import { test, expect } from "@playwright/test";

import { API_URL, getAdminSession } from "../test-env";

async function adminLogin(): Promise<string> {
  return (await getAdminSession()).accessToken;
}

test.describe("NEW-01: GET /events/:id/join IDOR & Entitlement", () => {
  let adminToken = "";
  let eventId = "";
  let otherEventId = "";
  let traineeAId = "";
  let traineeBId = "";
  let traineeAToken = "";

  test.beforeAll(async ({ playwright }) => {
    const adminReq = await playwright.request.newContext();
    adminToken = await adminLogin();
    const headers = { Authorization: `Bearer ${adminToken}` };

    const ts = Date.now();
    const now = Date.now();
    const baseEvent = {
      objective: "Training objective",
      venue: "Online Zoom",
      duration: "2 hours",
      eligibility: "Imams",
      content: "Curriculum",
      seats: 100,
      applicationWindowStart: new Date(now - 3600_000).toISOString(),
      applicationWindowEnd: new Date(now + 86400_000).toISOString(),
      instructions: "Join on time",
      scheduleStart: new Date(now + 3600_000).toISOString(),
      scheduleEnd: new Date(now + 7200_000).toISOString(),
      state: "UPCOMING",
    };

    const ev1Res = await adminReq.post(`${API_URL}/events`, {
      headers,
      data: {
        ...baseEvent,
        title: `NEW-01 Online Event ${ts}`,
        type: "ONLINE",
        isOnline: true,
        meetingUrl: "https://zoom.us/j/999111222",
        meetingPassword: "SecretZoomPassword123",
      },
    });
    const ev1 = await ev1Res.json();
    eventId = ev1.id;

    const ev2Res = await adminReq.post(`${API_URL}/events`, {
      headers,
      data: {
        ...baseEvent,
        title: `NEW-01 Other Event ${ts}`,
        type: "ONLINE",
        isOnline: true,
        meetingUrl: "https://zoom.us/j/888333444",
        meetingPassword: "OtherPassword456",
      },
    });
    const ev2 = await ev2Res.json();
    otherEventId = ev2.id;

    // Create form definitions + versions so /forms/submit can register Trainee A and B
    for (const eid of [eventId, otherEventId]) {
      await adminReq.patch(`${API_URL}/events/${eid}/state`, {
        headers,
        data: { state: "UPCOMING" },
      });
      await adminReq.patch(`${API_URL}/events/${eid}/state`, {
        headers,
        data: { state: "APPLICATIONS_OPEN" },
      });
      const fRes = await adminReq.post(`${API_URL}/forms`, {
        headers,
        data: { title: `Form ${eid}`, eventId: eid },
      });
      const fBody = await fRes.json();
      await adminReq.post(`${API_URL}/forms/${fBody.id}/versions`, {
        headers,
        data: {
          schema: {
            fields: [
              { name: "name", label: "Name", type: "text", required: false },
            ],
          },
        },
      });
    }

    const mobileA = `01711${String(ts).slice(-6)}`;
    const mobileB = `01811${String(ts).slice(-6)}`;

    // Verify both trainees via /admin/imams so magic-link/consume issues sessions
    const imamARes = await adminReq.post(`${API_URL}/admin/imams`, {
      headers,
      data: { mobile: mobileA, name: "Trainee A", imamRole: "IMAM" },
    });
    const imamA = await imamARes.json();
    traineeAId = imamA.id || imamA.profile?.id || "";

    const imamBRes = await adminReq.post(`${API_URL}/admin/imams`, {
      headers,
      data: { mobile: mobileB, name: "Trainee B", imamRole: "IMAM" },
    });
    const imamB = await imamBRes.json();
    traineeBId = imamB.id || imamB.profile?.id || "";

    // Register Trainee A on otherEventId (NOT enrolled in eventId)
    const anonReq = await playwright.request.newContext();
    await anonReq.post(`${API_URL}/forms/submit`, {
      data: {
        mobile: mobileA,
        eventId: otherEventId,
        data: { name: "Trainee A" },
      },
    });

    // Register Trainee B on eventId (enrolled in eventId)
    await anonReq.post(`${API_URL}/forms/submit`, {
      data: {
        mobile: mobileB,
        eventId,
        data: { name: "Trainee B" },
      },
    });

    // Issue SESSION magic link for Trainee A and consume it
    if (traineeAId) {
      const genRes = await adminReq.post(`${API_URL}/magic-link/generate`, {
        headers,
        data: {
          profileId: traineeAId,
          purpose: "SESSION",
          scope: "PORTAL_LOGIN",
        },
      });
      const genBody = await genRes.json();
      if (genBody.rawToken) {
        const consumeRes = await anonReq.post(`${API_URL}/magic-link/consume`, {
          data: { token: genBody.rawToken },
        });
        const setCookie = consumeRes
          .headersArray()
          .find(
            (h) =>
              h.name.toLowerCase() === "set-cookie" &&
              h.value.startsWith("trainee_session="),
          );
        traineeAToken = setCookie
          ? setCookie.value.split(";")[0].split("=")[1] || ""
          : "";
      }
    }
    await anonReq.dispose();
    await adminReq.dispose();
  });

  test("Anonymous GET /events/:id/join?profileId=victim must return 401 or 403 without meeting password", async ({
    request,
  }) => {
    const targetProfile = traineeBId || "00000000-0000-0000-0000-000000000001";
    const res = await request.get(
      `${API_URL}/events/${eventId}/join?profileId=${targetProfile}`,
    );
    const text = await res.text();
    expect([401, 403]).toContain(res.status());
    expect(text).not.toContain("SecretZoomPassword123");
  });

  test("Trainee A must NOT obtain Trainee B meeting password or attendance by spoofing profileId", async ({
    request,
  }) => {
    expect(traineeAToken).toBeTruthy();
    expect(traineeBId).toBeTruthy();
    const res = await request.get(
      `${API_URL}/events/${eventId}/join?profileId=${traineeBId}`,
      {
        headers: {
          Cookie: `trainee_session=${traineeAToken}`,
        },
      },
    );
    const text = await res.text();
    expect([401, 403]).toContain(res.status());
    expect(text).not.toContain("SecretZoomPassword123");
  });

  test("Enrolled Trainee A can join their own registered online event via session", async ({
    request,
  }) => {
    expect(traineeAToken).toBeTruthy();
    const res = await request.get(
      `${API_URL}/events/${otherEventId}/join?profileId=${traineeBId}`,
      {
        headers: {
          Cookie: `trainee_session=${traineeAToken}`,
        },
      },
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.meetingPassword).toBe("OtherPassword456");
    expect(body.attended).toBe(true);
  });

  test("Anonymous GET /events and GET /events/:id must NOT expose meetingPassword or meetingUrl", async ({
    request,
  }) => {
    const listRes = await request.get(`${API_URL}/events`);
    expect(listRes.status()).toBe(200);
    const listText = await listRes.text();
    expect(listText).not.toContain("SecretZoomPassword123");
    expect(listText).not.toContain("https://zoom.us/j/999111222");

    const detailRes = await request.get(`${API_URL}/events/${eventId}`);
    expect(detailRes.status()).toBe(200);
    const detailText = await detailRes.text();
    expect(detailText).not.toContain("SecretZoomPassword123");
    expect(detailText).not.toContain("https://zoom.us/j/999111222");
  });
});
