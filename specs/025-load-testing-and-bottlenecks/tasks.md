# Tasks: 025 Load Testing, Bottleneck Remediation & Capacity Scaling Plan

**Feature:** `025-load-testing-and-bottlenecks`  
**Status:** Complete

---

## Phase 1: Setup & Environment

- [x] T001 Verify and configure `k6` executable in path and create `load-tests/config/environments.js` with default ports and thresholds.
- [x] T002 [P] Create realistic test fixtures and payload generators in `load-tests/fixtures/sample-payloads.js`.

---

## Phase 2: Foundational Database Indexing & Queue Optimization

- [x] T003 Add composite indexes to `prisma/schema.prisma` for `Profile`, `Event`, `FormSubmission`, and `PointLedger` to accelerate high-volume queries.
- [x] T004 Apply database index migration and re-emit Prisma client via `npx prisma7 db push && npm run contract:emit`.
- [x] T005 [P] Tune BullMQ worker concurrency in `apps/api/src/notification/notification.processor.ts` to `{ concurrency: 25 }`.
- [x] T006 Optimize bulk message queue ingestion in `apps/api/src/notification/notification.service.ts` using chunked batch addition (`queue.addBulk`).

---

## Phase 3: User Story 1 — 500 Concurrent Public Visitors (Public Caching)

- [x] T007 [P] [US1] Implement Redis caching and Cache-Control headers in `apps/api/src/events/events.controller.ts` for published event listings.
- [x] T008 [P] [US1] Implement Redis caching and Cache-Control headers in `apps/api/src/notice/notice.controller.ts` and `apps/api/src/article/article.controller.ts`.
- [x] T009 [US1] Author k6 load test script `load-tests/scenarios/01-public-visitors.js` for 500 concurrent VUs browsing public routes.
- [x] T010 [US1] Execute scenario 1 benchmark and verify public TTFB $\le 600$ ms.

---

## Phase 4: User Story 2 — 2,000 Simultaneous Applications (Intake Burst)

- [x] T011 [US2] Author k6 load test script `load-tests/scenarios/02-simultaneous-apply.js` simulating 2,000 simultaneous applications to `POST /forms/submit`.
- [x] T012 [US2] Verify application intake concurrency, deadlock-free execution, and response time $\le 1.5$ s under 2,000 requests.

---

## Phase 5: User Story 3 — 50,000-Message Broadcast Queue Dispatch

- [x] T013 [US3] Author k6 load test script `load-tests/scenarios/03-queue-50k-campaign.js` testing bulk dispatch of 50,000 notifications through BullMQ.
- [x] T014 [US3] Benchmark queue ingestion throughput ($\ge 1,000$ jobs/sec) and worker execution stability.

---

## Phase 6: User Story 4 — Tuesday-Morning Khutba Burst

- [x] T015 [P] [US4] Implement active Khutba slot caching in `apps/api/src/resource/resource.service.ts` to reduce database hits on weekly bursts.
- [x] T016 [US4] Author k6 load test script `load-tests/scenarios/04-khutba-burst.js` testing signed download URLs and activity photo report submissions.
- [x] T017 [US4] Execute scenario 4 benchmark and verify p95 $\le 1.0$ s for portal actions.

---

## Phase 7: User Story 5 — Live Feed with 200 Viewers (SSE Stream)

- [x] T018 [US5] Author k6 load test script `load-tests/scenarios/05-live-feed-stream.js` testing 200 concurrent connections on `GET /api/layer3/feed/stream`.
- [x] T019 [US5] Execute scenario 5 benchmark and verify 0% disconnections and $< 100$ ms event broadcast latency.

---

## Phase 8: User Story 6 — 5,000-Profile Dashboard Aggregations

- [x] T020 [P] [US6] Implement Redis query caching in `apps/api/src/reports/reports-data.service.ts` for historical monthly/annual report datasets.
- [x] T021 [US6] Author k6 load test script `load-tests/scenarios/06-dashboard-queries.js` simulating concurrent analytics and profile queries across 5,000 imams.
- [x] T022 [US6] Execute scenario 6 benchmark and verify aggregate query times $\le 800$ ms.

---

## Phase 9: Polish, Master Runner & Capacity Plan Document

- [x] T023 Create master automated shell test runner `load-tests/run-all.sh` with summary reporting.
- [x] T024 Document comprehensive capacity numbers, benchmark results, thresholds, and infrastructure scaling plan in `CAPACITY_AND_SCALING_PLAN.md`.
- [x] T025 Run full regression verification: `npm --prefix apps/api run test -- --run` (all 881 tests green) and `npm run typecheck && npm run lint`.
