import http from "k6/http";
import { check } from "k6";
import { Trend, Counter, Rate } from "k6/metrics";
import { CONFIG } from "../config/environments.js";
import { generateCampaignBatchPayload } from "../fixtures/sample-payloads.js";

export const batchDuration = new Trend("campaign_batch_duration", true);
export const totalMessagesEnqueued = new Counter("total_messages_enqueued");
export const queueErrors = new Rate("queue_errors");

export const options = {
  scenarios: {
    campaign_50k: {
      executor: "shared-iterations",
      vus: 10,
      iterations: 50, // 50 batches * 1,000 messages = 50,000 messages
      maxDuration: "60s",
    },
  },
  thresholds: {
    campaign_batch_duration: ["p(95)<2000"], // Each 1k batch enqueued under 2s
    queue_errors: ["rate<0.01"],
  },
};

export default function () {
  // Generate 1,000 messages for this batch
  const batch = generateCampaignBatchPayload(1000);
  const payload = JSON.stringify({
    items: batch,
    batchSize: 1000,
  });

  const res = http.post(
    `${CONFIG.API_URL}/notification/campaign/enqueue-bulk`,
    payload,
    {
      headers: CONFIG.ADMIN_AUTH_HEADER,
      tags: { name: "EnqueueBulk" },
    },
  );

  batchDuration.add(res.timings.duration);

  const success = check(res, {
    "batch enqueued successfully": (r) => r.status === 200 || r.status === 201,
  });

  if (success) {
    totalMessagesEnqueued.add(1000);
  } else {
    queueErrors.add(1);
  }
}
