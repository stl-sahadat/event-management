// Module: Magic Link Security Boundary Tests
// Purpose: Explicit automated integration & security boundary tests proving expired, forwarded-after-use, and wrong-scope links are strictly rejected
// Key Features: End-to-end module testing, stateful link consumption lifecycle, tamper resistance, brute-force mitigation

import { describe, it, expect, beforeEach, vi } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException, HttpException } from "@nestjs/common";
import { MagicLinkController } from "../magic-link.controller";
import { MagicLinkService } from "../magic-link.service";
import { PrismaService } from "../../prisma/prisma.service";
import { DeviceSessionService } from "../../trainee/device-session.service";
import { OtpService } from "../../otp/otp.service";
import { RedisService } from "../../common/redis/redis.service";
import { sanitizeUrl } from "../../app.module";
import * as crypto from "crypto";

describe("Security Boundary: Smart Magic Links Rejection Rules", () => {
  let controller: MagicLinkController;
  let service: MagicLinkService;
  let inMemoryDb: Map<string, any>;

  beforeEach(async () => {
    inMemoryDb = new Map();

    const mockPrisma = {
      magicLink: {
        create: vi.fn().mockImplementation(({ data }: any) => {
          const record = {
            id: "ml-" + Math.random().toString(36).substring(7),
            clickCount: 0,
            clickedAt: null,
            used: false,
            usedAt: null,
            isRevoked: false,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...data,
          };
          inMemoryDb.set(data.tokenHash, record);
          if (data.token) {
            inMemoryDb.set(data.token, record);
          }
          return record;
        }),
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          if (where.tokenHash) {
            return inMemoryDb.get(where.tokenHash) || null;
          }
          if (where.token) {
            return inMemoryDb.get(where.token) || null;
          }
          if (where.id) {
            for (const item of inMemoryDb.values()) {
              if (item.id === where.id) return item;
            }
          }
          return null;
        }),
        update: vi.fn().mockImplementation(({ where, data }: any) => {
          for (const [k, item] of inMemoryDb.entries()) {
            if (item.id === where.id) {
              const updated = { ...item, ...data, updatedAt: new Date() };
              inMemoryDb.set(k, updated);
              return updated;
            }
          }
          return null;
        }),
        updateMany: vi.fn().mockImplementation(({ where, data }: any) => {
          let count = 0;
          const processedIds = new Set<string>();
          for (const item of inMemoryDb.values()) {
            if (processedIds.has(item.id)) continue;

            let matches = false;
            if (where.id) {
              matches = item.id === where.id;
              if (where.used !== undefined) {
                matches = matches && item.used === where.used;
              }
              if (where.usedAt !== undefined) {
                matches =
                  matches &&
                  (item.usedAt === where.usedAt ||
                    (where.usedAt === null && !item.usedAt));
              }
            } else if (where.OR) {
              matches = where.OR.some((cond: any) => {
                if (cond.profileId && item.profileId === cond.profileId)
                  return true;
                if (cond.mobile && item.mobile === cond.mobile) return true;
                return false;
              });
              if (where.isRevoked !== undefined) {
                matches = matches && item.isRevoked === where.isRevoked;
              }
            } else if (where.profileId) {
              matches = item.profileId === where.profileId;
              if (where.isRevoked !== undefined) {
                matches = matches && item.isRevoked === where.isRevoked;
              }
            }

            if (matches) {
              processedIds.add(item.id);
              const updated = { ...item, ...data };
              for (const [key, val] of inMemoryDb.entries()) {
                if (val.id === item.id) {
                  inMemoryDb.set(key, updated);
                }
              }
              count++;
            }
          }
          return { count };
        }),
      },
      profile: {
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          if (where.id === "prof-1") {
            return {
              id: "prof-1",
              mobile: "+8801712345678",
              name: "Imam Mahmud",
              is_verified_imam: true,
              portal_enabled: true,
              status: "ACTIVE",
              deletedAt: null,
            };
          }
          return null;
        }),
        create: vi.fn().mockImplementation(({ data }: any) => ({
          id: "prof-new",
          ...data,
        })),
      },
    };

    const mockDeviceSessionService = {
      createSession: vi.fn().mockResolvedValue({
        session: { id: "sess-secure-1", deviceId: "dev-secure-1" },
        token: "signed-device-session-cookie-token",
      }),
    };

    const mockOtpService = {
      sendOtp: vi.fn().mockResolvedValue({ success: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MagicLinkController],
      providers: [
        MagicLinkService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: DeviceSessionService, useValue: mockDeviceSessionService },
        { provide: OtpService, useValue: mockOtpService },
        {
          provide: RedisService,
          useValue: new RedisService({ useMemoryOnly: true }),
        },
      ],
    }).compile();

    controller = module.get<MagicLinkController>(MagicLinkController);
    service = module.get<MagicLinkService>(MagicLinkService);
  });

  describe("1. Expired Link Rejection", () => {
    it("MUST strictly reject an expired action link with BadRequestException", async () => {
      // 1. Create a link that expired 1 hour ago
      const expiredAt = new Date(Date.now() - 3600000);
      const generated = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "ACTION",
        scope: "REPORT_UPLOAD",
        expiresAt: expiredAt,
      });

      // 2. Attempt to consume the expired link
      const req = { ip: "192.168.1.10", headers: {} } as any;
      const res = { cookie: vi.fn() } as any;

      await expect(
        controller.consumeLink(
          {
            token: generated.rawToken,
            expectedScope: "REPORT_UPLOAD",
            actionData: { reportSummary: "Test report attempt" },
          },
          req,
          res,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        controller.consumeLink(
          {
            token: generated.rawToken,
            expectedScope: "REPORT_UPLOAD",
          },
          req,
          res,
        ),
      ).rejects.toThrow("Magic link has expired");
    });

    it("MUST redirect expired link clicks on short domain to /bn/magic/status?status=expired", async () => {
      const generated = await service.createMagicLink({
        profileId: "prof-1",
        mobile: "+8801712345678",
        purpose: "ACTION",
        scope: "REPORT_UPLOAD",
        expiresAt: new Date(Date.now() - 60000),
      });

      const redirectMock = vi.fn();
      const res = { redirect: redirectMock } as any;
      const req = { ip: "192.168.1.10", headers: {} } as any;

      await controller.handleShortUrl(generated.rawToken, req, res);

      expect(redirectMock).toHaveBeenCalledWith(
        expect.stringContaining("/bn/magic/status?status=expired"),
      );
      expect(redirectMock).toHaveBeenCalledWith(
        expect.stringContaining("token=" + generated.rawToken),
      );
    });
  });

  describe("2. Forwarded-After-Use (Single-Use Already Consumed) Rejection", () => {
    it("MUST allow first consumption and strictly reject forwarded consumption of single-use link", async () => {
      // 1. Generate single-use khutba confirmation link
      const generated = await service.createMagicLink({
        profileId: "prof-1",
        mobile: "+8801712345678",
        purpose: "ACTION",
        scope: "KHUTBA_CONFIRMATION",
        isSingleUse: true,
        expiresInDays: 3,
      });

      const reqUser1 = { ip: "10.0.0.1", headers: {} } as any;
      const resUser1 = { cookie: vi.fn() } as any;

      // 2. Legitimate Imam consumes the link first
      const firstConsume = await controller.consumeLink(
        {
          token: generated.rawToken,
          expectedScope: "KHUTBA_CONFIRMATION",
          actionData: { confirmed: true, attendeeCount: 300 },
        },
        reqUser1,
        resUser1,
      );

      expect(firstConsume.success).toBe(true);
      expect(firstConsume.scope).toBe("KHUTBA_CONFIRMATION");

      // 3. Link is forwarded to User 2 who tries to consume the same raw token
      const reqUser2 = { ip: "10.0.0.2", headers: {} } as any;
      const resUser2 = { cookie: vi.fn() } as any;

      await expect(
        controller.consumeLink(
          {
            token: generated.rawToken,
            expectedScope: "KHUTBA_CONFIRMATION",
            actionData: { confirmed: true, attendeeCount: 500 },
          },
          reqUser2,
          resUser2,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        controller.consumeLink(
          {
            token: generated.rawToken,
            expectedScope: "KHUTBA_CONFIRMATION",
          },
          reqUser2,
          resUser2,
        ),
      ).rejects.toThrow("Magic link has already been used");
    });

    it("MUST redirect consumed link clicks on short domain to /bn/magic/status?status=used", async () => {
      const generated = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "ACTION",
        scope: "POLL_RESPONSE",
        isSingleUse: true,
        expiresInDays: 2,
      });

      // Consume once
      await controller.consumeLink(
        {
          token: generated.rawToken,
          expectedScope: "POLL_RESPONSE",
          actionData: { answer: "yes" },
        },
        { ip: "10.0.0.1", headers: {} } as any,
        { cookie: vi.fn() } as any,
      );

      // Now click again via short link
      const redirectMock = vi.fn();
      const res = { redirect: redirectMock } as any;
      const req = { ip: "10.0.0.3", headers: {} } as any;

      await controller.handleShortUrl(generated.rawToken, req, res);

      expect(redirectMock).toHaveBeenCalledWith(
        expect.stringContaining("/bn/magic/status?status=used"),
      );
    });
  });

  describe("3. Wrong-Scope Link Rejection", () => {
    it("MUST strictly reject a KHUTBA_CONFIRMATION link when submitted to REPORT_UPLOAD scope", async () => {
      const generated = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "ACTION",
        scope: "KHUTBA_CONFIRMATION",
        expiresInDays: 7,
      });

      const req = { ip: "10.0.0.1", headers: {} } as any;
      const res = { cookie: vi.fn() } as any;

      await expect(
        controller.consumeLink(
          {
            token: generated.rawToken,
            expectedScope: "REPORT_UPLOAD", // Scope Mismatch!
            actionData: { photoUrl: "https://evil.com/fake.jpg" },
          },
          req,
          res,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        controller.consumeLink(
          {
            token: generated.rawToken,
            expectedScope: "REPORT_UPLOAD",
          },
          req,
          res,
        ),
      ).rejects.toThrow(
        "Magic link scope mismatch: expected REPORT_UPLOAD, found KHUTBA_CONFIRMATION",
      );
    });

    it("MUST strictly reject a CLASS_JOIN link when submitted to POLL_RESPONSE scope", async () => {
      const generated = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "ACTION",
        scope: "CLASS_JOIN",
        expiresInDays: 5,
      });

      const req = { ip: "10.0.0.1", headers: {} } as any;
      const res = { cookie: vi.fn() } as any;

      await expect(
        controller.consumeLink(
          {
            token: generated.rawToken,
            expectedScope: "POLL_RESPONSE", // Scope Mismatch!
          },
          req,
          res,
        ),
      ).rejects.toThrow(
        "Magic link scope mismatch: expected POLL_RESPONSE, found CLASS_JOIN",
      );
    });

    it("MUST strictly reject an ACTION link when attempting to exchange for PORTAL_LOGIN session", async () => {
      const generated = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "ACTION",
        scope: "REPORT_UPLOAD",
        expiresInDays: 1,
      });

      const req = { ip: "10.0.0.1", headers: {} } as any;
      const res = { cookie: vi.fn() } as any;

      await expect(
        controller.consumeLink(
          {
            token: generated.rawToken,
            expectedScope: "PORTAL_LOGIN", // Scope Mismatch!
          },
          req,
          res,
        ),
      ).rejects.toThrow(
        "Magic link scope mismatch: expected PORTAL_LOGIN, found REPORT_UPLOAD",
      );
    });
  });

  describe("4. Revoked Link Rejection & Mass Revocation", () => {
    it("MUST revoke all active profile links and reject subsequent consumption", async () => {
      // 1. Create two links for prof-1
      const link1 = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "ACTION",
        scope: "REPORT_UPLOAD",
      });
      const link2 = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
      });

      // 2. Revoke all links for prof-1
      const revokeResult = await controller.revokeAll({ profileId: "prof-1" });
      expect(revokeResult.count).toBeGreaterThanOrEqual(2);

      // 3. Attempting to consume link1 must fail
      const req = { ip: "10.0.0.1", headers: {} } as any;
      const res = { cookie: vi.fn() } as any;

      await expect(
        controller.consumeLink(
          { token: link1.rawToken, expectedScope: "REPORT_UPLOAD" },
          req,
          res,
        ),
      ).rejects.toThrow("Magic link has been revoked");

      // 4. Attempting to consume link2 must fail
      await expect(
        controller.consumeLink(
          { token: link2.rawToken, expectedScope: "PORTAL_LOGIN" },
          req,
          res,
        ),
      ).rejects.toThrow("Magic link has been revoked");
    });
  });

  describe("5. Brute Force Lockout Boundary", () => {
    it("MUST lockout an IP attempting brute force attacks on magic links", async () => {
      const attackerIp = "203.0.113.199";

      // 5 consecutive invalid token lookups
      for (let i = 0; i < 5; i++) {
        await service.inspectMagicLink(`fake-token-${i}`, attackerIp);
      }

      // Next attempt must trigger 429 Too Many Requests
      await expect(
        controller.consumeLink(
          { token: "some-random-token" },
          { ip: attackerIp, headers: {} } as any,
          { cookie: vi.fn() } as any,
        ),
      ).rejects.toThrow(HttpException);
    });
  });

  describe("6. Strict Computed-Hash Lookup & Security Boundary", () => {
    it("CRITICAL: MUST strictly reject stored database hash submitted as token with generic error", async () => {
      // 1. Create a legitimate magic link
      const link = await service.createMagicLink({
        profileId: "prof-1",
        mobile: "+8801712345678",
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        isSingleUse: true,
      });

      const req = { ip: "10.0.0.99", headers: {} } as any;
      const res = { cookie: vi.fn(), setHeader: vi.fn() } as any;

      // 2. Submit the stored database hash directly as token to consumeLink
      // BEFORE FIX: Succeeded because of where: { tokenHash: dto.token } fallback
      // AFTER FIX: Must strictly reject with identical generic error as invalid token
      await expect(
        controller.consumeLink(
          {
            token: link.tokenHash, // Submitting the DB hash directly!
            expectedScope: "PORTAL_LOGIN",
          },
          req,
          res,
        ),
      ).rejects.toThrow(BadRequestException);

      let hashErrorMsg = "";
      try {
        await controller.consumeLink(
          { token: link.tokenHash, expectedScope: "PORTAL_LOGIN" },
          req,
          res,
        );
      } catch (err: any) {
        hashErrorMsg = err.message;
      }

      // 3. Submit an unknown/invalid token
      let invalidErrorMsg = "";
      try {
        await controller.consumeLink(
          {
            token: "completely-unknown-token-12345",
            expectedScope: "PORTAL_LOGIN",
          },
          req,
          res,
        );
      } catch (err: any) {
        invalidErrorMsg = err.message;
      }

      // 4. Assert exact same generic error message
      expect(hashErrorMsg).toBe("Invalid magic link");
      expect(invalidErrorMsg).toBe("Invalid magic link");
      expect(hashErrorMsg).toEqual(invalidErrorMsg);

      // 5. Inspecting stored hash directly must also return generic not_found
      const inspectRes = await service.inspectMagicLink(
        link.tokenHash,
        "10.0.0.98",
      );
      expect(inspectRes.valid).toBe(false);
      expect(inspectRes.status).toBe("not_found");
      expect(inspectRes.errorMessage).toBe("Invalid magic link");
    });

    it("MUST allow raw token to work once and transition single-use link to used", async () => {
      const link = await service.createMagicLink({
        profileId: "prof-1",
        mobile: "+8801712345678",
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        isSingleUse: true,
      });

      const req = { ip: "10.0.0.100", headers: {} } as any;
      const res = { cookie: vi.fn(), setHeader: vi.fn() } as any;

      // 1. Raw token works once
      const consumeRes = await controller.consumeLink(
        { token: link.rawToken, expectedScope: "PORTAL_LOGIN" },
        req,
        res,
      );
      expect(consumeRes.success).toBe(true);
      expect((consumeRes as any).sessionToken).toBeUndefined();
      expect(res.cookie).toHaveBeenCalledWith(
        "trainee_session",
        expect.any(String),
        expect.objectContaining({ httpOnly: true }),
      );

      // 2. Second consumption of the same raw token is rejected
      await expect(
        controller.consumeLink(
          { token: link.rawToken, expectedScope: "PORTAL_LOGIN" },
          req,
          res,
        ),
      ).rejects.toThrow("Magic link has already been used");
    });

    it("MUST reject tokens with wrong length or invalid characters before touching database", async () => {
      const req = { ip: "10.0.0.101", headers: {} } as any;
      const res = { cookie: vi.fn(), setHeader: vi.fn() } as any;

      // Tokens with invalid characters
      const invalidCharTokens = [
        "invalid token with spaces",
        "token;DROP TABLE magic_links;",
        "token<script>alert(1)</script>",
        "token$#@!*&^",
        "../path/traversal",
      ];

      let idx = 0;
      for (const badToken of invalidCharTokens) {
        const loopReq = { ip: `10.0.1.${++idx}`, headers: {} } as any;
        await expect(
          controller.consumeLink({ token: badToken }, loopReq, res),
        ).rejects.toThrow(BadRequestException);
      }

      // Tokens with wrong length (< 8 or > 43) or stored DB hash format (64-char hex)
      const wrongLengthTokens = [
        "short",
        "a",
        "b".repeat(7),
        "c".repeat(44),
        "c".repeat(65),
        "d".repeat(128),
        crypto.createHash("sha256").update("boundary-hash").digest("hex"),
      ];

      for (const badToken of wrongLengthTokens) {
        const loopReq = { ip: `10.0.2.${++idx}`, headers: {} } as any;
        await expect(
          controller.consumeLink({ token: badToken }, loopReq, res),
        ).rejects.toThrow(BadRequestException);
      }
    });

    it("MUST ensure response time does not reveal which case failed", async () => {
      const req = { ip: "10.0.0.102", headers: {} } as any;
      const res = { cookie: vi.fn(), setHeader: vi.fn() } as any;

      // Create links for different failure modes
      const expiredLink = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        expiresAt: new Date(Date.now() - 60000),
      });

      const usedLink = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        isSingleUse: true,
      });
      await controller.consumeLink(
        { token: usedLink.rawToken, expectedScope: "PORTAL_LOGIN" },
        req,
        res,
      );

      const revokedLink = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
      });
      await service.revokeAllForProfile("prof-1");

      const wrongScopeLink = await service.createMagicLink({
        profileId: "prof-1",
        purpose: "ACTION",
        scope: "REPORT_UPLOAD",
      });

      // Measure response times for each case (10 runs each)
      const measureDuration = async (
        fn: () => Promise<any>,
      ): Promise<number> => {
        const start = performance.now();
        try {
          await fn();
        } catch {
          // Expected rejection
        }
        return performance.now() - start;
      };

      const runs = 10;
      const cases: Record<string, number[]> = {
        invalidFormat: [],
        storedHash: [],
        notFound: [],
        expired: [],
        used: [],
        revoked: [],
        wrongScope: [],
      };

      for (let i = 0; i < runs; i++) {
        cases.invalidFormat.push(
          await measureDuration(() =>
            controller.consumeLink({ token: "short" }, req, res),
          ),
        );
        cases.storedHash.push(
          await measureDuration(() =>
            controller.consumeLink(
              { token: expiredLink.tokenHash, expectedScope: "PORTAL_LOGIN" },
              req,
              res,
            ),
          ),
        );
        cases.notFound.push(
          await measureDuration(() =>
            controller.consumeLink(
              {
                token: "validformatnonexistenttoken123456789012345",
                expectedScope: "PORTAL_LOGIN",
              },
              req,
              res,
            ),
          ),
        );
        cases.expired.push(
          await measureDuration(() =>
            controller.consumeLink(
              { token: expiredLink.rawToken, expectedScope: "PORTAL_LOGIN" },
              req,
              res,
            ),
          ),
        );
        cases.used.push(
          await measureDuration(() =>
            controller.consumeLink(
              { token: usedLink.rawToken, expectedScope: "PORTAL_LOGIN" },
              req,
              res,
            ),
          ),
        );
        cases.revoked.push(
          await measureDuration(() =>
            controller.consumeLink(
              { token: revokedLink.rawToken, expectedScope: "PORTAL_LOGIN" },
              req,
              res,
            ),
          ),
        );
        cases.wrongScope.push(
          await measureDuration(() =>
            controller.consumeLink(
              { token: wrongScopeLink.rawToken, expectedScope: "PORTAL_LOGIN" },
              req,
              res,
            ),
          ),
        );
      }

      // Check all average response times are tightly bounded
      const averages = Object.entries(cases).map(([name, times]) => {
        const avg = times.reduce((a, b) => a + b, 0) / times.length;
        return { name, avg };
      });

      // None of the failure cases should take significantly longer than others (difference < 50ms)
      const maxAvg = Math.max(...averages.map((a) => a.avg));
      const minAvg = Math.min(...averages.map((a) => a.avg));
      expect(maxAvg - minAvg).toBeLessThan(50);
    });
  });

  describe("7. Log Redaction Security Boundary", () => {
    it("MUST ensure raw tokens and token hashes are never written to application logs in request URLs", () => {
      const rawToken = "super-secret-raw-token-1234567890";
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");

      const urlTestCases = [
        { url: `/l/${rawToken}`, expected: "/l/[REDACTED]" },
        { url: `/magic/${rawToken}`, expected: "/magic/[REDACTED]" },
        {
          url: `/magic-link/inspect/${rawToken}`,
          expected: "/magic-link/inspect/[REDACTED]",
        },
        {
          url: `/magic-link/consume?token=${rawToken}`,
          expected: "/magic-link/consume?token=[REDACTED]",
        },
        {
          url: `/magic-link/inspect/test?tokenHash=${tokenHash}`,
          expected: "/magic-link/inspect/[REDACTED]?tokenHash=[REDACTED]",
        },
        {
          url: `/magic-link/verify-otp?code=123456&token=${rawToken}`,
          expected: "/magic-link/verify-otp?code=[REDACTED]&token=[REDACTED]",
        },
      ];

      for (const { url, expected } of urlTestCases) {
        const sanitized = sanitizeUrl(url);
        expect(sanitized).toBe(expected);
        expect(sanitized).not.toContain(rawToken);
        expect(sanitized).not.toContain(tokenHash);
      }
    });
  });
});
