// Module: Training Completion to Trainee Portal Access & Multi-Event Scoping E2E Test Suite
// Purpose: Validates automated portal onboarding upon event completion, strict idempotency (exactly one message),
//          1-click Magic Link session exchange, multi-event unified profile, cohort-scoped resource access, and admin backfill tool.

import { test, expect } from "@playwright/test";
import * as path from "path";
import * as fs from "fs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import { IResource, TraineeProfile } from "@as-sunnah/shared";
import { API_URL, WEB_URL } from "../../../tests/test-env";

dotenv.config();
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({
  connectionString,
});
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const SCREENSHOT_DIR = path.join(process.cwd(), "test-results", "screenshots");
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

const TEST_EVENT_ID = "evt-completion-e2e-2026";
const SECOND_EVENT_ID = "evt-multi-e2e-2026";
const RESTRICTED_RESOURCE_ID = "res-cohort-e2e-2026";

const TEST_MOBILE_A = "+8801755990001";
const TEST_MOBILE_B = "+8801755990002";
const TEST_MOBILE_NON_PARTICIPANT = "+8801755990003";
const BACKFILL_MOBILE = "+8801755990099";

let profileA: TraineeProfile;
let profileB: TraineeProfile;
let profileNonParticipant: TraineeProfile;

test.beforeAll(async () => {
  // 1. Ensure test events exist
  await prisma.event.upsert({
    where: { id: TEST_EVENT_ID },
    update: { state: "ONGOING" },
    create: {
      id: TEST_EVENT_ID,
      title: "জাতীয় খতিব সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬",
      type: "Workshop",
      objective: "খতিব ও ইমামদের সমকালীন দাওয়াহ দক্ষতা বৃদ্ধি",
      scheduleStart: new Date(),
      scheduleEnd: new Date(Date.now() + 86400000 * 2),
      venue: "আস্-সুন্নাহ অডিটোরিয়াম, ঢাকা",
      duration: "২ দিন",
      eligibility: "ইমাম ও খতিব",
      content: "উচ্চতর দাওয়াহ ও খুতবা বিন্যাস",
      seats: 120,
      applicationWindowStart: new Date(Date.now() - 86400000 * 3),
      applicationWindowEnd: new Date(Date.now() + 86400000 * 5),
      instructions: "অনলাইন ফরম পূরণ করুন",
      state: "ONGOING",
    },
  });

  await prisma.event.upsert({
    where: { id: SECOND_EVENT_ID },
    update: { state: "COMPLETED" },
    create: {
      id: SECOND_EVENT_ID,
      title: "ইসলামি ক্যালিগ্রাফি ও পাণ্ডুলিপি কর্মশালা ২০২৬",
      type: "Special Course",
      objective: "পাণ্ডুলিপি সংরক্ষণ ও আরবি চারুলিপি",
      scheduleStart: new Date(Date.now() - 86400000 * 10),
      scheduleEnd: new Date(Date.now() - 86400000 * 9),
      venue: "আস্-সুন্নাহ মিলনায়তন, ঢাকা",
      duration: "১ দিন",
      eligibility: "সকলের জন্য উন্মুক্ত",
      content: "ক্যালিগ্রাফি শিল্প",
      seats: 60,
      applicationWindowStart: new Date(Date.now() - 86400000 * 15),
      applicationWindowEnd: new Date(Date.now() - 86400000 * 11),
      instructions: "অংশগ্রহণ নিশ্চিত করুন",
      state: "COMPLETED",
    },
  });

  // 2. Ensure test profiles exist
  profileA = await prisma.profile.upsert({
    where: { mobile: TEST_MOBILE_A },
    update: {
      name: "মাওলানা উমর ফারুক",
      status: "ACTIVE",
      category: "USER",
      metadata: {},
    },
    create: {
      mobile: TEST_MOBILE_A,
      name: "মাওলানা উমর ফারুক",
      status: "ACTIVE",
      category: "USER",
      metadata: {},
    },
  });

  profileB = await prisma.profile.upsert({
    where: { mobile: TEST_MOBILE_B },
    update: {
      name: "মুফতি তালহা জুবায়ের",
      status: "ACTIVE",
      category: "USER",
      metadata: {},
    },
    create: {
      mobile: TEST_MOBILE_B,
      name: "মুফতি তালহা জুবায়ের",
      status: "ACTIVE",
      category: "USER",
      metadata: {},
    },
  });

  profileNonParticipant = await prisma.profile.upsert({
    where: { mobile: TEST_MOBILE_NON_PARTICIPANT },
    update: {
      name: "মুহাম্মদ আব্দুল আলীম (অননুমোদিত)",
      status: "ACTIVE",
      category: "USER",
      is_verified_imam: true,
      portal_enabled: true,
      metadata: { isTrainee: true },
    },
    create: {
      mobile: TEST_MOBILE_NON_PARTICIPANT,
      name: "মুহাম্মদ আব্দুল আলীম (অননুমোদিত)",
      status: "ACTIVE",
      category: "USER",
      is_verified_imam: true,
      portal_enabled: true,
      metadata: { isTrainee: true },
    },
  });

  // 3. Register CheckIns for the event
  await prisma.checkIn.upsert({
    where: {
      profileId_eventId: { profileId: profileA.id, eventId: TEST_EVENT_ID },
    },
    update: { status: "CHECKED_IN" },
    create: {
      profileId: profileA.id,
      eventId: TEST_EVENT_ID,
      gateId: "Gate-01",
      status: "CHECKED_IN",
    },
  });

  await prisma.checkIn.upsert({
    where: {
      profileId_eventId: { profileId: profileB.id, eventId: TEST_EVENT_ID },
    },
    update: { status: "CHECKED_IN" },
    create: {
      profileId: profileB.id,
      eventId: TEST_EVENT_ID,
      gateId: "Gate-01",
      status: "CHECKED_IN",
    },
  });

  // Profile A is ALSO checked in to Second Event (multi-event attendee!)
  await prisma.checkIn.upsert({
    where: {
      profileId_eventId: { profileId: profileA.id, eventId: SECOND_EVENT_ID },
    },
    update: { status: "CHECKED_IN" },
    create: {
      profileId: profileA.id,
      eventId: SECOND_EVENT_ID,
      gateId: "Gate-Main",
      status: "CHECKED_IN",
    },
  });

  // 4. Create Cohort-Restricted Resource (restricted to TEST_EVENT_ID)
  await prisma.resource.upsert({
    where: { id: RESTRICTED_RESOURCE_ID },
    update: {
      isPublished: true,
      audienceCriteria: { eventIds: [TEST_EVENT_ID] },
    },
    create: {
      id: RESTRICTED_RESOURCE_ID,
      title: "জাতীয় খতিব সম্মেলন ২০২৬ বিশেষ সিলেবাস ও খুতবা গাইড",
      type: "BOOK_PDF",
      topic: "খুতবা ও দাওয়াহ",
      publishDate: new Date(),
      fileUrl: "/uploads/resources/khatib_syllabus_2026.pdf",
      isPublished: true,
      audienceCriteria: { eventIds: [TEST_EVENT_ID] },
    },
  });

  // 5. Clean prior notification logs & magic links for clean idempotent test assertions
  const testProfileIds = [profileA.id, profileB.id, profileNonParticipant.id];
  await prisma.notificationLog.deleteMany({
    where: {
      OR: [
        { receiverId: { in: [TEST_MOBILE_A, TEST_MOBILE_B, BACKFILL_MOBILE] } },
        { idempotencyKey: { startsWith: "onboarding-" } },
      ],
    },
  });

  await prisma.magicLink.deleteMany({
    where: {
      OR: [
        { profileId: { in: testProfileIds } },
        { mobile: { in: [TEST_MOBILE_A, TEST_MOBILE_B, BACKFILL_MOBILE] } },
      ],
    },
  });

  await prisma.certificate.deleteMany({
    where: {
      profileId: { in: testProfileIds },
      eventId: TEST_EVENT_ID,
    },
  });

  // Clean backfill test profile so test starts with clean state
  const backfillP = await prisma.profile.findUnique({
    where: { mobile: BACKFILL_MOBILE },
  });
  if (backfillP) {
    await prisma.checkIn.deleteMany({ where: { profileId: backfillP.id } });
    await prisma.certificate.deleteMany({ where: { profileId: backfillP.id } });
    await prisma.deviceSession.deleteMany({
      where: { profileId: backfillP.id },
    });
    await prisma.notificationLog.deleteMany({
      where: { receiverId: BACKFILL_MOBILE },
    });
    await prisma.magicLink.deleteMany({ where: { profileId: backfillP.id } });
    await prisma.profile.delete({ where: { id: backfillP.id } });
  }
});

