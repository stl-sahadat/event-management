import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

if (process.env.NODE_ENV === "test" && !process.env.ENABLE_DEBUG_OTP) {
  process.env.ENABLE_DEBUG_OTP = "true";
}

export const API_PORT = Number(
  process.env.API_PORT || process.env.PORT || 3001,
);
export const WEB_PORT = Number(process.env.WEB_PORT || 3000);

export const API_URL = (
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  `http://localhost:${API_PORT}`
).replace(/\/$/, "");

export const WEB_URL = (
  process.env.WEB_URL ||
  process.env.PLAYWRIGHT_BASE_URL ||
  `http://localhost:${WEB_PORT}`
).replace(/\/$/, "");

export const TEST_DB_URL =
  process.env.DATABASE_URL ||
  "postgresql://user:password@localhost:5432/event_management_test?schema=public";

export const SHADOW_TEST_DB_URL =
  process.env.SHADOW_DATABASE_URL ||
  "postgresql://user:password@localhost:5432/event_management_shadow?schema=public";

export const REDIS_URL =
  process.env.REDIS_URL ||
  `redis://:${process.env.REDIS_PASSWORD || "dev-local-redis-pass"}@${process.env.REDIS_HOST || "127.0.0.1"}:${process.env.REDIS_PORT || 6379}`;

export const DEFAULT_ADMIN_EMAIL =
  process.env.ADMIN_SEED_EMAIL || "admin@assunnah.org";
export const DEFAULT_ADMIN_PASSWORD =
  process.env.ADMIN_SEED_PASSWORD || "SuperSecretAdminPassword123!";

export interface CachedCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  httpOnly?: boolean;
  sameSite?: "Lax" | "Strict" | "None";
  secure?: boolean;
}

export interface RoleSession {
  roleKey: string;
  email: string;
  accessToken: string;
  csrfToken: string;
  cookieHeader: string;
  cookies: CachedCookie[];
  authHeaders: Record<string, string>;
}

const CACHE_TAG = crypto
  .createHash("sha256")
  .update(`${API_URL}|${WEB_URL}`)
  .digest("hex")
  .slice(0, 12);

const CACHE_FILE =
  process.env.PLAYWRIGHT_AUTH_CACHE_FILE ||
  path.join(os.tmpdir(), `assunnah-role-jars-${CACHE_TAG}.json`);
const LOCK_FILE = `${CACHE_FILE}.lock`;

function sleepSync(ms: number): void {
  const arr = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(arr, 0, 0, ms);
}

function withFileLock<T>(fn: () => Promise<T>): Promise<T> {
  return (async () => {
    const deadline = Date.now() + 20_000;
    while (true) {
      try {
        const fd = fs.openSync(LOCK_FILE, "wx");
        fs.closeSync(fd);
        break;
      } catch (err: any) {
        if (err?.code !== "EEXIST") throw err;
        try {
          const st = fs.statSync(LOCK_FILE);
          if (Date.now() - st.mtimeMs > 30_000) {
            fs.unlinkSync(LOCK_FILE);
            continue;
          }
        } catch {
          // lock released concurrently
        }
        if (Date.now() > deadline) {
          throw new Error(`Timed out waiting for auth jar lock: ${LOCK_FILE}`);
        }
        sleepSync(50);
      }
    }

    try {
      return await fn();
    } finally {
      try {
        fs.unlinkSync(LOCK_FILE);
      } catch {
        // ignore
      }
    }
  })();
}

function readCache(): Record<string, RoleSession> {
  if (!fs.existsSync(CACHE_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) || {};
  } catch {
    return {};
  }
}

function writeCache(data: Record<string, RoleSession>): void {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
}

export function resetRoleSessionCache(): void {
  try {
    if (fs.existsSync(CACHE_FILE)) fs.unlinkSync(CACHE_FILE);
  } catch {
    // ignore
  }
}

