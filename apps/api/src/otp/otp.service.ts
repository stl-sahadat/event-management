// Module: OTP Service
// Purpose: Multi-purpose OTP lifecycle, throttling, rate-limiting, and security audit
// Key Features: 60s cooldown, hourly/IP throttle, 5-attempt lockout, multi-purpose validation, Magic Links

import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  ServiceUnavailableException,
  Optional,
  Inject,
  Logger,
  forwardRef,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { DeviceSessionService } from "../trainee/device-session.service";
import { RedisService } from "../common/redis/redis.service";
import { NotificationService } from "../notification/notification.service";
import {
  appendDurableFallbackLog,
  retryAsync,
} from "../common/utils/retry.util";
import { normalizeMobile } from "@as-sunnah/shared";
import * as crypto from "crypto";

export type OtpPurpose =
  "AUTH" | "AUTOFILL" | "STEP_UP" | "NUMBER_CHANGE_OLD" | "NUMBER_CHANGE_NEW";

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private redisService: RedisService;

  constructor(
    private prisma: PrismaService,
    private deviceSessionService: DeviceSessionService,
    @Optional() redisService?: RedisService,
    @Optional()
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService,
  ) {
    this.redisService = redisService || new RedisService();
  }

  /**
   * Returns true if the profile is active, non-deleted, and has portal access enabled.
   */
  private isPortalEnabledProfile(
    profile: {
      portal_enabled?: boolean | null;
      status?: string | null;
      deletedAt?: Date | null;
    } | null,
  ): boolean {
    return Boolean(
      profile &&
      profile.portal_enabled &&
      profile.status === "ACTIVE" &&
      !profile.deletedAt,
    );
  }

  /**
   * Ensures the mobile belongs to an active, portal-enabled profile before issuing a session.
   */
  private async assertPortalEnabled(normalizedMobile: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { mobile: normalizedMobile },
    });

    if (!this.isPortalEnabledProfile(profile)) {
      throw new ForbiddenException(
        "নন-রেজিস্টার্ড: আপনার নম্বরটি অনুমোদিত ট্রেইনি পোর্টাল তালিকায় নেই।",
      );
    }

    return profile!;
  }

  /**
   * Normalizes mobile and checks throttling constraints before issuing a new OTP.
   */
  async sendOtp(
    mobile: string,
    ipAddress: string,
    purpose: OtpPurpose = "AUTH",
    userAgent?: string,
  ) {
    const normalizedMobile = this.sanitizeAndNormalizeMobile(mobile);

    // 1. Throttling: 60s cooldown per mobile (backed by Redis + DB fallback)
    const cooldownKey = `otp:cooldown:${normalizedMobile}`;
    const inCooldown = await this.redisService.get(cooldownKey);
    const recentOtp = await this.prisma.oTP.findFirst({
      where: {
        mobile: normalizedMobile,
        createdAt: { gt: new Date(Date.now() - 60000) },
      },
    });

    if (inCooldown || recentOtp) {
      await this.auditLog(
        normalizedMobile,
        "RATE_LIMITED",
        ipAddress,
        userAgent,
        { reason: "60s_cooldown", purpose },
      );
      throw new HttpException(
        "Too many requests, try again later",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 2. Throttling: Max 5 sends per hour per mobile (Redis counter + DB count)
    const hourlyKey = `otp:hourly:${normalizedMobile}`;
    const redisHourlyCount = Number(
      (await this.redisService.get(hourlyKey)) || 0,
    );
    const hourlyMobileCount = await this.prisma.oTP.count({
      where: {
        mobile: normalizedMobile,
        createdAt: { gt: new Date(Date.now() - 3600000) },
      },
    });
    if (Math.max(redisHourlyCount, hourlyMobileCount) >= 5) {
      await this.auditLog(
        normalizedMobile,
        "RATE_LIMITED",
        ipAddress,
        userAgent,
        { reason: "hourly_mobile_limit", purpose },
      );
      throw new HttpException(
        "Hourly OTP request limit exceeded for this number",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 3. Throttling: Max 10 sends per 10 minutes per IP
    const isLoopback =
      ipAddress === "127.0.0.1" ||
      ipAddress === "::1" ||
      ipAddress === "::ffff:127.0.0.1";
    if (!isLoopback || process.env.NODE_ENV === "production") {
      const recentIpCount = await this.prisma.oTP.count({
        where: {
          ipAddress,
          createdAt: { gt: new Date(Date.now() - 600000) },
        },
      });
      if (recentIpCount >= 10) {
        await this.auditLog(
          normalizedMobile,
          "RATE_LIMITED",
          ipAddress,
          userAgent,
          { reason: "ip_throttle_limit", purpose },
        );
        throw new HttpException(
          "Too many requests from this IP address, please try again later",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // 4. Secure 6-digit random code generation (always computed for timing parity)
    const code = crypto.randomInt(100000, 1000000).toString();
    const codeHash = this.hashOtp(code);
    const expiry = new Date(Date.now() + 5 * 60000); // 5 minutes

    await this.redisService.set(cooldownKey, String(Date.now()), 60);
    await this.redisService.incr(hourlyKey, 3600);

    let isEligible = true;
    if (purpose === "AUTH") {
      const profile = await this.prisma.profile.findUnique({
        where: { mobile: normalizedMobile },
      });
      isEligible = this.isPortalEnabledProfile(profile);
    }

    if (!isEligible) {
      await this.auditLog(
        normalizedMobile,
        "OTP_SKIPPED_NOT_PORTAL_ENABLED",
        ipAddress,
        userAgent,
        { purpose },
      );
      return {
        message: "OTP sent",
        mobile: normalizedMobile,
        purpose,
      };
    }

    await this.prisma.oTP.create({
      data: {
        mobile: normalizedMobile,
        codeHash,
        expiry,
        ipAddress,
        purpose,
      },
    });

    await this.redisService.del(`otp:failed:${normalizedMobile}:${purpose}`);

    // 5. Dispatch OTP via SMS
    if (this.notificationService) {
      try {
        await retryAsync(
          () =>
            this.notificationService!.sendSmsBulk(
              [normalizedMobile],
              `আস-সুন্নাহ ফাউন্ডেশন: আপনার লগইন ওটিপি কোড হলো ${code}। মেয়াদ ৫ মিনিট। কোডটি কারো সাথে শেয়ার করবেন না।`,
            ),
          {
            retries: 2,
            logger: this.logger,
            context: `OtpService.requestOtpSMS(${normalizedMobile})`,
          },
        );
      } catch (err) {
        throw new ServiceUnavailableException(
          "Failed to dispatch OTP verification SMS",
        );
      }
    }

    // 6. Audit log
    await this.auditLog(normalizedMobile, "OTP_SENT", ipAddress, userAgent, {
      purpose,
    });

    return {
      message: "OTP sent",
      mobile: normalizedMobile,
      purpose,
      // Only expose debugCode when NOT in production AND ENABLE_DEBUG_OTP=true
      ...(process.env.NODE_ENV !== "production" &&
      process.env.ENABLE_DEBUG_OTP === "true"
        ? { debugCode: code }
        : {}),
    };
  }

  /**
   * Verifies an OTP for autofill, authentication, step-up, or number changes.
   */
  async verifyOtp(
    mobile: string,
    code: string,
    ipAddress: string,
    userAgent?: string,
    purpose: OtpPurpose = "AUTH",
    options?: {
      deviceId?: string;
      deviceName?: string;
    },
  ) {
    const normalizedMobile = this.sanitizeAndNormalizeMobile(mobile);

    const otp = await this.prisma.oTP.findFirst({
      where: {
        mobile: normalizedMobile,
        purpose,
      },
      orderBy: { createdAt: "desc" },
    });

    const failedKey = `otp:failed:${normalizedMobile}:${purpose}`;
    const redisFailedCount = Number(
      (await this.redisService.get(failedKey)) || 0,
    );

    const computedHash = this.hashOtp(code);
    const isMatch = otp
      ? this.timingSafeEqual(computedHash, otp.codeHash)
      : this.timingSafeEqual(computedHash, computedHash);

    const isExpired = !otp || otp.expiry.getTime() <= Date.now();
    const isLockedOut = (otp && otp.attempts >= 5) || redisFailedCount >= 5;

    if (!otp || !isMatch || isExpired || isLockedOut) {
      await this.redisService.incr(failedKey, 15 * 60); // 15-minute sliding TTL
      if (otp && !isLockedOut && !isExpired) {
        await this.prisma.oTP.update({
          where: { id: otp.id },
          data: { attempts: otp.attempts + 1 },
        });
      }
      await this.auditLog(
        normalizedMobile,
        "OTP_FAILED",
        ipAddress,
        userAgent,
        { purpose, invalidCode: true },
      );
      throw new BadRequestException("Invalid or expired OTP");
    }

    // Mark verified, clean up matching OTPs and reset Redis counter
    await this.redisService.del(failedKey);
    const deleteResult = await this.prisma.oTP.deleteMany({
      where: { mobile: normalizedMobile, purpose },
    });
    if (deleteResult && deleteResult.count === 0) {
      throw new BadRequestException("Invalid or expired OTP");
    }

    await this.auditLog(
      normalizedMobile,
      "OTP_VERIFIED",
      ipAddress,
      userAgent,
      { purpose },
    );

    // Purpose-specific workflows
    if (purpose === "AUTOFILL") {
      const profile = await this.prisma.profile.findUnique({
        where: { mobile: normalizedMobile },
      });
      return {
        verified: true,
        purpose: "AUTOFILL",
        profile: profile ? { ...profile } : null,
      };
    }

    if (purpose === "STEP_UP") {
      const profile = await this.prisma.profile.findUnique({
        where: { mobile: normalizedMobile },
      });
      if (!profile) {
        throw new BadRequestException(
          "Profile not found for step-up verification",
        );
      }
      const stepUpToken = this.deviceSessionService.generateStepUpToken(
        profile.id,
      );
      return {
        verified: true,
        purpose: "STEP_UP",
        stepUpToken,
        profile,
      };
    }

    if (purpose === "AUTH") {
      const profile = await this.assertPortalEnabled(normalizedMobile);

      // Check first use on new device after long gap (>30 days)
      const isLongGap = this.deviceSessionService.isLongGap(profile);
      const isNew = options?.deviceId
        ? await this.deviceSessionService.isNewDevice(
            profile.id,
            options.deviceId,
          )
        : false;
      const stepUpRequired = isLongGap && isNew;

      const { session, token } = await this.deviceSessionService.createSession(
        profile.id,
        {
          deviceId: options?.deviceId,
          deviceName: options?.deviceName,
          ipAddress,
          userAgent,
        },
      );

      const { tokenHash: _th, ...safeSession } = session;

      return {
        verified: true,
        purpose: "AUTH",
        profile,
        sessionToken: token,
        session: safeSession,
        stepUpRequired,
      };
    }

    // Default for NUMBER_CHANGE_OLD, NUMBER_CHANGE_NEW, etc.
    return {
      verified: true,
      purpose,
      mobile: normalizedMobile,
    };
  }

  /**
   * Generates and dispatches a Magic Link for passwordless authentication.
   */
  async sendMagicLink(mobile: string, ipAddress: string, userAgent?: string) {
    const normalizedMobile = this.sanitizeAndNormalizeMobile(mobile);

    const isLoopback =
      ipAddress === "127.0.0.1" ||
      ipAddress === "::1" ||
      ipAddress === "::ffff:127.0.0.1";
    const cooldownKey = `magic_link:cooldown:${normalizedMobile}`;
    const hourlyKey = `magic_link:hourly:${normalizedMobile}`;

    // 1. Throttling: 60s cooldown (exempt loopback in non-production, backed by Redis)
    if (!isLoopback || process.env.NODE_ENV === "production") {
      const inCooldown = await this.redisService.get(cooldownKey);
      const recentLink = await this.prisma.magicLink.findFirst({
        where: {
          mobile: normalizedMobile,
          createdAt: { gt: new Date(Date.now() - 60000) },
        },
      });

      if (inCooldown || recentLink) {
        await this.auditLog(
          normalizedMobile,
          "RATE_LIMITED",
          ipAddress,
          userAgent,
          { reason: "60s_cooldown_magic_link" },
        );
        throw new HttpException(
          "Too many magic link requests, try again later",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // 2. Throttling: Max 5 sends per hour per mobile
    if (this.prisma.magicLink.count) {
      const redisHourlyCount = Number(
        (await this.redisService.get(hourlyKey)) || 0,
      );
      const hourlyMobileCount = await this.prisma.magicLink.count({
        where: {
          mobile: normalizedMobile,
          createdAt: { gt: new Date(Date.now() - 3600000) },
        },
      });
      if (
        Math.max(redisHourlyCount, hourlyMobileCount) >= 5 &&
        (!isLoopback || process.env.NODE_ENV === "production")
      ) {
        await this.auditLog(
          normalizedMobile,
          "RATE_LIMITED",
          ipAddress,
          userAgent,
          { reason: "hourly_mobile_limit_magic_link" },
        );
        throw new HttpException(
          "Hourly magic link request limit exceeded for this number",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // 3. Throttling: Max 10 sends per 10 minutes per IP
    try {
      if (
        this.prisma.otpAuditLog?.count &&
        (!isLoopback || process.env.NODE_ENV === "production")
      ) {
        const recentIpCount = await this.prisma.otpAuditLog.count({
          where: {
            ipAddress,
            action: { in: ["OTP_SENT", "MAGIC_LINK_SENT"] },
            createdAt: { gt: new Date(Date.now() - 600000) },
          },
        });
        if (recentIpCount >= 10) {
          await this.auditLog(
            normalizedMobile,
            "RATE_LIMITED",
            ipAddress,
            userAgent,
            { reason: "ip_throttle_limit_magic_link" },
          );
          throw new HttpException(
            "Too many requests from this IP address, please try again later",
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
      }
    } catch (e: any) {
      if (e instanceof HttpException) throw e;
    }

    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 15 * 60000); // 15 minutes

    if (!isLoopback || process.env.NODE_ENV === "production") {
      await this.redisService.set(cooldownKey, String(Date.now()), 60);
      await this.redisService.incr(hourlyKey, 3600);
    }

    const profile = await this.prisma.profile.findUnique({
      where: { mobile: normalizedMobile },
    });
    if (!this.isPortalEnabledProfile(profile)) {
      await this.auditLog(
        normalizedMobile,
        "MAGIC_LINK_SKIPPED_NOT_PORTAL_ENABLED",
        ipAddress,
        userAgent,
      );
      return {
        message: "Magic link generated",
        mobile: normalizedMobile,
        expiresAt,
      };
    }

    await this.prisma.magicLink.create({
      data: {
        mobile: normalizedMobile,
        token,
        tokenHash,
        expiresAt,
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
      },
    });

    await this.auditLog(
      normalizedMobile,
      "MAGIC_LINK_SENT",
      ipAddress,
      userAgent,
    );

    const directLoginUrl = `${(process.env.WEB_URL || "http://localhost:3000").replace(/\/$/, "")}/bn/trainee/login?token=${token}`;

    if (this.notificationService) {
      try {
        await retryAsync(
          () =>
            this.notificationService!.sendSmsBulk(
              [normalizedMobile],
              `আস-সুন্নাহ ফাউন্ডেশন: সরাসরি লগইন করতে এই লিংকে ক্লিক করুন (মেয়াদ ১৫ মিনিট): ${directLoginUrl}`,
            ),
          {
            retries: 2,
            logger: this.logger,
            context: `OtpService.requestMagicLinkSMS(${normalizedMobile})`,
          },
        );
      } catch {
        throw new ServiceUnavailableException(
          "Failed to dispatch login magic-link SMS",
        );
      }
    }

    return {
      message: "Magic link generated",
      mobile: normalizedMobile,
      expiresAt,
      // Only expose token/URL when NOT in production AND ENABLE_DEBUG_OTP=true
      ...(process.env.NODE_ENV !== "production" &&
      process.env.ENABLE_DEBUG_OTP === "true"
        ? { token, directLoginUrl }
        : {}),
    };
  }

  /**
   * Verifies a Magic Link and creates a 30-day sliding session.
   */
  async verifyMagicLink(
    token: string,
    ipAddress: string,
    userAgent?: string,
    options?: { deviceId?: string; deviceName?: string },
  ) {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const magicLink = await this.prisma.magicLink.findUnique({
      where: { tokenHash },
    });

    if (!magicLink || magicLink.used || magicLink.expiresAt <= new Date()) {
      throw new BadRequestException("Invalid or expired magic link");
    }

    const targetMobile = magicLink.mobile || "";
    if (!targetMobile) {
      throw new BadRequestException("Invalid or expired magic link");
    }

    await this.prisma.magicLink.update({
      where: { id: magicLink.id },
      data: { used: true },
    });

    const profile = await this.assertPortalEnabled(targetMobile);

    // Check first use on new device after long gap (>30 days)
    const isLongGap = this.deviceSessionService.isLongGap(profile);
    const isNew = options?.deviceId
      ? await this.deviceSessionService.isNewDevice(
          profile.id,
          options.deviceId,
        )
      : false;
    const stepUpRequired = isLongGap && isNew;

    const { session, token: sessionToken } =
      await this.deviceSessionService.createSession(profile.id, {
        deviceId: options?.deviceId,
        deviceName: options?.deviceName,
        ipAddress,
        userAgent,
      });

    await this.auditLog(
      targetMobile,
      "MAGIC_LINK_VERIFIED",
      ipAddress,
      userAgent,
    );

    const { tokenHash: _th, ...safeSession } = session;

    return {
      verified: true,
      profile,
      sessionToken,
      session: safeSession,
      stepUpRequired,
    };
  }

  /**
   * Audit logger for all OTP and authentication events.
   */
  async auditLog(
    mobile: string,
    action: string,
    ipAddress: string,
    userAgent?: string,
    details?: any,
  ) {
    try {
      await retryAsync(
        () =>
          this.prisma.otpAuditLog.create({
            data: {
              mobile,
              action,
              ipAddress,
              userAgent: userAgent || null,
              details: details || {},
            },
          }),
        {
          retries: 3,
          logger: this.logger,
          context: `OtpService.auditLog(${action})`,
        },
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      try {
        appendDurableFallbackLog(
          "otp-audit-fallback.jsonl",
          {
            mobile,
            action,
            ipAddress,
            userAgent: userAgent || null,
            details: details || {},
            error: msg,
          },
          this.logger,
        );
      } catch {
        // Error already logged as CRITICAL by appendDurableFallbackLog
      }
      throw new InternalServerErrorException(
        `OTP audit log write failed; action '${action}' aborted`,
      );
    }
  }

  private sanitizeAndNormalizeMobile(mobile: string): string {
    try {
      return normalizeMobile(mobile);
    } catch {
      throw new BadRequestException(`Invalid mobile number format: ${mobile}`);
    }
  }

  /**
   * Retrieves required OTP_PEPPER secret from environment.
   */
  private getOtpPepper(): string {
    const pepper = process.env.OTP_PEPPER;
    if (!pepper) {
      if (process.env.NODE_ENV === "test") {
        return "test-otp-pepper-secret-minimum-16-chars";
      }
      throw new Error("OTP_PEPPER environment variable is required");
    }
    return pepper;
  }

  /**
   * Computes HMAC-SHA256 of the 6-digit OTP code using OTP_PEPPER secret.
   */
  public hashOtp(code: string): string {
    const pepper = this.getOtpPepper();
    return crypto.createHmac("sha256", pepper).update(code).digest("hex");
  }

  /**
   * Timing-safe equality comparison between two hex digests.
   */
  public timingSafeEqual(a: string, b: string): boolean {
    if (typeof a !== "string" || typeof b !== "string") {
      return false;
    }
    const bufA = Buffer.from(a, "hex");
    const bufB = Buffer.from(b, "hex");
    if (bufA.length !== bufB.length || bufA.length === 0) {
      return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
  }

  /**
   * Demo trainee session login for non-production evaluation when ENABLE_DEMO_ADMIN_LOGIN=true.
   */
  async demoLoginTrainee(ipAddress: string, userAgent?: string) {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.ENABLE_DEMO_ADMIN_LOGIN !== "true"
    ) {
      throw new ForbiddenException("Demo trainee login is disabled");
    }

    const demoMobile = "+880170000029";
    const profile = await this.prisma.profile.upsert({
      where: { mobile: demoMobile },
      update: {
        portal_enabled: true,
        is_verified_imam: true,
        status: "ACTIVE",
        deletedAt: null,
      },
      create: {
        mobile: demoMobile,
        name: "ডেমো ইমাম",
        category: "USER",
        is_verified_imam: true,
        portal_enabled: true,
        status: "ACTIVE",
      },
    });

    const { session, token: sessionToken } =
      await this.deviceSessionService.createSession(profile.id, {
        deviceName: "Demo Web Browser",
        ipAddress,
        userAgent,
      });

    const { tokenHash: _th, ...safeSession } = session;
    return {
      verified: true,
      profile,
      sessionToken,
      session: safeSession,
    };
  }
}
