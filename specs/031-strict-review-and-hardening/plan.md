# Technical Plan: 031 Strict Phase Review, Deep Vulnerability Audit & Hardening

**Feature Branch:** `feat/031-strict-review-and-hardening`  
**Active Directory:** `specs/031-strict-review-and-hardening`  
**Status:** In Progress

---

## 1. Technical Strategy

1. **Systematic Review Matrix:**
   - Review each of the 12 core requirements of this phase and evaluate against:
     - Code files (`apps/api`, `apps/web`, `scripts/`)
     - Documentation files (`docs/uat/`, `docs/handover/`, `docs/launch/`, `docs/audit/`)
     - Status verdict: `Done`, `Partial`, `Missing`.

2. **Adversarial Audit & Risk Scanning:**
   - **Secret Star Exposure:** Run AST and regex inspection on all trainee endpoints and database projections.
   - **Double-Send Risks:** Check BullMQ job concurrency, Redis lock keys, and duplicate dispatch prevention.
   - **Race Conditions:** Inspect concurrent mutations in check-in, points ledger, and registration wizards.
   - **RBAC & Route Security:** Inspect `docs/routeguards.md` and controllers for unauthenticated endpoints.
   - **Error & Empty States:** Check Next.js `error.tsx`, `not-found.tsx`, and loading states.

3. **Prioritised Remediation Flow:**
   - Any Critical or High findings must be patched at the root cause.
   - Unit and integration tests must verify the patches.
   - Re-run full Vitest test suite (890 tests) and typecheck/linter.
