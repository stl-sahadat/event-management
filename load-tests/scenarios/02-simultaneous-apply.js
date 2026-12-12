import http from "k6/http";
import { check } from "k6";
import { Trend, Rate, Counter } from "k6/metrics";
import { CONFIG } from "../config/environments.js";
import { generateApplicationPayload } from "../fixtures/sample-payloads.js";

export const applyDuration = new Trend("apply_duration", true);
export const applyErrors = new Rate("apply_errors");
export const totalApplications = new Counter("total_applications");

export const options = {
  scenarios: {
    simultaneous_applications: {
      executor: "shared-iterations",
      vus: 100, // 100 concurrent workers dispatching 2,000 iterations
      iterations: 2000,
      maxDuration: "45s",
    },
  },
  thresholds: {
    apply_duration: ["p(95)<1500", "p(90)<1000"], // Actions under 1.5s
    apply_errors: ["rate<0.01"], // Error rate < 1%
  },
};

export default function () {
  const iterationIndex = __VU * 10000 + __ITER;
  const payload = generateApplicationPayload(iterationIndex);
  const simIp = `10.${Math.floor(iterationIndex / 65000)}.${Math.floor(iterationIndex / 256) % 256}.${(iterationIndex % 250) + 1}`;

  const res = http.post(
    `${CONFIG.API_URL}/forms/submit`,
    JSON.stringify(payload),
    {
      headers: {
        ...CONFIG.DEFAULT_HEADERS,
        "X-Forwarded-For": simIp,
      },
      tags: { name: "ApplySubmit" },
    },
  );

  applyDuration.add(res.timings.duration);
  totalApplications.add(1);

  // Accepted statuses: 200/201 (success), or 400/409 (validation/duplicate) without 500 error
  const success = check(res, {
    "no server deadlock (not 500)": (r) =>
      r.status !== 500 && r.status !== 502 && r.status !== 503,
    "handled by application logic": (r) =>
      [200, 201, 400, 409].includes(r.status),
  });

  applyErrors.add(!success);
}