function parseSetCookies(res: Response, webHost: string): CachedCookie[] {
  const anyHeaders = res.headers as unknown as {
    getSetCookie?: () => string[];
  };
  const rawList =
    typeof anyHeaders.getSetCookie === "function"
      ? anyHeaders.getSetCookie()
      : [];

  const parsed: CachedCookie[] = [];
  for (const raw of rawList) {
    const parts = raw.split(";").map((p) => p.trim());
    const [nameVal, ...attrs] = parts;
    if (!nameVal) continue;
    const eq = nameVal.indexOf("=");
    if (eq <= 0) continue;
    const name = nameVal.slice(0, eq).trim();
    const value = nameVal.slice(eq + 1).trim();
    const lowerAttrs = attrs.map((a) => a.toLowerCase());
    parsed.push({
      name,
      value,
      domain: webHost,
      path: "/",
      httpOnly: lowerAttrs.includes("httponly"),
      secure: lowerAttrs.includes("secure"),
      sameSite: lowerAttrs.some((a) => a.includes("samesite=strict"))
        ? "Strict"
        : "Lax",
    });
  }
  return parsed;
}

export async function getRoleSession(
  roleKey = "super_admin",
  credentials?: { email: string; password: string; code?: string },
): Promise<RoleSession> {
  const email = credentials?.email || DEFAULT_ADMIN_EMAIL;
  const password = credentials?.password || DEFAULT_ADMIN_PASSWORD;
  const webHost = new URL(WEB_URL).hostname;

  return withFileLock(async () => {
    const cache = readCache();
    const existing = cache[roleKey];
    if (existing && existing.email === email && existing.accessToken) {
      try {
        const probe = await fetch(`${API_URL}/auth/admin/me`, {
          headers: { Authorization: `Bearer ${existing.accessToken}` },
        });
        if (probe.status === 200) {
          return existing;
        }
      } catch {
        // fall through to fresh login
      }
    }

    const res = await fetch(`${API_URL}/auth/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        ...(credentials?.code ? { code: credentials.code } : {}),
      }),
    });

    const bodyText = await res.text();
    let body: any = {};
    try {
      body = JSON.parse(bodyText);
    } catch {
      // non-json
    }

    if (res.status !== 200 || !body?.accessToken) {
      throw new Error(
        `Shared role login failed for ${roleKey} (${email}): HTTP ${res.status} ${bodyText}`,
      );
    }

    const cookies = parseSetCookies(res, webHost);
    if (!cookies.some((c) => c.name === "admin_token")) {
      cookies.push({
        name: "admin_token",
        value: body.accessToken,
        domain: webHost,
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      });
    }

    let csrfCookie = cookies.find((c) => /csrf/i.test(c.name));
    if (!csrfCookie) {
      csrfCookie = {
        name: "admin_csrf_token",
        value: `pw-csrf-${crypto.randomBytes(8).toString("hex")}`,
        domain: webHost,
        path: "/",
        httpOnly: false,
        sameSite: "Lax",
      };
      cookies.push(csrfCookie);
    }

    const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    const session: RoleSession = {
      roleKey,
      email,
      accessToken: body.accessToken,
      csrfToken: csrfCookie.value,
      cookieHeader,
      cookies,
      authHeaders: {
        Authorization: `Bearer ${body.accessToken}`,
        "x-csrf-token": csrfCookie.value,
        Cookie: cookieHeader,
        "content-type": "application/json",
      },
    };

    cache[roleKey] = session;
    writeCache(cache);
    return session;
  });
}

export async function getAdminSession(): Promise<RoleSession> {
  return getRoleSession("super_admin");
}

export async function ensureAdminTotpSetup(
  session: RoleSession,
): Promise<void> {
  const meRes = await fetch(`${API_URL}/auth/admin/me`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });
  if (!meRes.ok) return;
  const meBody = (await meRes.json().catch(() => ({}))) as {
    user?: { totpEnabled?: boolean };
  };
  if (meBody?.user?.totpEnabled) return;

  const setupRes = await fetch(`${API_URL}/auth/admin/totp/setup`, {
    method: "POST",
    headers: session.authHeaders,
  });
  if (!setupRes.ok) {
    throw new Error(
      `TOTP setup request failed: HTTP ${setupRes.status} ${await setupRes.text()}`,
    );
  }
  const setupData = (await setupRes.json()) as { secret?: string };
  if (!setupData?.secret) {
    throw new Error("TOTP setup did not return a secret");
  }

  const { generateSync } = await import("otplib");
  const code = generateSync({ secret: setupData.secret });
  const verifyRes = await fetch(`${API_URL}/auth/admin/totp/verify`, {
    method: "POST",
    headers: session.authHeaders,
    body: JSON.stringify({ code }),
  });
  if (!verifyRes.ok) {
    throw new Error(
      `TOTP verify failed: HTTP ${verifyRes.status} ${await verifyRes.text()}`,
    );
  }
}
