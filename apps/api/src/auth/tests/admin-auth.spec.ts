import { describe, it, expect, beforeEach, vi } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import {
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ThrottlerModule } from "@nestjs/throttler";
import { AuthService } from "../auth.service";
import { AuthController } from "../auth.controller";
import { EncryptionService } from "../encryption.service";
import { JwtStrategy } from "../jwt.strategy";
import { RolesGuard } from "../roles.guard";
import { CsrfGuard } from "../csrf.guard";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../audit/audit.service";
import { RedisService } from "../../common/redis/redis.service";
import * as argon2 from "argon2";
import { generateSync, generateSecret } from "otplib";

describe("Admin Authentication & TOTP Regression Suite", () => {
  let module: TestingModule;
  let authService: AuthService;
  let authController: AuthController;
  let auditService: AuditService;
  let jwtService: JwtService;
  let encryptionService: EncryptionService;
  let csrfGuard: CsrfGuard;
  let rolesGuard: RolesGuard;

  // In-memory state for deterministic regression tests
  let adminUsersDb: Map<string, any>;
  let auditLogsDb: any[];

  const testEmail = "admin@assunnah.org";
  const testPassword = "StrongAdminPassword!2026";
  const testAdminId = "admin-user-uuid-1234";

  beforeEach(async () => {
    adminUsersDb = new Map();
    auditLogsDb = [];

    const passwordHash = await argon2.hash(testPassword, {
      type: argon2.argon2id,
    });

    // Seed test admin user
    adminUsersDb.set(testAdminId, {
      id: testAdminId,
      email: testEmail,
      passwordHash,
      totpSecret: null,
      totpEnabled: false,
      failedLoginCount: 0,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      roleId: "role-super-admin",
      role: {
        id: "role-super-admin",
        name: "super_admin",
        permissions: [
          { name: "admin" },
          { name: "super_admin" },
          { name: "EXPORT_SENSITIVE" },
        ],
      },
    });

    const mockPrisma = {
      adminUser: {
        findUnique: vi
          .fn()
          .mockImplementation(
            ({ where }: { where: { email?: string; id?: string } }) => {
              if (where.email) {
                for (const user of adminUsersDb.values()) {
                  if (user.email.toLowerCase() === where.email.toLowerCase()) {
                    return Promise.resolve(user);
                  }
                }
                return Promise.resolve(null);
              }
              if (where.id) {
                return Promise.resolve(adminUsersDb.get(where.id) || null);
              }
              return Promise.resolve(null);
            },
          ),
        update: vi
          .fn()
          .mockImplementation(
            ({ where, data }: { where: { id: string }; data: any }) => {
              const user = adminUsersDb.get(where.id);
              if (!user) throw new Error("User not found");
              const updated = { ...user, ...data };
              adminUsersDb.set(where.id, updated);
              return Promise.resolve(updated);
            },
          ),
        findMany: vi.fn().mockImplementation(() => {
          return Promise.resolve(Array.from(adminUsersDb.values()));
        }),
        findFirst: vi.fn().mockImplementation(() => {
          return Promise.resolve(Array.from(adminUsersDb.values())[0] || null);
        }),
        upsert: vi
          .fn()
          .mockImplementation(
            ({ where, create }: { where: any; create: any }) => {
              const existing = Array.from(adminUsersDb.values()).find(
                (u) => u.email === where.email,
              );
              if (existing) return Promise.resolve(existing);
              const created = {
                id: "system-admin-id",
                isActive: true,
                ...create,
              };
              adminUsersDb.set(created.id, created);
              return Promise.resolve(created);
            },
          ),
      },
      auditLog: {
        create: vi.fn().mockImplementation(({ data }: { data: any }) => {
          const log = {
            id: `log-${Date.now()}-${Math.random()}`,
            createdAt: new Date(),
            ...data,
          };
          auditLogsDb.push(log);
          return Promise.resolve(log);
        }),
        findMany: vi.fn().mockImplementation(({ where }: { where?: any }) => {
          let list = auditLogsDb;
          if (where?.adminId) {
            list = list.filter((l) => l.adminId === where.adminId);
          }
          return Promise.resolve(list);
        }),
        findFirst: vi.fn().mockImplementation(({ where }: { where?: any }) => {
          let list = auditLogsDb;
          if (where?.adminId) {
            list = list.filter((l) => l.adminId === where.adminId);
          }
          if (where?.action) {
            list = list.filter((l) => l.action === where.action);
          }
          return Promise.resolve(list[list.length - 1] || null);
        }),
      },
      role: {
        upsert: vi
          .fn()
          .mockResolvedValue({ id: "role-super-admin", name: "super_admin" }),
      },
    };

    module = await Test.createTestingModule({
      imports: [
        PassportModule,
        ThrottlerModule.forRoot([{ name: "ip", ttl: 60000, limit: 100 }]),
        JwtModule.register({
          secret: "test-admin-secret-key-for-vitest",
          signOptions: { expiresIn: "15m" },
        }),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        JwtStrategy,
        EncryptionService,
        CsrfGuard,
        RolesGuard,
        { provide: PrismaService, useValue: mockPrisma },
        {
          provide: RedisService,
          useValue: new RedisService({ useMemoryOnly: true }),
        },
        AuditService,
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
    authController = module.get<AuthController>(AuthController);
    auditService = module.get<AuditService>(AuditService);
    jwtService = module.get<JwtService>(JwtService);
    encryptionService = module.get<EncryptionService>(EncryptionService);
    csrfGuard = module.get<CsrfGuard>(CsrfGuard);
    rolesGuard = module.get<RolesGuard>(RolesGuard);

    await authService.onModuleInit();
  });

  // 1. Wrong Password & Constant-Time Behaviour
  describe("1. Wrong Password & Constant-Time Error Handling", () => {
    it("should reject wrong password with 401 and increment failedLoginCount", async () => {
      await expect(
        authService.loginAdmin({
          email: testEmail,
          password: "WrongPassword123",
        }),
      ).rejects.toThrow(UnauthorizedException);

      const user = adminUsersDb.get(testAdminId);
      expect(user.failedLoginCount).toBe(1);

      // Verify audit log
      const failedAudit = auditLogsDb.find(
        (l) => l.adminId === testAdminId && l.action === "ADMIN_LOGIN_FAILED",
      );
      expect(failedAudit).toBeDefined();
    });

    it("should return identical error message for non-existent email and wrong password", async () => {
      let nonExistentErrorMsg = "";
      let wrongPassErrorMsg = "";

      try {
        await authService.loginAdmin({
          email: "non-existent-user@assunnah.org",
          password: "AnyPassword123",
        });
      } catch (err: any) {
        nonExistentErrorMsg = err.message;
      }

      try {
        await authService.loginAdmin({
          email: testEmail,
          password: "WrongPassword123",
        });
      } catch (err: any) {
        wrongPassErrorMsg = err.message;
      }

      expect(nonExistentErrorMsg).toBe("Invalid email or password");
      expect(wrongPassErrorMsg).toBe("Invalid email or password");
      expect(nonExistentErrorMsg).toEqual(wrongPassErrorMsg);
    });
  });

  // 2. Lockout after 5 Failed Tries
  describe("2. Account Lockout After 5 Consecutive Failed Tries", () => {
    it("should lock account for 15 minutes after 5 failed attempts", async () => {
      for (let i = 1; i <= 4; i++) {
        await expect(
          authService.loginAdmin({ email: testEmail, password: "BadPassword" }),
        ).rejects.toThrow("Invalid email or password");

        const u = adminUsersDb.get(testAdminId);
        expect(u.failedLoginCount).toBe(i);
        expect(u.lockedUntil).toBeNull();
      }

      // 5th failed attempt triggers lockout
      await expect(
        authService.loginAdmin({ email: testEmail, password: "BadPassword" }),
      ).rejects.toThrow(/temporarily locked/i);

      const lockedUser = adminUsersDb.get(testAdminId);
      expect(lockedUser.failedLoginCount).toBe(5);
      expect(lockedUser.lockedUntil).toBeDefined();
      expect(lockedUser.lockedUntil.getTime()).toBeGreaterThan(
        Date.now() + 14 * 60 * 1000,
      );

      // Verify lockout audit entry
      const lockoutAudit = auditLogsDb.find(
        (l) => l.adminId === testAdminId && l.action === "ADMIN_LOCKOUT",
      );
      expect(lockoutAudit).toBeDefined();
      expect(lockoutAudit.details.failedLoginCount).toBe(5);

      // 6th attempt (even with CORRECT password) is blocked immediately due to active lockout
      await expect(
        authService.loginAdmin({ email: testEmail, password: testPassword }),
      ).rejects.toThrow(/temporarily locked/i);
    });

    it("should reset failedLoginCount and allow fresh attempts after 15m lockout period expires", async () => {
      // Manually set lockedUntil in the past (lockout has expired)
      const pastLockout = new Date(Date.now() - 60 * 1000);
      adminUsersDb.set(testAdminId, {
        ...adminUsersDb.get(testAdminId),
        failedLoginCount: 5,
        lockedUntil: pastLockout,
      });

      // User tries wrong password once after expiration
      await expect(
        authService.loginAdmin({
          email: testEmail,
          password: "WrongPasswordAfterExpiration",
        }),
      ).rejects.toThrow("Invalid email or password");

      // User should NOT be re-locked; counter should be 1 (fresh slate of 5 attempts)
      const user = adminUsersDb.get(testAdminId);
      expect(user.failedLoginCount).toBe(1);
      expect(user.lockedUntil).toBeNull();
    });
  });

  // 3. TOTP Setup, Encryption at Rest, and Required TOTP on Login
  describe("3. TOTP Flow, Encryption at Rest, and Login Enforcement", () => {
    it("should generate TOTP setup and store encrypted secret at rest", async () => {
      const setup = await authService.setupTotp(testAdminId);
      expect(setup.secret).toBeDefined();
      expect(setup.otpauthUri).toContain(encodeURIComponent(testEmail));
      expect(setup.qrCode).toMatch(/^data:image\/png;base64,/);

      // Inspect DB row to verify secret is encrypted at rest (not stored plain)
      const userInDb = adminUsersDb.get(testAdminId);
      expect(userInDb.totpSecret).toBeDefined();
      expect(userInDb.totpSecret).not.toEqual(setup.secret);
      expect(userInDb.totpSecret).toContain(":"); // iv:authTag:encrypted

      // Verify decrypted secret matches original
      const decrypted = encryptionService.decrypt(userInDb.totpSecret);
      expect(decrypted).toBe(setup.secret);
    });

    it("should verify TOTP code and enable TOTP on user", async () => {
      const setup = await authService.setupTotp(testAdminId);
      const validCode = generateSync({ secret: setup.secret });

      // Bad code should fail
      await expect(
        authService.verifyTotpSetup(testAdminId, "000000"),
      ).rejects.toThrow(BadRequestException);

      // Good code should succeed and set totpEnabled = true
      const result = await authService.verifyTotpSetup(testAdminId, validCode);
      expect(result.success).toBe(true);

      const user = adminUsersDb.get(testAdminId);
      expect(user.totpEnabled).toBe(true);

      const audit = auditLogsDb.find(
        (l) => l.adminId === testAdminId && l.action === "ADMIN_TOTP_ENABLED",
      );
      expect(audit).toBeDefined();
    });

    it("should require TOTP code when totpEnabled is true and login with valid code", async () => {
      const setup = await authService.setupTotp(testAdminId);
      const validCode = generateSync({ secret: setup.secret });
      await authService.verifyTotpSetup(testAdminId, validCode);

      // Login without TOTP code returns requireTotp: true
      const promptResult = await authService.loginAdmin({
        email: testEmail,
        password: testPassword,
      });
      expect(promptResult.requireTotp).toBe(true);
      expect(promptResult.accessToken).toBeUndefined();

      // Login with invalid TOTP code fails
      await expect(
        authService.loginAdmin({
          email: testEmail,
          password: testPassword,
          code: "000000",
        }),
      ).rejects.toThrow(/Invalid TOTP code/);

      // Login with valid TOTP code succeeds
      const currentCode = generateSync({ secret: setup.secret });
      const loginResult = await authService.loginAdmin({
        email: testEmail,
        password: testPassword,
        code: currentCode,
      });

      expect(loginResult.success).toBe(true);
      expect(loginResult.accessToken).toBeDefined();
      expect(loginResult.csrfToken).toBeDefined();
      expect(loginResult.user?.email).toBe(testEmail);
      expect(loginResult.user?.role).toBe("super_admin");

      // Verify counters reset and lastLoginAt updated
      const updatedUser = adminUsersDb.get(testAdminId);
      expect(updatedUser.failedLoginCount).toBe(0);
      expect(updatedUser.lastLoginAt).toBeDefined();
    });

    it("should indicate requireTotpSetup: true for freshly seeded admin with totpEnabled: false", async () => {
      const result = await authService.loginAdmin({
        email: testEmail,
        password: testPassword,
      });

      expect(result.success).toBe(true);
      expect(result.requireTotpSetup).toBe(true);
      expect(result.accessToken).toBeDefined();
    });

    it("should accept TOTP token with +/- 30s clock drift tolerance (RFC 6238)", async () => {
      const secret = authService.generateTOTPSecret();
      const nowSec = Math.floor(Date.now() / 1000);

      // Token generated 25 seconds ago (within 30s tolerance)
      const tokenPast = generateSync({ secret, epoch: nowSec - 25 });
      expect(authService.verifyTOTP(tokenPast, secret)).toBe(true);

      // Token generated 25 seconds into future (within 30s tolerance)
      const tokenFuture = generateSync({ secret, epoch: nowSec + 25 });
      expect(authService.verifyTOTP(tokenFuture, secret)).toBe(true);

      // Token generated 90 seconds ago (outside tolerance)
      const tokenWayPast = generateSync({ secret, epoch: nowSec - 90 });
      expect(authService.verifyTOTP(tokenWayPast, secret)).toBe(false);
    });
  });

  // 4. Session Expiration & Role Extraction
  describe("4. Session Expiration & Role Extraction", () => {
    it("should reject expired access token in Jwt verification and RolesGuard", async () => {
      const expiredToken = jwtService.sign(
        {
          sub: testAdminId,
          email: testEmail,
          role: "admin",
          permissions: ["admin"],
        },
        { expiresIn: "-1s" },
      );

      // 1. Verify that standard JWT verification rejects expired token
      expect(() => {
        jwtService.verify(expiredToken);
      }).toThrow();

      // 2. Verify that RolesGuard rejects request with expired token
      const mockContext: any = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({
            headers: { authorization: `Bearer ${expiredToken}` },
          }),
        }),
      };
      const reflector = (rolesGuard as any).reflector;
      vi.spyOn(reflector, "getAllAndOverride").mockReturnValue(["admin"]);
      const canActivate = rolesGuard.canActivate(mockContext);
      expect(canActivate).toBe(false);
    });

    it("should correctly extract role and permissions in JwtStrategy.validate", async () => {
      const strategy = module.get<JwtStrategy>(JwtStrategy);
      const payload = {
        sub: testAdminId,
        email: testEmail,
        username: testEmail,
        role: "super_admin",
        permissions: ["admin", "super_admin", "EXPORT_SENSITIVE"],
      };

      const user = await strategy.validate(payload);
      expect(user.userId).toBe(testAdminId);
      expect(user.role).toBe("super_admin");
      expect(user.permissions).toContain("EXPORT_SENSITIVE");
    });

    it("should reject trainee role in JwtStrategy", async () => {
      const strategy = module.get<JwtStrategy>(JwtStrategy);
      await expect(
        strategy.validate({ sub: "123", role: "trainee" }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  // 5. Logout & Session Invalidation
  describe("5. Logout & Session Invalidation", () => {
    it("should clear cookies and write logout audit log", async () => {
      const clearedCookies: string[] = [];
      const res: any = {
        clearCookie: (name: string) => clearedCookies.push(name),
      };
      const req: any = {
        user: { userId: testAdminId, email: testEmail },
      };

      const result = await authController.logout(req, res);
      expect(result.success).toBe(true);
      expect(clearedCookies).toContain("admin_token");
      expect(clearedCookies).toContain("admin_csrf_token");

      const logoutAudit = auditLogsDb.find(
        (l) => l.adminId === testAdminId && l.action === "ADMIN_LOGOUT",
      );
      expect(logoutAudit).toBeDefined();
    });
  });

  // 6. CSRF Protection for Cookie Mutations
  describe("6. CSRF Protection for Cookie-Authenticated Mutations", () => {
    it("should block mutation when cookie token is present but CSRF token is missing", () => {
      const mockContext: any = {
        switchToHttp: () => ({
          getRequest: () => ({
            method: "POST",
            url: "/admin/update-profile",
            cookies: { admin_token: "valid.jwt.token" },
            headers: {},
          }),
        }),
      };

      expect(() => csrfGuard.canActivate(mockContext)).toThrow(
        ForbiddenException,
      );
    });

    it("should block mutation when CSRF token does not match cookie", () => {
      const mockContext: any = {
        switchToHttp: () => ({
          getRequest: () => ({
            method: "POST",
            url: "/admin/update-profile",
            cookies: {
              admin_token: "valid.jwt.token",
              admin_csrf_token: "secret-csrf-value-abc",
            },
            headers: {
              "x-csrf-token": "wrong-csrf-value-xyz",
            },
          }),
        }),
      };

      expect(() => csrfGuard.canActivate(mockContext)).toThrow(
        ForbiddenException,
      );
    });

    it("should allow mutation when CSRF header matches cookie", () => {
      const mockContext: any = {
        switchToHttp: () => ({
          getRequest: () => ({
            method: "POST",
            url: "/admin/update-profile",
            cookies: {
              admin_token: "valid.jwt.token",
              admin_csrf_token: "secret-csrf-value-abc",
            },
            headers: {
              "x-csrf-token": "secret-csrf-value-abc",
            },
          }),
        }),
      };

      expect(csrfGuard.canActivate(mockContext)).toBe(true);
    });

    it("should bypass CSRF check for Bearer token requests", () => {
      const mockContext: any = {
        switchToHttp: () => ({
          getRequest: () => ({
            method: "POST",
            url: "/admin/update-profile",
            headers: {
              authorization: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
            },
          }),
        }),
      };

      expect(csrfGuard.canActivate(mockContext)).toBe(true);
    });
  });

  // 7. Audit Log Completeness
  describe("7. Comprehensive Audit Log Records", () => {
    it("should record login, failed login, lockout, TOTP setup, TOTP enabled and logout events", async () => {
      // 1. Failed login
      await expect(
        authService.loginAdmin({ email: testEmail, password: "Wrong" }),
      ).rejects.toThrow();

      // 2. Setup TOTP
      const setup = await authService.setupTotp(testAdminId);
      const code = generateSync({ secret: setup.secret });

      // 3. Verify TOTP
      await authService.verifyTotpSetup(testAdminId, code);

      // 4. Successful login
      const currentCode = generateSync({ secret: setup.secret });
      await authService.loginAdmin({
        email: testEmail,
        password: testPassword,
        code: currentCode,
      });

      // 5. Logout
      await authService.logout(testAdminId, testEmail);

      const actions = auditLogsDb.map((l) => l.action);
      expect(actions).toContain("ADMIN_LOGIN_FAILED");
      expect(actions).toContain("ADMIN_TOTP_SETUP");
      expect(actions).toContain("ADMIN_TOTP_ENABLED");
      expect(actions).toContain("ADMIN_LOGIN_SUCCESS");
      expect(actions).toContain("ADMIN_LOGOUT");
    });
  });

  // 8. Controller Cookie Issuance on Login
  describe("8. Controller Cookie Issuance on Login", () => {
    it("should set httpOnly admin_token cookie and admin_csrf_token cookie on successful login", async () => {
      const cookiesSet: Record<string, any> = {};
      const mockRes: any = {
        cookie: (name: string, val: any, opts: any) => {
          cookiesSet[name] = { val, opts };
        },
      };

      const result = await authController.login(
        { email: testEmail, password: testPassword },
        "127.0.0.1",
        mockRes,
      );

      expect(result.success).toBe(true);
      expect(cookiesSet["admin_token"]).toBeDefined();
      expect(cookiesSet["admin_token"].opts.httpOnly).toBe(true);
      expect(cookiesSet["admin_token"].opts.sameSite).toBe("lax");
      expect(cookiesSet["admin_csrf_token"]).toBeDefined();
      expect(cookiesSet["admin_csrf_token"].opts.httpOnly).toBe(false);
    });
  });
});
