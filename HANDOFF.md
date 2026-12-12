# HANDOFF.md — As-Sunnah Foundation Event Management Platform

## 1. Current Phase & Last Completed Prompt

- **Current Phase**: Phase 10 — Final Product Audit, Strict Security Hardening & Acceptance
- **Last Completed Prompt**: Prompt 10 (Strict Review against Proposal Rules, Vulnerability Audit & System Hardening)
- **Feature Tracking**: `specs/031-strict-review-and-hardening` (`feat/031-strict-review-and-hardening`)
- **System Quality Gate**:
  - **Vitest Suite**: 79 test files, 890/890 passed (100% green, 0 failures)
  - **Playwright E2E**: 13 test files, 68/68 passed (100% green)
  - **Route Guard Inventory**: 151 monitored endpoints, 0 unguarded routes (`docs/routeguards.md`)
  - **Typecheck & Linter**: 0 errors across `@as-sunnah/shared`, `apps/api`, `apps/web`
  - **Traceability Matrix**: 22/22 Proposal items verified implemented (`docs/audit/FINAL_PROPOSAL_AUDIT_REPORT.md`)
  - **Security Audit**: All findings remediated (`docs/audit/STRICT_PHASE_REVIEW_REPORT.md`)

---

## 2. Key Architecture Decisions & Rationale (Short)

1. **Strict Star Rating Shielding**: Staff evaluations (1–5 stars) and notes are strictly confidential. Enforced by DB-level query omission, `TraineeSanitizerInterceptor` recursive key stripping on all `/trainee/*` responses, and zero UI star widgets.
2. **Dual-Token Authentication Model**: Admin users authenticate with email/password + TOTP 2FA (emitting short-lived admin JWTs). Trainees authenticate passwordlessly via OTP or 128-bit CSPRNG Smart Magic Links into persistent `DeviceSession` records.
3. **Idempotent Background Dispatch**: Annual calendar jobs (J-1 to J-12) and regional SMS broadcasts use compound unique indexes (`[jobId, profileId, period]`) to guarantee zero duplicate messages across BullMQ retries and overlapping cron triggers.
4. **Geographic Hierarchy Isolation**: Cascading `Division -> District -> Upazila -> Union` targeting isolates regional announcements, Halaqa notices, and emergency disaster relief alerts with accurate audience estimation.
5. **Atomic Concurrency & Rollback**: Batch rollbacks execute inside Prisma transactions (`$transaction`) with child cascade cleanup. Gate check-ins use atomic conditional updates (`updateMany({ where: { id, checkedIn: false } })`) to prevent TOCTOU double-entry races.
6. **Bangla-First Localization**: 100% bilingual support with 759 keys in `bn.json` across all public forms, attendee portals, and administrative dashboards.

---

## 3. Repo Structure & How to Run Everything Locally

### Repository Structure

```text
Event management/
├── apps/
│   ├── api/             # NestJS API (auth, activities, points, ratings, automation, broadcasts, relief)
│   │   └── src/worker.ts # BullMQ standalone background queue processor
│   └── web/             # Next.js 16 App Router (Bilingual bn/en, /admin, /trainee, /magic)
├── packages/shared/     # Shared DTOs, mobile E.164 normalizer (+8801XXXXXXXXX), validation schemas
├── prisma/              # schema.prisma, migrations/, data/hierarchy.json, seed.ts
├── specs/               # Spec Kit SDD specifications (001 through 031)
├── docs/                # Architecture, routeguards.md, UAT scripts, runbooks, audit reports
├── scripts/             # backup-encrypted-db.sh, restore-encrypted-db.sh, hypercare-health-check.sh
└── docker-compose.yml   # PostgreSQL 15 (:5432) & Redis 7 (:6379)
```

### Local Execution & Seed Commands

```bash
# 1. Start database and cache services
docker compose up -d postgres redis

# 2. Push schema, generate Prisma client, and emit contract bindings
npx prisma7 db push && npx prisma7 generate && npm run contract:emit

# 3. Seed baseline database (admin users, geo-hierarchy, default templates)
npx ts-node prisma/seed.ts

# 4. Run automated test suites & verify route security
npm --prefix apps/api run test -- --run
npm run typecheck && npm run lint

# 5. Start development servers (API on :3001, Web on :3000)
npm run dev
# Optional: run standalone background worker
npm --prefix apps/api run start:worker
```

