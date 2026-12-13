// Module: CSRF Guard
// Purpose: Protect cookie-authenticated state-changing mutations from Cross-Site Request Forgery
// Key Features: Double-submit cookie verification for admin & trainee sessions, normalized pathname matching

import * as crypto from "crypto";
import * as path from "path";
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from "@nestjs/common";

const CSRF_EXEMPT_EXACT_PATHS = new Set<string>([
  "/auth/admin/login",
  "/auth/admin/demo-login",
  "/api/auth/admin/demo-login",
  "/auth/trainee/demo-login",
  "/api/auth/trainee/demo-login",
  "/otp/request",
  "/otp/send",
  "/otp/verify",
  "/magic-link/send",
  "/auth/magic-link/send",
  "/api/magic-link/send",
  "/api/auth/magic-link/send",
  "/magic-link/verify",
  "/auth/magic-link/verify",
  "/api/magic-link/verify",
  "/api/auth/magic-link/verify",
  "/magic-link/exchange",
  "/magic-link/consume",
]);

const CSRF_EXEMPT_TOKEN_PATH_PATTERNS: RegExp[] = [
  /^(?:\/api)?\/emergency\/respond\/[^/]+$/,
  /^(?:\/api)?\/recognition\/reunion\/rsvp\/[^/]+$/,
  /^(?:\/api)?\/broadcasts\/rsvp\/[^/]+$/,
];

export function normalizePathname(rawUrl: string): string {
  const withoutQueryOrHash = (rawUrl || "/").split(/[?#]/)[0] || "/";
  let decoded = withoutQueryOrHash;
  for (let i = 0; i < 2; i++) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      break;
    }
  }
  const collapsed = decoded.replace(/\\/g, "/").replace(/\/+/g, "/");
  const resolved = path.posix.normalize(
    collapsed.startsWith("/") ? collapsed : `/${collapsed}`,
  );
  const trimmed =
    resolved.length > 1 && resolved.endsWith("/")
      ? resolved.slice(0, -1)
      : resolved;
  return trimmed.toLowerCase();
}

function getCookieValue(
  request: { cookies?: Record<string, string>; headers?: { cookie?: string } },
  name: string,
): string | undefined {
  if (request.cookies && typeof request.cookies[name] === "string") {
    return request.cookies[name];
  }
  const rawCookie = request.headers?.cookie;
  if (typeof rawCookie !== "string") return undefined;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = rawCookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
  if (!match) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function tokensMatch(a: unknown, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) {
    return false;
  }
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const method = (request.method || "").toUpperCase();

    // Safe read methods do not need CSRF protection
    if (["GET", "HEAD", "OPTIONS"].includes(method)) {
      return true;
    }

    // Direct bearer token callers (e.g. CLI, tests, mobile app) are not vulnerable to browser CSRF
    const authHeader = request.headers?.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      return true;
    }

    // Match strictly against normalized pathname (never query string, never substring)
    const pathname = normalizePathname(request.url || "/");
    if (
      CSRF_EXEMPT_EXACT_PATHS.has(pathname) ||
      CSRF_EXEMPT_TOKEN_PATH_PATTERNS.some((pattern) => pattern.test(pathname))
    ) {
      return true;
    }

    const headerCsrf =
      request.headers?.["x-csrf-token"] ||
      request.headers?.["x-xsrf-token"] ||
      request.body?._csrf ||
      request.body?.csrfToken;

    // Enforce double-submit CSRF for admin cookie-authenticated mutations
    const adminToken = getCookieValue(request, "admin_token");
    if (adminToken) {
      const adminCsrf = getCookieValue(request, "admin_csrf_token");
      if (!tokensMatch(adminCsrf, headerCsrf)) {
        throw new ForbiddenException(
          "Invalid or missing CSRF token for cookie-authenticated mutation",
        );
      }
    }

    // Enforce double-submit CSRF for trainee cookie-authenticated mutations
    const traineeToken = getCookieValue(request, "trainee_session");
    if (traineeToken) {
      const traineeCsrf = getCookieValue(request, "trainee_csrf_token");
      if (!tokensMatch(traineeCsrf, headerCsrf)) {
        throw new ForbiddenException(
          "Invalid or missing CSRF token for trainee cookie-authenticated mutation",
        );
      }
    }

    return true;
  }
}
