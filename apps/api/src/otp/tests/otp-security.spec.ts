// Module: OTP and Device Session Security Regression Suite
// Purpose: Verifies SEC-OTP and SEC-SESSION security invariants
// Key Invariants:
// 1. Valid code works once (single-use consumption)
// 2. Wrong code increments attempts
// 3. Lockout after 5 failed attempts
// 4. Expired code is rejected even if correct
// 5. Comparison strictly uses crypto.timingSafeEqual
// 6. DB stores only HMAC-SHA256 codeHash and SHA-256 tokenHash (no plaintext code or token)
// 7. Redaction guarantees OTP codes and session tokens never leak into logs or URLs

import { describe, it, expect, vi, beforeEach } from "vitest";
import * as crypto from "crypto";
import { OtpService } from "../otp.service";
import { RedisService } from "../../common/redis/redis.service";
import { DeviceSessionService } from "../../trainee/device-session.service";
import { BadRequestException } from "@nestjs/common";
import { sanitizeUrl } from "../../app.module";

describe("OTP & Device Session Security Regression Suite", () => {
  let otpService: OtpService;
  let deviceSessionService: DeviceSessionService;
  let redisService: RedisService;
  let prismaMock: any;
  const TEST_PEPPER = "test-secure-otp-pepper-secret-32-chars";

  beforeEach(() => {
    process.env.OTP_PEPPER = TEST_PEPPER;
    process.env.JWT_SECRET = "test-jwt-secret-min-32-chars-vitest";

    const inMemoryOtpStore = new Map<string, any>();
    const inMemorySessionStore = new Map<string, any>();

    prismaMock = {
      oTP: {
        findFirst: vi.fn(async ({ where, orderBy }: any) => {
          let records = Array.from(inMemoryOtpStore.values());
          if (orderBy?.createdAt === "desc") {
            records = records
              .slice()
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          }
          for (const otp of records) {
            if (where.mobile && otp.mobile !== where.mobile) continue;
            if (where.purpose && otp.purpose !== where.purpose) continue;
            if (where.expiry?.gt && otp.expiry <= where.expiry.gt) continue;
            if (
              where.attempts?.lt !== undefined &&
              otp.attempts >= where.attempts.lt
            )
              continue;
            return { ...otp };
          }
          return null;
        }),
        create: vi.fn(async ({ data }: any) => {
          const record = {
            id: `otp-${Date.now()}-${Math.random()}`,
            attempts: 0,
            createdAt: new Date(),
            ...data,
          };
          inMemoryOtpStore.set(record.id, record);
          return { ...record };
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const existing = inMemoryOtpStore.get(where.id);
          if (!existing) throw new Error("Not found");
          const updated = { ...existing, ...data };
          inMemoryOtpStore.set(where.id, updated);
          return { ...updated };
        }),
        deleteMany: vi.fn(async ({ where }: any) => {
          let count = 0;
          for (const [id, otp] of inMemoryOtpStore.entries()) {
            if (where.mobile && otp.mobile !== where.mobile) continue;
            if (where.purpose && otp.purpose !== where.purpose) continue;
            inMemoryOtpStore.delete(id);
            count++;
          }
          return { count };
        }),
        count: vi.fn(async () => 0),
      },
      deviceSession: {
        create: vi.fn(async ({ data }: any) => {
          const record = {
            id: `sess-${Date.now()}`,
            isRevoked: false,
            createdAt: new Date(),
            ...data,
          };
          inMemorySessionStore.set(record.id, record);
          return {
            ...record,
            profile: { id: record.profileId, mobile: "+8801700000029" },
          };
        }),
        findUnique: vi.fn(async ({ where }: any) => {
          for (const sess of inMemorySessionStore.values()) {
            if (where.tokenHash && sess.tokenHash === where.tokenHash) {
              return {
                ...sess,
                profile: {
                  id: sess.profileId,
                  mobile: "+8801700000029",
                  status: "ACTIVE",
                },
              };
            }
          }
          return null;
        }),
        findMany: vi.fn(async ({ where }: any) => {
          const results: any[] = [];
          for (const sess of inMemorySessionStore.values()) {
            if (where.profileId && sess.profileId !== where.profileId) continue;
            if (
              where.isRevoked !== undefined &&
              sess.isRevoked !== where.isRevoked
            )
              continue;
            if (where.expiresAt?.gt && sess.expiresAt <= where.expiresAt.gt)
              continue;
            results.push({ ...sess });
          }
          return results;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const sess = inMemorySessionStore.get(where.id);
          if (!sess) throw new Error("Not found");
          const updated = { ...sess, ...data };
          inMemorySessionStore.set(where.id, updated);
          return { ...updated };
        }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const [id, sess] of inMemorySessionStore.entries()) {
            if (where.tokenHash && sess.tokenHash !== where.tokenHash) continue;
            if (where.profileId && sess.profileId !== where.profileId) continue;
            if (where.tokenHash?.not && sess.tokenHash === where.tokenHash.not)
              continue;
            inMemorySessionStore.set(id, { ...sess, ...data });
            count++;
          }
          return { count };
        }),
        count: vi.fn(async () => 0),
      },
      profile: {
        findUnique: vi.fn(async ({ where }: any) => ({
          id: "test-profile-1",
          mobile: where.mobile || "+8801700000029",
          status: "ACTIVE",
          is_verified_imam: true,
          portal_enabled: true,
        })),
        create: vi.fn(async ({ data }: any) => ({
          id: "test-profile-1",
          status: "ACTIVE",
          ...data,
        })),
        update: vi.fn(async ({ data }: any) => data),
      },
      otpAuditLog: {
        create: vi.fn(async () => ({})),
        count: vi.fn(async () => 0),
      },
    };

    deviceSessionService = new DeviceSessionService(prismaMock);
    redisService = new RedisService({ useMemoryOnly: true });
    otpService = new OtpService(prismaMock, deviceSessionService, redisService);
  });

  describe("1. Valid Code Works Once (Strict Single-Use)", () => {
    it("should verify valid OTP once and immediately reject subsequent verification attempts", async () => {
      const mobile = "01700000029";
      const sendRes = await otpService.sendOtp(mobile, "127.0.0.1", "AUTH");
      const validCode = (sendRes as any).debugCode;
      expect(validCode).toBeDefined();

      // First verification: Must succeed and issue session
      const verifyRes = await otpService.verifyOtp(
        mobile,
        validCode,
        "127.0.0.1",
        "VitestAgent",
        "AUTH",
      );
      expect(verifyRes.verified).toBe(true);
      expect(verifyRes.sessionToken).toBeDefined();

      // Second verification: Must fail with BadRequestException (consumed)
      await expect(
        otpService.verifyOtp(
          mobile,
          validCode,
          "127.0.0.1",
          "VitestAgent",
          "AUTH",
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("2. Wrong Code Increments Attempts Counter", () => {
    it("should increment attempts counter in database on each incorrect code submission", async () => {
      const mobile = "01700000029";
      const sendRes = await otpService.sendOtp(mobile, "127.0.0.1", "AUTH");
      const validCode = (sendRes as any).debugCode;
      const wrongCode = validCode === "111111" ? "222222" : "111111";

      // 1st wrong attempt
      await expect(
        otpService.verifyOtp(
          mobile,
          wrongCode,
          "127.0.0.1",
          "VitestAgent",
          "AUTH",
        ),
      ).rejects.toThrow(BadRequestException);

      expect(prismaMock.oTP.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { attempts: 1 },
        }),
      );

      // 2nd wrong attempt
      await expect(
        otpService.verifyOtp(
          mobile,
          wrongCode,
          "127.0.0.1",
          "VitestAgent",
          "AUTH",
        ),
      ).rejects.toThrow(BadRequestException);

      expect(prismaMock.oTP.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { attempts: 2 },
        }),
      );
    });
  });

  describe("3. Account Lockout After 5 Failed Attempts", () => {
    it("should lock out OTP verification after 5 failed attempts and reject valid code", async () => {
      const mobile = "01700000029";
      const sendRes = await otpService.sendOtp(mobile, "127.0.0.1", "AUTH");
      const validCode = (sendRes as any).debugCode;
      const wrongCode = "000000";

      // Submit 5 wrong codes
      for (let i = 1; i <= 5; i++) {
        await expect(
          otpService.verifyOtp(
            mobile,
            wrongCode,
            "127.0.0.1",
            "VitestAgent",
            "AUTH",
          ),
        ).rejects.toThrow(BadRequestException);
      }

      // 6th attempt with CORRECT code must be rejected due to attempts >= 5 lockout
      await expect(
        otpService.verifyOtp(
          mobile,
          validCode,
          "127.0.0.1",
          "VitestAgent",
          "AUTH",
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("should not bypass 5-attempt lockout by falling back to older unexpired OTPs", async () => {
      const mobile = "01700000029";
      const normalizedMobile = "+8801700000029";

      // Older unexpired OTP with 0 attempts
      const olderCode = "111111";
      await prismaMock.oTP.create({
        data: {
          mobile: normalizedMobile,
          codeHash: otpService.hashOtp(olderCode),
          expiry: new Date(Date.now() + 300000),
          attempts: 0,
          ipAddress: "127.0.0.1",
          purpose: "AUTH",
          createdAt: new Date(Date.now() - 60000),
        },
      });

      // Newer OTP with 5 attempts (locked out)
      const newerCode = "222222";
      await prismaMock.oTP.create({
        data: {
          mobile: normalizedMobile,
          codeHash: otpService.hashOtp(newerCode),
          expiry: new Date(Date.now() + 300000),
          attempts: 5,
          ipAddress: "127.0.0.1",
          purpose: "AUTH",
          createdAt: new Date(),
        },
      });

      // Submitting newer code must be rejected due to lockout
      await expect(
        otpService.verifyOtp(
          mobile,
          newerCode,
          "127.0.0.1",
          "VitestAgent",
          "AUTH",
        ),
      ).rejects.toThrow(BadRequestException);

      // Submitting older code must NOT be accepted via fallback to the older record
      await expect(
        otpService.verifyOtp(
          mobile,
          olderCode,
          "127.0.0.1",
          "VitestAgent",
          "AUTH",
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("4. Expired Code Rejected", () => {
    it("should reject verification when OTP expiry timestamp has passed", async () => {
      const mobile = "01700000029";
      const normalizedMobile = "+8801700000029";
      const code = "654321";
      const codeHash = otpService.hashOtp(code);

      // Pre-seed an expired record directly into the store
      await prismaMock.oTP.create({
        data: {
          mobile: normalizedMobile,
          codeHash,
          expiry: new Date(Date.now() - 10000), // Expired 10s ago
          attempts: 0,
          ipAddress: "127.0.0.1",
          purpose: "AUTH",
        },
      });

      // Verification must be rejected even with valid code
      await expect(
        otpService.verifyOtp(mobile, code, "127.0.0.1", "VitestAgent", "AUTH"),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("5. Timing-Safe Comparison Using crypto.timingSafeEqual", () => {
    it("should invoke timingSafeEqual during OTP comparison", async () => {
      const timingSafeEqualSpy = vi.spyOn(otpService, "timingSafeEqual");

      const mobile = "01700000029";
      const sendRes = await otpService.sendOtp(mobile, "127.0.0.1", "AUTH");
      const code = (sendRes as any).debugCode;

      await otpService.verifyOtp(
        mobile,
        code,
        "127.0.0.1",
        "VitestAgent",
        "AUTH",
      );

      expect(timingSafeEqualSpy).toHaveBeenCalled();
      const [hashA, hashB] = timingSafeEqualSpy.mock.calls[0];
      expect(typeof hashA).toBe("string");
      expect(typeof hashB).toBe("string");
      expect(hashA.length).toBe(64);
      expect(hashB.length).toBe(64);
      expect(hashA).toBe(hashB);

      timingSafeEqualSpy.mockRestore();
    });

    it("timingSafeEqual method safely handles matching, non-matching, and different length inputs without throwing", () => {
      const hash1 = crypto.createHash("sha256").update("foo").digest("hex");
      const hash2 = crypto.createHash("sha256").update("foo").digest("hex");
      const hash3 = crypto.createHash("sha256").update("bar").digest("hex");

      expect(otpService.timingSafeEqual(hash1, hash2)).toBe(true);
      expect(otpService.timingSafeEqual(hash1, hash3)).toBe(false);
      expect(otpService.timingSafeEqual("abcd", "abcdef")).toBe(false);
    });
  });

  describe("6. Database Contains No Usable Plaintext Codes or Tokens", () => {
    it("should store only HMAC-SHA256 codeHash in OTP records and never plaintext code", async () => {
      const mobile = "01700000029";
      const sendRes = await otpService.sendOtp(mobile, "127.0.0.1", "AUTH");
      const rawCode = (sendRes as any).debugCode;

      expect(prismaMock.oTP.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            codeHash: expect.stringMatching(/^[a-f0-9]{64}$/),
          }),
        }),
      );

      const createCallData = prismaMock.oTP.create.mock.calls[0][0].data;
      expect(createCallData.code).toBeUndefined(); // Plaintext column must not exist
      expect(createCallData.codeHash).not.toBe(rawCode);

      // Verify that codeHash is HMAC-SHA256 with OTP_PEPPER, NOT plain SHA-256
      const plainSha256 = crypto
        .createHash("sha256")
        .update(rawCode)
        .digest("hex");
      expect(createCallData.codeHash).not.toBe(plainSha256);
      expect(createCallData.codeHash).toBe(otpService.hashOtp(rawCode));
    });

    it("should store only SHA-256 tokenHash in DeviceSession and send raw token only to client", async () => {
      const { session, token } = await deviceSessionService.createSession(
        "test-profile-1",
        {
          deviceId: "device-test-1",
          ipAddress: "127.0.0.1",
        },
      );

      // Raw token is 256-bit random hex (64 chars)
      expect(token).toBeDefined();
      expect(token).toHaveLength(64);

      // In database record, only tokenHash exists
      expect(session.tokenHash).toBeDefined();
      expect(session.tokenHash).toHaveLength(64);
      expect((session as any).token).toBeUndefined(); // Plaintext token must not exist in DB

      // tokenHash is SHA-256 of raw token
      const expectedHash = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
      expect(session.tokenHash).toBe(expectedHash);

      // Verify lookup succeeds strictly by raw token -> computed hash
      const foundSession = await deviceSessionService.findValidSession(token);
      expect(foundSession).toBeDefined();
      expect(foundSession!.id).toBe(session.id);

      // Querying with the hash directly as a token should fail (hash of hash != hash)
      const invalidLookup = await deviceSessionService.findValidSession(
        session.tokenHash,
      );
      expect(invalidLookup).toBeNull();
    });

    it("should never expose tokenHash in verifyOtp response session payload", async () => {
      const mobile = "01700000029";
      const sendRes = await otpService.sendOtp(mobile, "127.0.0.1", "AUTH");
      const validCode = (sendRes as any).debugCode;

      const verifyRes = await otpService.verifyOtp(
        mobile,
        validCode,
        "127.0.0.1",
        "VitestAgent",
        "AUTH",
      );
      expect(verifyRes.verified).toBe(true);
      expect(verifyRes.session).toBeDefined();
      expect((verifyRes.session as any).tokenHash).toBeUndefined();
    });
  });

  describe("7. Redaction Guarantees for Logs and URLs", () => {
    it("sanitizeUrl redacts token, code, and sessionToken query parameters", () => {
      const dirtyUrl1 =
        "https://as-sunnah.org/portal?token=secret-token-value&foo=bar";
      const cleanUrl1 = sanitizeUrl(dirtyUrl1);
      expect(cleanUrl1).toContain("token=[REDACTED]");
      expect(cleanUrl1).not.toContain("secret-token-value");

      const dirtyUrl2 =
        "https://as-sunnah.org/otp/verify?code=123456&mobile=%2B88017";
      const cleanUrl2 = sanitizeUrl(dirtyUrl2);
      expect(cleanUrl2).toContain("code=[REDACTED]");
      expect(cleanUrl2).not.toContain("123456");

      const dirtyUrl3 =
        "https://as-sunnah.org/api/session?sessionToken=my-secret-session-token";
      const cleanUrl3 = sanitizeUrl(dirtyUrl3);
      expect(cleanUrl3).toContain("sessionToken=[REDACTED]");
      expect(cleanUrl3).not.toContain("my-secret-session-token");
    });

    it("sanitizeUrl redacts rawOtp and debugCode query parameters", () => {
      const dirtyUrl =
        "https://as-sunnah.org/otp/verify?rawOtp=654321&debugCode=999888";
      const cleanUrl = sanitizeUrl(dirtyUrl);
      expect(cleanUrl).toContain("rawOtp=[REDACTED]");
      expect(cleanUrl).toContain("debugCode=[REDACTED]");
      expect(cleanUrl).not.toContain("654321");
      expect(cleanUrl).not.toContain("999888");
    });

    it("Pino redaction rules redact response set-cookie and x-trainee-session-token headers", async () => {
      const pino = (await import("pino")).default;
      const { stdSerializers } = await import("pino-http");
      const redactPaths = [
        "req.headers.authorization",
        "req.headers.cookie",
        'req.headers["cookie"]',
        'req.headers["set-cookie"]',
        'req.headers["x-trainee-session-token"]',
        'req.headers["x-step-up-token"]',
        'res.headers["set-cookie"]',
        'res.headers["x-trainee-session-token"]',
        'res.headers["x-step-up-token"]',
        "res.headers.set-cookie",
        "res.headers.cookie",
        "*.token",
        "*.tokenHash",
        "*.sessionToken",
      ];

      const logs: string[] = [];
      const testLogger = pino(
        {
          redact: redactPaths,
          serializers: { res: stdSerializers.res },
        },
        { write: (msg: string) => logs.push(msg) },
      );

      const mockRes = {
        statusCode: 200,
        getHeader: (h: string) =>
          ({
            "set-cookie": "trainee_session=super-secret-token-value; Path=/",
            "x-trainee-session-token": "super-secret-token-value",
          })[h.toLowerCase()],
        getHeaders: () => ({
          "set-cookie": "trainee_session=super-secret-token-value; Path=/",
          "x-trainee-session-token": "super-secret-token-value",
        }),
        _headers: {
          "set-cookie": "trainee_session=super-secret-token-value; Path=/",
          "x-trainee-session-token": "super-secret-token-value",
        },
      };

      testLogger.info({ res: mockRes }, "response logged");
      expect(logs.length).toBe(1);
      const logObj = JSON.parse(logs[0]);
      expect(logObj.res.headers["set-cookie"]).toBe("[Redacted]");
      expect(logObj.res.headers["x-trainee-session-token"]).toBe("[Redacted]");
      expect(logs[0]).not.toContain("super-secret-token-value");
    });
  });
});