test.describe("Training Completion to Trainee Portal Access & Multi-Event Scoping", () => {
  test("1. Event Completion Trigger & Strict Idempotent Onboarding (Exactly ONE message per person)", async ({
    request,
  }) => {
    const { getAdminSession } = await import("../../../tests/test-env");
    const adminSession = await getAdminSession();

    // 1. Invoke Event Completion API (Admin authenticated)
    const completeRes = await request.post(
      `${API_URL}/check-in/${TEST_EVENT_ID}/complete`,
      {
        headers: adminSession.authHeaders,
        data: { reportText: "খতিব সম্মেলন সফলভাবে সম্পন্ন হয়েছে।" },
      },
    );
    expect(completeRes.ok()).toBeTruthy();

    const eventData = await completeRes.json();
    expect(eventData.state).toBe("COMPLETED");

    // 2. Verify profiles updated to active trainees
    const dbProfileA = await prisma.profile.findUnique({
      where: { id: profileA.id },
    });
    const metaA = (dbProfileA?.metadata as Record<string, unknown>) || {};
    expect(metaA.isTrainee).toBe(true);
    expect(metaA.onboardedAt).toBeDefined();
    expect(metaA.completedEventIds as string[]).toContain(TEST_EVENT_ID);

    const dbProfileB = await prisma.profile.findUnique({
      where: { id: profileB.id },
    });
    const metaB = (dbProfileB?.metadata as Record<string, unknown>) || {};
    expect(metaB.isTrainee).toBe(true);

    // 3. Verify digital certificates auto-generated
    const certA = await prisma.certificate.findUnique({
      where: {
        profileId_eventId: { profileId: profileA.id, eventId: TEST_EVENT_ID },
      },
    });
    expect(certA).toBeDefined();
    expect(certA?.status).toBe("VALID");

    // 4. Verify NotificationLog has exactly one onboarding entry per person
    const logsA1 = await prisma.notificationLog.findMany({
      where: { idempotencyKey: `onboarding-${profileA.id}-${TEST_EVENT_ID}` },
    });
    expect(logsA1.length).toBe(1);

    const logsB1 = await prisma.notificationLog.findMany({
      where: { idempotencyKey: `onboarding-${profileB.id}-${TEST_EVENT_ID}` },
    });
    expect(logsB1.length).toBe(1);

    // 5. CRITICAL ACCEPTANCE GATE: Re-invoke Event Completion (Second Time)
    const secondCompleteRes = await request.post(
      `${API_URL}/check-in/${TEST_EVENT_ID}/complete`,
      {
        headers: adminSession.authHeaders,
        data: { reportText: "দ্বিতীয়বার সমাপন চেক।" },
      },
    );
    expect(secondCompleteRes.ok()).toBeTruthy();

    // 6. Verify STILL EXACTLY ONE onboarding message sent per person (ZERO DUPLICATES!)
    const logsA2 = await prisma.notificationLog.findMany({
      where: { idempotencyKey: `onboarding-${profileA.id}-${TEST_EVENT_ID}` },
    });
    expect(logsA2.length).toBe(1); // EXACTLY ONE MESSAGE!

    const logsB2 = await prisma.notificationLog.findMany({
      where: { idempotencyKey: `onboarding-${profileB.id}-${TEST_EVENT_ID}` },
    });
    expect(logsB2.length).toBe(1); // EXACTLY ONE MESSAGE!
  });

  test("2. 1-Click Smart Magic Link Session Login into Trainee Portal", async ({
    page,
  }) => {
    // 1. Fetch generated MagicLink from database
    const magicLink = await prisma.magicLink.findFirst({
      where: {
        profileId: profileA.id,
        scope: "PORTAL_LOGIN",
        used: false,
      },
      orderBy: { createdAt: "desc" },
    });
    expect(magicLink).toBeDefined();
    expect(magicLink?.tokenHash).toBeDefined();

    // 2. Security Gate: Submitting stored database hash directly MUST be rejected with 400
    const hashRejectRes = await fetch(`${API_URL}/magic-link/consume`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: magicLink?.tokenHash,
        expectedScope: "PORTAL_LOGIN",
        deviceId: "playwright-test-browser",
      }),
    });
    expect(hashRejectRes.status).toBe(400);

    // 3. Generate a valid magic link with raw token for profileA session login
    const { getAdminSession } = await import("../../../tests/test-env");
    const adminSession = await getAdminSession();
    const genRes = await fetch(`${API_URL}/magic-link/generate`, {
      method: "POST",
      headers: adminSession.authHeaders,
      body: JSON.stringify({
        profileId: profileA.id,
        mobile: profileA.mobile,
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        isSingleUse: true,
      }),
    });
    expect(genRes.ok).toBeTruthy();
    const { rawToken } = await genRes.json();

    // 4. Consume valid raw token via API to obtain session token
    const consumeRes = await fetch(`${API_URL}/magic-link/consume`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: rawToken,
        expectedScope: "PORTAL_LOGIN",
        deviceId: "playwright-test-browser",
      }),
    });
    expect(consumeRes.ok).toBeTruthy();
    const setCookieHeader = consumeRes.headers.get("set-cookie") || "";
    const match = setCookieHeader.match(/trainee_session=([^;]+)/);
    const sessionToken = match ? match[1] : "";
    expect(sessionToken).toBeTruthy();

    // Set cookie and localStorage for authenticated trainee session
    await page.context().addCookies([
      {
        name: "trainee_session",
        value: sessionToken,
        domain: new URL(WEB_URL).hostname,
        path: "/",
      },
    ]);

    await page.goto("/bn/trainee/dashboard");
    await page.evaluate((tok) => {
      localStorage.setItem("trainee_session_token", tok);
    }, sessionToken);

    // Refresh to ensure session header active
    await page.goto("/bn/trainee/dashboard");

    // 3. Verify Bangla greeting displays trainee name
    await expect(page.getByText("মাওলানা উমর ফারুক")).toBeVisible({
      timeout: 10000,
    });

    // 4. Verify completed training appears on dashboard
    await expect(
      page.getByText("জাতীয় খতিব সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬").first(),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "01-trainee-dashboard-onboarded.png"),
    });
  });

  test("3. Multi-Event Scoping: Unified Profile & Cohort-Gated Resource Access", async ({
    page,
    request,
  }) => {
    // 1. Log in as Profile A (enrolled in Event 1 AND Event 2)
    const sessionResA = await fetch(`${API_URL}/otp/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile: TEST_MOBILE_A, purpose: "AUTH" }),
    });
    const { debugCode } = await sessionResA.json();

    const verifyResA = await fetch(`${API_URL}/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mobile: TEST_MOBILE_A,
        code: debugCode || "123456",
        purpose: "AUTH",
      }),
    });
    const setCookieA = verifyResA.headers.get("set-cookie") || "";
    const matchA = setCookieA.match(/trainee_session=([^;]+)/);
    const tokenA = matchA ? matchA[1] : "";
    expect(tokenA).toBeTruthy();

    await page.context().addCookies([
      {
        name: "trainee_session",
        value: tokenA,
        domain: new URL(WEB_URL).hostname,
        path: "/",
      },
    ]);

    // 2. Profile page should show BOTH enrolled trainings
    await page.goto("/bn/trainee/profile");
    await page.evaluate((tok) => {
      localStorage.setItem("trainee_session_token", tok);
    }, tokenA);
    await page.goto("/bn/trainee/profile");

    await expect(
      page.getByText("জাতীয় খতিব সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬"),
    ).toBeVisible();
    await expect(
      page.getByText("ইসলামি ক্যালিগ্রাফি ও পাণ্ডুলিপি কর্মশালা ২০২৬"),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "02-multi-event-profile.png"),
    });

    // 3. Cohort-Gated Resource Access:
    // Profile A CAN view/download restricted resource
    const authHeadersA = { Authorization: `Bearer ${tokenA}` };
    const traineeResListA = await request.get(`${API_URL}/trainee/resources`, {
      headers: authHeadersA,
    });
    expect(traineeResListA.ok()).toBeTruthy();
    const listDataA = await traineeResListA.json();
    const hasRestrictedResA = (listDataA.items as IResource[]).some(
      (i: IResource) => i.id === RESTRICTED_RESOURCE_ID,
    );
    expect(hasRestrictedResA).toBe(true);

    // Profile Non-Participant CANNOT see restricted resource
    const sessionResNon = await fetch(`${API_URL}/otp/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mobile: TEST_MOBILE_NON_PARTICIPANT,
        purpose: "AUTH",
      }),
    });
    const { debugCode: debugNon } = await sessionResNon.json();
    const verifyResNon = await fetch(`${API_URL}/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mobile: TEST_MOBILE_NON_PARTICIPANT,
        code: debugNon || "123456",
        purpose: "AUTH",
      }),
    });
    const setCookieNon = verifyResNon.headers.get("set-cookie") || "";
    const matchNon = setCookieNon.match(/trainee_session=([^;]+)/);
    const tokenNon = matchNon ? matchNon[1] : "";
    expect(tokenNon).toBeTruthy();

    const traineeResListNon = await request.get(
      `${API_URL}/trainee/resources`,
      {
        headers: { Authorization: `Bearer ${tokenNon}` },
      },
    );
    const listDataNon = await traineeResListNon.json();
    const hasRestrictedResNon = (listDataNon.items as IResource[]).some(
      (i: IResource) => i.id === RESTRICTED_RESOURCE_ID,
    );
    expect(hasRestrictedResNon).toBe(false); // Strictly hidden!

    // Direct access by non-participant throws 403 Forbidden
    const directAccessRes = await request.get(
      `${API_URL}/resources/${RESTRICTED_RESOURCE_ID}/download`,
      {
        headers: { Authorization: `Bearer ${tokenNon}` },
      },
    );
    expect(directAccessRes.status()).toBe(403);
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

  test("4. Admin Backfill Tool UI Execution & Strict Deduplication", async ({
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

    // 1. Visit Admin Backfill page
    await page.goto("/admin/backfill");
    await expect(
      page.getByText("প্রশিক্ষণার্থী ব্যাকফিল ও অনবোর্ডিং টুল"),
    ).toBeVisible();

    // 2. Paste CSV input for new legacy trainee
    const csvContent = `mobile,name,eventId,email,grade\n${BACKFILL_MOBILE},মাওলানা আবু বকর সিদ্দিক,${TEST_EVENT_ID},bakar@example.com,উত্তীর্ণ (A+)`;

    const textarea = page.locator("textarea");
    await textarea.fill(csvContent);

    // 3. Verify preview shows 1 valid trainee
    await expect(page.getByText("সনাক্তকৃত ট্রেইনি: 1 জন (1 বৈধ)")).toBeVisible();

    // 4. Click Start Import & Onboarding button
    const submitBtn = page.getByRole("button", {
      name: /আমদানি ও অনবোর্ডিং শুরু করুন/,
    });
    await submitBtn.click();

    // 5. Verify results banner appears with 1 imported and 1 dispatched
    await expect(page.getByText("ব্যাকফিল ও অনবোর্ডিং ফলাফল সম্পন্ন")).toBeVisible({
      timeout: 15000,
    });
    await expect(
      page.getByText("সফল অন্তর্ভুক্তি").locator("..").getByText("1"),
    ).toBeVisible();
    await expect(
      page.getByText("অনবোর্ডিং লিংক প্রেরিত").locator("..").getByText("1"),
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "03-admin-backfill-success.png"),
    });

    // 6. Re-submit the exact same CSV to verify STRICT DEDUPLICATION in UI
    await submitBtn.click();

    // Verify skipped duplicates increments and 0 new dispatches
    await expect(
      page.getByText("ডুপ্লিকেট স্কিপ (আইডেমপোটেন্ট)").locator("..").getByText("1"),
    ).toBeVisible({
      timeout: 10000,
    });
    await expect(
      page.getByText("অনবোর্ডিং লিংক প্রেরিত").locator("..").getByText("0"),
    ).toBeVisible();

    // 7. Verify in database: exactly ONE notification log exists for this backfilled trainee
    const backfilledProfile = await prisma.profile.findUnique({
      where: { mobile: BACKFILL_MOBILE },
    });
    expect(backfilledProfile).toBeDefined();

    const backfillLogs = await prisma.notificationLog.findMany({
      where: {
        idempotencyKey: `onboarding-${backfilledProfile?.id}-${TEST_EVENT_ID}`,
      },
    });
    expect(backfillLogs.length).toBe(1); // EXACTLY ONE! ZERO DUPLICATES!
  });
});
