import { ExecutionContext, ForbiddenException } from '@nestjs/common';

// Mock the imports

// Reflector will be spied upon in the tests instead of mocked here.


import { RbacGuard } from '../rbac.guard';
import { Reflector } from '@nestjs/core';
import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('RbacGuard', () => {
  let guard: any;
  let reflector: any;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RbacGuard(reflector);
  });

  it('should deny access if no user', () => {
    vi.spyOn(reflector, 'get').mockReturnValue(['admin']);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: null }),
      }),
      getHandler: () => ({}),
    } as ExecutionContext;
    
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
