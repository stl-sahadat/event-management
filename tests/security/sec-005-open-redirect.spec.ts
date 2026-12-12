import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

import { API_URL, getAdminSession } from "../test-env";

async function adminLogin(): Promise<string> {
  return (await getAdminSession()).accessToken;
}

test.describe("SEC-005: Open Redirect & Unsafe Meeting URL Validation", () => {
  const unsafeUrls = [
    "http://evil.example/join",
    "javascript:alert(1)",
    "//evil.example/join",
    "https://zoom.us.evil.example/j/123",
    "https://user:pass@zoom.us/j/123",
  ];

  test("EventsController and OnlineSessionController must validate meetingUrl before res.redirect()", async () => {
    const eventsCtrl = fs.readFileSync(
      path.join(process.cwd(), "apps/api/src/events/events.controller.ts"),
      "utf8",
    );
    const sessionCtrl = fs.readFileSync(
      path.join(
        process.cwd(),
        "apps/api/src/automation/online-session.controller.ts",
      ),
      "utf8",
    );
    expect(eventsCtrl).toMatch(
      /zoom\.us|meet\.google\.com|teams\.microsoft\.com|isAllowedMeetingUrl|validateMeetingUrl/i,
    );
    expect(sessionCtrl).toMatch(
      /zoom\.us|meet\.google\.com|teams\.microsoft\.com|isAllowedMeetingUrl|validateMeetingUrl/i,
    );
  });

  test("Saving an online event with unsafe meetingUrl must be refused (400)", async ({
    playwright,
  }) => {
    const adminReq = await playwright.request.newContext();
    const token = await adminLogin();
    const headers = { Authorization: `Bearer ${token}` };
    const now = Date.now();

    for (const badUrl of unsafeUrls) {
      const res = await adminReq.post(`${API_URL}/events`, {
        headers,
        data: {
          title: `Bad URL Event ${now}`,
          type: "ONLINE",
          isOnline: true,
          meetingUrl: badUrl,
          objective: "Test",
          venue: "Online",
          duration: "1h",
          eligibility: "All",
          content: "Test",
          seats: 50,
          applicationWindowStart: new Date(now - 3600_000).toISOString(),
          applicationWindowEnd: new Date(now + 86400_000).toISOString(),
          instructions: "Test",
          scheduleStart: new Date(now + 3600_000).toISOString(),
          scheduleEnd: new Date(now + 7200_000).toISOString(),
          state: "UPCOMING",
        },
      });
      expect(
        res.status(),
        `POST /events with ${badUrl} should be rejected with 400, got ${res.status()}`,
      ).toBe(400);
    }
    await adminReq.dispose();
  });

  test("Saving an online session with unsafe meetingUrl must be refused (400)", async ({
    playwright,
  }) => {
    const adminReq = await playwright.request.newContext();
    const token = await adminLogin(adminReq);
    const headers = { Authorization: `Bearer ${token}` };
    const now = Date.now();

    for (const badUrl of unsafeUrls) {
      const res = await adminReq.post(`${API_URL}/admin/sessions`, {
        headers,
        data: {
          title: `Bad Session ${now}`,
          meetingUrl: badUrl,
          startTime: new Date(now + 3600_000).toISOString(),
          endTime: new Date(now + 7200_000).toISOString(),
        },
      });
      expect(
        res.status(),
        `POST /admin/sessions with ${badUrl} should be rejected with 400, got ${res.status()}`,
      ).toBe(400);
    }
    await adminReq.dispose();
  });

  test("Valid Zoom & Google Meet URLs are accepted when saved and redirect properly", async ({
    playwright,
  }) => {
    const adminReq = await playwright.request.newContext();
    const token = await adminLogin(adminReq);
    const headers = { Authorization: `Bearer ${token}` };
    const now = Date.now();

    for (const goodUrl of [
      "https://zoom.us/j/123456789",
      "https://us02web.zoom.us/j/987654321",
      "https://meet.google.com/abc-defg-hij",
    ]) {
      const res = await adminReq.post(`${API_URL}/admin/sessions`, {
        headers,
        data: {
          title: `Good Session ${now}`,
          meetingUrl: goodUrl,
          startTime: new Date(now + 3600_000).toISOString(),
          endTime: new Date(now + 7200_000).toISOString(),
        },
      });
      expect(res.status(), `Valid URL ${goodUrl} should succeed`).toBeLessThan(
        300,
      );
    }
    await adminReq.dispose();
  });
});
