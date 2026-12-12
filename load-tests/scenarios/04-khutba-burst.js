import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";
import { CONFIG } from "../config/environments.js";
import { generateActivitySubmissionPayload } from "../fixtures/sample-payloads.js";

export const khutbaDuration = new Trend("khutba_action_duration", true);
export const khutbaErrors = new Rate("khutba_errors");

export const options = {
  scenarios: {
    khutba_burst: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "10s", target: 50 }, // 50 concurrent imams
        { duration: "15s", target: 150 }, // Burst to 150 concurrent imams
        { duration: "15s", target: 150 }, // Sustain peak
        { duration: "5s", target: 0 }, // Ramp down
      ],
      gracefulRampDown: "5s",
    },
  },
  thresholds: {
    khutba_action_duration: [`p(95)<${CONFIG.TARGETS.PORTAL_ACTION_MS}`], // Actions under 1s
    khutba_errors: ["rate<0.01"], // Error rate < 1%
  },
};

export default function () {
  // 1. Fetch upcoming Khutba slots (cached)
  const slotsRes = http.get(
    `${CONFIG.API_URL}/resources/khutba/slots?count=8`,
    {
      headers: CONFIG.DEFAULT_HEADERS,
      tags: { name: "GetKhutbaSlots" },
    },
  );

  check(slotsRes, {
    "khutba slots 200": (r) => r.status === 200,
  });

  // 2. Submit activity evidence report (dHash verification)
  const activityPayload = generateActivitySubmissionPayload();
  const subRes = http.post(
    `${CONFIG.API_URL}/api/activities/portal-submit`,
    JSON.stringify(activityPayload),
    {
      headers: CONFIG.ADMIN_AUTH_HEADER, // Auth session
      tags: { name: "SubmitKhutbaReport" },
    },
  );

  khutbaDuration.add(subRes.timings.duration);

  const success = check(subRes, {
    "activity action handled": (r) =>
      [200, 201, 400, 404].includes(r.status) && r.status !== 500,
  });

  khutbaErrors.add(!success);

  sleep(Math.random() * 0.4 + 0.1);
}
