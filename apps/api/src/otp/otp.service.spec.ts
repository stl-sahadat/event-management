// Module: OTP Service Tests
// Purpose: Unit & verification tests for OTP lifecycle, rate-limiting, audit logging, and Magic Links
// Key Features: Throttling tests (60s, hourly, IP), purpose-based validation, lockout tests

import { describe, it, expect, vi, beforeEach } from "vitest";
import { OtpService } from "./otp.service";
import { RedisService } from "../common/redis/redis.service";
import { BadRequestException, HttpException, HttpStatus } from "@nestjs/common";

describe("OtpService", () => {
  let otpService: OtpService;
  let prisma: any;
  let deviceSessionService: any;
  let redisService: RedisService;

  beforeEach(() => {
    process.env.ENABLE_DEBUG_OTP = "true";
    redisService = new RedisService({ useMemoryOnly: true });
    prisma = {
      oTP: {
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        deleteMany: vi.fn(),
        count: vi.fn(),
      },
      profile: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      magicLink: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
      otpAuditLog: {
        create: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
    };

    deviceSessionService = {
      createSession: vi.fn().mockResolvedValue({
        session: { id: "sess-123", deviceId: "dev-1" },
        token: "session-token-abc",
      }),
      generateStepUpToken: vi.fn().mockReturnValue("valid-step-up-token-xyz"),
      isLongGap: vi.fn().mockReturnValue(false),
      isNewDevice: vi.fn().mockResolvedValue(false),
    };

    otpService = new OtpService(prisma, deviceSessionService, redisService);

    // Default verified imam profile for AUTH & Magic Link tests
    prisma.profile.findUnique.mockResolvedValue({
      id: "profile-1",
      mobile: "+8801712345678",
      status: "ACTIVE",
      is_verified_imam: true,
      portal_enabled: true,
    });
  });

  describe("sendOtp & Throttling", () => {
    it("should generate secure 6-digit OTP and write audit log for valid request", async () => {
      prisma.oTP.findFirst.mockResolvedValue(null); // No recent OTP
      prisma.oTP.count.mockResolvedValue(0); // 0 hourly, 0 IP
      prisma.oTP.create.mockResolvedValue({ id: "otp-1" });

      const res = await otpService.sendOtp(
        "01712345678",
        "192.168.1.1",
        "AUTH",
      );

      expect(res.message).toBe("OTP sent");
      expect(res.mobile).toBe("+8801712345678");
      expect(prisma.oTP.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            mobile: "+8801712345678",
            codeHash: expect.any(String),
            ipAddress: "192.168.1.1",
            purpose: "AUTH",
          }),
        }),
      );
      expect(prisma.otpAuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            mobile: "+8801712345678",
            action: "OTP_SENT",
          }),
        }),
      );
    });

    it("should throttle and return 429 if requested within 60s cooldown window", async () => {
      prisma.oTP.findFirst.mockResolvedValue({
        id: "recent-otp",
        createdAt: new Date(),
      });

      await expect(
        otpService.sendOtp("01712345678", "192.168.1.1", "AUTH"),
      ).rejects.toThrow(
        new HttpException(
          "Too many requests, try again later",
          HttpStatus.TOO_MANY_REQUESTS,
        ),
      );

      expect(prisma.otpAuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "RATE_LIMITED",
          }),
        }),
      );
    });

    it("should throttle and return 429 if mobile exceeds 5 OTPs per hour", async () => {
      prisma.oTP.findFirst.mockResolvedValue(null);
      // First count call is hourlyMobileCount
      prisma.oTP.count.mockResolvedValueOnce(5);

      await expect(
        otpService.sendOtp("01712345678", "192.168.1.1", "AUTH"),
      ).rejects.toThrow(
        new HttpException(
          "Hourly OTP request limit exceeded for this number",
          HttpStatus.TOO_MANY_REQUESTS,
        ),
      );
    });

    it("should throttle and return 429 if IP exceeds 10 requests per 10 minutes", async () => {
      prisma.oTP.findFirst.mockResolvedValue(null);
      prisma.oTP.count.mockResolvedValueOnce(2); // Hourly mobile is ok
      prisma.oTP.count.mockResolvedValueOnce(10); // IP count limit exceeded

      await expect(
        otpService.sendOtp("01712345678", "192.168.1.1", "AUTH"),
      ).rejects.toThrow(
        new HttpException(
          "Too many requests from this IP address, please try again later",
          HttpStatus.TOO_MANY_REQUESTS,
        ),
      );
    });
  });

  describe("verifyOtp & Lockout", () => {
    it("should throw BadRequestException and increment attempts on invalid code", async () => {
      const mockOtp = {
        id: "otp-id-1",
        mobile: "+8801712345678",
        codeHash: otpService.hashOtp("123456"),
        attempts: 1,
        expiry: new Date(Date.now() + 60000),
      };
      prisma.oTP.findFirst.mockResolvedValue(mockOtp);

      await expect(
        otpService.verifyOtp(
          "01712345678",
          "999999",
          "192.168.1.1",
          "Mozilla",
          "AUTH",
        ),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.oTP.update).toHaveBeenCalledWith({
        where: { id: "otp-id-1" },
        data: { attempts: 2 },
      });
      expect(prisma.otpAuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "OTP_FAILED",
          }),
        }),
      );
    });

    it("should reject verification when attempts reached 5 (locked out)", async () => {
      // attempts < 5 condition in query will not find the record
      prisma.oTP.findFirst.mockResolvedValue(null);

      await expect(
        otpService.verifyOtp(
          "01712345678",
          "123456",
          "192.168.1.1",
          "Mozilla",
          "AUTH",
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("should verify OTP for AUTOFILL and return profile info without session creation", async () => {
      const mockOtp = {
        id: "otp-id-1",
        mobile: "+8801712345678",
        codeHash: otpService.hashOtp("123456"),
        attempts: 0,
        expiry: new Date(Date.now() + 60000),
      };
      prisma.oTP.findFirst.mockResolvedValue(mockOtp);
      prisma.profile.findUnique.mockResolvedValue({
        id: "prof-1",
        name: "Mahmud",
        mobile: "+8801712345678",
      });

      const res = await otpService.verifyOtp(
        "01712345678",
        "123456",
        "192.168.1.1",
        "Mozilla",
        "AUTOFILL",
      );

      expect(res.verified).toBe(true);
      expect(res.purpose).toBe("AUTOFILL");
      expect(res.profile!.name).toBe("Mahmud");
      expect(deviceSessionService.createSession).not.toHaveBeenCalled();
      expect(prisma.oTP.deleteMany).toHaveBeenCalledWith({
        where: { mobile: "+8801712345678", purpose: "AUTOFILL" },
      });
    });

    it("should verify OTP for AUTH, create device session and return 30-day session token", async () => {
      const mockOtp = {
        id: "otp-id-1",
        mobile: "+8801712345678",
        codeHash: otpService.hashOtp("123456"),
        attempts: 0,
        expiry: new Date(Date.now() + 60000),
      };
      prisma.oTP.findFirst.mockResolvedValue(mockOtp);
      prisma.profile.findUnique.mockResolvedValue({
        id: "prof-1",
        mobile: "+8801712345678",
        last_activity_at: new Date(),
        status: "ACTIVE",
        is_verified_imam: true,
        portal_enabled: true,
      });

      const res = await otpService.verifyOtp(
        "01712345678",
        "123456",
        "192.168.1.1",
        "Mozilla",
        "AUTH",
        { deviceId: "dev-1", deviceName: "Chrome" },
      );

      expect(res.verified).toBe(true);
      expect(res.purpose).toBe("AUTH");
      expect(res.sessionToken).toBe("session-token-abc");
      expect(deviceSessionService.createSession).toHaveBeenCalledWith(
        "prof-1",
        expect.objectContaining({
          deviceId: "dev-1",
          deviceName: "Chrome",
          ipAddress: "192.168.1.1",
        }),
      );
    });

    it("should verify OTP for STEP_UP and return signed step-up token", async () => {
      const mockOtp = {
        id: "otp-id-1",
        mobile: "+8801712345678",
        codeHash: otpService.hashOtp("123456"),
        attempts: 0,
        expiry: new Date(Date.now() + 60000),
      };
      prisma.oTP.findFirst.mockResolvedValue(mockOtp);
      prisma.profile.findUnique.mockResolvedValue({
        id: "prof-1",
        mobile: "+8801712345678",
        status: "ACTIVE",
        is_verified_imam: true,
        portal_enabled: true,
      });

      const res = await otpService.verifyOtp(
        "01712345678",
        "123456",
        "192.168.1.1",
        "Mozilla",
        "STEP_UP",
      );

      expect(res.verified).toBe(true);
      expect(res.purpose).toBe("STEP_UP");
      expect(res.stepUpToken).toBe("valid-step-up-token-xyz");
      expect(deviceSessionService.generateStepUpToken).toHaveBeenCalledWith(
        "prof-1",
      );
    });
  });

  describe("Magic Link Operations", () => {
    it("should create opaque Magic Link with 15m expiration and write audit log", async () => {
      prisma.magicLink.findFirst.mockResolvedValue(null);
      prisma.magicLink.create.mockResolvedValue({ id: "ml-1" });

      const res = await otpService.sendMagicLink("01712345678", "192.168.1.1");

      expect(res.message).toBe("Magic link generated");
      expect(res.mobile).toBe("+8801712345678");
      expect(res.token).toBeDefined();
      expect(prisma.magicLink.create).toHaveBeenCalled();
      expect(prisma.otpAuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "MAGIC_LINK_SENT",
          }),
        }),
      );
    });

    it("should verify Magic Link, mark it used, and establish 30-day device session", async () => {
      const mockMagicLink = {
        id: "ml-1",
        mobile: "+8801712345678",
        token: "magic-token-123",
        used: false,
        expiresAt: new Date(Date.now() + 60000),
      };
      prisma.magicLink.findUnique.mockResolvedValue(mockMagicLink);
      prisma.profile.findUnique.mockResolvedValue({
        id: "prof-1",
        mobile: "+8801712345678",
        status: "ACTIVE",
        is_verified_imam: true,
        portal_enabled: true,
      });

      const res = await otpService.verifyMagicLink(
        "magic-token-123",
        "192.168.1.1",
        "Mozilla",
        { deviceId: "dev-1" },
      );

      expect(res.verified).toBe(true);
      expect(res.sessionToken).toBe("session-token-abc");
      expect(prisma.magicLink.update).toHaveBeenCalledWith({
        where: { id: "ml-1" },
        data: { used: true },
      });
      expect(deviceSessionService.createSession).toHaveBeenCalledWith(
        "prof-1",
        expect.objectContaining({ deviceId: "dev-1" }),
      );
    });

    it("should throttle sendMagicLink with 429 when hourly mobile limit is reached", async () => {
      prisma.magicLink.findFirst.mockResolvedValue(null);
      prisma.magicLink.count.mockResolvedValueOnce(5);

      await expect(
        otpService.sendMagicLink("01712345678", "192.168.1.1"),
      ).rejects.toThrow(
        new HttpException(
          "Hourly magic link request limit exceeded for this number",
          HttpStatus.TOO_MANY_REQUESTS,
        ),
      );
    });

    it("should require step-up on verifyMagicLink for new device after long gap", async () => {
      const mockMagicLink = {
        id: "ml-1",
        mobile: "+8801712345678",
        token: "magic-token-xyz",
        used: false,
        expiresAt: new Date(Date.now() + 60000),
      };
      prisma.magicLink.findUnique.mockResolvedValue(mockMagicLink);
      prisma.profile.findUnique.mockResolvedValue({
        id: "prof-1",
        mobile: "+8801712345678",
        status: "ACTIVE",
        is_verified_imam: true,
        portal_enabled: true,
      });
      deviceSessionService.isLongGap.mockReturnValue(true);
      deviceSessionService.isNewDevice.mockResolvedValue(true);

      const res = await otpService.verifyMagicLink(
        "magic-token-xyz",
        "192.168.1.1",
        "Mozilla",
        { deviceId: "brand-new-dev" },
      );

      expect(res.verified).toBe(true);
      expect(res.stepUpRequired).toBe(true);
    });
  });

  describe("Portal Access Gate & Anti-Enumeration", () => {
    it("should return identical non-enumerating response without dispatching SMS for unregistered numbers", async () => {
      prisma.profile.findUnique.mockResolvedValue(null);

      const otpRes = await otpService.sendOtp(
        "01799000000",
        "192.168.1.1",
        "AUTH",
      );
      expect(otpRes.message).toBe("OTP sent");
      expect((otpRes as any).debugCode).toBeUndefined();

      const mlRes = await otpService.sendMagicLink(
        "01799000000",
        "192.168.1.1",
      );
      expect(mlRes.message).toBe("Magic link generated");
      expect((mlRes as any).token).toBeUndefined();
      expect(prisma.oTP.create).not.toHaveBeenCalled();
      expect(prisma.magicLink.create).not.toHaveBeenCalled();
    });

    it("should return identical non-enumerating response without dispatching SMS when portal_enabled is false", async () => {
      prisma.profile.findUnique.mockResolvedValue({
        id: "unverified-1",
        mobile: "+8801799000001",
        status: "ACTIVE",
        is_verified_imam: false,
        portal_enabled: false,
      });

      const otpRes = await otpService.sendOtp(
        "01799000001",
        "192.168.1.1",
        "AUTH",
      );
      expect(otpRes.message).toBe("OTP sent");
      expect((otpRes as any).debugCode).toBeUndefined();
      expect(prisma.oTP.create).not.toHaveBeenCalled();
    });

    it("should omit debugCode and magic token when ENABLE_DEBUG_OTP is not set", async () => {
      delete process.env.ENABLE_DEBUG_OTP;
      prisma.profile.findUnique.mockResolvedValue({
        id: "enabled-1",
        mobile: "+8801799000002",
        status: "ACTIVE",
        portal_enabled: true,
      });

      const otpRes = await otpService.sendOtp(
        "01799000002",
        "192.168.1.1",
        "AUTH",
      );
      expect((otpRes as any).debugCode).toBeUndefined();

      const mlRes = await otpService.sendMagicLink(
        "01799000002",
        "192.168.1.1",
      );
      expect((mlRes as any).token).toBeUndefined();
      expect((mlRes as any).directLoginUrl).toBeUndefined();
    });
  });
});
