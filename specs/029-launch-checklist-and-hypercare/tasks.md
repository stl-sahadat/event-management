# Tasks: 029 Launch Preparation, Production Checklist & 4-Week Hypercare

## Phase 1: Planning & Setup

- [ ] T001 Set active feature in `.specify/feature.json` to `specs/029-launch-checklist-and-hypercare`
- [ ] T002 Author `specs/029-launch-checklist-and-hypercare/spec.md` and `plan.md`
- [ ] T003 Initialize Task Checklist artifact in `<appDataDir>/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/task.md`

## Phase 2: Production Launch Checklist

- [ ] T004 [US1] Author `docs/launch/PRODUCTION_LAUNCH_CHECKLIST.md` covering all 9 mandatory sections:
  - DNS & SSL (Let's Encrypt / Cloudflare Edge TLS 1.3, HSTS, CAA, TTL 300s)
  - Environment variables audit & secret strength verification
  - SMS sender ID masking (`ASSUNNAH`) and SSL Wireless delivery webhook
  - Email SPF, DKIM 2048-bit, DMARC `p=reject`, and PTR records
  - Automated backups verification (`scripts/backup-encrypted-db.sh`, WAL archiving)
  - Monitoring, observability & Sentry error tracking
  - Admin accounts, TOTP 2FA enforcement, and default password purge
  - Seeded settings verification (Geo-hierarchy: 8 divisions, 64 districts, 495 upazilas, 4554 unions; lunar offset: 0)
  - Paused-by-default jobs line-by-line review (J-1 Khutba, J-2 Fasting, J-3 Ayyam al-Bid, J-7 Report, J-8 Retention)

## Phase 3: Staged Enablement Plan

- [ ] T005 [US2] Author `docs/launch/STAGED_ENABLEMENT_PLAN.md` covering:
  - Wave 1 Pilot Onboarding (50–100 imams from 2–3 selected districts: Dhaka, Faridpur, Comilla)
  - Step-by-step job activation sequence (Khutba J-1 -> Fasting J-2 -> Ayyam al-Bid J-3 -> Report J-7)
  - Concurrency management, delivery metrics monitoring, and queue observation intervals
  - Full nationwide cohort rollout (5,000+ imams across 64 districts)

## Phase 4: 4-Week Hypercare Plan & Monitoring Script

- [ ] T006 [US3] Author `docs/launch/HYPERCARE_PLAN.md` covering:
  - Daily health check protocol (Morning 08:30, Noon 13:00, Evening 18:00)
  - Weekly review cadence and KPI targets (Delivery rate >= 98%, Click rate >= 70%, Report rate >= 80%, Red Flags < 5%)
  - Hypercare issue fix list template and SLA classification
  - Transition criteria to Business-As-Usual (BAU) operations
- [ ] T007 [P] [US3] Author daily diagnostic helper script in `scripts/hypercare-health-check.sh`

## Phase 5: Verification & Quality Gate

- [ ] T008 Run full regression test suite (`npm --prefix apps/api run test -- --run`) and verify 890/890 tests pass
- [ ] T009 Run `npm run typecheck && npm run lint` to guarantee 0 monorepo errors
- [ ] T010 Update root `HANDOFF.md` with Launch & Hypercare deliverables
- [ ] T011 Commit all launch artifacts to `feat/029-launch-checklist-and-hypercare` and report completion
