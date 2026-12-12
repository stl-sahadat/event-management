import { test, expect } from "@playwright/test";

import { API_URL } from "../test-env";

test.describe("SEC-003: Magic Link Rate Limiting & CAPTCHA", () => {
  test("POST /magic-link/send must rate-limit repeated requests (429)", async ({
    request,
  }) => {
    let hit429 = false;
    for (let i = 0; i < 30; i++) {
      const res = await request.post(`${API_URL}/magic-link/send`, {
        data: { mobile: "+8801711999999" },
      });
      if (res.status() === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });

  test("POST /magic-link/verify must rate-limit repeated brute-force attempts (429)", async ({
    request,
  }) => {
    let hit429 = false;
    for (let i = 0; i < 30; i++) {
      const res = await request.post(`${API_URL}/magic-link/verify`, {
        data: { token: `invalid-token-${i}` },
      });
      if (res.status() === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });

  test("GET /api/activities/magic-inspect/:token must rate-limit repeated requests (429)", async ({
    request,
  }) => {
    let hit429 = false;
    for (let i = 0; i < 30; i++) {
      const res = await request.get(
        `${API_URL}/api/activities/magic-inspect/invalid-token-${i}`,
      );
      if (res.status() === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });

  test("POST /api/activities/magic-submit must rate-limit repeated requests (429)", async ({
    request,
  }) => {
    let hit429 = false;
    for (let i = 0; i < 30; i++) {
      const res = await request.post(`${API_URL}/api/activities/magic-submit`, {
        data: { token: `invalid-token-${i}`, photos: [] },
      });
      if (res.status() === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});
