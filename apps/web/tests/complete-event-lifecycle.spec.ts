// Module: End-to-End Complete Event Lifecycle Test Suite
// Purpose: Verifies full event lifecycle: 300 applicants simulation, duplicate handling,
//          screening criteria, selection, sandbox SMS, QR check-in, duplicate scan rejection,
//          walk-ins, completion, and admin analytics with screenshots.

import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import * as path from "path";
import * as fs from "fs";
import jwt from "jsonwebtoken";
import { fileURLToPath } from "url";
import {
  runCompleteEventSimulation,
  SimulationResult,
} from "../../../scripts/seed-complete-event";
import { WEB_URL } from "../../../tests/test-env";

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

const SCREENSHOT_DIR = path.resolve(__dirname, "../test-results/screenshots");
const SIM_EVENT_ID = "evt-complete-sim-2026";
const OPEN_TEST_EVENT_ID = "evt-open-e2e-intake";

let simSummary: SimulationResult;

test.beforeAll(async () => {
  // Ensure screenshot directory exists
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  // 1. Run Complete Event Simulation (300 applicants lifecycle)
  simSummary = await runCompleteEventSimulation();

  // 2. Ensure an active open event exists for live UI submission & duplicate tests
  await prisma.event.upsert({
    where: { id: OPEN_TEST_EVENT_ID },
    update: {
      state: "APPLICATIONS_OPEN",
      applicationWindowEnd: new Date(Date.now() + 86400000 * 14),
    },
    create: {
      id: OPEN_TEST_EVENT_ID,
      title: "ইসলামি ক্যালিগ্রাফি ও পাণ্ডুলিপি কর্মশালা ২০২৬",
      type: "Workshop",
      objective: "পাণ্ডুলিপি সংরক্ষণ ও ক্যালিগ্রাফি শিল্পে দক্ষতা অর্জন",
      scheduleStart: new Date(Date.now() + 86400000 * 3),
      scheduleEnd: new Date(Date.now() + 86400000 * 4),
      venue: "আস্-সুন্নাহ মিলনায়তন, ঢাকা",
      duration: "১ দিন",
      eligibility: "আগ্রহী যে কেউ আবেদন করতে পারবেন",
      content: "আরবি ক্যালিগ্রাফি ও পাণ্ডুলিপি লিখন পদ্ধতি",
      seats: 80,
      applicationWindowStart: new Date(Date.now() - 86400000 * 2),
      applicationWindowEnd: new Date(Date.now() + 86400000 * 14),
      instructions: "অনলাইন ফরমটি পূরণ করুন।",
      state: "APPLICATIONS_OPEN",
    },
  });

  const openFormDef = await prisma.formDefinition.upsert({
    where: { eventId: OPEN_TEST_EVENT_ID },
    update: {},
    create: {
      title: "ক্যালিগ্রাফি কর্মশালা আবেদন ফরম",
      eventId: OPEN_TEST_EVENT_ID,
    },
  });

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
    where: { formDefinitionId: openFormDef.id },
  });
  if (existingVersion) {
    await prisma.formVersion.update({
      where: { id: existingVersion.id },
      data: { schema: canonicalSchema, isActive: true },
    });
  } else {
    await prisma.formVersion.create({
      data: {
        formDefinitionId: openFormDef.id,
        version: 1,
        isActive: true,
        schema: canonicalSchema,
      },
    });
  }

  // Clean prior test applicant
  const priorProfile = await prisma.profile.findUnique({
    where: { mobile: "+8801755550001" },
  });
  if (priorProfile) {
    await prisma.formSubmission.deleteMany({
      where: {
        profileId: priorProfile.id,
        formVersion: { formDefinition: { eventId: OPEN_TEST_EVENT_ID } },
      },
    });
  }
});

