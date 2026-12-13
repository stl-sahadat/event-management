import { describe, it, expect } from "vitest";
import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { CsrfGuard } from "../csrf.guard";

function createMockContext(opts: {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  body?: Record<string, unknown>;
}): ExecutionContext {
  const req = {
    method: opts.method ?? "POST",
    url: opts.url ?? "/events",
    headers: opts.headers ?? {},
    cookies: opts.cookies ?? {},
    body: opts.body ?? {},
  };
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

describe("CsrfGuard", () => {
  const guard = new CsrfGuard();

  it("allows safe HTTP methods without CSRF token even with session cookies", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      const ctx = createMockContext({
        method,
        url: "/admin/events",
        cookies: { admin_token: "jwt", admin_csrf_token: "csrf-1" },
      });
      expect(guard.canActivate(ctx)).toBe(true);
    }
  });

  it("allows Bearer-authenticated requests without CSRF token", () => {
    const ctx = createMockContext({
      method: "POST",
      url: "/admin/events",
      headers: { authorization: "Bearer some-jwt" },
      cookies: { admin_token: "jwt", admin_csrf_token: "csrf-1" },
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it("rejects cookie-authenticated admin mutation missing x-csrf-token", () => {
    const ctx = createMockContext({
      method: "POST",
      url: "/certificates/bulk-issue",
      cookies: { admin_token: "jwt", admin_csrf_token: "csrf-secret" },
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it("rejects cookie-authenticated trainee mutation missing x-csrf-token", () => {
    const ctx = createMockContext({
      method: "POST",
      url: "/trainee/profile",
      cookies: { trainee_session: "sess", trainee_csrf_token: "csrf-secret" },
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it("allows cookie-authenticated mutation when x-csrf-token matches cookie", () => {
    const ctx = createMockContext({
      method: "PATCH",
      url: "/profiles/123/portal-access",
      headers: { "x-csrf-token": "csrf-secret" },
      cookies: { admin_token: "jwt", admin_csrf_token: "csrf-secret" },
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it("exempts /auth/magic-link/send and /magic-link/send even when session cookie is present", () => {
    for (const url of [
      "/auth/admin/demo-login",
      "/api/auth/admin/demo-login",
      "/auth/trainee/demo-login",
      "/api/auth/trainee/demo-login",
      "/magic-link/send",
      "/auth/magic-link/send",
      "/api/magic-link/send",
      "/api/auth/magic-link/send",
      "/magic-link/verify",
      "/auth/magic-link/verify",
      "/otp/request",
    ]) {
      const ctx = createMockContext({
        method: "POST",
        url,
        cookies: {
          trainee_session: "stale-sess",
          trainee_csrf_token: "t-csrf",
        },
      });
      expect(guard.canActivate(ctx)).toBe(true);
    }
  });

  it("exempts public token-based endpoints even when browser holds a session cookie", () => {
    for (const url of [
      "/emergency/respond/test-magic-token",
      "/api/emergency/respond/test-magic-token",
      "/recognition/reunion/rsvp/reunion-tok-123",
      "/api/recognition/reunion/rsvp/reunion-tok-123",
      "/broadcasts/rsvp/broadcast-tok-456",
      "/api/broadcasts/rsvp/broadcast-tok-456",
      "/emergency/respond/test-magic-token?foo=bar",
    ]) {
      const ctx = createMockContext({
        method: "POST",
        url,
        cookies: { admin_token: "jwt", admin_csrf_token: "csrf-secret" },
      });
      expect(guard.canActivate(ctx)).toBe(true);
    }
  });

  it("does not exempt extra path segments or base paths under public token prefixes", () => {
    for (const url of [
      "/emergency/respond",
      "/emergency/respond/tok/extra",
      "/recognition/reunion/rsvp/tok/extra",
      "/broadcasts/rsvp/tok/extra",
    ]) {
      const ctx = createMockContext({
        method: "POST",
        url,
        cookies: { admin_token: "jwt", admin_csrf_token: "csrf-secret" },
      });
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    }
  });
});
