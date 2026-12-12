# Architectural Plan: 020-layer3-foundation-dashboard

## 1. High-Level Architecture

Layer 3 provides the executive command cockpit for the As-Sunnah Foundation leadership and operations teams. It consumes real-time event streams from the activity submission pipeline, aggregates nationwide metrics against strategic KPIs, generates dynamic leaderboards, and renders interactive district heatmaps.

```
                      ┌──────────────────────────────────────┐
                      │    Trainee Submissions / Events      │
                      └──────────────────┬───────────────────┘
                                         │
                                         ▼
                      ┌──────────────────────────────────────┐
                      │      ActivitySubmissionService       │
                      └──────────────────┬───────────────────┘
                                         │ emit('submission.created')
                                         ▼
                      ┌──────────────────────────────────────┐
                      │          Layer3FeedService           │
                      │  - In-memory event buffer            │
                      │  - RxJS Subject / SSE Dispatcher     │
                      └──────────────────┬───────────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 │                                               │
                 ▼                                               ▼
   ┌───────────────────────────┐                   ┌───────────────────────────┐
   │ SSE: /admin/layer3/feed   │                   │ Next.js Admin UI          │
   │ (Push within < 3 seconds) │                   │ - Live Feed Stream        │
   └───────────────────────────┘                   │ - Big-Screen Fullscreen   │
                                                   │ - Multi-Horizon Leaderboard
                                                   │ - KPI Widgets & District  │
                                                   └───────────────────────────┘
```

---

## 2. Data Models & Prisma Updates

### A. ActivitySubmission Extension

Add `feedHidden` flag and composite index in `prisma/schema.prisma`:

```prisma
model ActivitySubmission {
  // ... existing fields ...
  feedHidden      Boolean                  @default(false)

  @@index([createdAt, status, feedHidden])
}
```

---

## 3. API Contracts & Endpoint Signatures

### 1. Live Feed Endpoints (`Layer3Controller`)

- **`GET /admin/layer3/feed/stream`**
  - Protocol: Server-Sent Events (`text/event-stream`)
  - Auth: Admin JWT (`AdminAuthGuard`, `RbacGuard`)
  - Event payload:
    ```typescript
    interface FeedItemEvent {
      id: string;
      profileId: string;
      traineeName: string;
      photoUrl: string | null;
      district: string;
      division: string;
      category: string;
      activityCode: string;
      activityNameBn: string;
      activityNameEn: string;
      pointsAwarded: number;
      currentPoints: number;
      headlineBn: string; // e.g. "কুমিল্লার মাওলানা আব্দুর রহমান আজ পরিচ্ছন্নতা অভিযান সম্পন্ন করেছেন; বর্তমান পয়েন্ট ৮০"
      createdAt: string;
      status: string;
      feedHidden: boolean;
    }
    ```
- **`GET /admin/layer3/feed/history?limit=30`**
  - Returns recent non-hidden submissions for initial UI hydration before SSE events.
- **`PATCH /admin/layer3/feed/:id/hide`**
  - Soft-hides item from live feed without reversing points.
- **`POST /admin/layer3/feed/:id/cancel`**
  - Cancels submission, reverses points via `PointsService`, emits cancellation event to all clients.

### 2. Auto-Ranking Leaderboard

- **`GET /admin/layer3/leaderboard`**
  - Query: `horizon` (`month` | `4_months` | `year`), `division?`, `district?`, `category?`, `minStars?`, `limit?`, `offset?`
  - Output:
    ```typescript
    interface LeaderboardResponse {
      horizon: "month" | "4_months" | "year";
      totalCount: number;
      items: Array<{
        rank: number;
        profileId: string;
        fullName: string;
        district: string;
        division: string;
        category: string;
        photoUrl?: string;
        periodPoints: number;
        submissionCount: number;
        stars?: number; // STRICTLY omitted if caller lacks rating.view permission
      }>;
    }
    ```

### 3. Executive KPI & Operations Widgets

- **`GET /admin/layer3/widgets`**
  - Output:
    ```typescript
    interface Layer3WidgetsResponse {
      activePercentage: { current: number; kpi: 60; status: "ABOVE" | "BELOW" };
      khutbaDelivery: { current: number; kpi: 50; status: "ABOVE" | "BELOW" };
      khutbaReadRate: { delivered: number; read: number; rate: number };
      classAttendance: { totalSessions: number; averageAttendanceRate: number };
      redFlagCount: number;
      upcomingJobs: Array<{
        jobCode: string;
        nameBn: string;
        nextRun: string;
        targetCohort: string;
      }>;
      messageDeliveryHealth: {
        totalSent: number;
        delivered: number;
        deliveryRate: number;
        failed: number;
        retryQueueDepth: number;
      };
    }
    ```

### 4. District Activity Breakdown

- **`GET /admin/layer3/district-activity`**
  - Output:
    ```typescript
    interface DistrictActivitySummary {
      district: string;
      division: string;
      totalSubmissions: number;
      totalPoints: number;
      activeImams: number;
      intensity: "LOW" | "MEDIUM" | "HIGH";
    }
    ```

---

## 4. Performance & Scalability Strategy (10,000 Profiles SLA)

1. **Aggregated Group Queries:**
   - Avoid loading individual Profile records into memory. Use SQL `groupBy` on `PointsLedger` and `ActivitySubmission` with indexed timestamps.
2. **In-Memory Caching:**
   - Cache KPI widgets and district aggregations with a short TTL (15–30 seconds) in `Layer3DashboardService` to guarantee sub-50ms response times even under heavy dashboard reload traffic.
3. **SSE Broadcast Pipeline:**
   - Use RxJS `Subject` with `takeUntil` to ensure zero connection leaks when admin tabs close or reconnect.
   - Latency between `submitActivity` completion and client SSE reception is bounded under 500ms (far exceeding the 3s requirement).

---

## 5. Security & RBAC Matrix

- `rating.view` gate: In `Layer3DashboardService`, inspect caller's permissions (`req.user.permissions`). If `rating.view` or `ADMIN_SUPER` is missing, conditionally delete the `stars` property from all leaderboard rows and reject/ignore `minStars` filters.
- Trainee isolation: Trainee routes never have access to Layer 3 endpoints (guarded by `AdminAuthGuard` and `RbacGuard`).
