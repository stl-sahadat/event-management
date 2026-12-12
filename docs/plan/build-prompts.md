# Phase 5 Build Prompts: Sequential Implementation Tasks

This document contains the exact sequential prompts to execute Phase 5 (Layer 2 Automation Engine & Layer 3 Admin / Monitoring) step-by-step.

---

### Prompt 5.1: Prisma Schema Extensions & Migrations

```text
Implement Phase 5.1: Database Schema Extensions for Automation, Points, and Monitoring.
1. Extend prisma/schema.prisma with:
   - enum ActivityType { KHUTBA, CLEANUP_CAMPAIGN, TREE_PLANTING, ONLINE_CLASS, HALAQA, OTHER }
   - enum ActivitySubmissionStatus { PENDING, APPROVED, REJECTED, CANCELLED }
   - model ActivitySubmission: id, profileId, type, title, description, photoUrl, status, pointsAwarded, reviewedBy, reviewedAt, rejectionReason, timestamps.
   - model PointLedger: id, profileId, submissionId, activityType, points, balanceAfter, reason, adminId, isReversal, reversalOfId, createdAt.
   - model CallLog: id, profileId, callerAdminId, outcome, notes, followUpDate, clearedRedFlag, createdAt.
   - model IslamicCalendarSetting: id, hijriYear, hijriMonth, offsetDays (-1, 0, +1), adjustedBy, reason, timestamps.
   - model AutomationJobLog: id, jobName, triggerType, executedAt, status, details, error.
2. Run database migration and emit contract bindings (npx prisma7 generate && npm run contract:emit).
3. Ensure all tests and typechecks pass.
```

---

### Prompt 5.2: Points Engine & Immutable Ledger Service

```text
Implement Phase 5.2: Points Engine & Immutable Ledger.
1. Create apps/api/src/points module with PointsService, PointsController, DTOs, and tests.
2. Implement awardPoints() with configurable points (+5 Khutba, +20 Cleanup, +20 Tree Planting, +20 Online Class, +15 Halaqa).
3. Implement reversePoints() with compensating negative ledger entries and atomic total_points adjustment inside prisma.$transaction.
4. Protect admin endpoints with @Roles('admin') and log all points operations in AuditLog.
5. Provide comprehensive unit tests covering concurrency, atomic balances, and reversal operations.
```

---

### Prompt 5.3: Trainee Activity Submission & Admin Photo Cancellation

```text
Implement Phase 5.3: Trainee Activity Submission & Review.
1. Create apps/api/src/activity module with ActivityService, ActivityController, DTOs, and tests.
2. Provide trainee submission endpoint (POST /trainee/activities) accepting title, description, activityType, and photo upload.
3. Integrate Sharp image processing: strip EXIF/GPS metadata, auto-rotate, convert to WebP, and enforce 50MB ceiling with magic-byte checks.
4. Provide admin photo cancellation endpoint (POST /admin/activities/:id/cancel) that automatically invokes PointsService.reversePoints().
5. Verify trainee responses are sanitized so that internal ratings and red flags never leak.
```

---

### Prompt 5.4: 24/7 Asia/Dhaka Scheduler & Hijri Moon-Sighting Engine

```text
Implement Phase 5.4: 24/7 Asia/Dhaka Scheduler & Hijri Calendar Engine.
1. Create apps/api/src/scheduler module integrating BullMQ workers in Asia/Dhaka time.
2. Implement HijriService utilizing native Intl.DateTimeFormat (islamic-umalqura) with Maghrib sunset boundaries and database-driven Moon Sighting offset (-1, 0, +1).
3. Provide admin Moon Sighting adjustment endpoint (POST /admin/calendar/offset) that dynamically reschedules pending lunar jobs.
4. Implement automated Friday Khutba reminders, event completion transitions (UPCOMING/ONGOING -> COMPLETED), auto-Notice creation, and post-event survey dispatches.
5. Guarantee job idempotency with Redis locks and NotificationLog constraints.
```

---

### Prompt 5.5: 60-Day Inactivity Red Flag Detector & Call Log Engine

```text
Implement Phase 5.5: Retention & 60-Day Inactivity Red Flag Detector.
1. Create apps/api/src/retention module with RetentionService, RetentionController, DTOs, and tests.
2. Implement scheduled cron sweep: identify profiles where last_activity_at < now() - 60 days and set red_flag = true.
3. Provide admin endpoints to query stagnant trainees (GET /admin/retention/red-flags) and record staff call logs (POST /admin/retention/:profileId/call-logs).
4. Allow call logs to resolve Red Flags, updating last_activity_at and unflagging the profile.
5. Ensure trainee endpoints strictly conceal all Red Flag and Call Log data.
```

---

### Prompt 5.6: Live Activity Work Feed, Auto-Ranking & Secret Stars

```text
Implement Phase 5.6: Monitoring, Auto-Ranking Leaderboard & Confidential Stars.
1. Create apps/api/src/monitoring module with MonitoringService, MonitoringController, and tests.
2. Implement 4-source live activity feed (GET /admin/monitoring/feed) aggregating ActivitySubmission, CheckIn, Certificate, and FormSubmission.
3. Implement auto-ranking leaderboard (GET /admin/monitoring/rankings) ordered by total_points.
4. Implement confidential staff-only 1-5 star ratings (PATCH /admin/monitoring/trainees/:id/stars) with audit logs.
5. Verify via automated crawl tests that stars and rankings are invisible to trainee sessions.
```

---

### Prompt 5.7: Monthly & Annual TrueType Bengali PDF Reporting

```text
Implement Phase 5.7: Monthly & Annual TrueType Bengali PDF Reporting.
1. Create apps/api/src/reports module with ReportsService, ReportsController, and tests.
2. Aggregate key performance metrics (event attendance, activity points distribution, red flags resolved, top districts).
3. Generate downloadable PDF reports using PDFKit with NotoSansBengali TrueType fonts, complex conjunct ligature shaping, and Bengali digits.
4. Guard PDF download endpoints with @Roles('admin', 'editor').
```

---

### Prompt 5.8: Trainee & Admin Frontend Integration

```text
Implement Phase 5.8: Frontend Trainee & Admin UI Integration.
1. In apps/web, build trainee field work submission form with photo upload and points ledger at /bn/trainee/field-work.
2. Build Admin Monitoring dashboard at /admin/monitoring (live feed, leaderboard, inline 1-5 star selector).
3. Build Admin Retention dashboard at /admin/retention (red flag trainees, call logging modal).
4. Build Admin Lunar Calendar widget at /admin/calendar (1-click moon sighting offset adjustment).
5. Build Admin Reports download screen at /admin/reports (monthly/annual Bengali PDF triggers).
6. Localize all public/trainee copy in apps/web/messages/bn.json.
```

---

### Prompt 5.9: Verification, OpenAPI Drift Check & Full Test Suite

```text
Implement Phase 5.9: Full Platform Verification & Release Tagging.
1. Run OpenAPI schema sync and check for zero route drift: npm run openapi:check.
2. Verify all NestJS route guards are verified: npm run test:guards.
3. Run full Vitest suite across API and spikes: npm test.
4. Execute Playwright E2E automation tests covering Phase 5 workflows.
5. Verify zero mock constants or placeholder videos with node scripts/anti-mock-guard.js.
6. Build monorepo production bundle (npm run build) and update HANDOFF.md.
```
