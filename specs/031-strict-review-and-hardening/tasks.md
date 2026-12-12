# Tasks: 031 Strict Phase Review, Deep Vulnerability Audit & Hardening

## Phase 1: Planning & Setup

- [ ] T001 Set active feature in `.specify/feature.json` to `specs/031-strict-review-and-hardening`
- [ ] T002 Author `specs/031-strict-review-and-hardening/spec.md` and `plan.md`
- [ ] T003 Initialize Task Checklist artifact in `<appDataDir>/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/task.md`

## Phase 2: Systematic Requirement Review (Done / Partial / Missing)

- [ ] T004 [US1] Audit all 12 phase requirements with exact file references and mark each Done / Partial / Missing in `docs/audit/STRICT_PHASE_REVIEW_REPORT.md`

## Phase 3: Adversarial Vulnerability & Security Inspection

- [ ] T005 [US1] Inspect RBAC, input validation DTOs, rate limits, token security, and secure cookies across `apps/api/src/`
- [ ] T006 [US1] Inspect Trainee star rating privacy and verify zero exposure in `TraineeSanitizerInterceptor` and database projection layers
- [ ] T007 [US1] Inspect double-send risks, BullMQ concurrency, and idempotency keys in notification dispatchers
- [ ] T008 [US1] Inspect error boundaries (`error.tsx`), empty states, and Bangla language rendering across `apps/web/`

## Phase 4: Prioritised Fix List & Remediation

- [ ] T009 [US2] Compile Prioritised Fix List (Critical / High / Medium / Low) in `docs/audit/STRICT_PHASE_REVIEW_REPORT.md`
- [ ] T010 [US2] Remediate all Critical and High security/concurrency/privacy findings with minimal blast radius
- [ ] T011 [US2] Verify fixes using automated tests and Strix security verification guidelines

## Phase 5: Verification & Quality Gate

- [ ] T012 Run full regression test suite (`npm --prefix apps/api run test -- --run`) ensuring all 890 tests remain 100% green
- [ ] T013 Run `npm run typecheck && npm run lint` to guarantee 0 monorepo errors
- [ ] T014 Update root `HANDOFF.md` with strict review findings and resolution status
- [ ] T015 Commit all review artifacts and fixes to `feat/031-strict-review-and-hardening` and present report
