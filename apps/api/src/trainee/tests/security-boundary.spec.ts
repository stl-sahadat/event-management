// Module: Trainee Security Boundary Tests
// Purpose: Explicit automated security tests proving trainee tokens can never call admin endpoints
// Key Features: Enforces 401/403 on all admin routes for trainee tokens, verifies JwtStrategy & TraineeAuthGuard isolation

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtStrategy } from '../../auth/jwt.strategy';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { RbacGuard } from '../../admin/rbac.guard';
import { TraineeAuthGuard } from '../trainee-auth.guard';
import { DeviceSessionService } from '../device-session.service';
import { ProfileController } from '../../profile/profile.controller';
import { EventsManagementController } from '../../events/events-management.controller';
import { EventsController } from '../../events/events.controller';
import { FormsController } from '../../forms/forms.controller';
import { ScreeningController } from '../../screening/screening.controller';
import { NotificationController } from '../../notification/notification.controller';
import * as jwt from 'jsonwebtoken';

describe('Security Boundary: Trainee vs Admin Endpoints', () => {
  const JWT_SECRET = 'secretKey';
  let reflector: Reflector;
  let jwtStrategy: JwtStrategy;
  let rolesGuard: RolesGuard;
  let rbacGuard: RbacGuard;
  let traineeAuthGuard: TraineeAuthGuard;
  let deviceSessionService: any;

  beforeEach(() => {
    process.env.JWT_SECRET = JWT_SECRET;
    reflector = new Reflector();
    jwtStrategy = new JwtStrategy();
    rolesGuard = new RolesGuard(reflector);
    rbacGuard = new RbacGuard(reflector);
    deviceSessionService = {
      findValidSession: vi.fn(),
      slideSession: vi.fn(),
    };
    traineeAuthGuard = new TraineeAuthGuard(deviceSessionService);
  });

  function createMockContext(
    headers: Record<string, string> = {},
    user: any = null,
    handlerRole: string[] = ['admin'],
  ) {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(handlerRole);
    vi.spyOn(reflector, 'get').mockReturnValue(handlerRole);

    const req: any = {
      headers: { ...headers },
      query: {},
      user,
    };
    const res: any = {
      cookie: vi.fn(),
      clearCookie: vi.fn(),
    };

    return {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => res,
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
  }

  describe('JwtStrategy & Token Validation Barrier', () => {
    it('should reject trainee step-up tokens with UnauthorizedException (401)', async () => {
      const stepUpPayload = {
        sub: 'trainee-uuid-1',
        type: 'STEP_UP',
        purpose: 'SENSITIVE_ACTION',
      };

      await expect(jwtStrategy.validate(stepUpPayload)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should reject tokens with role=trainee with UnauthorizedException (401)', async () => {
      const traineePayload = {
        sub: 'trainee-uuid-1',
        role: 'trainee',
        username: 'trainee_user',
      };

      await expect(jwtStrategy.validate(traineePayload)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should allow valid admin tokens to pass validate()', async () => {
      const adminPayload = {
        sub: 'admin-uuid-1',
        role: 'admin',
        username: 'super_admin',
      };

      const result = await jwtStrategy.validate(adminPayload);
      expect(result.userId).toBe('admin-uuid-1');
      expect(result.role).toBe('admin');
    });
  });

  describe('Admin Endpoints Block Trainee Credentials', () => {
    it('should deny trainee JWT with 403 Forbidden when calling admin-guarded endpoint', () => {
      const traineeToken = jwt.sign(
        { sub: 'trainee-uuid-1', role: 'trainee', username: 'trainee_user' },
        JWT_SECRET,
        { expiresIn: '1h' },
      );

      const context = createMockContext(
        { authorization: `Bearer ${traineeToken}` },
        { userId: 'trainee-uuid-1', role: 'trainee' },
        ['admin'],
      );

      const canActivate = rolesGuard.canActivate(context);
      expect(canActivate).toBe(false);
    });

    it('should deny trainee JWT on multi-role admin endpoints (e.g., admin, event_manager)', () => {
      const traineeToken = jwt.sign(
        { sub: 'trainee-uuid-1', role: 'trainee' },
        JWT_SECRET,
        { expiresIn: '1h' },
      );

      const context = createMockContext(
        { authorization: `Bearer ${traineeToken}` },
        { userId: 'trainee-uuid-1', role: 'trainee' },
        ['admin', 'event_manager'],
      );

      const canActivate = rolesGuard.canActivate(context);
      expect(canActivate).toBe(false);
    });

    it('should deny trainee token in RbacGuard when trainee lacks required permissions', () => {
      const context = createMockContext(
        {},
        { userId: 'trainee-uuid-1', role: 'trainee', permissions: ['TRAINEE_VIEW_PROFILE'] },
        ['EXPORT_APPLICANTS', 'MANAGE_EVENTS'],
      );

      expect(() => rbacGuard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should deny trainee token in RbacGuard when user has no permissions array', () => {
      const context = createMockContext(
        {},
        { userId: 'trainee-uuid-1', role: 'trainee' },
        ['admin'],
      );

      expect(() => rbacGuard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should reject opaque trainee session token on admin endpoint with invalid JWT', () => {
      const opaqueSessionToken = '6f8a4b3c2d1e0f9a8b7c6d5e4f3a2b1c';

      const context = createMockContext(
        { authorization: `Bearer ${opaqueSessionToken}` },
        null,
        ['admin'],
      );

      const canActivate = rolesGuard.canActivate(context);
      expect(canActivate).toBe(false);
    });

    it('should reject step-up JWT token on admin endpoints', () => {
      const stepUpToken = jwt.sign(
        { sub: 'trainee-uuid-1', type: 'STEP_UP', purpose: 'EXPORT_DATA' },
        JWT_SECRET,
        { expiresIn: '10m' },
      );

      const context = createMockContext(
        { authorization: `Bearer ${stepUpToken}` },
        { userId: 'trainee-uuid-1', type: 'STEP_UP' }, // no admin role
        ['admin'],
      );

      const canActivate = rolesGuard.canActivate(context);
      expect(canActivate).toBe(false);
    });

    it('should allow valid admin credentials through RolesGuard', () => {
      const adminToken = jwt.sign(
        { sub: 'admin-uuid-1', role: 'admin', username: 'super_admin' },
        JWT_SECRET,
        { expiresIn: '1h' },
      );

      const context = createMockContext(
        { authorization: `Bearer ${adminToken}` },
        { userId: 'admin-uuid-1', role: 'admin' },
        ['admin'],
      );

      const canActivate = rolesGuard.canActivate(context);
      expect(canActivate).toBe(true);
    });
  });

  describe('Admin Controllers Route Security Verification', () => {
    it('should verify ProfileController has class-level admin roles protection', () => {
      const roles = Reflect.getMetadata('roles', ProfileController);
      expect(roles).toBeDefined();
      expect(roles).toContain('admin');
    });

    it('should verify EventsManagementController has class-level admin/event_manager protection', () => {
      const roles = Reflect.getMetadata('roles', EventsManagementController);
      expect(roles).toBeDefined();
      expect(roles).toContain('admin');
      expect(roles).toContain('event_manager');
    });

    it('should verify NotificationController has class-level admin protection', () => {
      const roles = Reflect.getMetadata('roles', NotificationController);
      expect(roles).toBeDefined();
      expect(roles).toContain('admin');
    });

    it('should verify EventsController write operations require admin role', () => {
      const createRoles = Reflect.getMetadata('roles', EventsController.prototype.create);
      expect(createRoles).toBeDefined();
      expect(createRoles).toContain('admin');

      const transitionRoles = Reflect.getMetadata(
        'roles',
        EventsController.prototype.transitionState,
      );
      expect(transitionRoles).toBeDefined();
      expect(transitionRoles).toContain('admin');
    });

    it('should verify FormsController admin operations require admin role', () => {
      const createFormRoles = Reflect.getMetadata(
        'roles',
        FormsController.prototype.createForm,
      );
      expect(createFormRoles).toBeDefined();
      expect(createFormRoles).toContain('admin');

      const createVersionRoles = Reflect.getMetadata(
        'roles',
        FormsController.prototype.createVersion,
      );
      expect(createVersionRoles).toBeDefined();
      expect(createVersionRoles).toContain('admin');
    });

    it('should verify ScreeningController admin operations require admin or event_manager', () => {
      const processRoles = Reflect.getMetadata(
        'roles',
        ScreeningController.prototype.processScreening,
      );
      expect(processRoles).toBeDefined();
      expect(processRoles).toContain('admin');

      const finalizeRoles = Reflect.getMetadata(
        'roles',
        ScreeningController.prototype.finalizeSelection,
      );
      expect(finalizeRoles).toBeDefined();
      expect(finalizeRoles).toContain('admin');
    });
  });

  describe('TraineeAuthGuard Isolation', () => {
    it('should allow trainee with valid active device session', async () => {
      const sessionToken = 'valid-session-token-12345';
      const mockProfile = { id: 'prof-1', mobile: '+8801700000000', name: 'Karim', status: 'ACTIVE' };
      const mockSession = {
        id: 'sess-1',
        profileId: 'prof-1',
        profile: mockProfile,
        isRevoked: false,
        expiresAt: new Date(Date.now() + 100000),
      };

      deviceSessionService.findValidSession.mockResolvedValue(mockSession);

      const context = createMockContext({
        cookie: `trainee_session=${sessionToken}`,
      });

      const canActivate = await traineeAuthGuard.canActivate(context);
      expect(canActivate).toBe(true);

      const req = context.switchToHttp().getRequest();
      expect(req.user.userId).toBe('prof-1');
      expect(req.user.role).toBe('trainee');
      expect(req.trainee.mobile).toBe('+8801700000000');
    });

    it('should deny request without any session token (cookie or header) with 401 Unauthorized', async () => {
      const context = createMockContext({});

      await expect(traineeAuthGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should reject admin JWT on trainee endpoint when no device session exists with 401 Unauthorized', async () => {
      const adminToken = jwt.sign(
        { sub: 'admin-1', role: 'admin' },
        JWT_SECRET,
        { expiresIn: '1h' },
      );

      deviceSessionService.findValidSession.mockResolvedValue(null);

      const context = createMockContext({
        authorization: `Bearer ${adminToken}`,
      });

      await expect(traineeAuthGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should reject revoked trainee session with 401 Unauthorized', async () => {
      deviceSessionService.findValidSession.mockResolvedValue(null);

      const context = createMockContext({
        cookie: 'trainee_session=revoked-token-999',
      });

      await expect(traineeAuthGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should reject session for suspended or deleted profile with 401 Unauthorized', async () => {
      deviceSessionService.findValidSession.mockResolvedValue(null);

      const context = createMockContext({
        cookie: 'trainee_session=suspended-user-token',
      });

      await expect(traineeAuthGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});