---

## 4. Environment Variables (Names Only)

- **API (`apps/api/.env`)**: `DATABASE_URL`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `JWT_SECRET`, `JWT_EXPIRY`, `ADMIN_JWT_SECRET`, `RESOURCE_SIGNING_SECRET`, `OTP_PEPPER`, `CORS_ORIGINS`, `STORAGE_DIR`, `PORT`, `ALLOWED_MOBILE_LIST`, `SSL_WIRELESS_API_TOKEN`, `SSL_WIRELESS_SID`, `SSL_WIRELESS_BASE_URL`, `SSL_WIRELESS_MOCK_MODE`, `DELIVERY_REPORT_SECRET`, `APP_BASE_URL`, `SMS_COST_PER_SEGMENT`, `TZ`.
- **Web (`apps/web/.env.local`)**: `NEXT_PUBLIC_API_URL`, `API_URL`, `PORT`.

---

## 5. Database Tables & Migrations Created

- **Identity & Geo**: `AdminUser`, `Profile`, `GeoUnit`, `DeviceSession`, `OTP`, `MagicLink`, `MobileChangeRequest`, `Setting`.
- **Events & Registration**: `Event`, `EventInvitation`, `Trainer`, `FormBuilder`, `FormVersion`, `FormSubmission`, `CheckIn`, `Certificate`, `CertificateTemplate`.
- **Content & Portal**: `Article`, `Notice`, `GalleryAlbum`, `GalleryPhoto`, `ContactMessage`, `ClassSession`, `Attendance`, `Resource`, `ResourceAccess`, `ResourceAnalytics`, `KhutbaSlot`.
- **Automation & Engagement**: `AutomationJob`, `AutomationJobRun`, `AutomationExecutionLog`, `AutomationAlert`, `PointLedger`, `ActivitySubmission`, `SubmissionPhoto`, `CallLog`, `RetentionSetting`, `RatingBandingConfig`, `RatingSnapshot`, `ReviewPack`, `NotificationLog`, `NotificationTemplate`, `AuditLog`.
- **Advanced Modules**: `BroadcastCampaign`, `BroadcastRecipient`, `BroadcastRsvp`, `EmergencyCampaign`, `EmergencyRecipient`, `LocalReliefTeamMember`, `SocialPromotionCard`, `AwardCycle`, `AwardWinner`, `ReunionEvent`, `ReunionInvitation`.
- **Migrations**: Baseline schema push via `prisma7 db push` + relational data integrity constraints.

---

## 6. Open TODO-DECISION Items & Known Bugs

- **Known Bugs**: **0**. (890/890 Vitest tests across 79 test files and 68/68 Playwright tests passing).
- **Recent Hardening Fixes Applied**:
  - `SEC-031-01`: Atomic batch rollback with cascading foreign-key deletion inside Prisma `$transaction`.
  - `SEC-031-02`: Dynamic `DATABASE_URL` parsing in `scripts/backup-encrypted-db.sh`.
  - `SEC-031-03`: Native `/dev/tcp` socket probing fallback in `scripts/hypercare-health-check.sh`.
- **Open TODO-DECISION Items**:
  1. _WhatsApp Business API_: Evaluate integrating Meta Cloud API alongside SSL Wireless for high-volume notification fallback.
  2. _Offline Map Tiles_: Pre-render vector tiles for remote union mosques during disaster relief operations.
  3. _Redis Sentinel / Clustering_: Production failover tuning for distributed BullMQ queue workers.

---

## 7. Exact Next Prompt to Run

```text
Deploy and launch the As-Sunnah Foundation platform to production.
1. Run the pre-flight checklist in docs/launch/PRODUCTION_LAUNCH_CHECKLIST.md to verify DNS, SSL, environment secrets, and admin 2FA.
2. Execute the Wave 1 pilot onboarding script from docs/launch/STAGED_ENABLEMENT_PLAN.md for the pilot imam cohort.
3. Unpause BullMQ cron jobs sequentially (J-1 Khutba, J-2 Fasting, J-7 Monthly Reports) and monitor queue metrics.
4. Execute scripts/hypercare-health-check.sh and initiate Day 1 of the 4-week hypercare monitoring protocol in docs/launch/HYPERCARE_PLAN_4_WEEKS.md.
Ensure all health checks report green and delivery metrics exceed 98%. /speckit /using-superpowers
```
