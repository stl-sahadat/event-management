import { test, expect, request as pwRequest } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { API_URL, WEB_URL, TEST_DB_URL, getAdminSession } from "../test-env";

test.describe("ITEM D: Invalid Form Schema Publish Rejection & Applicant Safe Fallback", () => {
  let prisma: PrismaClient;
  const ts = Date.now();
  const draftEventId = `item-d-draft-${ts}`;
  const publishedInvalidEventId = `item-d-pub-invalid-${ts}`;

  test.beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: TEST_DB_URL }),
    });

    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86400_000);

    // 1. Draft event with invalid legacy schema (to test publish rejection)
    await prisma.event.create({
      data: {
        id: draftEventId,
        title: `Item D Draft Invalid ${ts}`,
        type: "TRAINING",
        objective: "Test invalid form rejection on publish",
        scheduleStart: now,
        scheduleEnd: tomorrow,
        venue: "Dhaka",
        duration: "1 day",
        eligibility: "All",
        content: "Content",
        seats: 50,
        applicationWindowStart: now,
        applicationWindowEnd: tomorrow,
        instructions: "Instructions",
      },
    });
    const draftDef = await prisma.formDefinition.create({
      data: {
        title: "Invalid Draft Form",
        eventId: draftEventId,
      },
    });
    await prisma.formVersion.create({
      data: {
        formDefinitionId: draftDef.id,
        version: 1,
        isActive: true,
        schema: {
          fields: [{ name: "mobile", type: "text" }],
        },
      },
    });

    // 2. Published event with invalid stored schema (to test applicant friendly Bangla error)
    await prisma.event.create({
      data: {
        id: publishedInvalidEventId,
        title: `Item D Stored Invalid ${ts}`,
        type: "TRAINING",
        objective: "Test safe applicant fallback",
        scheduleStart: now,
        scheduleEnd: tomorrow,
        venue: "Dhaka",
        duration: "1 day",
        eligibility: "All",
        content: "Content",
        seats: 50,
        applicationWindowStart: now,
        applicationWindowEnd: tomorrow,
        instructions: "Instructions",
        state: "APPLICATIONS_OPEN",
      },
    });
    const pubDef = await prisma.formDefinition.create({
      data: {
        title: "Invalid Stored Form",
        eventId: publishedInvalidEventId,
      },
    });
    await prisma.formVersion.create({
      data: {
        formDefinitionId: pubDef.id,
        version: 1,
        isActive: true,
        schema: {
          fields: [{ name: "legacy", type: "textarea" }],
        },
      },
    });
  });

  test.afterAll(async () => {
    if (!prisma) return;
    await prisma.formVersion
      .deleteMany({
        where: {
          formDefinition: {
            eventId: { in: [draftEventId, publishedInvalidEventId] },
          },
        },
      })
      .catch(() => {});
    await prisma.formDefinition
      .deleteMany({
        where: { eventId: { in: [draftEventId, publishedInvalidEventId] } },
      })
      .catch(() => {});
    await prisma.event
      .deleteMany({
        where: { id: { in: [draftEventId, publishedInvalidEventId] } },
      })
      .catch(() => {});
    await prisma.$disconnect();
  });

  test("rejects publishing an event with an invalid form schema using a clear Bangla error", async () => {
    const admin = await getAdminSession();
    const adminCtx = await pwRequest.newContext({
      baseURL: API_URL,
      extraHTTPHeaders: admin.authHeaders,
    });

    const res = await adminCtx.post(`/events/${draftEventId}/publish`);
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.message).toContain("ইভেন্ট প্রকাশ করা সম্ভব নয়");

    await adminCtx.dispose();
  });

  test("shows applicants a friendly Bangla message and never renders a broken form when stored schema is invalid", async ({
    page,
  }) => {
    await page.goto(`${WEB_URL}/bn/events/${publishedInvalidEventId}`, {
      waitUntil: "domcontentloaded",
    });

    const msg = page.getByTestId("invalid-form-schema-message");
    await expect(msg).toBeVisible({ timeout: 15000 });
    await expect(msg).toContainText("আবেদন ফরমটি সাময়িকভাবে অনুপলব্ধ");

    // Must not render the dynamic or fallback application form
    await expect(page.getByTestId("dynamic-apply-form")).toHaveCount(0);
    await expect(page.locator('form input[name="mobile"]')).toHaveCount(0);
  });
});
