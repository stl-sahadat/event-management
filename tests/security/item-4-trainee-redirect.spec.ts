import { test, expect } from "@playwright/test";

import { WEB_URL } from "../test-env";

test.describe("Item 4: Trainee portal server-side redirect without 401 noise", () => {
  test("visiting /bn/trainee/dashboard without session redirects on server with zero 401 calls", async ({
    page,
  }) => {
    const responses401: string[] = [];
    const consoleErrors: string[] = [];

    page.on("response", (res) => {
      if (res.status() === 401) {
        responses401.push(`${res.status()} ${res.url()}`);
      }
    });
    page.on("console", (msg) => {
      if (msg.type() === "error" && msg.text().includes("401")) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(`${WEB_URL}/bn/trainee/dashboard`, {
      waitUntil: "networkidle",
    });

    expect(page.url()).toContain("/bn/trainee/login");
    expect(
      responses401,
      `Unexpected 401 responses: ${responses401.join(", ")}`,
    ).toEqual([]);
    expect(
      consoleErrors,
      `Unexpected 401 console errors: ${consoleErrors.join(", ")}`,
    ).toEqual([]);
  });
});
