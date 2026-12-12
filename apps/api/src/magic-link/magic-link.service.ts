// Module: Magic Link Service
// Purpose: Core business logic for Smart Magic Links (generation, verification, click tracking, action dispatch, revocation)
// Key Features: 128-bit+ cryptographically random tokens, SHA-256 hashed storage, brute-force & rate-limiting protection, device session exchange

import {
  Injectable,
  Logger,
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { DeviceSessionService } from "../trainee/device-session.service";
import { OtpService } from "../otp/otp.service";
import { RedisService } from "../common/redis/redis.service";
import { retryAsync } from "../common/utils/retry.util";
import * as crypto from "crypto";
import {
  CreateMagicLinkDto,
  MagicLinkInspectionResult,
  ConsumeMagicLinkDto,
  ConsumeMagicLinkResult,
  MagicLinkScope,
  MagicLinkPurpose,
  VerifyRecoveryOtpResult,
} from "./magic-link.types";

@Injectable()
export class MagicLinkService {
  private readonly logger = new Logger(MagicLinkService.name);
  private redisService: RedisService;

  constructor(
    private prisma: PrismaService,
    private deviceSessionService: DeviceSessionService,
    private otpService: OtpService,
    @Optional() redisService?: RedisService,
  ) {
    this.redisService = redisService || new RedisService();
  }

  /**
   * Hashes a raw token with SHA-256
   */
  hashToken(rawToken: string): string {
    return crypto.createHash("sha256").update(rawToken).digest("hex");
  }

  /**
   * Generates a 256-bit cryptographically secure URL-safe random token
   */
  generateRawToken(): string {
    return crypto.randomBytes(32).toString("base64url");
  }

  /**
   * Validates raw token format before querying the database.
   * Raw tokens are base64url (43 chars, or 8-43 chars in test fixtures).
   * Stored hashes are 64-character hex strings (SHA-256).
   * Rejects tokens with wrong length (< 8 or > 43), invalid characters,
   * or strings matching 64-character hex stored hash format before touching the database.
   */
  validateTokenFormat(rawToken: any): boolean {
    if (!rawToken || typeof rawToken !== "string") {
      return false;
    }
    // Reject invalid lengths: minimum 8 characters, maximum 43 characters
    // (createMagicLink generates 43-character base64url tokens; stored hashes are 64 hex chars)
    if (rawToken.length < 8 || rawToken.length > 43) {
      return false;
    }
    // Reject invalid characters (must be URL-safe characters [A-Za-z0-9_-])
    if (!/^[A-Za-z0-9_-]+$/.test(rawToken)) {
      return false;
    }
    // Never accept a value matching a 64-character hex hash (stored hash format)
    if (/^[0-9a-fA-F]{64}$/.test(rawToken)) {
      return false;
    }
    return true;
  }

  /**
   * Checks if an IP is locked out due to brute-force attempts (>5 failures in 15 mins)
   */
  private async checkBruteForce(ip: string): Promise<void> {
    const key = `magic_link:failed_ip:${ip}`;
    const countStr = await this.redisService.get(key);
    const count = countStr ? parseInt(countStr, 10) : 0;

    if (count >= 5) {
      throw new HttpException(
        "Too many failed attempts. Brute-force protection triggered.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * Records a failed token lookup attempt for brute-force tracking
   */
  private async recordFailedAttempt(ip: string): Promise<void> {
    const key = `magic_link:failed_ip:${ip}`;
    await this.redisService.incr(key, 15 * 60); // 15-minute sliding TTL
  }

  /**
   * Clears failed attempts for an IP on successful validation
   */
  private async clearFailedAttempts(ip: string): Promise<void> {
    const key = `magic_link:failed_ip:${ip}`;
    await this.redisService.del(key);
  }

  /**
   * Generates a new smart magic link with 128-bit+ entropy, stored as SHA-256 hash
   */
  async createMagicLink(dto: CreateMagicLinkDto): Promise<{
    rawToken: string;
    tokenHash: string;
    shortUrl: string;
    magicLink: any;
  }> {
    // 1. Calculate expiration
    let expiresAt: Date;
    if (dto.expiresInDays !== undefined) {
      expiresAt = new Date(
        Date.now() + dto.expiresInDays * 24 * 60 * 60 * 1000,
      );
    } else if (dto.expiresAt) {
      expiresAt = new Date(dto.expiresAt);
    } else {
      // Default: 7 days for ACTION links, 1 day for SESSION links
      const days = dto.purpose === "SESSION" ? 1 : 7;
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }

    // 2. Generate 256-bit token and SHA-256 hash
    const rawToken = this.generateRawToken();
    const tokenHash = this.hashToken(rawToken);

    // 3. Short URL construction
    const baseUrl =
      process.env.SHORT_LINK_BASE_URL || "https://as-sunnah.org/l";
    const shortUrl = `${baseUrl}/${rawToken}`;

    // 4. Save to database - token is stored hashed only (SHA-256)
    const magicLink = await this.prisma.magicLink.create({
      data: {
        tokenHash,
        profileId: dto.profileId,
        mobile: dto.mobile,
        purpose: dto.purpose,
        scope: dto.scope,
        expiresAt,
        isSingleUse: dto.isSingleUse !== undefined ? dto.isSingleUse : true,
        channel: dto.channel || "SMS",
        campaign: dto.campaign,
        metadata: dto.metadata || {},
      },
    });

    return {
      rawToken,
      tokenHash,
      shortUrl,
      magicLink,
    };
  }

  /**
   * Inspects a magic link without consuming single-use status.
   * Tracks clicks and enforces brute-force protection.
   */
  async inspectMagicLink(
    rawToken: string,
    ip: string = "127.0.0.1",
    userAgent?: string,
  ): Promise<MagicLinkInspectionResult> {
    await this.checkBruteForce(ip);

    // Validate raw token format before touching database
    if (!this.validateTokenFormat(rawToken)) {
      this.hashToken(
        typeof rawToken === "string" ? rawToken : "dummy-timing-token",
      );
      await this.recordFailedAttempt(ip);
      return {
        valid: false,
        status: "not_found",
        errorMessage: "Invalid magic link",
      };
    }

    // Always compute hash from raw token and query strictly by computed hash
    const tokenHash = this.hashToken(rawToken);
    const link = await this.prisma.magicLink.findUnique({
      where: { tokenHash },
      include: { profile: true },
    });

    if (!link) {
      await this.recordFailedAttempt(ip);
      return {
        valid: false,
        status: "not_found",
        errorMessage: "Invalid magic link",
      };
    }

    // Track click
    const updatedClickCount = (link.clickCount || 0) + 1;
    await this.prisma.magicLink.update({
      where: { id: link.id },
      data: {
        clickCount: updatedClickCount,
        clickedAt: new Date(),
      },
    });

    const mobile = link.mobile || link.profile?.mobile;

    // Check revoked
    if (link.isRevoked) {
      return {
        valid: false,
        status: "revoked",
        purpose: link.purpose as any,
        scope: link.scope as any,
        profileId: link.profileId || undefined,
        mobile: mobile || undefined,
        clickCount: updatedClickCount,
        campaign: link.campaign || undefined,
        metadata: link.metadata as any,
        errorMessage: "Magic link has been revoked",
      };
    }

    // Check expired
    if (link.expiresAt <= new Date()) {
      return {
        valid: false,
        status: "expired",
        purpose: link.purpose as any,
        scope: link.scope as any,
        profileId: link.profileId || undefined,
        mobile: mobile || undefined,
        expiresAt: link.expiresAt,
        clickCount: updatedClickCount,
        campaign: link.campaign || undefined,
        metadata: link.metadata as any,
        errorMessage: "Magic link has expired",
      };
    }

    // Check already used
    if (link.isSingleUse && (link.used || link.usedAt)) {
      return {
        valid: false,
        status: "used",
        purpose: link.purpose as any,
        scope: link.scope as any,
        profileId: link.profileId || undefined,
        mobile: mobile || undefined,
        expiresAt: link.expiresAt,
        clickCount: updatedClickCount,
        campaign: link.campaign || undefined,
        metadata: link.metadata as any,
        errorMessage: "Magic link has already been used",
      };
    }

    return {
      valid: true,
      status: "valid",
      purpose: link.purpose as any,
      scope: link.scope as any,
      profileId: link.profileId || undefined,
      mobile: mobile || undefined,
      expiresAt: link.expiresAt,
      isSingleUse: link.isSingleUse,
      clickCount: updatedClickCount,
      campaign: link.campaign || undefined,
      metadata: link.metadata as any,
    };
  }

  /**
   * Consumes a smart magic link, enforcing scope matching, expiry, single-use,
   * and issuing session tokens or executing actions.
   */
  async consumeMagicLink(
    dto: ConsumeMagicLinkDto,
    ip: string = "127.0.0.1",
    userAgent?: string,
  ): Promise<ConsumeMagicLinkResult> {
    await this.checkBruteForce(ip);

    // Validate raw token format before touching database
    if (!this.validateTokenFormat(dto?.token)) {
      this.hashToken(
        typeof dto?.token === "string" ? dto.token : "dummy-timing-token",
      );
      await this.recordFailedAttempt(ip);
      throw new BadRequestException("Invalid magic link");
    }

    // Always compute hash from raw token and query strictly by computed hash
    const tokenHash = this.hashToken(dto.token);
    const link = await this.prisma.magicLink.findUnique({
      where: { tokenHash },
      include: { profile: true },
    });

    if (!link) {
      await this.recordFailedAttempt(ip);
      throw new BadRequestException("Invalid magic link");
    }

    // 1. Check Revoked
    if (link.isRevoked) {
      throw new BadRequestException("Magic link has been revoked");
    }

    // 2. Check Expiry
    if (link.expiresAt <= new Date()) {
      throw new BadRequestException("Magic link has expired");
    }

    // 3. Check Single Use & Forwarded-after-use
    if (link.isSingleUse && (link.used || link.usedAt)) {
      throw new BadRequestException("Magic link has already been used");
    }

    // 4. Check Scope Mismatch
    if (dto.expectedScope && link.scope !== dto.expectedScope) {
      throw new BadRequestException(
        `Magic link scope mismatch: expected ${dto.expectedScope}, found ${link.scope}`,
      );
    }

    // 5. Mark as used atomically to prevent TOCTOU race condition
    if (link.isSingleUse) {
      const updateResult = await this.prisma.magicLink.updateMany({
        where: {
          id: link.id,
          used: false,
          usedAt: null,
        },
        data: {
          used: true,
          usedAt: new Date(),
        },
      });

      if (updateResult.count === 0) {
        throw new BadRequestException("Magic link has already been used");
      }
    } else {
      await this.prisma.magicLink.update({
        where: { id: link.id },
        data: {
          used: true,
          usedAt: new Date(),
        },
      });
    }

    // Auto-clear red flag and record activity on verified link click
    const targetProfileId = link.profileId;
    if (targetProfileId && typeof this.prisma?.profile?.update === "function") {
      await retryAsync(
        () =>
          this.prisma.profile.update({
            where: { id: targetProfileId },
            data: {
              last_activity_at: new Date(),
              red_flag: false,
            },
          }),
        {
          retries: 3,
          logger: this.logger,
          context: `MagicLinkService.clearRedFlag(${targetProfileId})`,
        },
      );
    }

    // 6. Handle SESSION exchange & CLASS_JOIN device session establishment
    const isSessionOrClassJoin =
      link.purpose === "SESSION" ||
      link.scope === "PORTAL_LOGIN" ||
      link.scope === "CLASS_JOIN";

    if (isSessionOrClassJoin) {
      let profile = link.profile;
      if (!profile && (link.profileId || link.mobile)) {
        if (link.profileId) {
          profile = await this.prisma.profile.findUnique({
            where: { id: link.profileId },
          });
        }
        if (!profile && link.mobile) {
          profile = await this.prisma.profile.findUnique({
            where: { mobile: link.mobile },
          });
          if (
            !profile &&
            link.scope !== "PORTAL_LOGIN" &&
            link.purpose !== "SESSION"
          ) {
            profile = await this.prisma.profile.create({
              data: { mobile: link.mobile },
            });
          }
        }
      }

      if (
        (link.scope === "PORTAL_LOGIN" || link.purpose === "SESSION") &&
        (!profile ||
          !profile.portal_enabled ||
          profile.status !== "ACTIVE" ||
          profile.deletedAt)
      ) {
        throw new ForbiddenException(
          "নন-রেজিস্টার্ড: আপনার নম্বরটি অনুমোদিত ট্রেইনি পোর্টাল তালিকায় নেই।",
        );
      }

      if (profile) {
        const { session, token: sessionToken } =
          await this.deviceSessionService.createSession(profile.id, {
            deviceId: dto.deviceId,
            deviceName: dto.deviceName,
            ipAddress: ip,
            userAgent,
          });

        const actionResultData = {
          ...((link.metadata as object) || {}),
          ...(dto.actionData || {}),
          executedAt: new Date().toISOString(),
        };

        if (dto.actionData) {
          await this.prisma.magicLink.update({
            where: { id: link.id },
            data: { metadata: actionResultData },
          });
        }

        // Auto-log attendance if CLASS_JOIN link has classSessionId metadata
        if (
          link.scope === "CLASS_JOIN" &&
          (link.metadata as any)?.classSessionId
        ) {
          const classSessionId = (link.metadata as any).classSessionId;
          await retryAsync(
            async () => {
              const existingAtt = await this.prisma.attendance.findUnique({
                where: {
                  profileId_classSessionId: {
                    profileId: profile.id,
                    classSessionId,
                  },
                },
              });

              if (existingAtt) {
                await this.prisma.attendance.update({
                  where: { id: existingAtt.id },
                  data: {
                    joinCount: ((existingAtt as any).joinCount || 1) + 1,
                    lastJoinedAt: new Date(),
                    status: "PRESENT",
                  },
                });
              } else {
                await this.prisma.attendance.create({
                  data: {
                    profileId: profile.id,
                    classSessionId,
                    status: "PRESENT",
                    attendedAt: new Date(),
                    firstJoinedAt: new Date(),
                    lastJoinedAt: new Date(),
                    joinCount: 1,
                    durationMinutes: 0,
                    source: "MAGIC_LINK",
                  },
                });
              }
            },
            {
              retries: 3,
              logger: this.logger,
              context: `MagicLinkService.logClassJoinAttendance(profile=${profile.id}, session=${classSessionId})`,
            },
          );
        }

        return {
          success: true,
          purpose: link.purpose as MagicLinkPurpose,
          scope: link.scope as MagicLinkScope,
          profileId: profile.id,
          sessionToken,
          data: {
            sessionId: session.id,
            deviceId: session.deviceId,
            mobile: profile.mobile,
            ...actionResultData,
          },
          message:
            link.scope === "CLASS_JOIN"
              ? "Classroom device session established"
              : "Device session created successfully",
        };
      }

      if (link.purpose === "SESSION" || link.scope === "PORTAL_LOGIN") {
        throw new BadRequestException(
          "No profile associated with this session link",
        );
      }
    }

    // 7. Handle ACTION execution
    const actionResultData = {
      ...((link.metadata as object) || {}),
      ...(dto.actionData || {}),
      executedAt: new Date().toISOString(),
    };

    // Update metadata on link to persist action payload
    await this.prisma.magicLink.update({
      where: { id: link.id },
      data: {
        metadata: actionResultData,
      },
    });

    return {
      success: true,
      purpose: "ACTION",
      scope: link.scope as MagicLinkScope,
      profileId: link.profileId || undefined,
      data: actionResultData,
      message: `Action ${link.scope} executed successfully`,
    };
  }

  /**
   * Revokes all active magic links for a given profile (both by profileId and profile mobile)
   */
  async revokeAllForProfile(profileId: string): Promise<{ count: number }> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
      select: { mobile: true },
    });

    const whereClause: any = profile?.mobile
      ? {
          OR: [{ profileId }, { mobile: profile.mobile }],
          isRevoked: false,
        }
      : {
          profileId,
          isRevoked: false,
        };

    const result = await this.prisma.magicLink.updateMany({
      where: whereClause,
      data: {
        isRevoked: true,
      },
    });

    return { count: result.count };
  }

  /**
   * Handles user request for a fresh link via OTP when encountering an expired/used link
   */
  async requestOtpForRecovery(
    mobile: string,
    ip: string = "127.0.0.1",
    userAgent?: string,
  ): Promise<{ success: boolean; message: string }> {
    // 60-second cooldown per mobile number backed by Redis
    const cooldownKey = `otp:cooldown:recovery:${mobile}`;
    const existing = await this.redisService.get(cooldownKey);
    if (existing) {
      throw new HttpException(
        "Please wait 60 seconds before requesting another OTP",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.redisService.set(cooldownKey, String(Date.now()), 60);

    await this.otpService.sendOtp(mobile, ip, "AUTH", userAgent);
    return {
      success: true,
      message: "OTP sent successfully",
    };
  }

  /**
   * Verifies recovery OTP and issues a fresh Smart Magic Link
   */
  async verifyOtpForRecovery(
    mobile: string,
    code: string,
    ip: string = "127.0.0.1",
    userAgent?: string,
    scope?: MagicLinkScope,
    purpose?: MagicLinkPurpose,
  ): Promise<VerifyRecoveryOtpResult> {
    const targetScope = scope || "PORTAL_LOGIN";
    const targetPurpose =
      purpose || (targetScope === "PORTAL_LOGIN" ? "SESSION" : "ACTION");

    const verifyResult = await this.otpService.verifyOtp(
      mobile,
      code,
      ip,
      userAgent,
      "AUTH",
    );

    if (!verifyResult.verified) {
      throw new BadRequestException("Invalid or expired OTP code");
    }

    const profileId = verifyResult.profile?.id;

    const freshLinkResult = await this.createMagicLink({
      profileId,
      mobile,
      purpose: targetPurpose,
      scope: targetScope,
      channel: "SMS",
      isSingleUse: true,
    });

    return {
      success: true,
      message: "OTP verified successfully. Fresh smart magic link issued.",
      freshLink: freshLinkResult.shortUrl,
      rawToken: freshLinkResult.rawToken,
      scope: targetScope,
      purpose: targetPurpose,
      sessionToken: verifyResult.sessionToken,
    };
  }
}
