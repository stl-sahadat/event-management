# Technical Plan: 030 Final Product Audit Against Original Proposal

**Feature Branch:** `feat/030-final-proposal-audit`  
**Active Directory:** `specs/030-final-proposal-audit`  
**Status:** In Progress

---

## 1. Technical Strategy & Evidence Gathering

1. **Proposal Requirements & Traceability Matrix Mapping:**
   - Audit all 22 UAT items (`UAT-001` through `UAT-022`) plus all proposal modules (`J-0` to `J-11`, `SEC-1`, `ADM-1`, `OPS`).
   - Extract code links for every backend controller/service, frontend page, and Vitest test file.

2. **Targeted Invariant Audits:**
   - **Invariant 1: Secret Star Ratings:**
     - Code: `apps/api/src/common/interceptors/trainee-sanitizer.interceptor.ts`
     - Test 1: `apps/api/src/ratings/tests/secret-star-security.spec.ts`
     - Test 2: `apps/api/src/trainee/tests/trainee-route-crawl.spec.ts`
     - Test 3: `apps/api/src/ratings/tests/star-rating-rbac.spec.ts`
   - **Invariant 2: Annual Calendar Scheduling:**
     - Code: `apps/api/src/automation/automation-scheduler.service.ts`
     - Test: `apps/api/src/automation/tests/annual-calendar-simulation.spec.ts` (11 tests across 365 days)
     - Offsets: `AutomationHijriService` with 0 and +1 offset tests.
   - **Invariant 3: Bangla Language Coverage:**
     - Locale dictionary: `apps/web/messages/bn.json`
     - Verification: Next-intl routing `/bn` with automatic cookie and browser header detection.
     - Screenshots: `docs/handover/screenshots/` (14 verified Bengali screenshots).
   - **Invariant 4: Audit Logging & Reversibility:**
     - Code: `apps/api/src/audit/audit.service.ts`, `apps/api/src/activity/activity.service.ts`
     - Reversibility: Append-only points debit on cancellation, `scripts/prepare-production-data.ts --rollback`, and batch status tracking.

3. **Deliverables:**
   - `docs/audit/FINAL_PROPOSAL_AUDIT_REPORT.md` (Formal audit document with signed-off checklist and post-launch roadmap).
   - Verification across Vitest (890 tests green) and linter/typecheck (0 errors).
   - Update `HANDOFF.md`.
