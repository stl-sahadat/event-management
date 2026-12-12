# Actionable Task Checklist: Automation Admin Console, Monitoring & Operational Controls (Phase 5.5)

## Phase 1: Operational Controls Core (Kill Switch, Quiet Hours, Opt-out)

- [x] T001: Implement Global Kill Switch state management in `AutomationService` (`getKillSwitchStatus`, `setKillSwitchStatus`) with fast in-memory/setting caching.
- [x] T002: Implement Asia/Dhaka Quiet Hours evaluator in `AutomationService` (`isQuietHoursActive`, `getQuietHoursConfig`, `setQuietHoursConfig`) blocking non-emergency dispatches between 22:00 and 06:00.
- [x] T003: Implement Per-Profile Channel Preferences & Opt-out checker (`getProfilePreferences`, `setProfilePreferences`) skipping opted-out profiles in audience dispatch.

## Phase 2: Run History Drill-Down & Retry Engine

- [x] T004: Implement `getRunDrilldown(runId, options)` in `AutomationService` returning detailed recipient execution logs with status, error, and exact `clickedAt` timestamps.
- [x] T005: Implement `retryFailedRunDeliveries(runId, adminId)` in `AutomationService` safely re-queuing only `FAILED` delivery logs with idempotency protection.

## Phase 3: Dashboard Aggregator & Incident Alert Engine

- [x] T006: Implement `getAutomationDashboard()` in `AutomationService` calculating aggregate KPIs, last run result, delivery rate %, click rate %, and total BDT cost per job.
- [x] T007: Implement automated failure and spike alert generator (`createAlertIfThresholdBreached`, `listAlerts`, `resolveAlert`) recording `AutomationAlert` records and logging critical alerts.

## Phase 4: REST Controller & Route Guards

- [x] T008: Add REST endpoints to `AutomationController`:
  - `GET /admin/automation/dashboard`
  - `GET /admin/automation/runs/:id/drilldown`
  - `POST /admin/automation/runs/:id/retry`
  - `GET/POST /admin/automation/kill-switch`
  - `GET/POST /admin/automation/quiet-hours`
  - `GET/POST /admin/automation/profiles/:profileId/preferences`
  - `GET /admin/automation/alerts` & `PATCH /admin/automation/alerts/:id/resolve`
- [x] T009: Verify route guarding and update `docs/openapi.skeleton.yaml` and `docs/routeguards.md`.

## Phase 5: Frontend Automation Console UI

- [x] T010: Build `/admin/automation/page.tsx` with:
  - Global Kill Switch banner & toggle.
  - Quiet Hours status indicator.
  - KPI summary cards.
  - Job performance table (next run, last result, audience, delivery %, click %, cost).
  - Run history table with drill-down inspector modal for 30-second Tuesday Khutba audit.
  - Failed message retry button.
  - Alerts drawer/table.
- [x] T011: Add sidebar navigation item `🤖 অটোমেশন কন্ট্রোল` in `apps/web/app/admin/layout.tsx` and translation in `apps/web/messages/bn.json`.

## Phase 6: Verification, Tests & Compliance

- [x] T012: Write comprehensive Vitest test suite `apps/api/src/automation/tests/automation-console.spec.ts` covering dashboard aggregation, drill-down queries, retry idempotency, kill switch enforcement, quiet hours, opt-out filtering, and alert triggers.
- [x] T013: Run OpenAPI check, Route Guard test, Anti-mock guard, Lint, and Typecheck to verify 100% compliance.
