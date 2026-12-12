import { Client } from "pg";
import {
  API_URL,
  TEST_DB_URL,
  ensureAdminTotpSetup,
  getAdminSession,
  resetRoleSessionCache,
} from "../test-env";

export default async function globalSetup() {
  resetRoleSessionCache();
  // Ensure seeded admin starts without TOTP lock so getAdminSession() can login cleanly,
  // then enable TOTP once so /admin/* UI pages do not redirect to /admin/totp-setup.
  try {
    const pgClient = new Client({ connectionString: TEST_DB_URL });
    await pgClient.connect();
    await pgClient.query(
      `UPDATE "AdminUser" SET "totpEnabled" = false, "totpSecret" = NULL, "failedLoginCount" = 0, "failedLoginAttempts" = 0, "lockedUntil" = NULL WHERE email = $1`,
      [process.env.ADMIN_SEED_EMAIL || "admin@assunnah.org"],
    );
    await pgClient.end();
  } catch {
    // Ignore if DB is unavailable for offline specs
  }

  // Warm up ONE shared admin login cookie jar before parallel specs run,
  // avoiding concurrent POST /auth/admin/login calls tripping the IP throttle.
  try {
    const probe = await fetch(`${API_URL}/events`, {
      signal: AbortSignal.timeout(3000),
    });
    if (probe.ok || probe.status < 500) {
      const session = await getAdminSession();
      await ensureAdminTotpSetup(session);
    }
  } catch {
    // Offline static specs (e.g. sec-004/sec-007/sec-013/missing-admin-ui) may run without a server.
  }
}
