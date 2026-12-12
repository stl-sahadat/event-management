// Module: Auth Service
// Purpose: Administrative authentication service using Argon2id, TOTP 2FA, session management and audit logging
// Key Features: Lockout protection, constant-time verification, encrypted TOTP secrets, CSRF and JWT cookie issuance

import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as argon2 from "argon2";
import * as crypto from "crypto";
import { generateSecret, verifySync, generateURI } from "otplib";
import * as QRCode from "qrcode";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { EncryptionService } from "./encryption.service";
import { RedisService } from "../common/redis/redis.service";

export interface AdminLoginDto {
  email: string;
  password: string;
  code?: string;
  totpCode?: string;
}

export interface AdminLoginResult {
  success: boolean;
  accessToken?: string;
  csrfToken?: string;
  requireTotp?: boolean;
  requireTotpSetup?: boolean;
  mustChangePassword?: boolean;
  message?: string;
  user?: {
    id: string;
    email: string;
    role: string;
    permissions: string[];
    lastLoginAt?: Date | null;
  };
}

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash: string =
    "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$RdescudvJCsgqlfreWBrcExojqPRoqOmjhWDNbgTqjc";

  private redisService: RedisService;

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private jwtService: JwtService,
    private encryptionService: EncryptionService,
    @Optional() redisService?: RedisService,
  ) {
    this.redisService = redisService || new RedisService();
  }

  async onModuleInit() {
    // Pre-calculate dummy Argon2id hash for constant-time email enumeration resistance
    try {
      this.dummyHash = await argon2.hash(
        "as-sunnah-timing-dummy-password-string",
        {
          type: argon2.argon2id,
        },
      );
    } catch {
      this.dummyHash =
        "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$RdescudvJCsgqlfreWBrcExojqPRoqOmjhWDNbgTqjc";
    }
  }

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  async verifyPassword(password: string, hash: string): Promise<boolean> {
    return argon2.verify(hash, password);
  }

  generateTOTPSecret(): string {
    return generateSecret();
  }

  verifyTOTP(token: string, secret: string): boolean {
    const res = verifySync({ token, secret, epochTolerance: 30 });
    return Boolean(res?.valid);
  }

  async loginAdmin(
    dto: AdminLoginDto,
    ipAddress?: string,
  ): Promise<AdminLoginResult> {
    const email = (dto.email || "").trim().toLowerCase();
    const password = dto.password || "";
    const totpToken = dto.code || dto.totpCode;

    const admin = await this.prisma.adminUser.findUnique({
      where: { email },
      include: {
        role: {
          include: {
            permissions: true,
          },
        },
      },
    });

    // 1. Constant-time check if user does not exist or has no passwordHash
    if (!admin || !admin.passwordHash) {
      if (this.dummyHash) {
        await argon2.verify(this.dummyHash, password).catch(() => false);
      }
      await this.auditService.logAction("system", "ADMIN_LOGIN_FAILED", {
        email,
        ipAddress,
        reason: "Unknown user or unconfigured credentials",
      });
      throw new UnauthorizedException("Invalid email or password");
    }

    // 2. Check account lockout status (backed by Redis with DB fallback)
    const now = new Date();
    const userLockKey = `auth:locked:user:${admin.id}`;
    const userAttemptsKey = `auth:failed_login:user:${admin.id}`;

    // If DB explicitly records an expired lockout, clear Redis lock and attempts
    if (admin.lockedUntil && admin.lockedUntil <= now) {
      admin.failedLoginCount = 0;
      admin.failedLoginAttempts = 0;
      admin.lockedUntil = null;
      await this.redisService.del(userAttemptsKey);
      await this.redisService.del(userLockKey);
      await this.prisma.adminUser.update({
        where: { id: admin.id },
        data: {
          failedLoginCount: 0,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
    }

    const redisLockTtl = await this.redisService.ttl(userLockKey);
    const isLocked =
      redisLockTtl > 0 || (admin.lockedUntil && admin.lockedUntil > now);

    if (isLocked) {
      const remainingMinutes =
        redisLockTtl > 0
          ? Math.ceil(redisLockTtl / 60)
          : Math.ceil(
              (admin.lockedUntil!.getTime() - now.getTime()) / (60 * 1000),
            );
      await this.auditService.logAction(admin.id, "ADMIN_LOCKOUT_ATTEMPT", {
        email: admin.email,
        ipAddress,
        lockedUntil:
          admin.lockedUntil || new Date(Date.now() + redisLockTtl * 1000),
        remainingMinutes,
      });
      throw new UnauthorizedException(
        `Account is temporarily locked. Please try again in ${remainingMinutes} minute(s).`,
      );
    }

    // 3. Verify Argon2id password
    const passwordValid = await argon2.verify(admin.passwordHash, password);
    if (!passwordValid) {
      const redisCount = await this.redisService.incr(userAttemptsKey, 15 * 60);
      const newCount = Math.max(redisCount, (admin.failedLoginCount || 0) + 1);
      admin.failedLoginCount = newCount;
      admin.failedLoginAttempts = newCount;

      let lockedUntil: Date | null = null;
      if (newCount >= 5) {
        await this.redisService.set(userLockKey, "1", 15 * 60);
        lockedUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
        admin.lockedUntil = lockedUntil;
        await this.prisma.adminUser.update({
          where: { id: admin.id },
          data: {
            failedLoginCount: newCount,
            failedLoginAttempts: newCount,
            lockedUntil,
          },
        });
        await this.auditService.logAction(admin.id, "ADMIN_LOCKOUT", {
          email: admin.email,
          ipAddress,
          failedLoginCount: newCount,
          lockedUntil,
          reason: "Exceeded 5 failed login attempts",
        });
        throw new UnauthorizedException(
          "Account is temporarily locked for 15 minutes due to 5 consecutive failed login attempts.",
        );
      } else {
        await this.prisma.adminUser.update({
          where: { id: admin.id },
          data: {
            failedLoginCount: newCount,
            failedLoginAttempts: newCount,
          },
        });
        await this.auditService.logAction(admin.id, "ADMIN_LOGIN_FAILED", {
          email: admin.email,
          ipAddress,
          failedLoginCount: newCount,
        });
        throw new UnauthorizedException("Invalid email or password");
      }
    }

    // 4. Password verified! Check active status and TOTP requirement
    if (admin.isActive === false) {
      await this.auditService.logAction(admin.id, "ADMIN_LOGIN_DISABLED", {
        email: admin.email,
        ipAddress,
      });
      throw new UnauthorizedException(
        "অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। অনুগ্রহ করে সুপার অ্যাডমিনের সাথে যোগাযোগ করুন।",
      );
    }

    if (admin.totpEnabled) {
      if (!totpToken) {
        await this.auditService.logAction(
          admin.id,
          "ADMIN_LOGIN_TOTP_REQUIRED",
          {
            email: admin.email,
            ipAddress,
          },
        );
        return {
          success: false,
          requireTotp: true,
          message: "TOTP code required",
        };
      }

      // Verify provided TOTP code
      const decryptedSecret = this.encryptionService.decrypt(
        admin.totpSecret || "",
      );
      const validTotp = this.verifyTOTP(totpToken, decryptedSecret);
      if (!validTotp) {
        const redisCount = await this.redisService.incr(
          userAttemptsKey,
          15 * 60,
        );
        const newCount = Math.max(
          redisCount,
          (admin.failedLoginCount || 0) + 1,
        );
        admin.failedLoginCount = newCount;
        admin.failedLoginAttempts = newCount;

        let lockedUntil: Date | null = null;
        if (newCount >= 5) {
          await this.redisService.set(userLockKey, "1", 15 * 60);
          lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
          admin.lockedUntil = lockedUntil;
          await this.prisma.adminUser.update({
            where: { id: admin.id },
            data: {
              failedLoginCount: newCount,
              failedLoginAttempts: newCount,
              lockedUntil,
            },
          });
          await this.auditService.logAction(admin.id, "ADMIN_LOCKOUT", {
            email: admin.email,
            ipAddress,
            failedLoginCount: newCount,
            lockedUntil,
            reason: "Exceeded 5 failed login attempts with invalid TOTP",
          });
          throw new UnauthorizedException(
            "Account is temporarily locked for 15 minutes.",
          );
        } else {
          await this.prisma.adminUser.update({
            where: { id: admin.id },
            data: { failedLoginCount: newCount, failedLoginAttempts: newCount },
          });
          await this.auditService.logAction(admin.id, "ADMIN_LOGIN_FAILED", {
            email: admin.email,
            ipAddress,
            reason: "Invalid TOTP code",
          });
          throw new UnauthorizedException("Invalid TOTP code");
        }
      }
    }

    // 5. Successful login! Reset counters in Redis and DB, update lastLoginAt
    await this.redisService.del(userAttemptsKey);
    await this.redisService.del(userLockKey);
    admin.failedLoginCount = 0;
    admin.failedLoginAttempts = 0;
    admin.lockedUntil = null;
    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        failedLoginCount: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    return this.issueAdminSession(admin, ipAddress, "ADMIN_LOGIN_SUCCESS");
  }

  private async issueAdminSession(
    admin: {
      id: string;
      email: string;
      totpEnabled: boolean;
      mustChangePassword?: boolean | null;
      tokenVersion?: number | null;
      role?: {
        name?: string | null;
        permissions?: Array<{ name: string }>;
      } | null;
    },
    ipAddress: string | undefined,
    auditAction: string,
  ) {
    const permissions = admin.role?.permissions?.map((p) => p.name) || [];
    const roleName = admin.role?.name || "admin";

    const tokenPayload = {
      sub: admin.id,
      email: admin.email,
      username: admin.email,
      role: roleName,
      permissions,
      tokenVersion: admin.tokenVersion ?? 1,
    };

    // Admin session access token: 24 hours
    const accessToken = this.jwtService.sign(tokenPayload, {
      expiresIn: "24h",
    });
    const csrfToken = crypto.randomBytes(32).toString("hex");

    await this.auditService.logAction(admin.id, auditAction, {
      email: admin.email,
      ipAddress,
      totpUsed: admin.totpEnabled,
      role: roleName,
    });

    return {
      success: true,
      accessToken,
      csrfToken,
      requireTotpSetup: !admin.totpEnabled,
      mustChangePassword: Boolean(admin.mustChangePassword),
      user: {
        id: admin.id,
        email: admin.email,
        role: roleName,
        permissions,
        lastLoginAt: new Date(),
      },
    };
  }

  async demoLoginAdmin(ipAddress: string) {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.ENABLE_DEMO_ADMIN_LOGIN !== "true"
    ) {
      throw new ForbiddenException("Demo admin login is disabled");
    }

    const demoEmail = (
      process.env.ADMIN_SEED_EMAIL || "admin@assunnah.org"
    ).toLowerCase();

    const admin = await this.prisma.adminUser.findUnique({
      where: { email: demoEmail },
      include: {
        role: {
          include: { permissions: true },
        },
      },
    });

    if (!admin || !admin.isActive) {
      throw new UnauthorizedException("Demo admin account is not available");
    }

    const session = await this.issueAdminSession(
      admin,
      ipAddress,
      "ADMIN_DEMO_LOGIN",
    );
    return {
      ...session,
      requireTotpSetup: false,
      mustChangePassword: false,
    };
  }

  async setupTotp(
    adminId: string,
  ): Promise<{ secret: string; otpauthUri: string; qrCode: string }> {
    const admin = await this.prisma.adminUser.findUnique({
      where: { id: adminId },
    });
    if (!admin) {
      throw new UnauthorizedException("Admin user not found");
    }

    const secret = this.generateTOTPSecret();
    const encryptedSecret = this.encryptionService.encrypt(secret);

    // Save encrypted secret; keep totpEnabled = false until user verifies with verify endpoint
    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        totpSecret: encryptedSecret,
      },
    });

    const otpauthUri = generateURI({
      label: admin.email,
      issuer: "As-Sunnah Foundation",
      secret,
    });

    const qrCode = await QRCode.toDataURL(otpauthUri);

    await this.auditService.logAction(admin.id, "ADMIN_TOTP_SETUP", {
      email: admin.email,
    });

    return { secret, otpauthUri, qrCode };
  }

  async verifyTotpSetup(
    adminId: string,
    code: string,
  ): Promise<{ success: boolean; message: string }> {
    const admin = await this.prisma.adminUser.findUnique({
      where: { id: adminId },
    });
    if (!admin || !admin.totpSecret) {
      throw new BadRequestException("TOTP setup has not been initiated");
    }

    const plainSecret = this.encryptionService.decrypt(admin.totpSecret);
    const valid = this.verifyTOTP(code, plainSecret);
    if (!valid) {
      await this.auditService.logAction(admin.id, "ADMIN_TOTP_VERIFY_FAILED", {
        email: admin.email,
      });
      throw new BadRequestException("Invalid TOTP verification code");
    }

    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        totpEnabled: true,
      },
    });

    await this.auditService.logAction(admin.id, "ADMIN_TOTP_ENABLED", {
      email: admin.email,
    });

    return { success: true, message: "TOTP 2FA enabled successfully" };
  }

  async changeOwnPassword(
    adminId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ success: boolean; totpEnabled: boolean }> {
    const admin = await this.prisma.adminUser.findUnique({
      where: { id: adminId },
    });
    if (!admin || !admin.passwordHash) {
      throw new UnauthorizedException("Admin user not found");
    }

    const valid = await this.verifyPassword(
      currentPassword,
      admin.passwordHash,
    );
    if (!valid) {
      await this.auditService.logAction(
        admin.id,
        "ADMIN_PASSWORD_CHANGE_FAILED",
        {
          email: admin.email,
        },
      );
      throw new BadRequestException("বর্তমান পাসওয়ার্ড সঠিক নয়");
    }

    const newHash = await this.hashPassword(newPassword);
    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
      },
    });

    await this.auditService.logAction(admin.id, "ADMIN_PASSWORD_CHANGED", {
      email: admin.email,
    });

    return { success: true, totpEnabled: admin.totpEnabled };
  }

  async logout(
    adminId: string,
    email?: string,
  ): Promise<{ success: boolean; message: string }> {
    await this.auditService.logAction(adminId || "system", "ADMIN_LOGOUT", {
      email,
    });
    return { success: true, message: "Logged out successfully" };
  }
}
