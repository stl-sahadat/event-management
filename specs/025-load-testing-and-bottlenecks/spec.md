# Feature Specification: 025 Load Testing, Bottleneck Remediation & Capacity Scaling Plan

**Feature Identifier:** `025-load-testing-and-bottlenecks`  
**Status:** Approved for Implementation  
**Created:** November 2026  
**Primary Standard:** OWASP ASVS V14, Performance Engineering Standards, k6 Load Testing Methodology

---

## 1. Executive Summary & Goals

The As-Sunnah Foundation Event & Trainee Platform is preparing for high-scale national operations across 64 districts in Bangladesh. During major events (e.g., National Imam Gatherings, flood relief mobilizations, Tuesday-morning Khutba submissions, and nationwide SMS broadcasts), traffic experiences acute bursts that stress the web frontend, NestJS API, PostgreSQL database, and Redis queue backplane.

The goal of this specification is to:

1. Build a repeatable, modular **k6 load testing suite** covering 6 real-world high-stress scenarios.
2. Identify and eliminate application, database, and queuing bottlenecks.
3. Add required PostgreSQL composite indexes, Redis multi-tier caching, and BullMQ worker concurrency tuning.
4. Verify performance against strict targets:
   - **Public TTFB:** Under 600 ms (cached).
   - **Portal & Administrative Actions:** Under 1.0 s.
   - **Service Availability:** At least 99.5% under peak stress.
   - **Zero Regression:** All 881 existing Vitest tests and 68 Playwright tests remain 100% green.
5. Deliver a comprehensive **`CAPACITY_AND_SCALING_PLAN.md`** with verified benchmark numbers and infrastructure scaling architecture.

---

## 2. Load Testing Scenarios & User Stories

### Scenario 1: 500 Concurrent Public Visitors

- **User Story (US1):** _As a member of the public browsing As-Sunnah Foundation events, articles, and notices during a high-profile announcement, I want instant page loads and zero server timeouts so that I can explore foundation initiatives seamlessly._
- **Traffic Pattern:** 500 Virtual Users (VUs) ramping over 30s, sustained browsing for 60s across `/bn`, `/bn/events`, `/api/events`, `/api/notices`, and `/api/articles`.
- **Target SLA:** TTFB $\le 600$ ms (p95), error rate $< 0.1\%$, 99.9% availability.

### Scenario 2: 2,000 Simultaneous Event Applications

- **User Story (US2):** _As an imam applying for an open national gathering when registrations go live, I want my application to submit immediately without database contention or lost records._
- **Traffic Pattern:** 2,000 requests dispatched concurrently over 30s hitting `POST /forms/submit`.
- **Target SLA:** Zero database deadlocks or dropped submissions, p95 response time $\le 1.5$ s, error rate $< 0.5\%$.

### Scenario 3: 50,000-Message Broadcast Queue Dispatch

- **User Story (US3):** _As a system admin launching a regional or national SMS campaign, I want the queue to ingest and process 50,000 notifications without starving Redis memory or dropping jobs._
- **Traffic Pattern:** Bulk enqueue of 50,000 notification jobs, benchmark throughput (jobs/sec), verify worker processing with concurrency tuning and chunked batches.
- **Target SLA:** Queue ingestion rate $\ge 1,000$ jobs/sec, worker processing sustained without Redis buffer overflow.

### Scenario 4: Tuesday-Morning Khutba Burst

- **User Story (US4):** _As a trainee imam on Tuesday morning following Jumu'ah preparation, I want to download the official Khutba guideline PDF and submit my weekly activity report promptly._
- **Traffic Pattern:** Simultaneous requests for signed download URLs (`GET /resources/:id/signed-url`) and report submissions (`POST /api/activities/portal-submit` / magic-submit) with dHash checks.
- **Target SLA:** Signed URL issuance $\le 200$ ms, activity submission $\le 1.0$ s, p95 $\le 1.0$ s.

### Scenario 5: Live Feed with 200 Viewers

- **User Story (US5):** _As an administrator or regional coordinator viewing the Layer 3 live operations feed, I want real-time SSE stream updates with zero socket crashes._
- **Traffic Pattern:** 200 concurrent SSE/HTTP stream connections on `GET /api/layer3/feed/stream` for 60s while simulated activity and check-in events are published.
- **Target SLA:** Zero disconnections due to server backpressure, stream delivery latency $< 100$ ms, error rate $0\%$.

### Scenario 6: 5,000-Profile Dashboard Aggregations

- **User Story (US6):** _As an executive reviewing monthly and annual KPI analytics across 5,000 active imams, I want dashboard calculations, top performer rankings, and regional breakdowns to load quickly._
- **Traffic Pattern:** Concurrent analytics queries hitting `GET /api/reports?type=MONTHLY&period=2026-11` and `GET /admin/profiles?limit=50` with heavy aggregations.
- **Target SLA:** Aggregate queries execute $\le 800$ ms, database CPU utilization bounded with composite indexes.

---

## 3. Bottleneck Analysis & Technical Requirements

1. **Database Indexes (Prisma):**
   - Missing composite indexes on high-frequency filtering fields (`[formVersionId, profileId]`, `[status, category]`, `[eventId, status]`, `[profileId, createdAt]`, `[divisionId, districtId]`).
   - Add targeted indexes in `schema.prisma` and push schema updates.
2. **Caching Layers (Redis & In-Memory):**
   - Public caching: Cache public event definitions, active notices, and published articles in Redis with a 60-second TTL and automatic cache invalidation on mutations.
   - HTTP Cache Headers: Set `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=600` on public content endpoints.
   - Audience targeting & geo counts: Cache frequent regional boundary counts in Redis.
3. **Queue Concurrency Tuning (BullMQ):**
   - Optimize BullMQ worker concurrency setting (`concurrency: 25` to `50` for I/O bound SMS dispatch).
   - Implement bulk job addition (`queue.addBulk`) in chunks of 1,000 to prevent Redis call serialization during large campaigns.
4. **k6 Automation Scripts:**
   - Modular k6 scripts in `load-tests/` directory with standardized thresholds, HTML/JSON summary generation, and CLI runner script `load-tests/run-all.sh`.

---

## 4. Acceptance Criteria

- [ ] All 6 k6 load test scripts exist and execute cleanly against the local or test environment.
- [ ] Public cached endpoints achieve TTFB $\le 600$ ms under 500 concurrent VUs.
- [ ] Portal operations and report submissions achieve p95 $\le 1.0$ s under burst loads.
- [ ] Queue ingestion handles 50,000 jobs without memory crash or stalled queue errors.
- [ ] Database composite indexes are declared in `prisma/schema.prisma` and applied.
- [ ] `CAPACITY_AND_SCALING_PLAN.md` is authored, documenting exact capacity numbers, benchmark results, and scaling recommendations.
- [ ] All 881 Vitest unit/integration tests and 68 Playwright tests remain 100% green.
