# Tasks: 030 Final Product Audit Against Original Proposal

## Phase 1: Planning & Setup

- [ ] T001 Set active feature in `.specify/feature.json` to `specs/030-final-proposal-audit`
- [ ] T002 Author `specs/030-final-proposal-audit/spec.md` and `plan.md`
- [ ] T003 Initialize Task Checklist artifact in `<appDataDir>/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/task.md`

## Phase 2: Evidence Gathering & Deep Invariant Verification

- [ ] T004 [US1] Verify Privacy Invariant: secret star rating sanitization and RBAC isolation with evidence from `trainee-sanitizer.interceptor.ts`, `secret-star-security.spec.ts`, and `trainee-route-crawl.spec.ts`
- [ ] T005 [US1] Verify Annual Calendar Invariant: 365-day Gregorian/Hijri simulation matching J-1 through J-11 with evidence from `annual-calendar-simulation.spec.ts`
- [ ] T006 [US1] Verify Bangla Coverage Invariant: public site and portal translation dictionary in `apps/web/messages/bn.json` and visual evidence from 14 captured screenshots
- [ ] T007 [US1] Verify Audit & Reversibility Invariant: append-only ledger reversal in `activity.service.ts`, audit log generation in `audit.service.ts`, and batch rollback in `prepare-production-data.ts`

## Phase 3: Comprehensive Proposal & Traceability Matrix Audit Report

- [ ] T008 [US2] Author `docs/audit/FINAL_PROPOSAL_AUDIT_REPORT.md` mapping all 22 traceability rows and proposal requirements to `Implemented` with exact file paths, test names, and screenshot links
- [ ] T009 [US2] Document Formal Signed-Off Checklist and Post-Launch Roadmap Backlog in `docs/audit/FINAL_PROPOSAL_AUDIT_REPORT.md`

## Phase 4: Verification & Quality Gate

- [ ] T010 Run full regression test suite (`npm --prefix apps/api run test -- --run`) ensuring all 890 tests remain 100% green
- [ ] T011 Run `npm run typecheck && npm run lint` to guarantee 0 monorepo errors
- [ ] T012 Update root `HANDOFF.md` with the Final Audit Report details
- [ ] T013 Commit all audit artifacts to `feat/030-final-proposal-audit` and present executive summary
