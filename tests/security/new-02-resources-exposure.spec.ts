import { test, expect } from "@playwright/test";

import { API_URL, getAdminSession } from "../test-env";

async function adminLogin(): Promise<string> {
  return (await getAdminSession()).accessToken;
}

test.describe("NEW-02: Unpublished / Restricted Resources Exposure", () => {
  let adminToken = "";
  let publicResId = "";
  let draftResId = "";
  let restrictedResId = "";
  let traineeAResId = "";
  let traineeAToken = "";

  test.beforeAll(async ({ playwright }) => {
    const adminReq = await playwright.request.newContext();
    const anonReq = await playwright.request.newContext();
    adminToken = await adminLogin();
    const headers = { Authorization: `Bearer ${adminToken}` };
    const ts = Date.now();
    const now = Date.now();
    const baseEvent = {
      objective: "Training objective",
      venue: "Dhaka",
      duration: "1 day",
      eligibility: "Imams",
      content: "Curriculum",
      seats: 100,
      applicationWindowStart: new Date(now - 3600_000).toISOString(),
      applicationWindowEnd: new Date(now + 86400_000).toISOString(),
      instructions: "Attend",
      scheduleStart: new Date(now + 3600_000).toISOString(),
      scheduleEnd: new Date(now + 7200_000).toISOString(),
      state: "UPCOMING",
    };

    // Create two events to distinguish Trainee A's batch vs another batch
    const evARes = await adminReq.post(`${API_URL}/events`, {
      headers,
      data: {
        ...baseEvent,
        title: `NEW-02 Batch A ${ts}`,
        type: "OFFLINE",
      },
    });
    const evA = await evARes.json();
    await adminReq.patch(`${API_URL}/events/${evA.id}/state`, {
      headers,
      data: { state: "UPCOMING" },
    });
    await adminReq.patch(`${API_URL}/events/${evA.id}/state`, {
      headers,
      data: { state: "APPLICATIONS_OPEN" },
    });

    const evBRes = await adminReq.post(`${API_URL}/events`, {
      headers,
      data: {
        ...baseEvent,
        title: `NEW-02 Batch B ${ts}`,
        type: "OFFLINE",
      },
    });
    const evB = await evBRes.json();

    // Create form definition + version for evA so Trainee A can register
    const fRes = await adminReq.post(`${API_URL}/forms`, {
      headers,
      data: { title: `Form ${evA.id}`, eventId: evA.id },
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

    const mobileA = `01911${String(ts).slice(-6)}`;
    const imamARes = await adminReq.post(`${API_URL}/admin/imams`, {
      headers,
      data: { mobile: mobileA, name: "Resource Trainee A", imamRole: "IMAM" },
    });
    const imamA = await imamARes.json();
    const traineeAId = imamA.id || imamA.profile?.id || "";

    // Register Trainee A on Batch A
    const subARes = await anonReq.post(`${API_URL}/forms/submit`, {
      data: {
        mobile: mobileA,
        eventId: evA.id,
        data: { name: "Resource Trainee A" },
      },
    });
    expect(subARes.status(), await subARes.text()).toBeLessThan(300);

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

    // Create 4 resources: public, draft, restricted (Batch B), and Batch A
    const rPub = await adminReq.post(`${API_URL}/resources`, {
      headers,
      data: {
        title: `Public Guide ${ts}`,
        type: "BOOK_PDF",
        topic: "general",
        fileUrl: `/uploads/public-${ts}.pdf`,
        isPublished: true,
        audienceCriteria: {},
      },
    });
    publicResId = (await rPub.json()).id;

    const rDraft = await adminReq.post(`${API_URL}/resources`, {
      headers,
      data: {
        title: `Draft Secret ${ts}`,
        type: "BOOK_PDF",
        topic: "internal",
        fileUrl: `/uploads/draft-${ts}.pdf`,
        isPublished: false,
        audienceCriteria: {},
      },
    });
    draftResId = (await rDraft.json()).id;

    const rRest = await adminReq.post(`${API_URL}/resources`, {
      headers,
      data: {
        title: `Batch B Restricted ${ts}`,
        type: "BOOK_PDF",
        topic: "curriculum",
        fileUrl: `/uploads/restricted-${ts}.pdf`,
        isPublished: true,
        audienceCriteria: { eventIds: [evB.id] },
      },
    });
    restrictedResId = (await rRest.json()).id;

    const rBatchA = await adminReq.post(`${API_URL}/resources`, {
      headers,
      data: {
        title: `Batch A Only ${ts}`,
        type: "BOOK_PDF",
        topic: "curriculum",
        fileUrl: `/uploads/batch-a-${ts}.pdf`,
        isPublished: true,
        audienceCriteria: { eventIds: [evA.id] },
      },
    });
    traineeAResId = (await rBatchA.json()).id;
    await anonReq.dispose();
    await adminReq.dispose();
  });

  test("Anonymous GET /resources?isPublished=false must NOT return unpublished or restricted items", async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/resources?isPublished=false`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    const items = Array.isArray(body) ? body : body.items || body.data || [];
    const ids = items.map((r: any) => r.id);

    expect(items.filter((r: any) => r.isPublished === false).length).toBe(0);
    expect(ids).not.toContain(draftResId);
    expect(ids).not.toContain(restrictedResId);
    expect(ids).not.toContain(traineeAResId);
    expect(ids).toContain(publicResId);
  });

  test("Anonymous GET /resources/:id must block draft and audience-restricted resources", async ({
    request,
  }) => {
    const pubRes = await request.get(`${API_URL}/resources/${publicResId}`);
    expect(pubRes.status()).toBe(200);

    const draftRes = await request.get(`${API_URL}/resources/${draftResId}`);
    expect([401, 403, 404]).toContain(draftRes.status());

    const restRes = await request.get(
      `${API_URL}/resources/${restrictedResId}`,
    );
    expect([401, 403]).toContain(restRes.status());
  });

  test("Trainee A must see public + own batch resources, and NEVER draft or other batch resources", async ({
    request,
  }) => {
    expect(traineeAToken).toBeTruthy();
    const headers = { Cookie: `trainee_session=${traineeAToken}` };

    const listRes = await request.get(`${API_URL}/resources`, { headers });
    expect(listRes.status()).toBe(200);
    const body = await listRes.json();
    const items = Array.isArray(body) ? body : body.items || body.data || [];
    const ids = items.map((r: any) => r.id);

    expect(ids).toContain(publicResId);
    expect(ids).toContain(traineeAResId);
    expect(ids).not.toContain(draftResId);
    expect(ids).not.toContain(restrictedResId);

    const otherBatchDetail = await request.get(
      `${API_URL}/resources/${restrictedResId}`,
      { headers },
    );
    expect([403, 404]).toContain(otherBatchDetail.status());
  });
});
