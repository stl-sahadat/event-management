// Module: Device Session Service
// Purpose: Manage 30-day sliding sessions, device tracking, remote sign-out, and step-up tokens
// Key Features: 30-day sliding cookie, multi-device management, step-up verification, long gap detection

import { Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { TRAINEE_SAFE_PROFILE_SELECT } from './trainee.dto';

export interface DeviceSessionInfo {
  id: string;
  deviceId: string;
  deviceName: string | null;
  ipAddress: string;
  userAgent: string | null;
  lastActive: Date;
  createdAt: Date;
  isCurrent: boolean;
}

@Injectable()
export class DeviceSessionService {
  constructor(private prisma: PrismaService) {}

  /**
   * Creates a new 30-day sliding device session for a trainee profile.
   */
  async createSession(
    profileId: string,
    options: {
      deviceId?: string;
      deviceName?: string;
      ipAddress: string;
      userAgent?: string;
    },
  ) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(token);
    const deviceId = options.deviceId || crypto.randomUUID();
    const deviceName = options.deviceName || this.parseDeviceName(options.userAgent);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30-day sliding window

    const session = await this.prisma.deviceSession.create({
      data: {
        profileId,
        tokenHash,
        deviceId,
        deviceName,
        ipAddress: options.ipAddress,
        userAgent: options.userAgent || null,
        expiresAt,
        lastActive: new Date(),
      },
      include: {
        profile: true,
      },
    });

    // Update profile's last_activity_at
    await this.prisma.profile.update({
      where: { id: profileId },
      data: { last_activity_at: new Date() },
    });

    return { session, token };
  }

  /**
   * Finds a valid, unrevoked session by token and slides its expiration forward by 30 days.
   */
  async findValidSession(token: string) {
    if (!token) return null;

    const tokenHash = this.hashToken(token);
    const session = await this.prisma.deviceSession.findUnique({
      where: { tokenHash },
      include: {
        profile: {
          select: TRAINEE_SAFE_PROFILE_SELECT,
        },
      },
    });

    if (
      !session ||
      session.isRevoked ||
      session.expiresAt <= new Date() ||
      !session.profile ||
      session.profile.deletedAt ||
      session.profile.status === 'SUSPENDED'
    ) {
      return null;
    }

    // Slide expiration window
    const updated = await this.slideSession(session.id);
    return {
      ...session,
      lastActive: updated.lastActive,
      expiresAt: updated.expiresAt,
    };
  }

  /**
   * Slides the session by 30 days from now.
   */
  async slideSession(sessionId: string) {
    const newExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return this.prisma.deviceSession.update({
      where: { id: sessionId },
      data: {
        lastActive: new Date(),
        expiresAt: newExpiresAt,
      },
    });
  }

  /**
   * Lists all active device sessions for a trainee profile.
   */
  async listSessions(profileId: string, currentToken?: string): Promise<DeviceSessionInfo[]> {
    const currentTokenHash = currentToken ? this.hashToken(currentToken) : null;
    const sessions = await this.prisma.deviceSession.findMany({
      where: {
        profileId,
        isRevoked: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastActive: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      deviceId: s.deviceId,
      deviceName: s.deviceName,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      lastActive: s.lastActive,
      createdAt: s.createdAt,
      isCurrent: Boolean(currentTokenHash && s.tokenHash === currentTokenHash),
    }));
  }

  /**
   * Revokes a specific device session (remote sign-out).
   */
  async revokeSession(sessionId: string, profileId: string): Promise<boolean> {
    const result = await this.prisma.deviceSession.updateMany({
      where: { id: sessionId, profileId },
      data: { isRevoked: true },
    });
    return result.count > 0;
  }

  /**
   * Revokes all active sessions for a profile except the current one.
   */
  async revokeAllOtherSessions(profileId: string, currentToken: string): Promise<number> {
    const currentTokenHash = this.hashToken(currentToken);
    const result = await this.prisma.deviceSession.updateMany({
      where: {
        profileId,
        tokenHash: { not: currentTokenHash },
        isRevoked: false,
      },
      data: { isRevoked: true },
    });
    return result.count;
  }

  /**
   * Revokes the current session (sign-out).
   */
  async revokeCurrentSession(token: string): Promise<boolean> {
    const tokenHash = this.hashToken(token);
    const result = await this.prisma.deviceSession.updateMany({
      where: { tokenHash },
      data: { isRevoked: true },
    });
    return result.count > 0;
  }

  /**
   * Computes SHA-256 digest of raw device session token for secure database storage and lookup.
   */
  public hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Generates a step-up token valid for 10 minutes for sensitive actions.
   */
  generateStepUpToken(profileId: string, purpose: string = 'SENSITIVE_ACTION'): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is required');
    }
    return jwt.sign(
      {
        sub: profileId,
        type: 'STEP_UP',
        purpose,
      },
      secret,
      { expiresIn: '10m' },
    );
  }

  /**
   * Verifies a step-up token and ensures it matches the authenticated profile.
   */
  verifyStepUpToken(stepUpToken: string, expectedProfileId: string): boolean {
    if (!stepUpToken) {
      throw new ForbiddenException({
        code: 'STEP_UP_REQUIRED',
        message: 'Step-up OTP verification required for this sensitive action',
      });
    }

    const cleanToken = stepUpToken.startsWith('Bearer ')
      ? stepUpToken.substring(7).trim()
      : stepUpToken.trim();

    try {
      const secret = process.env.JWT_SECRET;
      if (!secret) {
        throw new Error('JWT_SECRET environment variable is required');
      }
      const decoded = jwt.verify(cleanToken, secret) as any;
      if (decoded.sub !== expectedProfileId || decoded.type !== 'STEP_UP') {
        throw new ForbiddenException({
          code: 'INVALID_STEP_UP',
          message: 'Invalid step-up token',
        });
      }
      return true;
    } catch (e: any) {
      if (e instanceof ForbiddenException) throw e;
      throw new ForbiddenException({
        code: 'STEP_UP_EXPIRED',
        message: 'Step-up token expired or invalid',
      });
    }
  }

  /**
   * Checks if the profile has had a long gap of inactivity (>30 days).
   */
  isLongGap(profile: { last_activity_at: Date }): boolean {
    if (!profile.last_activity_at) return true;
    const diffMs = Date.now() - new Date(profile.last_activity_at).getTime();
    return diffMs > 30 * 24 * 60 * 60 * 1000;
  }

  /**
   * Checks if this deviceId is new to the profile.
   */
  async isNewDevice(profileId: string, deviceId: string): Promise<boolean> {
    const count = await this.prisma.deviceSession.count({
      where: { profileId, deviceId },
    });
    return count === 0;
  }

  private parseDeviceName(userAgent?: string): string {
    if (!userAgent) return 'Unknown Device';
    if (/mobile/i.test(userAgent)) return 'Mobile Browser';
    if (/macintosh|mac os x/i.test(userAgent)) return 'Mac';
    if (/windows/i.test(userAgent)) return 'Windows PC';
    if (/linux/i.test(userAgent)) return 'Linux';
    return 'Desktop Browser';
  }
}