test.afterAll(async () => {
  try {
    const adminEmail = process.env.ADMIN_SEED_EMAIL || "admin@assunnah.org";
    await prisma.adminUser.updateMany({
      where: { email: adminEmail },
      data: {
        totpEnabled: false,
        totpSecret: null,
        failedLoginCount: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    const { resetRoleSessionCache } = await import("../../../tests/test-env");
    resetRoleSessionCache();
  } catch {
    // ignore cleanup error
  }
  await prisma.$disconnect();
  await pool.end();
});

test.describe("Complete Event Lifecycle & 300 Applicants Simulation", () => {
  test("1. Simulation Verification: 300 applicants, screening, selection, SMS, QR check-in & completion", async () => {
    // Assert 300 applicant attempts
    expect(simSummary.totalApplicantAttempts).toBe(300);
    expect(simSummary.duplicateAttemptsBlocked).toBe(30);
    expect(simSummary.uniqueSubmissions).toBe(270);
    expect(simSummary.eligibleCount).toBe(200);
    expect(simSummary.ineligibleCount).toBe(70);
    expect(simSummary.selectedAndInvitedCount).toBe(150);
    expect(simSummary.sandboxSmsDispatchedCount).toBe(150);
    expect(simSummary.qrCheckedInCount).toBe(120);
    expect(simSummary.duplicateScansBlocked).toBe(10);
    expect(simSummary.walkInCount).toBe(5);
    expect(simSummary.totalAttendeesVerified).toBe(125);
    expect(simSummary.finalEventState).toBe("COMPLETED");

    // Verify in database:
    // a. Invitations with QR tokens
    const invitations = await prisma.eventInvitation.findMany({
      where: { eventId: SIM_EVENT_ID },
    });
    expect(invitations.length).toBe(150);
    for (const inv of invitations) {
      expect(inv.qrToken).toBeTruthy();
      expect(inv.qrToken).toContain("PASS-evt-complete-sim-2026");
    }

    // b. NotificationLog: SMS to Sandbox
    const smsLogs = await prisma.notificationLog.findMany({
      where: { idempotencyKey: { startsWith: `sandbox-sel-${SIM_EVENT_ID}` } },
    });
    expect(smsLogs.length).toBe(150);
    expect(smsLogs[0].channel).toBe("SMS");
    expect(smsLogs[0].status).toBe("SENT");
    expect(smsLogs[0].providerId).toContain("sandbox-sms");

    // c. Screening results & rankings
    const eligibleResults = await prisma.screeningResult.findMany({
      where: {
        outcome: "ELIGIBLE",
        formSubmission: {
          formVersion: { formDefinition: { eventId: SIM_EVENT_ID } },
        },
      },
      orderBy: { rank: "asc" },
    });
    expect(eligibleResults.length).toBe(200);
    expect(eligibleResults[0].rank).toBe(1);
    expect(eligibleResults[eligibleResults.length - 1].rank).toBe(200);

    // d. CheckIns verified
    const checkIns = await prisma.checkIn.findMany({
      where: { eventId: SIM_EVENT_ID },
    });
    expect(checkIns.length).toBe(125); // 120 regular + 5 walk-ins
  });

  test("2. Public Form: Submission success & duplicate phone number prevention", async ({
    page,
  }) => {
    // Navigate to active event page (renders DynamicEventForm from canonical FormBuilder schema)
    await page.goto(`/bn/events/${OPEN_TEST_EVENT_ID}`);

    const mobileInput = page.getByTestId("apply-input-mobile");
    const nameInput = page.getByTestId("apply-field-fullName");
    const textArea = page.getByTestId("apply-field-extraNotes");
    const submitBtn = page.getByTestId("dynamic-apply-submit-btn");

    // Step A: Submit valid first application
    await mobileInput.fill("01755550001");
    await nameInput.fill("মাওলানা আহমেদ ফয়সাল");
    await textArea.fill("অভিজ্ঞতা: ৫ বছর, দাওরায়ে হাদিস সম্পন্ন।");

    await submitBtn.click();

    // Verify submission success feedback
    const successCard = page.getByTestId("dynamic-form-success");
    await expect(successCard).toBeVisible();
    await expect(successCard).toContainText("আবেদন সফলভাবে গৃহীত হয়েছে");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "01-application-submitted-success.png"),
      fullPage: true,
    });

    // Step B: Reload and attempt duplicate submission with the SAME mobile number
    await page.reload();
    await page.getByTestId("apply-input-mobile").fill("01755550001");
    await page
      .getByTestId("apply-field-fullName")
      .fill("মাওলানা আহমেদ ফয়সাল (দ্বিতীয়বার)");
    await page.getByTestId("apply-field-extraNotes").fill("পুনরায় আবেদন চেষ্টা।");

    await page.getByTestId("dynamic-apply-submit-btn").click();

    // Verify duplicate rejection error feedback
    const alert = page.locator('form [role="alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(
      /Already applied|আবেদন জমা দেওয়া যায়নি|ব্যর্থ|failed/i,
    );

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "02-duplicate-application-rejected.png"),
      fullPage: true,
    });
  });

  test("3. Admin Events & Control Center Dashboard", async ({
    page,
    context,
  }) => {
    const { getAdminSession, ensureAdminTotpSetup } =
      await import("../../../tests/test-env");
    const adminSession = await getAdminSession();
    await ensureAdminTotpSetup(adminSession);
    await context.addCookies(adminSession.cookies);
    await page.addInitScript((token) => {
      window.localStorage.setItem("token", token);
      window.localStorage.setItem("admin_token", token);
    }, adminSession.accessToken);

    // Navigate to Admin Events directory
    await page.goto("/admin/events");
    await expect(page.locator("h1")).toContainText("Event Manager");

    // Verify event listing table contains the simulated event
    const eventRow = page.locator(`tr:has-text("জাতীয় ইমাম সম্মেলন")`).first();
    await expect(eventRow).toBeVisible();
    await expect(eventRow).toContainText("150");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "03-admin-events-directory.png"),
      fullPage: true,
    });

    // Navigate to Event Control Center
    await page.goto(`/admin/events/${SIM_EVENT_ID}`);
    const heading = page.locator("h1").filter({ hasNotText: "Admin Portal" });
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(
      "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬",
    );

    // Verify Live Dashboard tab loaded with real simulated event metrics
    await expect(page.locator("text=Live Dashboard")).toBeVisible();
    await expect(page.locator("text=270").first()).toBeVisible(); // 270 Applications
    await expect(page.locator("text=83.3%").first()).toBeVisible(); // 83.3% Occupancy

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "04-admin-event-control-center-live.png"),
      fullPage: true,
    });

    // Switch to Downloads & Print tab
    await page.locator('[data-testid="tab-exports"]').click();
    await expect(
      page.locator("text=Download CSV (.csv)").first(),
    ).toBeVisible();

    // Deep Verification: Trigger and test real CSV file download with UTF-8 BOM
    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download CSV (.csv)" })
      .first()
      .click();
    const download = await downloadPromise;
    const downloadPath = await download.path();
    if (downloadPath) {
      const fileBytes = fs.readFileSync(downloadPath);
      // Assert UTF-8 BOM byte sequence: 0xEF, 0xBB, 0xBF
      expect(fileBytes[0]).toBe(0xef);
      expect(fileBytes[1]).toBe(0xbb);
      expect(fileBytes[2]).toBe(0xbf);
      const csvString = fileBytes.toString("utf-8");
      expect(csvString).toContain("Application ID");
      expect(csvString).toContain("Name");
      expect(csvString).toContain("Mobile");
    }

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "05-admin-exports-tab.png"),
      fullPage: true,
    });

    // Switch to Inquiries & Notes tab
    await page.locator('[data-testid="tab-inquiries"]').click();
    await expect(page.locator("text=Event Inquiries & Helpdesk")).toBeVisible();
    await expect(
      page.locator("text=ইমাম সম্মেলন ২০২৬ - আবাসন সংক্রান্ত তথ্য"),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "06-admin-inquiries-tab.png"),
      fullPage: true,
    });
  });

  test("4. Check-in Gate: Valid QR Pass, Duplicate Rejection, Walk-in & Event Completion", async ({
    page,
    context,
  }) => {
    const jwtSecret =
      process.env.JWT_SECRET ||
      "dev-insecure-jwt-secret-key-32-characters-minimum";
    const volunteerToken = jwt.sign(
      {
        sub: "volunteer-1",
        username: "volunteer",
        role: "admin",
        permissions: ["admin", "check-in-volunteer"],
      },
      jwtSecret,
    );
    await context.addCookies([
      {
        name: "admin_token",
        value: volunteerToken,
        domain: new URL(WEB_URL).hostname,
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    await page.addInitScript((token) => {
      window.localStorage.setItem("token", token);
      window.localStorage.setItem("admin_token", token);
      window.localStorage.setItem("volunteer_token", token);
    }, volunteerToken);

    // Open Check-in Portal with the simulation event
    await page.goto(`/bn/check-in?eventId=${SIM_EVENT_ID}`);

    // Verify stats header
    const seatsStat = page.locator('[data-testid="stat-seats"]');
    await expect(seatsStat).toHaveText("150");
    const invitedStat = page.locator('[data-testid="stat-invited"]');
    await expect(invitedStat).toHaveText("150");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "07-checkin-portal-loaded.png"),
      fullPage: true,
    });

    // Retrieve an invited candidate who has NOT yet checked in (e.g. 121st invitee)
    const pendingInvitee = await prisma.eventInvitation.findFirst({
      where: {
        eventId: SIM_EVENT_ID,
        status: "INVITED",
      },
      include: { submission: { include: { profile: true } } },
    });

    expect(pendingInvitee).not.toBeNull();
    const qrPassToken = pendingInvitee!.qrToken;

    // A. Perform valid QR check-in
    await page.fill("#qr-token-input", qrPassToken);
    await page.click('[data-testid="submit-checkin-btn"]');

    const feedback = page.locator('[data-testid="checkin-feedback"]');
    await expect(feedback).toBeVisible();
    await expect(feedback).toContainText("Check-in confirmed successfully");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "08-checkin-confirmed-success.png"),
      fullPage: true,
    });

    // B. Test Duplicate Gate Scan Prevention: Immediately scan the SAME pass again
    await page.fill("#qr-token-input", qrPassToken);
    await page.click('[data-testid="submit-checkin-btn"]');

    await expect(feedback).toBeVisible();
    await expect(feedback).toContainText(
      "Attendee has already been checked in",
    );

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "09-checkin-duplicate-prevented.png"),
      fullPage: true,
    });

    // C. Walk-in Registration
    await page.fill("#qr-token-input", "");
    await page.check("#walkInCheckbox");
    await page.fill("#mobile-input", "01577778888");
    await page.click('[data-testid="submit-checkin-btn"]');

    await expect(feedback).toBeVisible();
    await expect(feedback).toContainText("Check-in confirmed successfully");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "10-checkin-walkin-registered.png"),
      fullPage: true,
    });

    // D. Conclude and Complete Event
    await page.fill(
      'textarea[placeholder*="summary"]',
      "All verification checks completed successfully. Gates closed.",
    );
    await page.click('[data-testid="complete-event-btn"]');

    await expect(
      page.locator("text=Event successfully completed"),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "11-event-completion-concluded.png"),
      fullPage: true,
    });

    // Verify in database that event is marked COMPLETED
    const dbEvent = await prisma.event.findUnique({
      where: { id: SIM_EVENT_ID },
    });
    expect(dbEvent?.state).toBe("COMPLETED");
  });
});
