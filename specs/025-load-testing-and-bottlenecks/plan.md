# Technical Architecture & Implementation Plan: 025 Load Testing & Bottleneck Remediation

**Feature:** `025-load-testing-and-bottlenecks`  
**Tooling:** k6 v0.56.0, Prisma (PostgreSQL 15), Redis 7 (Caching & Pub/Sub), BullMQ (Queues)

---

## 1. Architecture Overview

```mermaid
flowchart TD
    subgraph Traffic["k6 Load Generator"]
        S1["Scenario 1: 500 VUs Public Cache"]
        S2["Scenario 2: 2,000 Concurrent Form Submits"]
        S3["Scenario 3: 50,000 Bulk SMS Queue"]
        S4["Scenario 4: Khutba Burst (Signed URLs & Activity)"]
        S5["Scenario 5: 200 Viewers Layer 3 Feed"]
        S6["Scenario 6: 5,000-Profile Analytics Aggregations"]
    end

    subgraph AppLayer["NestJS API & Next.js Web"]
        HTTPCache["HTTP Cache-Control & Redis Caching Layer"]
        RateLimit["Redis Sliding Throttler (Burst Config)"]
        SSEStream["SSE / WebSocket Live Stream Gateway"]
        AuthZ["JWT & Magic Link Validation"]
    end

    subgraph DataQueue["Storage & Queuing"]
        PG[(PostgreSQL with Composite Indexes)]
        RedisCache[(Redis Multi-Tier Cache)]
        BullQueue[(BullMQ Notification Queue: concurrency 25)]
    end

    Traffic --> AppLayer
    HTTPCache --> RedisCache
    AppLayer --> PG
    AppLayer --> BullQueue
    SSEStream --> RedisCache
```

---

## 2. k6 Load Testing Suite Structure

Create a dedicated load testing harness under `load-tests/`:

```text
load-tests/
├── config/
│   └── environments.js           # Target URLs, thresholds, and auth headers
├── scenarios/
│   ├── 01-public-visitors.js     # 500 VUs browsing homepage, events, notices
│   ├── 02-simultaneous-apply.js  # 2,000 concurrent application submissions
│   ├── 03-queue-50k-campaign.js  # 50,000-message bulk queue ingestion & throughput
│   ├── 04-khutba-burst.js        # Tuesday-morning signed URLs & activity report burst
│   ├── 05-live-feed-stream.js    # 200 concurrent viewers on Layer 3 SSE live stream
│   └── 06-dashboard-queries.js   # 5,000-profile dashboard aggregations & report generation
├── fixtures/
│   ├── test-profiles.json        # Test imams with credentials and mobile numbers
│   └── sample-payloads.js        # Realistic Bangla application & activity payloads
├── run-all.sh                    # Automated shell runner generating JSON/summary reports
└── README.md                     # Execution instructions and CLI options
```

---

## 3. Bottleneck Remediation Plan

### 3.1 Database Indexing Strategy (`prisma/schema.prisma`)

1. **Profile Directory & Aggregations:**
   - `@@index([status, category])` for filtering active imams vs applicants.
   - `@@index([total_points(sort: Desc)])` for top performer queries in J-10 review packs and every-4-months awards.
   - `@@index([districtId, status])` for regional broadcasting queries.
2. **Form Submissions:**
   - `@@index([formVersionId, createdAt])` for rapid screening and applicant exports.
   - `@@index([profileId, createdAt])` for trainee submission history.
3. **Audit Log:**
   - `@@index([adminId, createdAt])` for audit timeline filtering.

### 3.2 Multi-Tier Caching Strategy

1. **Public Content Endpoints (`events`, `notices`, `articles`):**
   - Redis cache key `cache:events:published`, `cache:notices:active`, `cache:articles:published`.
   - TTL: 60 seconds (with stale-while-revalidate 300s).
   - Invalidation on mutations (`create`, `update`, `delete`).
   - Add `Cache-Control: public, max-age=60, stale-while-revalidate=300` headers.
2. **Analytics & Monthly Report Data:**
   - Cache historical report aggregations in Redis with key `cache:reports:${type}:${period}` for 10 minutes.
3. **Weekly Khutba Active Slot:**
   - Cache active weekly Khutba slot (`cache:khutba:active`) for 5 minutes.

### 3.3 BullMQ Queue Tuning

1. In `apps/api/src/notification/notification.processor.ts`:
   - Set `@Processor("notifications", { concurrency: 25 })`.
2. In `apps/api/src/notification/notification.service.ts`:
   - Implement `sendBulkSms` batching using `queue.addBulk` in chunks of 1,000 jobs, avoiding sequential `queue.add` overhead.

---

## 4. Capacity & Scaling Document Plan (`CAPACITY_AND_SCALING_PLAN.md`)

Document:

1. **System Capacity Baseline & Measured Results**:
   - RPS, TTFB (median, p95, p99), error rates under each of the 6 scenarios.
2. **Resource Consumption Profiling**:
   - CPU, memory, database connections (PostgreSQL connection pool sizing), Redis connection saturation.
3. **Production Scaling Guidelines**:
   - Single-node capacity limit (spec: 4 vCPU, 8 GB RAM).
   - Multi-node scaling architecture: Load balancer (NGINX/Cloudflare) $\rightarrow$ 3x API instances $\rightarrow$ 2x BullMQ workers $\rightarrow$ Managed PostgreSQL with read replica.
   - Database connection pooling via PgBouncer.
   - SLA guarantees: 99.5% uptime, < 600 ms TTFB, < 1.0 s portal actions.
