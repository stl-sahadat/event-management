// Module: Distributed State Resilience & Multi-Instance Limits Integration Test
// Purpose: Verify Redis-backed multi-instance limit sharing, mid-flow container restart state survival, and TTL enforcement
// Key Features: Two API instances sharing login/OTP/cooldown limits, upload session recovery across process restarts

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { AuthService } from "../../auth/auth.service";
import { OtpService } from "../../otp/otp.service";
import { MagicLinkService } from "../../magic-link/magic-link.service";
import { ResourceStorageService } from "../../resource/resource-storage.service";
import { RedisService } from "../redis/redis.service";
import { DeviceSessionService } from "../../trainee/device-session.service";
import {
  UnauthorizedException,
  HttpException,
  BadRequestException,
} from "@nestjs/common";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import * as argon2 from "argon2";

describe("Distributed State Resilience & Multi-Instance Sharing (Redis)", () => {
  let redisService: RedisService;
  const testStorageDir = path.join(process.cwd(), "uploads_distributed_test");

  beforeEach(async () => {
    process.env.STORAGE_DIR = testStorageDir;
    redisService = new RedisService();
  });

  afterEach(async () => {
    if (fs.existsSync(testStorageDir)) {
      await fs.promises.rm(testStorageDir, { recursive: true, force: true });
    }
  });

  describe("1. Two API Instances Share The Same Rate Limits & Lockouts", () => {
    it("should share failed login attempt counter across two instances and enforce lockout on 5th attempt", async () => {
      const adminId = `admin-shared-${Date.now()}`;
      const email = `admin-${Date.now()}@assunnah.org`;
      const passwordHash = await argon2.hash("SecretPassword123!", {
        type: argon2.argon2id,
      });

      let dbUser: any = {
        id: adminId,
        email,
        passwordHash,
        totpSecret: null,
        totpEnabled: false,
        failedLoginCount: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
        role: { name: "admin", permissions: [] },
      };

      const mockPrisma: any = {
        adminUser: {
          findUnique: vi.fn(async () => ({ ...dbUser })),
          update: vi.fn(async ({ data }: any) => {
            dbUser = { ...dbUser, ...data };
            return dbUser;
          }),
        },
      };

      const mockAudit: any = { logAction: vi.fn() };
      const mockJwt: any = { sign: vi.fn(() => "jwt-token") };
      const mockEnc: any = { encrypt: vi.fn(), decrypt: vi.fn() };

      // Instance A and Instance B connecting to the same shared Redis
      const instanceA = new AuthService(
        mockPrisma,
        mockAudit,
        mockJwt,
        mockEnc,
        redisService,
      );
      const instanceB = new AuthService(
        mockPrisma,
        mockAudit,
        mockJwt,
        mockEnc,
        redisService,
      );

      // Instance A: 3 failed password attempts
      for (let i = 0; i < 3; i++) {
        await expect(
          instanceA.loginAdmin(
            { email, password: "WrongPassword" },
            "10.0.0.1",
          ),
        ).rejects.toThrow(UnauthorizedException);
      }
      expect(dbUser.failedLoginCount).toBe(3);

      // Instance B: 1 failed attempt (total 4)
      await expect(
        instanceB.loginAdmin({ email, password: "WrongPassword" }, "10.0.0.2"),
      ).rejects.toThrow(UnauthorizedException);
      expect(dbUser.failedLoginCount).toBe(4);

      // Instance B: 2nd failed attempt (total 5) -> triggers lockout across both instances
      await expect(
        instanceB.loginAdmin({ email, password: "WrongPassword" }, "10.0.0.2"),
      ).rejects.toThrow(/Account is temporarily locked/);
      expect(dbUser.lockedUntil).toBeDefined();

      // Instance A must immediately enforce the lockout without accepting any further attempts
      await expect(
        instanceA.loginAdmin(
          { email, password: "SecretPassword123!" },
          "10.0.0.1",
        ),
      ).rejects.toThrow(/Account is temporarily locked/);
    });

    it("should share failed OTP attempts across two instances and lockout verification", async () => {
      const mobile = `0171${Math.floor(1000000 + Math.random() * 9000000)}`;
      const normalized = `+88${mobile}`;
      const validCode = "882244";
      const wrongCode = "999999";

      let otpRecord: any = {
        id: `otp-${Date.now()}`,
        mobile: normalized,
        codeHash: crypto.createHash("sha256").update(validCode).digest("hex"),
        expiry: new Date(Date.now() + 5 * 60000),
        attempts: 0,
        purpose: "AUTH",
      };

      const mockPrisma: any = {
        profile: {
          findUnique: vi.fn(async () => ({
            id: "prof-dist-1",
            mobile,
            is_verified_imam: true,
            portal_enabled: true,
            status: "ACTIVE",
            deletedAt: null,
          })),
        },
        oTP: {
          findFirst: vi.fn(async () => (otpRecord ? { ...otpRecord } : null)),
          update: vi.fn(async ({ data }: any) => {
            otpRecord = { ...otpRecord, ...data };
            return otpRecord;
          }),
          deleteMany: vi.fn(async () => {
            otpRecord = null;
            return { count: 1 };
          }),
        },
        otpAuditLog: { create: vi.fn() },
      };

      const mockDeviceSession: any = {
        isLongGap: () => false,
        isNewDevice: async () => false,
        createSession: async () => ({ session: { id: "s1" }, token: "tok" }),
      };

      // Instance A and Instance B
      const instanceA = new OtpService(
        mockPrisma,
        mockDeviceSession,
        redisService,
      );
      const instanceB = new OtpService(
        mockPrisma,
        mockDeviceSession,
        redisService,
      );

      // Instance A: 2 failed verification attempts
      for (let i = 0; i < 2; i++) {
        await expect(
          instanceA.verifyOtp(mobile, wrongCode, "10.0.0.1", "AgentA", "AUTH"),
        ).rejects.toThrow(BadRequestException);
      }

      // Instance B: 3 failed verification attempts (total 5)
      for (let i = 0; i < 3; i++) {
        await expect(
          instanceB.verifyOtp(mobile, wrongCode, "10.0.0.2", "AgentB", "AUTH"),
        ).rejects.toThrow(BadRequestException);
      }

      // Both instances must now reject even the valid code due to lockout
      await expect(
        instanceA.verifyOtp(mobile, validCode, "10.0.0.1", "AgentA", "AUTH"),
      ).rejects.toThrow(BadRequestException);

      await expect(
        instanceB.verifyOtp(mobile, validCode, "10.0.0.2", "AgentB", "AUTH"),
      ).rejects.toThrow(BadRequestException);
    });

    it("should share OTP resend cooldown between two instances", async () => {
      const mobile = `0182${Math.floor(1000000 + Math.random() * 9000000)}`;

      const mockPrisma: any = {
        profile: {
          findUnique: vi.fn(async () => ({
            id: "prof-dist-1",
            mobile,
            is_verified_imam: true,
            portal_enabled: true,
            status: "ACTIVE",
            deletedAt: null,
          })),
        },
        oTP: {
          findFirst: vi.fn(async () => null),
          count: vi.fn(async () => 0),
          create: vi.fn(async () => ({ id: "new-otp" })),
        },
        otpAuditLog: { create: vi.fn() },
      };

      const mockDeviceSession: any = {};
      const instanceA = new OtpService(
        mockPrisma,
        mockDeviceSession,
        redisService,
      );
      const instanceB = new OtpService(
        mockPrisma,
        mockDeviceSession,
        redisService,
      );

      // Instance A dispatches OTP
      const resA = await instanceA.sendOtp(mobile, "10.0.0.1", "AUTH");
      expect(resA.message).toBe("OTP sent");

      // Instance B immediately attempts to dispatch OTP for the same mobile
      await expect(
        instanceB.sendOtp(mobile, "10.0.0.2", "AUTH"),
      ).rejects.toThrow(/Too many requests, try again later/);
    });

    it("should share chunked upload session metadata between two instances", async () => {
      const instanceA = new ResourceStorageService(redisService);
      const instanceB = new ResourceStorageService(redisService);

      const part1 = Buffer.from("%PDF-1.4\nChunk 0 data from instance A. ");
      const part2 = Buffer.from("Chunk 1 data from instance B. ");
      const expectedChecksum = crypto
        .createHash("sha256")
        .update(Buffer.concat([part1, part2]))
        .digest("hex");

      // Initiate on Instance A
      const init = await instanceA.initiateChunkedUpload({
        fileName: "shared_upload.pdf",
        fileSize: part1.length + part2.length,
        totalChunks: 2,
        mimeType: "application/pdf",
      });

      // Instance B retrieves session directly from Redis without having initiated it
      const sessionOnB = await instanceB.getSession(init.uploadId);
      expect(sessionOnB).toBeDefined();
      expect(sessionOnB?.totalChunks).toBe(2);
      expect(sessionOnB?.fileName).toBe("shared_upload.pdf");

      // Instance A uploads chunk 0, Instance B uploads chunk 1
      await instanceA.uploadChunk(init.uploadId, 0, part1);
      await instanceB.uploadChunk(init.uploadId, 1, part2);

      // Instance B completes upload
      const completed = await instanceB.completeChunkedUpload(init.uploadId);
      expect(completed.checksum).toBe(expectedChecksum);
      expect(fs.existsSync(completed.filePath)).toBe(true);

      // Session in Redis should be deleted upon completion
      const sessionAfterComplete = await instanceA.getSession(init.uploadId);
      expect(sessionAfterComplete).toBeNull();
    });

    it("should share magic link IP brute-force limit across two instances", async () => {
      const mockPrisma: any = {
        magicLink: {
          findUnique: vi.fn(async () => null),
        },
      };
      const mockDeviceSession: any = {};
      const mockOtp: any = {};

      const instanceA = new MagicLinkService(
        mockPrisma,
        mockDeviceSession,
        mockOtp,
        redisService,
      );
      const instanceB = new MagicLinkService(
        mockPrisma,
        mockDeviceSession,
        mockOtp,
        redisService,
      );

      const attackerIp = `198.51.100.${Math.floor(Math.random() * 250)}`;

      // 3 failed lookups on Instance A
      for (let i = 0; i < 3; i++) {
        const resA = await instanceA.inspectMagicLink(
          "validlengthdummytoken12345",
          attackerIp,
        );
        expect(resA.valid).toBe(false);
      }

      // 2 failed lookups on Instance B (total 5)
      for (let i = 0; i < 2; i++) {
        const resB = await instanceB.inspectMagicLink(
          "validlengthdummytoken12345",
          attackerIp,
        );
        expect(resB.valid).toBe(false);
      }

      // 6th attempt on Instance A must be blocked with 429 Brute-force protection triggered
      await expect(
        instanceA.inspectMagicLink("any-token-even-valid", attackerIp),
      ).rejects.toThrow(/Brute-force protection triggered/);

      // Instance B must also block immediately
      await expect(
        instanceB.inspectMagicLink("any-token-even-valid", attackerIp),
      ).rejects.toThrow(/Brute-force protection triggered/);
    });
  });

  describe("2. Mid-Flow API Container Restart (State Survives Process Termination)", () => {
    it("should preserve failed login count when API container terminates and restarts mid-flow", async () => {
      const adminId = `admin-restart-${Date.now()}`;
      const email = `restart-${Date.now()}@assunnah.org`;
      const passwordHash = await argon2.hash("Password123!", {
        type: argon2.argon2id,
      });

      let dbUser: any = {
        id: adminId,
        email,
        passwordHash,
        totpSecret: null,
        totpEnabled: false,
        failedLoginCount: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
        role: { name: "admin", permissions: [] },
      };

      const mockPrisma: any = {
        adminUser: {
          findUnique: vi.fn(async () => ({ ...dbUser })),
          update: vi.fn(async ({ data }: any) => {
            dbUser = { ...dbUser, ...data };
            return dbUser;
          }),
        },
      };

      const mockAudit: any = { logAction: vi.fn() };
      const mockJwt: any = { sign: vi.fn(() => "jwt") };
      const mockEnc: any = { encrypt: vi.fn(), decrypt: vi.fn() };

      // Initial Container 1
      let container1: AuthService | null = new AuthService(
        mockPrisma,
        mockAudit,
        mockJwt,
        mockEnc,
        redisService,
      );

      // 4 failed attempts on Container 1
      for (let i = 0; i < 4; i++) {
        await expect(
          container1.loginAdmin({ email, password: "Wrong" }, "127.0.0.1"),
        ).rejects.toThrow(UnauthorizedException);
      }
      expect(dbUser.failedLoginCount).toBe(4);

      // SIMULATE CONTAINER RESTART: Container 1 is terminated and garbage collected
      container1 = null;

      // Container 2 boots up freshly from scratch, reconnecting to the persistent Redis
      const container2 = new AuthService(
        mockPrisma,
        mockAudit,
        mockJwt,
        mockEnc,
        new RedisService(),
      );

      // 5th attempt on Container 2 -> must immediately trigger lockout because previous 4 survived in Redis!
      await expect(
        container2.loginAdmin({ email, password: "Wrong" }, "127.0.0.1"),
      ).rejects.toThrow(/Account is temporarily locked/);
      expect(dbUser.failedLoginCount).toBe(5);
    });

    it("should preserve chunked upload session and allow completion after API container restart mid-flow", async () => {
      const part1 = Buffer.from(
        "%PDF-1.4\nFirst part uploaded before container crash. ",
      );
      const part2 = Buffer.from(
        "Second part uploaded after container recovery.",
      );
      const expectedChecksum = crypto
        .createHash("sha256")
        .update(Buffer.concat([part1, part2]))
        .digest("hex");

      // Container 1 starts upload
      let container1: ResourceStorageService | null =
        new ResourceStorageService(redisService);
      const init = await container1.initiateChunkedUpload({
        fileName: "resilient_upload.pdf",
        fileSize: part1.length + part2.length,
        totalChunks: 2,
        mimeType: "application/pdf",
      });

      await container1.uploadChunk(init.uploadId, 0, part1);

      // SIMULATE MID-FLOW CONTAINER CRASH: in-memory maps wiped
      container1 = null;

      // Container 2 boots up after restart
      const container2 = new ResourceStorageService(new RedisService());

      // Container 2 recovers session from Redis
      const session = await container2.getSession(init.uploadId);
      expect(session).toBeDefined();
      expect(session?.fileName).toBe("resilient_upload.pdf");

      // Upload remaining chunk and complete
      await container2.uploadChunk(init.uploadId, 1, part2);
      const completed = await container2.completeChunkedUpload(init.uploadId);

      expect(completed.checksum).toBe(expectedChecksum);
      expect(fs.readFileSync(completed.filePath, "utf-8")).toBe(
        "%PDF-1.4\nFirst part uploaded before container crash. Second part uploaded after container recovery.",
      );
    });
  });
});
