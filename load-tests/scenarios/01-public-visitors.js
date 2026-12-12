import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";
import { CONFIG } from "../config/environments.js";

// Custom metrics
export const ttfbTrend = new Trend("public_ttfb", true);
export const errorRate = new Rate("public_errors");

export const options = {
  scenarios: {
    public_visitors: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "10s", target: 200 }, // Ramp up to 200
        { duration: "20s", target: 500 }, // Peak at 500 concurrent VUs
        { duration: "20s", target: 500 }, // Sustain 500 VUs
        { duration: "10s", target: 0 }, // Ramp down
      ],
      gracefulRampDown: "5s",
    },
  },
  thresholds: {
    public_ttfb: [`p(95)<${CONFIG.TARGETS.PUBLIC_TTFB_MS}`], // Public TTFB under 600 ms
    public_errors: ["rate<0.005"], // Error rate < 0.5% (99.5% availability)
    http_req_duration: ["p(95)<600"],
  },
};

const PUBLIC_ENDPOINTS = [
  `${CONFIG.API_URL}/events`,
  `${CONFIG.API_URL}/notices`,
  `${CONFIG.API_URL}/articles`,
];

export default function () {
  // Randomly browse one of the public endpoints
  const endpoint =
    PUBLIC_ENDPOINTS[Math.floor(Math.random() * PUBLIC_ENDPOINTS.length)];
  const res = http.get(endpoint, {
    headers: CONFIG.DEFAULT_HEADERS,
    tags: { name: "PublicGet" },
  });

  ttfbTrend.add(res.timings.waiting);
  const success = check(res, {
    "status is 200": (r) => r.status === 200,
    "ttfb within target": (r) =>
      r.timings.waiting < CONFIG.TARGETS.PUBLIC_TTFB_MS,
  });

  errorRate.add(!success);

  // Realistic human reading pause
  sleep(Math.random() * 0.5 + 0.1);
}
