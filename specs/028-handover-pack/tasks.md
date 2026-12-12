# Tasks: 028 Handover Pack & Operational Documentation

## Phase 1: Planning & Setup

- [ ] T001: Set active feature in `.specify/feature.json` to `specs/028-handover-pack`.
- [ ] T002: Author `specs/028-handover-pack/spec.md` and `plan.md`.
- [ ] T003: Initialize Task Checklist artifact in `<appDataDir>/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/task.md`.

## Phase 2: Screenshot Capture for Admin Guide

- [ ] T004: Write and execute screenshot capture script using Playwright to grab authentic images of admin modules (events, forms, screening, broadcasts, emergency, notices, resources, automation, settings, moderation, retention, dashboard/reports).
- [ ] T005: Store screenshots in artifact directory (`<appDataDir>/brain/142e9e11-adfc-4049-bf98-8c5f9779c243/`).

## Phase 3: Bangla Admin Guide

- [ ] T006: Author `docs/handover/ADMIN_GUIDE_BANGLA.md` covering all 11 required modules with step-by-step instructions, screenshots, troubleshooting tips, and role permissions.

## Phase 4: Trainee Quick Guide & Training Video Script

- [ ] T007: Author `docs/handover/TRAINEE_QUICK_GUIDE_BANGLA.md` (1-page ultra-clear guide for field imams).
- [ ] T008: Author `docs/handover/TRAINING_VIDEO_SCRIPT_BANGLA.md` (2-3 minute structured, scene-by-scene screen-recording video script).

## Phase 5: Technical Runbook & Incident Playbooks

- [ ] T009: Author `docs/handover/TECHNICAL_RUNBOOK.md` covering:
  - Deploy procedures (Docker, Node.js, systemd, env variables)
  - Rollback procedures with zero data loss
  - Backup & restore test drill (PostgreSQL WAL, dump & encrypted verification)
  - Monitoring & alerts (Health endpoints, Prometheus metrics, BullMQ queues)
  - On-call checklist (Daily, weekly, monthly routines)
  - Incident playbooks: SMS provider outage, queue stuck, accidental wrong message broadcast.

## Phase 6: Architecture Overview & OpenAPI Documentation

- [ ] T010: Author `docs/handover/ARCHITECTURE_OVERVIEW.md` with C4 diagrams, auth flows, and security model.
- [ ] T011: Audit and update `docs/openapi.skeleton.yaml` to ensure complete coverage.
- [ ] T012: Update root `HANDOFF.md` with the full Handover Pack references.

## Phase 7: Verification & Security Review

- [ ] T013: Run Strix security audit checks across scripts and documentation.
- [ ] T014: Run full Vitest regression tests (`npm --prefix apps/api run test -- --run`) ensuring all 890 tests remain 100% green.
- [ ] T015: Run `npm run typecheck && npm run lint` to guarantee 0 monorepo errors.
- [ ] T016: Commit all handover artifacts to `feat/028-handover-pack` and present final summary.
