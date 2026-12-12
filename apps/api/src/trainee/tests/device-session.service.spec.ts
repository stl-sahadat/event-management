// Module: Device Session Service Tests
// Purpose: Verification tests for 30-day sliding sessions, device tracking, remote sign-out, and step-up tokens
// Key Features: 30-day sliding window assertions, revocation logic, step-up token signing and verification

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DeviceSessionService } from '../device-session.service';
import { ForbiddenException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';

describe('DeviceSessionService', () => {
  let service: DeviceSessionService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      deviceSession: {
        create: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        count: vi.fn(),
      },
      profile: {
        update: vi.fn(),
      },
    };

    service = new DeviceSessionService(prisma);
  });

  describe('createSession & 30-Day Window', () => {
    it('should create session with 30-day sliding expiration and update last_activity_at', async () => {
      const now = Date.now();
      prisma.deviceSession.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'sess-1', ...data }),
      );

      const { session, token } = await service.createSession('prof-1', {
        deviceId: 'device-abc',
        deviceName: 'Chrome on Linux',
        ipAddress: '10.0.0.1',
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
      });

      expect(token).toBeDefined();
      expect(token.length).toBe(64); // 32 bytes hex
      expect(session.deviceId).toBe('device-abc');
      expect(session.tokenHash).toBe(service.hashToken(token));
      expect(session.tokenHash.length).toBe(64);

      // Check 30 days in future (approx 30 * 24 * 60 * 60 * 1000 = 2,592,000,000 ms)
      const diffDays =
        (new Date(session.expiresAt).getTime() - now) / (1000 * 60 * 60 * 24);
      expect(Math.round(diffDays)).toBe(30);

      expect(prisma.profile.update).toHaveBeenCalledWith({
        where: { id: 'prof-1' },
        data: { last_activity_at: expect.any(Date) },
      });
    });
  });

  describe('findValidSession & Sliding Expiration', () => {
    it('should find active session by tokenHash and slide expiration forward by 30 days', async () => {
      const rawToken = 'token-123';
      const tokenHash = service.hashToken(rawToken);
      const mockSession = {
        id: 'sess-1',
        tokenHash,
        isRevoked: false,
        expiresAt: new Date(Date.now() + 100000), // unexpired
        profileId: 'prof-1',
        profile: { id: 'prof-1', name: 'Tanvir' },
      };

      prisma.deviceSession.findUnique.mockResolvedValue(mockSession);
      prisma.deviceSession.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ ...mockSession, ...data }),
      );

      const result = await service.findValidSession(rawToken);

      expect(result).toBeDefined();
      expect(prisma.deviceSession.findUnique).toHaveBeenCalledWith({
        where: { tokenHash },
        include: expect.any(Object),
      });
      expect(prisma.deviceSession.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'sess-1' },
          data: expect.objectContaining({
            lastActive: expect.any(Date),
            expiresAt: expect.any(Date),
          }),
        }),
      );
    });

    it('should return null if session is revoked', async () => {
      prisma.deviceSession.findUnique.mockResolvedValue({
        id: 'sess-1',
        tokenHash: service.hashToken('revoked-token'),
        isRevoked: true,
        expiresAt: new Date(Date.now() + 100000),
      });

      const result = await service.findValidSession('revoked-token');
      expect(result).toBeNull();
      expect(prisma.deviceSession.update).not.toHaveBeenCalled();
    });

    it('should return null if session is expired', async () => {
      prisma.deviceSession.findUnique.mockResolvedValue({
        id: 'sess-1',
        tokenHash: service.hashToken('expired-token'),
        isRevoked: false,
        expiresAt: new Date(Date.now() - 1000), // in the past
      });

      const result = await service.findValidSession('expired-token');
      expect(result).toBeNull();
      expect(prisma.deviceSession.update).not.toHaveBeenCalled();
    });

    it('should return null if profile is suspended or deleted', async () => {
      prisma.deviceSession.findUnique.mockResolvedValueOnce({
        id: 'sess-1',
        tokenHash: service.hashToken('suspended-token'),
        isRevoked: false,
        expiresAt: new Date(Date.now() + 100000),
        profile: { id: 'prof-1', status: 'SUSPENDED' },
      });

      const resSuspended = await service.findValidSession('suspended-token');
      expect(resSuspended).toBeNull();

      prisma.deviceSession.findUnique.mockResolvedValueOnce({
        id: 'sess-2',
        tokenHash: service.hashToken('deleted-token'),
        isRevoked: false,
        expiresAt: new Date(Date.now() + 100000),
        profile: { id: 'prof-2', status: 'ACTIVE', deletedAt: new Date() },
      });

      const resDeleted = await service.findValidSession('deleted-token');
      expect(resDeleted).toBeNull();
    });
  });

  describe('Device List & Remote Sign-Out', () => {
    it('should list all active sessions and correctly mark the current device', async () => {
      prisma.deviceSession.findMany.mockResolvedValue([
        {
          id: 'sess-1',
          tokenHash: service.hashToken('current-token'),
          deviceId: 'dev-1',
          deviceName: 'Laptop',
          ipAddress: '1.2.3.4',
          userAgent: 'Chrome',
          lastActive: new Date(),
          createdAt: new Date(),
        },
        {
          id: 'sess-2',
          tokenHash: service.hashToken('other-token'),
          deviceId: 'dev-2',
          deviceName: 'Phone',
          ipAddress: '5.6.7.8',
          userAgent: 'Safari Mobile',
          lastActive: new Date(),
          createdAt: new Date(),
        },
      ]);

      const list = await service.listSessions('prof-1', 'current-token');

      expect(list.length).toBe(2);
      expect(list[0].isCurrent).toBe(true);
      expect(list[1].isCurrent).toBe(false);
    });

    it('should revoke a specific device session (remote sign-out)', async () => {
      prisma.deviceSession.updateMany.mockResolvedValue({ count: 1 });

      const success = await service.revokeSession('sess-2', 'prof-1');
      expect(success).toBe(true);
      expect(prisma.deviceSession.updateMany).toHaveBeenCalledWith({
        where: { id: 'sess-2', profileId: 'prof-1' },
        data: { isRevoked: true },
      });
    });

    it('should revoke all other sessions except current session', async () => {
      prisma.deviceSession.updateMany.mockResolvedValue({ count: 3 });

      const count = await service.revokeAllOtherSessions('prof-1', 'current-token');
      expect(count).toBe(3);
      expect(prisma.deviceSession.updateMany).toHaveBeenCalledWith({
        where: {
          profileId: 'prof-1',
          tokenHash: { not: service.hashToken('current-token') },
          isRevoked: false,
        },
        data: { isRevoked: true },
      });
    });

    it('should revoke current session on logout', async () => {
      prisma.deviceSession.updateMany.mockResolvedValue({ count: 1 });

      const success = await service.revokeCurrentSession('current-token');
      expect(success).toBe(true);
      expect(prisma.deviceSession.updateMany).toHaveBeenCalledWith({
        where: { tokenHash: service.hashToken('current-token') },
        data: { isRevoked: true },
      });
    });
  });

  describe('Step-Up OTP Tokens for Sensitive Actions', () => {
    it('should generate and verify step-up token for matching profile', () => {
      const stepUpToken = service.generateStepUpToken('prof-1', 'EXPORT_DATA');
      expect(stepUpToken).toBeDefined();

      const isValid = service.verifyStepUpToken(stepUpToken, 'prof-1');
      expect(isValid).toBe(true);

      const isValidWithBearer = service.verifyStepUpToken(`Bearer ${stepUpToken}`, 'prof-1');
      expect(isValidWithBearer).toBe(true);
    });

    it('should reject step-up token if profile does not match with ForbiddenException', () => {
      const stepUpToken = service.generateStepUpToken('prof-1', 'EXPORT_DATA');

      expect(() => service.verifyStepUpToken(stepUpToken, 'different-prof-2')).toThrow(
        ForbiddenException,
      );
    });

    it('should reject missing step-up token with STEP_UP_REQUIRED code', () => {
      try {
        service.verifyStepUpToken('', 'prof-1');
        expect.unreachable('Should have thrown ForbiddenException');
      } catch (e: any) {
        expect(e).toBeInstanceOf(ForbiddenException);
        expect(e.getResponse().code).toBe('STEP_UP_REQUIRED');
      }
    });

    it('should reject expired step-up token with ForbiddenException', () => {
      const expiredToken = jwt.sign(
        { sub: 'prof-1', type: 'STEP_UP' },
        process.env.JWT_SECRET!,
        { expiresIn: '-1s' },
      );

      expect(() => service.verifyStepUpToken(expiredToken, 'prof-1')).toThrow(
        ForbiddenException,
      );
    });
  });

  describe('Long Gap & New Device Detection', () => {
    it('should identify long gap when inactivity is > 30 days', () => {
      const thirtyFiveDaysAgo = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000);
      expect(service.isLongGap({ last_activity_at: thirtyFiveDaysAgo })).toBe(true);

      const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
      expect(service.isLongGap({ last_activity_at: fiveDaysAgo })).toBe(false);
    });

    it('should check if device is new for the profile', async () => {
      prisma.deviceSession.count.mockResolvedValueOnce(0);
      const isNew = await service.isNewDevice('prof-1', 'brand-new-device');
      expect(isNew).toBe(true);

      prisma.deviceSession.count.mockResolvedValueOnce(2);
      const isExisting = await service.isNewDevice('prof-1', 'existing-device');
      expect(isExisting).toBe(false);
    });
  });
});
