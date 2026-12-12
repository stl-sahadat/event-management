import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({
  connectionString,
});
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

test.beforeAll(async () => {
  // Ensure test-event-id exists and is open for applications
  const existingEvent = await prisma.event.findUnique({
    where: { id: "test-event-id" },
  });
  if (!existingEvent) {
    await prisma.event.create({
      data: {
        id: "test-event-id",
        title: "টেস্ট ইভেন্ট ২০২৬",
        type: "Workshop",
        objective: "টেস্টিং ড্রাফট ও ফর্ম সাবমিশন",
        scheduleStart: new Date(Date.now() + 86400000),
        scheduleEnd: new Date(Date.now() + 172800000),
        venue: "টেস্ট ভেন্যু, ঢাকা",
        duration: "১ দিন",
        eligibility: "সকলের জন্য উন্মুক্ত",
        content: "টেস্ট কনটেন্ট",
        seats: 50,
        applicationWindowStart: new Date(Date.now() - 86400000),
        applicationWindowEnd: new Date(Date.now() + 86400000 * 7),
        instructions: "ড্রাফট সেভ টেস্ট করুন",
        state: "APPLICATIONS_OPEN",
      },
    });
  } else {
    await prisma.event.update({
      where: { id: "test-event-id" },
      data: {
        state: "APPLICATIONS_OPEN",
        applicationWindowEnd: new Date(Date.now() + 86400000 * 7),
      },
    });
  }

  // Ensure FormDefinition and active FormVersion exist
  let formDef = await prisma.formDefinition.findUnique({
    where: { eventId: "test-event-id" },
  });
  if (!formDef) {
    formDef = await prisma.formDefinition.create({
      data: {
        title: "টেস্ট ফরম",
        eventId: "test-event-id",
      },
    });
  }

  const canonicalSchema = {
    fields: [
      {
        id: "fullName",
        label: "পূর্ণ নাম",
        type: "short-text",
        required: true,
      },
      {
        id: "extraNotes",
        label: "অতিরিক্ত তথ্য",
        type: "long-text",
        required: false,
      },
    ],
  };

  const existingVersion = await prisma.formVersion.findFirst({
    where: { formDefinitionId: formDef.id },
  });
  if (existingVersion) {
    await prisma.formVersion.update({
      where: { id: existingVersion.id },
      data: { schema: canonicalSchema, isActive: true },
    });
  } else {
    await prisma.formVersion.create({
      data: {
        formDefinitionId: formDef.id,
        version: 1,
        schema: canonicalSchema,
        isActive: true,
      },
    });
  }

  // Clean up any prior test submission for this mobile to allow clean run
  const testProfile = await prisma.profile.findUnique({
    where: { mobile: "+8801700000000" },
  });
  if (testProfile) {
    await prisma.formSubmission.deleteMany({
      where: {
        profileId: testProfile.id,
        formVersion: { formDefinition: { eventId: "test-event-id" } },
      },
    });
  }
});

test.afterAll(async () => {
  await prisma.$disconnect();
  await pool.end();
});

test("Application form saves draft and submits correctly with network issues", async ({
  page,
}) => {
  // Go to a specific event page (renders DynamicEventForm from canonical FormBuilder schema)
  await page.goto("/bn/events/test-event-id");

  const mobileInput = page.getByTestId("apply-input-mobile");
  const nameInput = page.getByTestId("apply-field-fullName");
  const textArea = page.getByTestId("apply-field-extraNotes");

  // 1. User starts typing
  await mobileInput.fill("01700000000");

  // 2. Network drops
  await page.route("**/api/forms/submit", (route) => route.abort("failed"));

  // 3. User continues typing (saved to localStorage automatically)
  await nameInput.fill("Test User");
  await textArea.fill("Some data");

  // 4. Reload to verify draft restoration from localStorage
  await page.reload();

  // Verify draft restoration
  await expect(mobileInput).toHaveValue("01700000000");
  await expect(nameInput).toHaveValue("Test User");
  await expect(textArea).toHaveValue("Some data");

  // 5. Network resumes
  await page.unroute("**/api/forms/submit");

  // 6. Submit
  await page.getByTestId("dynamic-apply-submit-btn").click();

  // Verify success
  await expect(page.getByTestId("dynamic-form-success")).toContainText(
    "আবেদন সফলভাবে গৃহীত হয়েছে",
  );

  // Verify exactly one application entry in DB using Prisma
  const profile = await prisma.profile.findUnique({
    where: { mobile: "+8801700000000" },
  });
  expect(profile).not.toBeNull();
  const submissionsCount = await prisma.formSubmission.count({
    where: {
      profileId: profile!.id,
      formVersion: { formDefinition: { eventId: "test-event-id" } },
    },
  });
  expect(submissionsCount).toBe(1);
});
