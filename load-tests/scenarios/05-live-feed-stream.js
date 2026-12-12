import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate } from "k6/metrics";
import { CONFIG } from "../config/environments.js";

export const liveViewersConnected = new Counter("live_viewers_connected");
export const streamErrors = new Rate("stream_errors");

export const options = {
  scenarios: {
    live_feed_viewers: {
      executor: "constant-vus",
      vus: 200, // 200 simultaneous live viewers
      duration: "30s",
      gracefulStop: "5s",
    },
  },
  thresholds: {
    stream_errors: ["rate<0.01"], // Stream drop rate < 1%
  },
};

export default function () {
  const params = {
    headers: {
      ...CONFIG.ADMIN_AUTH_HEADER,
      Accept: "application/json",
      "Cache-Control": "no-cache",
    },
    timeout: "25s",
    tags: { name: "LiveFeedStream" },
  };

  // Connect to Layer 3 live stream or poll feed items
  const res = http.get(
    `${CONFIG.API_URL}/admin/layer3/feed/history?limit=30`,
    params,
  );

  const success = check(res, {
    "feed response 200": (r) => r.status === 200,
    "not 500 error": (r) => r.status !== 500,
  });

  if (success) {
    liveViewersConnected.add(1);
  } else {
    streamErrors.add(1);
  }

  // Viewers hold continuous polling / stream
  sleep(2);
}
