import { describe, it, expect } from "vitest";
import { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import * as jwt from "jsonwebtoken";
import { RolesGuard } from "../roles.guard";
import { Public } from "../public.decorator";
import { Roles } from "../roles.decorator";

function makeContext(handler: any, cls: any, token?: string): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({
      getRequest: () => ({
        headers: token ? { authorization: `Bearer ${token}` } : {},
        query: {},
        cookies: {},
      }),
    }),
  } as unknown as ExecutionContext;
}

describe("RolesGuard (DENY-by-default)", () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const secret = process.env.JWT_SECRET || "test-secret";
  process.env.JWT_SECRET = secret;

  const adminToken = jwt.sign(
    { sub: "admin-1", email: "a@example.com", role: "admin" },
    secret,
  );

  it("denies a route with no @Public(), no TraineeAuthGuard, and no @Roles() even with admin JWT", () => {
    class UnannotatedController {
      handler() {}
    }
    const ctx = makeContext(
      UnannotatedController.prototype.handler,
      UnannotatedController,
      adminToken,
    );
    expect(guard.canActivate(ctx)).toBe(false);
  });

  it("allows a route explicitly decorated with @Public()", () => {
    class PublicController {
      @Public()
      handler() {}
    }
    const ctx = makeContext(
      PublicController.prototype.handler,
      PublicController,
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it("allows a route with explicit @Roles('admin') when admin JWT is valid", () => {
    class AdminController {
      @Roles("admin")
      handler() {}
    }
    const ctx = makeContext(
      AdminController.prototype.handler,
      AdminController,
      adminToken,
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
