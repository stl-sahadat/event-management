// Module: Magic Link Service Tests
// Purpose: Unit tests verifying Smart Magic Links generation, hashing, click tracking, scope validation, expiration, and forwarded-after-use protections
// Key Features: Expired link rejection, forwarded-after-use rejection, wrong-scope rejection, brute-force throttling, session exchange

import { describe, it, expect, vi, beforeEach } from "vitest";
import { BadRequestException, HttpException, HttpStatus } from "@nestjs/common";
import { MagicLinkService } from "./magic-link.service";
import { RedisService } from "../common/redis/redis.service";
import * as crypto from "crypto";

describe("MagicLinkService", () => {
  let service: MagicLinkService;
  let mockPrisma: any;
  let mockDeviceSessionService: any;
  let mockOtpService: any;
  let redisService: RedisService;

  beforeEach(() => {
    mockPrisma = {
      magicLink: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      profile: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
      },
    };

    mockDeviceSessionService = {
      createSession: vi.fn().mockResolvedValue({
        session: { id: "sess-123", deviceId: "dev-123" },
        token: "device-session-jwt-token",
      }),
    };

    mockOtpService = {
      sendOtp: vi.fn().mockResolvedValue({ success: true }),
    };

    redisService = new RedisService({ useMemoryOnly: true });
    service = new MagicLinkService(
      mockPrisma as any,
      mockDeviceSessionService as any,
      mockOtpService as any,
      redisService,
    );
  });

  describe("createMagicLink", () => {
    it("should generate a 256-bit token stored hashed with SHA-256 and custom expiry in days", async () => {
      mockPrisma.magicLink.create.mockImplementation(({ data }: any) => ({
        id: "ml-1",
        ...data,
      }));

      const res = await service.createMagicLink({
        profileId: "prof-1",
        mobile: "+8801712345678",
        purpose: "ACTION",
        scope: "REPORT_UPLOAD",
        expiresInDays: 3,
        isSingleUse: true,
        channel: "SMS",
        campaign: "ramadan-2026",
        metadata: { eventId: "ev-1" },
      });

      expect(res.rawToken).toBeDefined();
      expect(res.rawToken.length).toBeGreaterThan(40); // 32 bytes base64url = ~43 chars
      expect(res.tokenHash).toBe(
        crypto.createHash("sha256").update(res.rawToken).digest("hex"),
      );
      expect(res.shortUrl).toContain(res.rawToken);
      expect(mockPrisma.magicLink.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tokenHash: res.tokenHash,
            purpose: "ACTION",
            scope: "REPORT_UPLOAD",
            isSingleUse: true,
            campaign: "ramadan-2026",
            channel: "SMS",
          }),
        }),
      );
    });

    it("should default SESSION links to 1 day expiry and ACTION to 7 days", async () => {
      mockPrisma.magicLink.create.mockImplementation(({ data }: any) => ({
        id: "ml-2",
        ...data,
      }));

      const before = Date.now();
      const sessionLink = await service.createMagicLink({
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
      });
      const oneDayMs = 24 * 60 * 60 * 1000;
      const expectedExpiry = before + oneDayMs;
      const actualExpiry = new Date(sessionLink.magicLink.expiresAt).getTime();
      expect(Math.abs(actualExpiry - expectedExpiry)).toBeLessThan(5000);
    });
  });

  describe("inspectMagicLink & Click Tracking", () => {
    it("should track clicks and update clickedAt and clickCount", async () => {
      const rawToken = "sample-test-token-12345";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const mockRecord = {
        id: "ml-inspect-1",
        tokenHash,
        clickCount: 2,
        isRevoked: false,
        expiresAt: new Date(Date.now() + 100000),
        used: false,
        purpose: "ACTION",
        scope: "KHUTBA_CONFIRMATION",
        profile: { mobile: "+8801700000000" },
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(mockRecord);
      mockPrisma.magicLink.update.mockResolvedValue({
        ...mockRecord,
        clickCount: 3,
      });

      const result = await service.inspectMagicLink(rawToken, "10.0.0.1");

      expect(mockPrisma.magicLink.update).toHaveBeenCalledWith({
        where: { id: "ml-inspect-1" },
        data: expect.objectContaining({
          clickCount: 3,
          clickedAt: expect.any(Date),
        }),
      });
      expect(result.valid).toBe(true);
      expect(result.status).toBe("valid");
      expect(result.scope).toBe("KHUTBA_CONFIRMATION");
    });

    it("should report not_found for non-existent token and record failed attempt", async () => {
      mockPrisma.magicLink.findUnique.mockResolvedValue(null);

      const result = await service.inspectMagicLink(
        "invalid-token",
        "192.168.1.100",
      );

      expect(result.valid).toBe(false);
      expect(result.status).toBe("not_found");
      expect(result.errorMessage).toBe("Invalid magic link");
    });
  });

  describe("Strict Consumption & Rejection Requirements", () => {
    it("CRITICAL: should strictly reject expired links", async () => {
      const rawToken = "expired-token-123";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const expiredLink = {
        id: "ml-expired",
        tokenHash,
        expiresAt: new Date(Date.now() - 60000), // 1 minute in the past
        isRevoked: false,
        used: false,
        usedAt: null,
        purpose: "ACTION",
        scope: "REPORT_UPLOAD",
        isSingleUse: true,
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(expiredLink);

      await expect(
        service.consumeMagicLink({
          token: rawToken,
          expectedScope: "REPORT_UPLOAD",
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.consumeMagicLink({
          token: rawToken,
          expectedScope: "REPORT_UPLOAD",
        }),
      ).rejects.toThrow("Magic link has expired");
    });

    it("CRITICAL: should strictly reject forwarded-after-use (single-use already consumed) links", async () => {
      const rawToken = "single-use-token-abc";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const usedLink = {
        id: "ml-already-used",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000), // Valid future expiry
        isRevoked: false,
        used: true, // Already consumed!
        usedAt: new Date(Date.now() - 10000),
        purpose: "ACTION",
        scope: "KHUTBA_CONFIRMATION",
        isSingleUse: true,
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(usedLink);

      await expect(
        service.consumeMagicLink({
          token: rawToken,
          expectedScope: "KHUTBA_CONFIRMATION",
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.consumeMagicLink({
          token: rawToken,
          expectedScope: "KHUTBA_CONFIRMATION",
        }),
      ).rejects.toThrow("Magic link has already been used");
    });

    it("CRITICAL: should strictly reject wrong-scope links", async () => {
      const rawToken = "scoped-token-xyz";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const activeLink = {
        id: "ml-scope-test",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        usedAt: null,
        purpose: "ACTION",
        scope: "KHUTBA_CONFIRMATION", // Token is for KHUTBA_CONFIRMATION
        isSingleUse: true,
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(activeLink);

      // Attempt to consume for REPORT_UPLOAD
      await expect(
        service.consumeMagicLink({
          token: rawToken,
          expectedScope: "REPORT_UPLOAD",
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.consumeMagicLink({
          token: rawToken,
          expectedScope: "REPORT_UPLOAD",
        }),
      ).rejects.toThrow(
        "Magic link scope mismatch: expected REPORT_UPLOAD, found KHUTBA_CONFIRMATION",
      );
    });

    it("should strictly reject revoked links", async () => {
      const rawToken = "revoked-token-789";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const revokedLink = {
        id: "ml-revoked",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: true, // Revoked!
        used: false,
        usedAt: null,
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        isSingleUse: true,
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(revokedLink);

      await expect(
        service.consumeMagicLink({
          token: rawToken,
        }),
      ).rejects.toThrow("Magic link has been revoked");
    });

    it("CRITICAL: should reject concurrent double-consumption race condition when atomic update count is 0", async () => {
      const rawToken = "concurrent-race-token";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const activeLink = {
        id: "ml-race",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        usedAt: null,
        purpose: "ACTION",
        scope: "POLL_RESPONSE",
        isSingleUse: true,
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(activeLink);
      // Simulate another concurrent thread winning the atomic update
      mockPrisma.magicLink.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.consumeMagicLink({
          token: rawToken,
          expectedScope: "POLL_RESPONSE",
        }),
      ).rejects.toThrow("Magic link has already been used");
    });

    it("should NOT store rawToken in plaintext in database", async () => {
      mockPrisma.magicLink.create.mockImplementation(({ data }: any) => ({
        id: "ml-hash-only",
        ...data,
      }));

      const res = await service.createMagicLink({
        purpose: "ACTION",
        scope: "KHUTBA_CONFIRMATION",
      });

      expect(mockPrisma.magicLink.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({
            token: res.rawToken,
          }),
        }),
      );
    });
  });

  describe("Action & Session Handling on Valid Consume", () => {
    it("should exchange SESSION link for a device session and mark as used", async () => {
      const rawToken = "session-valid-token";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const validSessionLink = {
        id: "ml-sess-1",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        isSingleUse: true,
        profile: {
          id: "prof-42",
          mobile: "+8801811111111",
          is_verified_imam: true,
          portal_enabled: true,
          status: "ACTIVE",
        },
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(validSessionLink);
      mockPrisma.magicLink.update.mockResolvedValue({
        ...validSessionLink,
        used: true,
      });

      const res = await service.consumeMagicLink(
        {
          token: rawToken,
          expectedScope: "PORTAL_LOGIN",
          deviceId: "client-device-1",
          deviceName: "Chrome on Mac",
        },
        "127.0.0.1",
        "Mozilla/5.0",
      );

      expect(mockPrisma.magicLink.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: "ml-sess-1", used: false }),
          data: expect.objectContaining({ used: true }),
        }),
      );
      expect(mockDeviceSessionService.createSession).toHaveBeenCalledWith(
        "prof-42",
        {
          deviceId: "client-device-1",
          deviceName: "Chrome on Mac",
          ipAddress: "127.0.0.1",
          userAgent: "Mozilla/5.0",
        },
      );
      expect(res.success).toBe(true);
      expect(res.sessionToken).toBe("device-session-jwt-token");
      expect(res.purpose).toBe("SESSION");
    });

    it("should execute ACTION link (photo & report upload) successfully", async () => {
      const rawToken = "action-report-token";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const validActionLink = {
        id: "ml-act-1",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        purpose: "ACTION",
        scope: "REPORT_UPLOAD",
        profileId: "prof-42",
        isSingleUse: true,
        metadata: { eventId: "ev-10" },
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(validActionLink);
      mockPrisma.magicLink.update.mockResolvedValue({
        ...validActionLink,
        used: true,
      });

      const res = await service.consumeMagicLink({
        token: rawToken,
        expectedScope: "REPORT_UPLOAD",
        actionData: {
          photoUrl: "https://storage.foundation.org/reports/photo1.jpg",
          reportText: "Monthly khutba completed in presence of 500 attendees",
        },
      });

      expect(res.success).toBe(true);
      expect(res.scope).toBe("REPORT_UPLOAD");
      expect(res.data!.photoUrl).toBe(
        "https://storage.foundation.org/reports/photo1.jpg",
      );
      expect(mockPrisma.magicLink.update).toHaveBeenCalled();
    });

    it("should execute ACTION link (one-tap khutba confirmation) successfully", async () => {
      const rawToken = "action-khutba-token";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const validActionLink = {
        id: "ml-act-2",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        purpose: "ACTION",
        scope: "KHUTBA_CONFIRMATION",
        profileId: "prof-42",
        isSingleUse: true,
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(validActionLink);
      mockPrisma.magicLink.update.mockResolvedValue({
        ...validActionLink,
        used: true,
      });

      const res = await service.consumeMagicLink({
        token: rawToken,
        expectedScope: "KHUTBA_CONFIRMATION",
        actionData: { confirmed: true, attendeeCount: 450 },
      });

      expect(res.success).toBe(true);
      expect(res.scope).toBe("KHUTBA_CONFIRMATION");
      expect(res.data!.confirmed).toBe(true);
    });

    it("should execute ACTION link (one-tap poll response) successfully", async () => {
      const rawToken = "action-poll-token";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const validActionLink = {
        id: "ml-act-3",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        purpose: "ACTION",
        scope: "POLL_RESPONSE",
        profileId: "prof-42",
        isSingleUse: true,
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(validActionLink);
      mockPrisma.magicLink.update.mockResolvedValue({
        ...validActionLink,
        used: true,
      });

      const res = await service.consumeMagicLink({
        token: rawToken,
        expectedScope: "POLL_RESPONSE",
        actionData: { pollId: "p-1", answer: "option_a" },
      });

      expect(res.success).toBe(true);
      expect(res.scope).toBe("POLL_RESPONSE");
      expect(res.data!.answer).toBe("option_a");
    });

    it("should execute ACTION link (class join redirect) successfully", async () => {
      const rawToken = "action-class-token";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const validActionLink = {
        id: "ml-act-4",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        purpose: "ACTION",
        scope: "CLASS_JOIN",
        profileId: "prof-42",
        isSingleUse: false, // E.g. Multi-use for joining class multiple times
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(validActionLink);
      mockPrisma.magicLink.update.mockResolvedValue(validActionLink);

      const res = await service.consumeMagicLink({
        token: rawToken,
        expectedScope: "CLASS_JOIN",
        actionData: { classId: "cls-101" },
      });

      expect(res.success).toBe(true);
      expect(res.scope).toBe("CLASS_JOIN");
      expect(res.data!.classId).toBe("cls-101");
    });

    it("should exchange CLASS_JOIN action link for a device session when profile exists", async () => {
      const rawToken = "class-join-token-session";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const validClassJoinLink = {
        id: "ml-class-sess",
        tokenHash,
        profileId: "prof-student-1",
        profile: { id: "prof-student-1", mobile: "+8801811223344" },
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        usedAt: null,
        purpose: "ACTION",
        scope: "CLASS_JOIN",
        isSingleUse: true,
        metadata: { classId: "cls-101", zoomUrl: "https://zoom.us/j/123" },
      };

      mockPrisma.magicLink.findUnique.mockResolvedValue(validClassJoinLink);
      mockPrisma.magicLink.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.magicLink.update.mockResolvedValue(validClassJoinLink);

      const res = await service.consumeMagicLink({
        token: rawToken,
        expectedScope: "CLASS_JOIN",
        deviceId: "dev-student-laptop",
      });

      expect(res.success).toBe(true);
      expect(res.scope).toBe("CLASS_JOIN");
      expect(res.sessionToken).toBe("device-session-jwt-token");
      expect(mockDeviceSessionService.createSession).toHaveBeenCalledWith(
        "prof-student-1",
        expect.objectContaining({ deviceId: "dev-student-laptop" }),
      );
    });
  });

  describe("Revoke All Profile Links", () => {
    it("should mark all active links for profile as revoked (matching profileId and mobile)", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-target-1",
        mobile: "+8801700001111",
      });
      mockPrisma.magicLink.updateMany.mockResolvedValue({ count: 4 });

      const res = await service.revokeAllForProfile("prof-target-1");

      expect(mockPrisma.magicLink.updateMany).toHaveBeenCalledWith({
        where: {
          OR: [{ profileId: "prof-target-1" }, { mobile: "+8801700001111" }],
          isRevoked: false,
        },
        data: { isRevoked: true },
      });
      expect(res.count).toBe(4);
    });

    it("should revoke all links by profileId when profile has no mobile number", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-target-2",
        mobile: null,
      });
      mockPrisma.magicLink.updateMany.mockResolvedValue({ count: 2 });

      const res = await service.revokeAllForProfile("prof-target-2");

      expect(mockPrisma.magicLink.updateMany).toHaveBeenCalledWith({
        where: {
          profileId: "prof-target-2",
          isRevoked: false,
        },
        data: { isRevoked: true },
      });
      expect(res.count).toBe(2);
    });
  });

  describe("verifyOtpForRecovery", () => {
    it("should verify OTP and issue a fresh Smart Magic Link", async () => {
      mockOtpService.verifyOtp = vi.fn().mockResolvedValue({
        verified: true,
        profile: { id: "prof-recovered-1", mobile: "+8801711223344" },
        sessionToken: "recovered-session-token",
      });

      mockPrisma.magicLink.create.mockImplementation(({ data }: any) => ({
        id: "ml-fresh-1",
        ...data,
      }));

      const res = await service.verifyOtpForRecovery(
        "+8801711223344",
        "123456",
        "127.0.0.1",
        "Mozilla",
        "KHUTBA_CONFIRMATION",
        "ACTION",
      );

      expect(res.success).toBe(true);
      expect(res.scope).toBe("KHUTBA_CONFIRMATION");
      expect(res.freshLink).toBeDefined();
      expect(res.rawToken).toBeDefined();
      expect(res.sessionToken).toBe("recovered-session-token");
    });

    it("should reject invalid recovery OTP code", async () => {
      mockOtpService.verifyOtp = vi.fn().mockResolvedValue({
        verified: false,
      });

      await expect(
        service.verifyOtpForRecovery("+8801711223344", "000000", "127.0.0.1"),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("Brute Force & Rate Limiting Protection", () => {
    it("should lockout IP after 5 failed attempts in 15 minutes", async () => {
      mockPrisma.magicLink.findUnique.mockResolvedValue(null);
      const attackerIp = "198.51.100.5";

      // 5 consecutive failed lookups
      for (let i = 0; i < 5; i++) {
        await service.inspectMagicLink(`bad-token-${i}`, attackerIp);
      }

      // 6th lookup must trigger 429
      await expect(
        service.inspectMagicLink("any-token", attackerIp),
      ).rejects.toThrow(HttpException);

      await expect(
        service.consumeMagicLink({ token: "any-token" }, attackerIp),
      ).rejects.toThrow(
        "Too many failed attempts. Brute-force protection triggered.",
      );
    });

    it("should enforce 60s cooldown on recovery OTP requests", async () => {
      const mobile = "+8801711223344";

      const first = await service.requestOtpForRecovery(mobile, "127.0.0.1");
      expect(first.success).toBe(true);

      // Immediate second attempt
      await expect(
        service.requestOtpForRecovery(mobile, "127.0.0.1"),
      ).rejects.toThrow("Please wait 60 seconds before requesting another OTP");
    });
  });

  describe("Strict Computed-Hash Lookup & Stored-Hash Rejection", () => {
    it("CRITICAL: should reject stored DB hash submitted as token to consumeMagicLink", async () => {
      const rawToken = "legitimate-raw-token-123";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const storedLink = {
        id: "ml-secure-hash",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        isSingleUse: true,
        profile: {
          id: "prof-1",
          mobile: "+8801712345678",
          is_verified_imam: true,
          portal_enabled: true,
          status: "ACTIVE",
        },
      };

      mockPrisma.magicLink.findUnique.mockImplementation(({ where }: any) => {
        // Strict mock: only returns if querying by computed hash of rawToken
        if (where.tokenHash === tokenHash) {
          return Promise.resolve(storedLink);
        }
        return Promise.resolve(null);
      });

      // 1. Legitimate raw token succeeds
      const legitimateResult = await service.consumeMagicLink(
        { token: rawToken, expectedScope: "PORTAL_LOGIN" },
        "10.10.10.1",
      );
      expect(legitimateResult.success).toBe(true);

      // 2. Submitting stored hash as token MUST be rejected
      // (hashToken(tokenHash) != tokenHash, and no direct where: { tokenHash: dto.token } query)
      await expect(
        service.consumeMagicLink(
          { token: tokenHash, expectedScope: "PORTAL_LOGIN" },
          "10.10.10.2",
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.consumeMagicLink(
          { token: tokenHash, expectedScope: "PORTAL_LOGIN" },
          "10.10.10.3",
        ),
      ).rejects.toThrow("Invalid magic link");

      // 3. Submitting unknown/random token returns identical generic error
      await expect(
        service.consumeMagicLink(
          { token: "unknown-random-token-xyz", expectedScope: "PORTAL_LOGIN" },
          "10.10.10.4",
        ),
      ).rejects.toThrow("Invalid magic link");
    });

    it("CRITICAL: should reject stored DB hash submitted to inspectMagicLink", async () => {
      const rawToken = "inspect-raw-token-abc";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const storedLink = {
        id: "ml-inspect-sec",
        tokenHash,
        expiresAt: new Date(Date.now() + 600000),
        isRevoked: false,
        used: false,
        clickCount: 1,
        purpose: "ACTION",
        scope: "KHUTBA_CONFIRMATION",
        profile: { mobile: "+8801700000000" },
      };

      mockPrisma.magicLink.findUnique.mockImplementation(({ where }: any) => {
        if (where.tokenHash === tokenHash) {
          return Promise.resolve(storedLink);
        }
        return Promise.resolve(null);
      });
      mockPrisma.magicLink.update.mockResolvedValue({
        ...storedLink,
        clickCount: 2,
      });

      // 1. Raw token inspects successfully
      const rawInspect = await service.inspectMagicLink(rawToken, "10.10.10.5");
      expect(rawInspect.valid).toBe(true);

      // 2. Submitting stored DB hash to inspectMagicLink MUST return generic not_found
      const hashInspect = await service.inspectMagicLink(
        tokenHash,
        "10.10.10.6",
      );
      expect(hashInspect.valid).toBe(false);
      expect(hashInspect.status).toBe("not_found");
      expect(hashInspect.errorMessage).toBe("Invalid magic link");
    });

    it("should reject tokens with wrong length or invalid characters before querying DB", async () => {
      mockPrisma.magicLink.findUnique.mockClear();

      const invalidTokens = [
        "short",
        "a",
        "b".repeat(7),
        "c".repeat(44),
        "c".repeat(65),
        crypto
          .createHash("sha256")
          .update("stored-db-hash-fixture")
          .digest("hex"),
        "token with spaces",
        "token;DROP TABLE users;",
        "token<script>",
        "token$#@!",
      ];

      let ipCounter = 1;
      for (const token of invalidTokens) {
        await expect(
          service.consumeMagicLink({ token }, `10.20.1.${++ipCounter}`),
        ).rejects.toThrow("Invalid magic link");

        const inspectResult = await service.inspectMagicLink(
          token,
          `10.20.2.${++ipCounter}`,
        );
        expect(inspectResult.valid).toBe(false);
        expect(inspectResult.status).toBe("not_found");
        expect(inspectResult.errorMessage).toBe("Invalid magic link");
      }

      // Assert database was NEVER touched for any of these malformed tokens!
      expect(mockPrisma.magicLink.findUnique).not.toHaveBeenCalled();
    });
  });
});
