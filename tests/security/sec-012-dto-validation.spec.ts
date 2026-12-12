import { test, expect } from "@playwright/test";

import { API_URL, getAdminSession } from "../test-env";

async function getAdminHeaders() {
  return (await getAdminSession()).authHeaders;
}

test.describe("SEC-012: Global ValidationPipe & DTO strictness", () => {
  test("Public endpoints reject extra non-whitelisted fields and wrong types with 400", async ({
    request,
  }) => {
    const nlRes = await request.post(`${API_URL}/newsletter`, {
      data: {
        email: "sec012-test@example.com",
        extraField: "evil",
        isAdmin: true,
      },
    });
    expect(nlRes.status(), "POST /newsletter should reject extra fields").toBe(
      400,
    );

    const contactRes = await request.post(`${API_URL}/contact`, {
      data: {
        name: "Test User",
        email: "sec012@example.com",
        subject: "Test",
        message: "Hello world",
        unexpectedProp: "evil",
      },
    });
    expect(
      contactRes.status(),
      "POST /contact should reject extra fields",
    ).toBe(400);
  });

  test("Admin endpoints reject extra non-whitelisted fields and wrong types with 400", async ({
    request,
  }) => {
    const headers = await getAdminHeaders();

    const eventExtra = await request.post(`${API_URL}/events`, {
      headers,
      data: {
        title: "SEC-012 Event",
        description: "desc",
        date: "2026-12-01T10:00:00.000Z",
        location: "Dhaka",
        injectedExtra: "hack",
      },
    });
    expect(eventExtra.status(), "POST /events should reject extra fields").toBe(
      400,
    );

    const eventWrongType = await request.post(`${API_URL}/events`, {
      headers,
      data: {
        title: 12345,
        date: "not-a-date",
      },
    });
    expect(
      eventWrongType.status(),
      "POST /events should reject wrong types",
    ).toBe(400);

    const formExtra = await request.post(`${API_URL}/forms`, {
      headers,
      data: { title: "Form", eventId: "evt-1", evilExtra: true },
    });
    expect(formExtra.status(), "POST /forms should reject extra fields").toBe(
      400,
    );

    const articleExtra = await request.post(`${API_URL}/admin/articles`, {
      headers,
      data: { title: "Art", content: "Body", evilExtra: true },
    });
    expect(
      articleExtra.status(),
      "POST /admin/articles should reject extra fields",
    ).toBe(400);

    const albumExtra = await request.post(`${API_URL}/admin/gallery/albums`, {
      headers,
      data: { title: "Album", evilExtra: true },
    });
    expect(
      albumExtra.status(),
      "POST /admin/gallery/albums should reject extra fields",
    ).toBe(400);

    const trainerExtra = await request.post(`${API_URL}/admin/trainers`, {
      headers,
      data: { name: "Trainer", evilExtra: true },
    });
    expect(
      trainerExtra.status(),
      "POST /admin/trainers should reject extra fields",
    ).toBe(400);
  });
});
