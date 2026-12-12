import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";
import { CONFIG } from "../config/environments.js";

export const dashboardQueryDuration = new Trend(
  "dashboard_query_duration",
  true,
);
export const queryErrors = new Rate("query_errors");

export const options = {
  scenarios: {
    dashboard_aggregations: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "10s", target: 30 },
        { duration: "20s", target: 80 }, // 80 concurrent admin coordinators
        { duration: "20s", target: 80 }, // Sustained load
        { duration: "10s", target: 0 },
      ],
      gracefulRampDown: "5s",
    },
  },
  thresholds: {
    dashboard_query_duration: ["p(95)<800", "p(90)<500"], // Complex queries under 800ms
    query_errors: ["rate<0.005"],
  },
};

const QUERY_ENDPOINTS = [
  `${CONFIG.API_URL}/admin/reports/data?type=MONTHLY&period=2026-11`,
  `${CONFIG.API_URL}/profiles?limit=50&category=USER`,
  `${CONFIG.API_URL}/profiles?limit=50&status=ACTIVE`,
  `${CONFIG.API_URL}/profiles?limit=50&districtId=BD2015`,
];

export default function () {
  const endpoint =
    QUERY_ENDPOINTS[Math.floor(Math.random() * QUERY_ENDPOINTS.length)];
  const res = http.get(endpoint, {
    headers: CONFIG.ADMIN_AUTH_HEADER,
    tags: { name: "DashboardQuery" },
  });

  dashboardQueryDuration.add(res.timings.duration);

  const success = check(res, {
    "dashboard query 200": (r) => r.status === 200,
    "duration under 800ms": (r) => r.timings.duration < 800,
  });

  queryErrors.add(!success);

  sleep(Math.random() * 0.5 + 0.2);
}
