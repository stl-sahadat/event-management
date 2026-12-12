# As-Sunnah Foundation Load Testing Suite (k6)

This directory contains the production-grade **k6** load testing suite for the As-Sunnah Foundation Event & Trainee Platform.

## Scenarios Implemented

1. **`01-public-visitors.js`**: 500 concurrent virtual users browsing cached public endpoints (`/events`, `/notices`, `/articles`). Verifies TTFB $\le 600$ ms.
2. **`02-simultaneous-apply.js`**: 2,000 simultaneous applications hitting `POST /forms/submit`. Verifies database concurrency and deadlock freedom.
3. **`03-queue-50k-campaign.js`**: 50,000-message bulk SMS campaign enqueued in 50 batches of 1,000 messages. Verifies throughput $\ge 1,000$ jobs/sec.
4. **`04-khutba-burst.js`**: Tuesday-morning Khutba peak traffic: concurrent slot fetches, signed URL generations, and photo report submissions.
5. **`05-live-feed-stream.js`**: 200 simultaneous live viewers on the Layer 3 operational event stream.
6. **`06-dashboard-queries.js`**: 80 concurrent admin coordinators running heavy analytical aggregations over 5,000 imam profiles.

## Running the Suite

### Run All Scenarios

```bash
./load-tests/run-all.sh
```

### Run an Individual Scenario

```bash
k6 run load-tests/scenarios/01-public-visitors.js
k6 run load-tests/scenarios/02-simultaneous-apply.js
k6 run load-tests/scenarios/03-queue-50k-campaign.js
k6 run load-tests/scenarios/04-khutba-burst.js
k6 run load-tests/scenarios/05-live-feed-stream.js
k6 run load-tests/scenarios/06-dashboard-queries.js
```

### Environment Overrides

- `API_URL`: Base URL of the API (default: `http://localhost:3001`).
- `WEB_URL`: Base URL of the Next.js web application (default: `http://localhost:3000`).
- `ADMIN_TOKEN`: Admin bearer token for authenticated scenarios.
