import { describe, it, expect, beforeEach, vi } from "vitest";
import { StarRatingController } from "../star-rating.controller";
import { RbacGuard } from "../../admin/rbac.guard";
import { Reflector } from "@nestjs/core";
import { ExecutionContext, ForbiddenException } from "@nestjs/common";

describe("Star Rating Security & RBAC Access Control", () => {
  let rbacGuard: RbacGuard;
  let reflector: Reflector;
  let controller: StarRatingController;
  let mockRatingService: any;

  beforeEach(() => {
    reflector = new Reflector();
    rbacGuard = new RbacGuard(reflector);

    mockRatingService = {
      recomputeAllRatings: vi.fn(() =>
        Promise.resolve({ success: true, processedCount: 10 }),
      ),
      getShortlist: vi.fn(() => Promise.resolve({ data: [], total: 0 })),
      getSnapshotHistory: vi.fn(() => Promise.resolve([])),
      getBandingRules: vi.fn(() => Promise.resolve({})),
      updateBandingRules: vi.fn(() => Promise.resolve({})),
    };

    controller = new StarRatingController(mockRatingService);
  });

  function createMockExecutionContext(
    user: any,
    handler: any,
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
      getHandler: () => handler,
      getClass: () => StarRatingController,
    } as unknown as ExecutionContext;
  }

  it("T006-1: RbacGuard should REJECT admin user lacking rating.view permission with 403 Forbidden", () => {
    const unprivilegedUser = {
      id: "admin-without-rating-view",
      role: "admin",
      permissions: ["events.manage", "check-in.view"],
    };

    const context = createMockExecutionContext(
      unprivilegedUser,
      StarRatingController.prototype.getShortlist,
    );

    expect(() => rbacGuard.canActivate(context)).toThrow(ForbiddenException);
  });

  it("T006-2: RbacGuard should ALLOW admin user having rating.view permission", () => {
    const privilegedUser = {
      id: "admin-with-rating-view",
      role: "admin",
      permissions: ["rating.view", "events.manage"],
    };

    const context = createMockExecutionContext(
      privilegedUser,
      StarRatingController.prototype.getShortlist,
    );

    const allowed = rbacGuard.canActivate(context);
    expect(allowed).toBe(true);
  });

  it("T006-3: RbacGuard should ALLOW super_admin role even without explicit permissions array", () => {
    const superAdminUser = {
      id: "super-admin-root",
      role: "super_admin",
      permissions: ["super_admin"],
    };

    const context = createMockExecutionContext(
      superAdminUser,
      StarRatingController.prototype.recomputeRatings,
    );

    const allowed = rbacGuard.canActivate(context);
    expect(allowed).toBe(true);
  });
});
