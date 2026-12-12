// Module: Trainee Controller Tests
// Purpose: Integration/unit tests for trainee portal controller actions and step-up enforcement
// Key Features: Step-up token gate on personal data export, device session revocation, profile retrieval

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TraineeController } from '../trainee.controller';
import { ForbiddenException } from '@nestjs/common';
import { TRAINEE_PROFILE_SELECT, TRAINEE_EXPORT_SELECT } from '../trainee.dto';

describe('TraineeController', () => {
  let controller: TraineeController;
  let deviceSessionService: any;
  let profileService: any;
  let otpService: any;
  let prisma: any;

  beforeEach(() => {
    deviceSessionService = {
      listSessions: vi.fn().mockResolvedValue([
        { id: 'sess-1', deviceId: 'dev-1', isCurrent: true },
      ]),
      revokeSession: vi.fn().mockResolvedValue(true),
      revokeAllOtherSessions: vi.fn().mockResolvedValue(2),
      revokeCurrentSession: vi.fn().mockResolvedValue(true),
      verifyStepUpToken: vi.fn(),
    };

    profileService = {
      requestMobileChange: vi.fn().mockResolvedValue({ requestId: 'req-1' }),
      verifyOldMobileChange: vi.fn().mockResolvedValue({ oldVerified: true }),
      verifyNewMobileChange: vi.fn().mockResolvedValue({ newVerified: true }),
      verifyAndFinalizeMobileChange: vi.fn().mockResolvedValue({ success: true }),
    };

    otpService = {
      sendOtp: vi.fn().mockResolvedValue({ message: 'OTP sent' }),
      verifyOtp: vi.fn().mockResolvedValue({ verified: true, stepUpToken: 'valid-token' }),
    };

    prisma = {
      profile: {
        findUnique: vi.fn(),
      },
    };

    controller = new TraineeController(
      deviceSessionService,
      profileService,
      otpService,
      prisma,
    );
  });

  const mockReq = {
    user: { userId: 'prof-1', sessionToken: 'current-token-123' },
    trainee: { id: 'prof-1', mobile: '+8801711111111' },
    ip: '127.0.0.1',
    headers: {},
  };

  const mockRes = {
    clearCookie: vi.fn(),
  };

  it('should return profile information for authenticated trainee', async () => {
    prisma.profile.findUnique.mockResolvedValue({
      id: 'prof-1',
      name: 'Rahim',
      mobile: '+8801711111111',
      submissions: [],
      checkIns: [],
    });

    const res = await controller.getProfile(mockReq);
    expect(res.profile!.id).toBe('prof-1');
    expect(prisma.profile.findUnique).toHaveBeenCalledWith({
      where: { id: 'prof-1' },
      select: TRAINEE_PROFILE_SELECT,
    });
  });

  it('should strictly exclude stars, red_flag, and metadata from trainee profile query allow-list', () => {
    expect((TRAINEE_PROFILE_SELECT as any).stars).toBeUndefined();
    expect((TRAINEE_PROFILE_SELECT as any).red_flag).toBeUndefined();
    expect((TRAINEE_PROFILE_SELECT as any).metadata).toBeUndefined();
    expect((TRAINEE_EXPORT_SELECT as any).stars).toBeUndefined();
    expect((TRAINEE_EXPORT_SELECT as any).red_flag).toBeUndefined();
    expect((TRAINEE_EXPORT_SELECT as any).metadata).toBeUndefined();
  });

  it('should list device sessions and call revokeSession on DELETE', async () => {
    const list = await controller.listDevices(mockReq);
    expect(list.devices.length).toBe(1);

    const revokeRes = await controller.revokeDevice('sess-1', mockReq);
    expect(revokeRes.success).toBe(true);
    expect(deviceSessionService.revokeSession).toHaveBeenCalledWith('sess-1', 'prof-1');
  });

  it('should clear trainee_session cookie and revoke current session on logout', async () => {
    const res = await controller.logout(mockReq, mockRes as any);
    expect(res.success).toBe(true);
    expect(deviceSessionService.revokeCurrentSession).toHaveBeenCalledWith('current-token-123');
    expect(mockRes.clearCookie).toHaveBeenCalledWith('trainee_session', { path: '/' });
  });

  it('should enforce step-up OTP token requirement when exporting personal data', async () => {
    deviceSessionService.verifyStepUpToken.mockImplementation(() => {
      throw new ForbiddenException({ code: 'STEP_UP_REQUIRED' });
    });

    await expect(
      controller.exportPersonalData(mockReq, undefined, undefined),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.profile.findUnique).not.toHaveBeenCalled();
  });

  it('should export personal data when valid step-up token is provided', async () => {
    deviceSessionService.verifyStepUpToken.mockReturnValue(true);
    prisma.profile.findUnique.mockResolvedValue({
      id: 'prof-1',
      name: 'Rahim',
      submissions: [{ id: 'sub-1' }],
      checkIns: [],
      sessions: [{ id: 'sess-1' }],
    });

    const res = await controller.exportPersonalData(
      mockReq,
      'valid-step-up-token',
      undefined,
    );

    expect(res.profile!.id).toBe('prof-1');
    expect(res.exportedAt).toBeDefined();
    expect(prisma.profile.findUnique).toHaveBeenCalledWith({
      where: { id: 'prof-1' },
      select: TRAINEE_EXPORT_SELECT,
    });
    expect(deviceSessionService.verifyStepUpToken).toHaveBeenCalledWith(
      'valid-step-up-token',
      'prof-1',
    );
  });

  it('should enforce step-up OTP token requirement when requesting mobile change', async () => {
    deviceSessionService.verifyStepUpToken.mockImplementation(() => {
      throw new ForbiddenException({ code: 'STEP_UP_REQUIRED' });
    });

    await expect(
      controller.requestChangeMobile('01722222222', mockReq, undefined, undefined),
    ).rejects.toThrow(ForbiddenException);

    expect(profileService.requestMobileChange).not.toHaveBeenCalled();
  });

  it('should allow mobile change request when valid step-up token is provided and pass profileId to verification', async () => {
    deviceSessionService.verifyStepUpToken.mockReturnValue(true);

    const res = await controller.requestChangeMobile(
      '01722222222',
      mockReq,
      'step-up-token-123',
      undefined,
    );
    expect(res.requestId).toBe('req-1');
    expect(deviceSessionService.verifyStepUpToken).toHaveBeenCalledWith(
      'step-up-token-123',
      'prof-1',
    );
    expect(profileService.requestMobileChange).toHaveBeenCalledWith(
      'prof-1',
      '01722222222',
      '127.0.0.1',
      undefined,
      'step-up-token-123',
    );

    await controller.verifyOldMobile('req-1', '123456', mockReq);
    expect(profileService.verifyOldMobileChange).toHaveBeenCalledWith(
      'req-1',
      '123456',
      '127.0.0.1',
      undefined,
      'prof-1',
    );
  });
});
