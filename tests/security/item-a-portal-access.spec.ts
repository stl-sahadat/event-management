import { test, expect, request as pwRequest } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as crypto from "node:crypto";
import { API_URL, TEST_DB_URL, getAdminSession } from "../test-env";

test.describe("ITEM A: Portal Access decoupled from is_verified_imam & Anti-Enumeration", () => {
  let prisma: PrismaClient;
  const ts = Date.now();
  const suffix = String(ts).slice(-7);
  const teacherMobile = `+88016${suffix}1`;
  const volunteerMobile = `+88016${suffix}2`;
  const neverCompletedMobile = `+88016${suffix}3`;
  const unregisteredMobile = `+88016${suffix}9`;
  const eventId = `item-a-evt-${ts}`;
  const teacherId = `item-a-teacher-${ts}`;
  const volunteerId = `item-a-volunteer-${ts}`;
  const neverId = `item-a-never-${ts}`;

  test.beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: TEST_DB_URL }),
    });

    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86400_000);
    await prisma.event.create({
      data: {
        id: eventId,
        title: `Item A Training ${ts}`,
        type: "TRAINING",
        objective: "Test onboarding portal access",
        scheduleStart: now,
        scheduleEnd: tomorrow,
        venue: "Dhaka",
        duration: "1 day",
        eligibility: "All",
        content: "Training content",
        seats: 50,
        applicationWindowStart: now,
        applicationWindowEnd: tomorrow,
        instructions: "Bring ID",
      },
    });

    await prisma.profile.createMany({
      data: [
        {
          id: teacherId,
          name: "Madrasa Teacher Participant",
          mobile: teacherMobile,
          category: "PARTNER",
          status: "ACTIVE",
          is_verified_imam: false,
          metadata: { designation: "মাদরাসা শিক্ষক" },
        },
        {
          id: volunteerId,
          name: "Volunteer Participant",
          mobile: volunteerMobile,
          category: "STAFF",
          status: "ACTIVE",
          is_verified_imam: false,
          metadata: { designation: "স্বেচ্ছাসেবক" },
        },
        {
          id: neverId,
          name: "Never Completed Applicant",
          mobile: neverCompletedMobile,
          category: "USER",
          status: "ACTIVE",
          is_verified_imam: false,
        },
      ],
    });

    await prisma.checkIn.createMany({
      data: [
        {
          profileId: teacherId,
          eventId,
          gateId: "gate-1",
          status: "CHECKED_IN",
          syncStatus: "SYNCED",
        },
        {
          profileId: volunteerId,
          eventId,
          gateId: "gate-1",
          status: "CHECKED_IN",
          syncStatus: "SYNCED",
        },
      ],
    });
  });

  test.afterAll(async () => {
    if (!prisma) return;
    await prisma.magicLink
      .deleteMany({
        where: {
          mobile: {
            in: [
              teacherMobile,
              volunteerMobile,
              neverCompletedMobile,
              unregisteredMobile,
            ],
          },
        },
      })
      .catch(() => {});
    await prisma.oTP
      .deleteMany({
        where: {
          mobile: {
            in: [
              teacherMobile,
              volunteerMobile,
              neverCompletedMobile,
              unregisteredMobile,
            ],
          },
        },
      })
      .catch(() => {});
    await prisma.checkIn.deleteMany({ where: { eventId } }).catch(() => {});
    await prisma.event.deleteMany({ where: { id: eventId } }).catch(() => {});
    await prisma.profile
      .deleteMany({ where: { id: { in: [teacherId, volunteerId, neverId] } } })
      .catch(() => {});
    await prisma.$disconnect();
  });

  test("madrasa teacher and volunteer gain portal login on event completion WITHOUT appearing in /admin/imams", async () => {
    const admin = await getAdminSession();
    const adminCtx = await pwRequest.newContext({
      baseURL: API_URL,
      extraHTTPHeaders: admin.authHeaders,
    });

    const beforeImamsRes = await adminCtx.get("/admin/imams?filter=verified");
    expect(beforeImamsRes.status()).toBe(200);
    const beforeImams = await beforeImamsRes.json();
    const beforeVerifiedCount: number = beforeImams.stats?.verified ?? 0;

    // Trigger event completion onboarding
    const completeRes = await adminCtx.post(`/check-in/${eventId}/complete`);
    expect([200, 201]).toContain(completeRes.status());

    // Verify neither teacher nor volunteer became is_verified_imam
    const afterImamsRes = await adminCtx.get("/admin/imams?filter=verified");
    expect(afterImamsRes.status()).toBe(200);
    const afterImams = await afterImamsRes.json();
    expect(afterImams.stats?.verified).toBe(beforeVerifiedCount);
    const imamIds = (afterImams.items || afterImams.data || []).map(
      (p: any) => p.id,
    );
    expect(imamIds).not.toContain(teacherId);
    expect(imamIds).not.toContain(volunteerId);

    // Both teacher and volunteer can log in via OTP and Magic Link
    const anonCtx = await pwRequest.newContext({ baseURL: API_URL });

    for (const mobile of [teacherMobile, volunteerMobile]) {
      const otpReq = await anonCtx.post("/otp/request", {
        data: { mobile, purpose: "AUTH" },
      });
      expect([200, 201]).toContain(otpReq.status());
      const otpJson = await otpReq.json();
      expect(otpJson.debugCode).toMatch(/^\d{6}$/);

      const otpVerify = await anonCtx.post("/otp/verify", {
        data: { mobile, code: otpJson.debugCode, purpose: "AUTH" },
      });
      expect([200, 201]).toContain(otpVerify.status());

      const mlReq = await anonCtx.post("/magic-link/send", {
        data: { mobile },
      });
      expect([200, 201]).toContain(mlReq.status());
      const mlJson = await mlReq.json();
      expect(mlJson.token).toBeTruthy();

      const mlConsume = await anonCtx.post("/magic-link/consume", {
        data: { token: mlJson.token, deviceId: `dev-${ts}` },
      });
      expect([200, 201]).toContain(mlConsume.status());
    }

    // Never-completed profile cannot log in (even with a manually seeded MagicLink)
    const rawToken = crypto.randomBytes(24).toString("base64url");
    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");
    await prisma.magicLink.create({
      data: {
        mobile: neverCompletedMobile,
        profileId: neverId,
        tokenHash,
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    const blockedConsume = await anonCtx.post("/magic-link/consume", {
      data: { token: rawToken, deviceId: `blocked-dev-${ts}` },
    });
    expect(blockedConsume.status()).toBe(403);

    // Admin can toggle portal access on/off via PATCH /profiles/:id/portal-access
    const enableRes = await adminCtx.patch(
      `/profiles/${neverId}/portal-access`,
      {
        data: { enabled: true, reason: "admin" },
      },
    );
    expect([200, 201]).toContain(enableRes.status());

    const disableRes = await adminCtx.patch(
      `/profiles/${neverId}/portal-access`,
      {
        data: { enabled: false, reason: "admin" },
      },
    );
    expect([200, 201]).toContain(disableRes.status());

    await anonCtx.dispose();
    await adminCtx.dispose();
  });

  test("OTP request and Magic Link request return identical shape, text and status for enabled, not-enabled, and unregistered numbers", async () => {
    const anonCtx = await pwRequest.newContext({ baseURL: API_URL });
    const enumEnabledId = `item-a-enum-enabled-${ts}`;
    const enumEnabledMobile = `+88016${suffix}4`;

    await prisma.profile.create({
      data: {
        id: enumEnabledId,
        name: "Enum Enabled Participant",
        mobile: enumEnabledMobile,
        category: "PARTNER",
        status: "ACTIVE",
        is_verified_imam: false,
        portal_enabled: true,
      },
    });

    try {
      const otpEnabled = await anonCtx.post("/otp/request", {
        data: { mobile: enumEnabledMobile, purpose: "AUTH" },
      });
      const otpDisabled = await anonCtx.post("/otp/request", {
        data: { mobile: neverCompletedMobile, purpose: "AUTH" },
      });
      const otpUnknown = await anonCtx.post("/otp/request", {
        data: { mobile: unregisteredMobile, purpose: "AUTH" },
      });

      expect([200, 201]).toContain(otpEnabled.status());
      expect(otpDisabled.status()).toBe(otpEnabled.status());
      expect(otpUnknown.status()).toBe(otpEnabled.status());

      const b1 = await otpEnabled.json();
      const b2 = await otpDisabled.json();
      const b3 = await otpUnknown.json();
      expect(b2.message).toBe(b1.message);
      expect(b3.message).toBe(b1.message);
      expect(b2.debugCode).toBeUndefined();
      expect(b3.debugCode).toBeUndefined();

      const mlEnabled = await anonCtx.post("/magic-link/send", {
        data: { mobile: enumEnabledMobile },
      });
      const mlDisabled = await anonCtx.post("/magic-link/send", {
        data: { mobile: neverCompletedMobile },
      });
      const mlUnknown = await anonCtx.post("/magic-link/send", {
        data: { mobile: unregisteredMobile },
      });

      expect([200, 201]).toContain(mlEnabled.status());
      expect(mlDisabled.status()).toBe(mlEnabled.status());
      expect(mlUnknown.status()).toBe(mlEnabled.status());

      const m1 = await mlEnabled.json();
      const m2 = await mlDisabled.json();
      const m3 = await mlUnknown.json();
      expect(m2.message).toBe(m1.message);
      expect(m3.message).toBe(m1.message);
      expect(m2.token).toBeUndefined();
      expect(m3.token).toBeUndefined();
    } finally {
      await prisma.magicLink
        .deleteMany({ where: { mobile: enumEnabledMobile } })
        .catch(() => {});
      await prisma.oTP
        .deleteMany({ where: { mobile: enumEnabledMobile } })
        .catch(() => {});
      await prisma.profile
        .deleteMany({ where: { id: enumEnabledId } })
        .catch(() => {});
      await anonCtx.dispose();
    }
  });
});
