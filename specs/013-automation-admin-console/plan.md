# Technical Architecture Plan: Automation Admin Console, Monitoring & Operational Controls (Phase 5.5)

## 1. System Architecture Overview

The Automation Admin Console provides an operational nerve center for the 24x7 Automation Engine:

```
┌─────────────────────────────────────────────────────────────┐
│                    Admin Automation Console                 │
│  - Job Performance Table & Aggregate Metrics                │
│  - Run History & Recipient Drill-down (30s Khutba Audit)    │
│  - Failed Delivery Retry Controls                           │
│  - Global Kill Switch & Per-Job Pause Controls              │
│  - Quiet Hours (Asia/Dhaka) & Opt-Out Configuration         │
│  - Alert Feed & Incident Management                         │
└──────────────────────────────┬──────────────────────────────┘
                               │ REST API
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                       AutomationService                     │
│  - Job Metric Aggregator (Delivery %, Click %, Cost BDT)   │
│  - Drill-down Query Engine with Search & Filter             │
│  - Idempotent Failed Delivery Retry Handler                 │
│  - Global Kill Switch Guard (Redis / AppSetting / Memory)   │
│  - Quiet Hours Policy Evaluator (22:00-06:00 Asia/Dhaka)    │
│  - Profile Preference & Opt-Out Filter                      │
│  - Automated Spike & Failure Alert Trigger                  │
└──────────────┬──────────────────────────────┬───────────────┘
               │                              │
               ▼                              ▼
┌──────────────────────────────┐ ┌──────────────────────────────┐
│  AutomationExecutionLog Table│ │     AutomationAlert Table    │
│  - recipient, status         │ │  - severity, message, details│
│  - sentAt, clickedAt         │ │  - resolved, createdAt       │
└──────────────────────────────┘ └──────────────────────────────┘
```

---

## 2. Data Models & State Storage

### 2.1 Existing Models Utilized

- **`AutomationJob`**: holds definition, schedule, audience config, enabled toggle, next/last run.
- **`AutomationJobRun`**: stores run instances with `status`, `audienceSize`, `queuedCount`, `sentCount`, `failedCount`, `clickedCount`, `estimatedCost`, `startedAt`, `completedAt`.
- **`AutomationExecutionLog`**: records per-recipient delivery with `recipient`, `channel`, `status`, `cost`, `error`, `sentAt`, `clickedAt`.
- **`AutomationAlert`**: stores operational alerts with `severity` (`INFO`, `WARNING`, `HIGH`, `CRITICAL`), `message`, `details`, `resolved`.

### 2.2 Operational Settings Storage

- **Global Kill Switch**: stored under `AppSetting` / Redis / memory with key `"automation_global_kill_switch"`. Default: `false`.
- **Quiet Hours**: stored under `AppSetting` / Redis / memory with key `"automation_quiet_hours"`.
  - Default: `{ enabled: true, startHour: 22, startMinute: 0, endHour: 6, endMinute: 0 }`.
- **Profile Preferences & Opt-Out**: stored in `Profile.metadata.notificationPreferences`:
  - `{ sms: boolean, email: boolean, push: boolean, optedOut: boolean }`.

---

## 3. REST API Contracts

### 3.1 Dashboard & Metrics

- `GET /admin/automation/dashboard`:
  - Returns `{ kpis: { totalActiveJobs, totalRunsToday, sentToday, averageClickRate, totalCostToday, killSwitchActive, quietHoursActive }, jobs: AutomationJobDashboardItem[] }`
  - Each job includes: `id, name, scheduleType, cronExpression, hijriRule, enabled, nextRunAt, lastRunAt, lastRunResult, audienceSize, deliveryRate, clickRate, totalCost`.

### 3.2 Run History & Drill-Down

- `GET /admin/automation/runs`:
  - Query: `jobId`, `status`, `page`, `limit`.
  - Returns paginated list of runs.
- `GET /admin/automation/runs/:id/drilldown`:
  - Query: `status` (`ALL`, `SENT`, `FAILED`, `CLICKED`), `search` (name, mobile, email), `page`, `limit`.
  - Returns `{ run: AutomationJobRun, logs: ExecutionLogItem[], summary: { total, sent, failed, clicked, deliveryRate, clickRate } }`.
- `POST /admin/automation/runs/:id/retry`:
  - Re-queues only failed execution logs from that run with fresh idempotency keys.
  - Updates run counters and audit log.

### 3.3 Kill Switch & Quiet Hours Controls

- `GET /admin/automation/kill-switch`: Returns `{ active: boolean, reason?: string, activatedAt?: string, activatedBy?: string }`.
- `POST /admin/automation/kill-switch`: Body `{ active: boolean, reason?: string }`.
- `GET /admin/automation/quiet-hours`: Returns current quiet hours settings and whether current Asia/Dhaka time is currently within quiet hours.
- `POST /admin/automation/quiet-hours`: Body `{ enabled: boolean, start: string, end: string }` (e.g. `"22:00"` to `"06:00"`).

### 3.4 Preferences & Opt-Out

- `GET /admin/automation/profiles/:profileId/preferences`: Get profile channel preferences and opt-out state.
- `POST /admin/automation/profiles/:profileId/preferences`: Body `{ sms?: boolean, email?: boolean, push?: boolean, optedOut?: boolean }`.

### 3.5 Incident Alerts

- `GET /admin/automation/alerts`: Query `resolved`, `severity`.
- `POST /admin/automation/alerts/:id/resolve`: Marks alert resolved.

---

## 4. 30-Second Tuesday Khutba Audit Workflow

1. Operator navigates to `/admin/automation`.
2. Locates row **`J-1: সাপ্তাহিক জুমার খুতবা সহায়িকা`**.
3. Row shows: Last run: `SUCCESS`, Sent: `500`, Clicked: `120 (24%)`.
4. Operator clicks on the run or clicks **"হিস্ট্রি ও ক্লিককারী ড্রিল-ডাউন"**.
5. Modal/drawer immediately displays the execution log table:
   - Filter by "ক্লিককারী (Opened/Clicked)" shows all Imams who opened their khutba PDF magic link with exact `clickedAt` timestamps.
   - Search bar allows searching any Imam's name or mobile number.
6. Operator confirms delivery and receipt in under 30 seconds.

---

## 5. Verification Strategy

1. **Unit & Integration Suite (`apps/api/src/automation/tests/automation-console.spec.ts`)**:
   - Dashboard calculation (delivery rate, click rate, cost).
   - Drill-down query with `clickedAt` filtering and search.
   - Retry failed deliveries without duplicating sent ones.
   - Global kill switch blocking outbound dispatches.
   - Quiet hours evaluation in Asia/Dhaka time (blocking non-emergency between 22:00 and 06:00, allowing emergency).
   - Profile opt-out exclusion.
   - Automated alert generation on failure spike.
2. **Security & Route Guard Audit**: Verify all admin endpoints require `@Roles("super_admin", "admin")`.
3. **OpenAPI Sync**: Regenerate and check for 0 drift.
4. **Linter & Typecheck**: Verify 0 errors across packages.
