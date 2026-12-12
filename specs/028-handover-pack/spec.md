# Specification: 028 Handover Pack & Operational Documentation

**Feature Branch:** `feat/028-handover-pack`  
**Active Directory:** `specs/028-handover-pack`  
**Status:** In Progress

---

## 1. Problem Statement & Objectives

With all functional modules (Phases 1 through 8, Features 001–027) implemented, hardened, and verified with 890 automated tests, the As-Sunnah Foundation requires a comprehensive, production-grade **Handover Pack**. This pack equips Foundation executives, regional coordinators, system administrators, field imams, and DevOps engineers with complete operational autonomy.

The Handover Pack must consist of:

1. **Admin User Guide (Bangla with Screenshots):** Step-by-step visual documentation for Foundation staff covering all admin modules:
   - Events management & publishing
   - Dynamic form builder & versioning
   - Auto-screening engine & criteria
   - Messaging & regional broadcasts (Halaqa alerts, Sheikh visit notices, emergency disaster mobilization)
   - Content management (Notices, articles, gallery)
   - Learning resources & khutba notes
   - Automation schedules & notification templates
   - Hijri calendar moon-sighting adjustment
   - Field photo moderation & points ledger allocation/clawback
   - Red Flag retention tracking & coordinator call logs
   - Dashboard metrics & one-click J-10 review pack PDF exports
2. **Trainee Quick Guide & Video Script (Bangla):**
   - 1-page ultra-clear guide for imams, khateebs, madrasa teachers, and volunteers explaining login, calendar, khutba notes, monthly reports, photo submissions, and certificates.
   - 2-3 minute structured, professional video training script formatted scene-by-scene for screen recording.
3. **Technical Runbook & Incident Playbook:**
   - Production deployment procedures (Docker, Node.js, systemd, environment variables).
   - Rollback procedures with zero data loss.
   - Backup & restore test drill (PostgreSQL encrypted backups & WAL verification).
   - Monitoring & alerts configuration (Health endpoints, Prometheus metrics, BullMQ queues).
   - On-call operations checklist.
   - Incident playbooks for:
     - SMS provider outage (gateway down / SSL Wireless timeout)
     - Queue stuck / BullMQ stall
     - Accidental wrong message sent to unintended region.
4. **API Docs & Architecture Overview:**
   - Comprehensive OpenAPI 3.0 specification covering all 210 application endpoints.
   - Full Architecture Overview with Mermaid diagrams (C4 container model, authentication flows, BullMQ async pipelines, and security boundaries).
   - Updated root `HANDOFF.md` bringing the entire project to closure.

---

## 2. User Personas & Acceptance Criteria

### Persona 1: Foundation System Administrator & Coordinator

- **Need:** Understand how to manage events, configure screening, dispatch regional broadcasts, adjust Hijri dates, review activity photos, and generate annual review packs.
- **Criteria:** The Bangla Admin Guide must explain every module with clear instructions, screenshots from the active UI, navigation paths, and common error resolutions.

### Persona 2: Field Imam / Trainee

- **Need:** Simple, 1-page reference in respectful Bangla explaining how to use the portal on a smartphone without technical hurdles.
- **Criteria:** The Trainee Quick Guide must be printable on a single A4 page and cover mobile OTP login, khutba notes download, report submission, and photo upload.
- **Training Video:** The video script must have clear audio voiceover and visual cues for video editors.

### Persona 3: DevOps & Site Reliability Engineer

- **Need:** Standard operating procedures for deployment, backups, restore drills, and fast incident response when external services fail.
- **Criteria:** The Technical Runbook must provide exact copy-paste bash commands, verification checks, and deterministic incident playbooks.

---

## 3. Scope & Non-Goals

- **In Scope:**
  - Creation of all handover guides in `docs/handover/`:
    - `docs/handover/ADMIN_GUIDE_BANGLA.md` (with screenshots)
    - `docs/handover/TRAINEE_QUICK_GUIDE_BANGLA.md`
    - `docs/handover/TRAINING_VIDEO_SCRIPT_BANGLA.md`
    - `docs/handover/TECHNICAL_RUNBOOK.md`
    - `docs/handover/ARCHITECTURE_OVERVIEW.md`
  - Capturing crisp UI screenshots for the admin guide and storing them in the artifacts directory.
  - Ensuring OpenAPI documentation (`docs/openapi.skeleton.yaml`) is completely up to date.
  - Updating `HANDOFF.md` at repository root.
  - Running automated tests and security checks to maintain 0 regressions.
- **Out of Scope:**
  - Writing new application business logic features (system is feature-complete).
