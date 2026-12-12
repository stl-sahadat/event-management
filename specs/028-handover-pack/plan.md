# Technical Plan: 028 Handover Pack & Operational Documentation

**Feature Branch:** `feat/028-handover-pack`  
**Active Directory:** `specs/028-handover-pack`  
**Status:** In Progress

---

## 1. Architecture & Deliverable Structure

All operational and handover documentation will reside in `docs/handover/`:

```text
docs/handover/
├── ADMIN_GUIDE_BANGLA.md         # Full visual administrator manual with screenshots
├── TRAINEE_QUICK_GUIDE_BANGLA.md # 1-Page field imam portal guide
├── TRAINING_VIDEO_SCRIPT_BANGLA.md # Scene-by-scene screen-recording script
├── TECHNICAL_RUNBOOK.md          # Deploy, rollback, backup/restore, monitoring & incident playbooks
└── ARCHITECTURE_OVERVIEW.md      # Comprehensive architecture, data flows, and security model
```

---

## 2. Screenshot Generation Strategy

To ensure `ADMIN_GUIDE_BANGLA.md` has authentic, up-to-date visual representations:

- Use Playwright automation script to visit the active Next.js frontend (`http://localhost:3000`) and capture high-resolution desktop (1440x900) and mobile (360x800) screenshots for key administrative interfaces:
  1. `/admin/events` (Events console)
  2. `/admin/forms` (Form builder & versions)
  3. `/admin/screening` (Auto-screening & candidate triage)
  4. `/admin/broadcasts` (Regional broadcast console & Halaqa/Sheikh alerts)
  5. `/admin/emergency` (Emergency disaster mobilization & relief team)
  6. `/admin/notices` & `/admin/articles` (Content publishing)
  7. `/admin/resources` (Khutba notes & file vault)
  8. `/admin/automation` (Cron schedules & notification templates)
  9. `/admin/settings` (Hijri calendar moon-sighting offset)
  10. `/admin/activities` (Photo moderation & points ledger allocation)
  11. `/admin/retention` (Red Flag 45-day inactive list & coordinator call log)
  12. `/admin` & `/admin/reports` (Executive KPI dashboard & J-10 review pack PDF generator)
- Copy and save all screenshots into `<appDataDir>/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/` and embed them into the markdown files per `<artifacts>` rules.

---

## 3. Incident Playbook Specification

The Technical Runbook will provide exact, reproducible runbooks for three critical failure modes:

1. **SMS Provider Outage (SSL Wireless):**
   - Symptoms: 504 Gateway Timeout, connection refused, or BullMQ SMS jobs failing.
   - Immediate Actions: Enable mock mode fallback (`SSL_WIRELESS_MOCK_MODE=true`), increase job retry backoff to 15m, pause non-critical routine campaigns, and notify leadership.
2. **Queue Stuck (BullMQ Stalled Jobs):**
   - Symptoms: Jobs stuck in `active` state, Redis memory spike, delayed execution of scheduled tasks.
   - Immediate Actions: Worker process restart (`npm run start:worker`), Redis key memory analysis (`MEMORY USAGE bull:bullmq-automation:*`), stalled job clearing script.
3. **Wrong Message Sent (Unintended Regional Leak):**
   - Symptoms: Admin mistakenly broadcasted a district alert to all districts.
   - Immediate Actions: Cancel pending jobs in queue, run delivery audit log query, dispatch targeted clarification/correction SMS to affected recipients.

---

## 4. Verification & Quality Gates

1. **Screenshot Validation:** All embedded screenshot links must exist and render cleanly.
2. **OpenAPI Integrity:** Run `npm run openapi:check` to verify `docs/openapi.skeleton.yaml` matches the API routes.
3. **Automated Test Suite:** Run `npm --prefix apps/api run test -- --run` to verify all 890 tests remain 100% green.
4. **Monorepo Lint & Typecheck:** Run `npm run typecheck && npm run lint` with 0 errors.
5. **Security Scan:** Review scripts with Strix rules to ensure no hardcoded secrets or unauthenticated endpoints exist.
