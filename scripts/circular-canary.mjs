#!/usr/bin/env node
/**
 * Canary contract check for 25 existing API endpoints.
 * Usage:
 *   node scripts/circular-canary.mjs --capture   (saves baseline)
 *   node scripts/circular-canary.mjs             (verifies against baseline)
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const API_URL = process.env.API_URL || "http://127.0.0.1:3116";
const BASELINE_PATH = path.resolve(
  __dirname,
  "../docs/features/district-circular/baseline/canary-responses.json",
);

function getShape(val, depth = 0) {
  if (val === null) return "null";
  if (Array.isArray(val)) {
    if (val.length === 0) return ["empty"];
    return [getShape(val[0], depth + 1)];
  }
  if (typeof val === "object") {
    if (depth > 3) return "object";
    const out = {};
    for (const k of Object.keys(val).sort()) {
      out[k] = getShape(val[k], depth + 1);
    }
    return out;
  }
  return typeof val;
}

async function main() {
  const capture = process.argv.includes("--capture");

  // Authenticate as demo super admin for admin canary endpoints
  const loginRes = await fetch(`${API_URL}/auth/admin/demo-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  const cookies = loginRes.headers.getSetCookie
    ? loginRes.headers.getSetCookie()
    : [loginRes.headers.get("set-cookie")].filter(Boolean);
  const cookieHeader = cookies.map((c) => c.split(";")[0]).join("; ");
  const adminHeaders = cookieHeader ? { Cookie: cookieHeader } : {};

  // Discover one real eventId and noticeId for detail endpoints
  const eventsRes = await fetch(`${API_URL}/events`);
  const eventsJson = await eventsRes.json().catch(() => []);
  const eventsArr = Array.isArray(eventsJson)
    ? eventsJson
    : eventsJson?.data || [];
  const sampleEventId = eventsArr[0]?.id || "phase4-active-event";

  const noticesRes = await fetch(`${API_URL}/notices?limit=1`);
  const noticesJson = await noticesRes.json().catch(() => ({}));
  const sampleNoticeId = noticesJson?.data?.[0]?.id || "nonexistent";

  const endpoints = [
    { name: "health", method: "GET", path: "/health" },
    { name: "events_list", method: "GET", path: "/events" },
    { name: "events_detail", method: "GET", path: `/events/${sampleEventId}` },
    { name: "forms_event", method: "GET", path: `/forms/event/${sampleEventId}` },
    { name: "notices_list", method: "GET", path: "/notices?limit=5" },
    { name: "notices_detail", method: "GET", path: `/notices/${sampleNoticeId}` },
    { name: "articles_list", method: "GET", path: "/articles?limit=3" },
    { name: "articles_categories", method: "GET", path: "/articles/categories" },
    { name: "trainers_list", method: "GET", path: "/trainers?limit=4" },
    { name: "gallery_albums", method: "GET", path: "/gallery/albums?limit=4" },
    { name: "resources_list", method: "GET", path: "/resources" },
    { name: "geo_divisions", method: "GET", path: "/geo/divisions" },
    { name: "cert_verify_missing", method: "GET", path: "/certificates/verify/NOT-FOUND-CANARY" },
    {
      name: "otp_request_validation",
      method: "POST",
      path: "/otp/request",
      body: { mobile: "invalid" },
    },
    { name: "magic_inspect_missing", method: "GET", path: "/magic-link/inspect/invalid-canary" },
    { name: "trainee_me_unauth", method: "GET", path: "/trainee/me" },
    { name: "admin_me", method: "GET", path: "/auth/admin/me", headers: adminHeaders },
    { name: "admin_events_stats", method: "GET", path: "/admin/events/stats", headers: adminHeaders },
    { name: "admin_notices_list", method: "GET", path: "/admin/notices?limit=5", headers: adminHeaders },
    { name: "admin_articles_list", method: "GET", path: "/admin/articles?limit=5", headers: adminHeaders },
    { name: "admin_trainers_list", method: "GET", path: "/admin/trainers?limit=5", headers: adminHeaders },
    { name: "admin_profiles_list", method: "GET", path: "/admin/profiles?limit=5", headers: adminHeaders },
    { name: "admin_audit_logs", method: "GET", path: "/admin/audit/logs?limit=5", headers: adminHeaders },
    { name: "admin_settings", method: "GET", path: "/admin/settings", headers: adminHeaders },
    { name: "admin_users", method: "GET", path: "/admin/users", headers: adminHeaders },
  ];

  const results = {};
  for (const ep of endpoints) {
    const res = await fetch(`${API_URL}${ep.path}`, {
      method: ep.method,
      headers: {
        ...(ep.body ? { "Content-Type": "application/json" } : {}),
        ...(ep.headers || {}),
      },
      body: ep.body ? JSON.stringify(ep.body) : undefined,
    });
    const text = await res.text();
    let shape = "text";
    try {
      shape = getShape(JSON.parse(text));
    } catch {
      shape = text.length > 0 ? "text" : "empty";
    }
    results[ep.name] = { status: res.status, shape };
  }

  if (capture) {
    fs.mkdirSync(path.dirname(BASELINE_PATH), { recursive: true });
    fs.writeFileSync(BASELINE_PATH, JSON.stringify(results, null, 2) + "\n");
    console.log(`Captured ${Object.keys(results).length} canary endpoints to ${BASELINE_PATH}`);
    return;
  }

  if (!fs.existsSync(BASELINE_PATH)) {
    console.error(`Missing canary baseline at ${BASELINE_PATH}`);
    process.exit(1);
  }
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
  const diffs = [];
  for (const [name, expected] of Object.entries(baseline)) {
    const actual = results[name];
    if (!actual) {
      diffs.push(`${name}: missing in actual run`);
      continue;
    }
    if (actual.status !== expected.status) {
      diffs.push(`${name}: status ${actual.status} !== expected ${expected.status}`);
    }
    if (JSON.stringify(actual.shape) !== JSON.stringify(expected.shape)) {
      diffs.push(
        `${name}: shape mismatch\n  expected: ${JSON.stringify(expected.shape)}\n  actual:   ${JSON.stringify(actual.shape)}`,
      );
    }
  }
  if (diffs.length > 0) {
    console.error("Canary contract drift detected:\n" + diffs.join("\n"));
    process.exit(1);
  }
  console.log(`Canary OK: all ${Object.keys(baseline).length} endpoints match baseline status & shape.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
