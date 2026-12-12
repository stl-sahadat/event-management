# Specification: 026 Production Data Preparation, Reconciliation, Pilot Onboarding, and Cutover

**Feature Branch:** `feat/026-production-data-and-cutover`  
**Active Directory:** `specs/026-production-data-and-cutover`  
**Status:** In Progress

---

## 1. Problem Statement & Business Context

As-Sunnah Foundation is preparing to transition its Nationwide Imam & Trainee Platform from testing/staging to live production. Prior to go-live, four critical data migration and operational readiness tasks must be executed:

1. **Existing Trainee Dataset Import & Reconciliation:** Thousands of records exist across legacy spreadsheets and historical event rosters (imams, madrasa teachers, relief volunteers, and past event attendees). These records must be ingested with strict Bangladeshi mobile normalization (`+8801XXXXXXXXX`), intelligent de-duplication, and high-accuracy geospatial resolution against Bangladesh's 4-tier GeoUnit hierarchy (division, district, upazila, union).
2. **Historical Event Participation & Certificate Issuance:** Attendees of past national gatherings (e.g. National Imam Conference 2024, Dawah & Social Service Workshop 2023, Relief Volunteer Camp 2022) must have their attendance records backfilled so they immediately enjoy trainee portal access and can view or download their verifiable digital certificates.
3. **Pilot Group Phased Onboarding:** A controlled cohort of 50-100 imams across 2-3 pilot districts (e.g., Dhaka, Cumilla, Kurigram) must be onboarded in phased waves using Smart Magic Links and clear, warm Bangla SMS instructions ("কীভাবে লগইন ও ব্যবহার করবেন").
4. **Safety & Cut-Over Protocol:** A deterministic rollback engine must be available to purge imported batches without collateral damage to pre-existing profiles, paired with a comprehensive step-by-step Production Cut-Over Checklist.

---

## 2. User Stories

### User Story 1 (P1): Production Trainee Data Ingestion & Reconciliation

- **As a** Super Admin,
- **I want to** upload or execute an import of existing trainee rosters across imams, madrasa teachers, volunteers, and past participants,
- **So that** all trainees are consolidated into the canonical database with normalized phone numbers, mapped locations, and assigned categories without creating duplicate profiles.
- **Acceptance Criteria:**
  - Phone numbers in formats like `017XXXXXXXX`, `+88017XXXXXXXX`, `88017XXXXXXXX`, `017-XXXXXXX` are all normalized to canonical `+8801XXXXXXXXX`.
  - Profiles with identical normalized mobile numbers are merged: existing records are enriched with missing names, email, and location without overwriting newer valid data.
  - Locations specified in Bangla or English are mapped to `GeoUnit` IDs for division, district, upazila, and union.
  - A reconciliation report is generated providing: total records parsed, newly imported, duplicates merged, location mapping accuracy %, category breakdown, and an anomaly log with reasons.

### User Story 2 (P1): Historical Event Participation & Immediate Portal/Certificate Access

- **As a** past event participant or imam,
- **I want** my historical event attendance and certificates to be available when I first log into the platform,
- **So that** I have immediate access to my past credentials, points ledger, and the trainee portal dashboard.
- **Acceptance Criteria:**
  - Historical events (`ASF-EVT-2024-IMAM`, `ASF-EVT-2023-DAWAH`, `ASF-EVT-2022-RELIEF`) are registered with `COMPLETED` state.
  - Imported trainees associated with these events receive `CheckIn` records, `FormSubmission` intake records, and valid `Certificate` records with unique certificate numbers and QR verification tokens.
  - Profile metadata is marked with `isTrainee: true` and `completedEventIds`, enabling instant access to `/bn/trainee/dashboard`.

### User Story 3 (P2): Phased Pilot Onboarding (50-100 Imams in Waves)

- **As a** Program Coordinator,
- **I want to** initiate onboarding for 50-100 imams in 2-3 pilot districts in staggered waves,
- **So that** we can closely monitor initial trainee engagement, support requests, and portal load before full nationwide rollout.
- **Acceptance Criteria:**
  - Pilot cohort is divided into 3 waves based on district (e.g. Wave 1: Dhaka, Wave 2: Cumilla, Wave 3: Kurigram).
  - Each pilot imam receives a 30-day secure Smart Magic Link.
  - An onboarding SMS with a warm Bangla guide is generated/queued via BullMQ.
  - Coordinator can track onboarding metrics (`INVITED`, `ACCESSED`, `ONBOARDED`).

### User Story 4 (P1): Atomic Batch Rollback & Production Cutover Checklist

- **As an** Engineering Lead,
- **I want** an automated rollback mechanism and an exhaustive cutover checklist,
- **So that** if any data anomaly is detected during migration, the imported batch can be cleanly reverted, and the production launch proceeds without downtime or forgotten steps.
- **Acceptance Criteria:**
  - Rollback endpoint and CLI command purge all `Certificate`, `CheckIn`, `FormSubmission`, `MagicLink`, and `Profile` entities tagged with the specific `importBatchId` while leaving all other records untouched.
  - Detailed Markdown documentation (`ROLLBACK_PLAN.md` and `PRODUCTION_CUTOVER_CHECKLIST.md`) provided in the repository root.

---

## 3. Security, Privacy & Boundary Guarantees

1. **Role-Based Access Control:** All production data import, rollback, and pilot onboarding APIs require `super_admin` role and strict JWT authentication.
2. **Audit Logging:** Every import execution, rollback operation, and wave dispatch must record an immutable entry in `AuditLog` containing admin ID, IP, batch ID, and row counts.
3. **CWE-1236 (Formula Injection Prevention):** Any export of the reconciliation report (CSV/XLSX) must sanitize cells starting with `=`, `+`, `-`, or `@`.
4. **Token Security:** Magic link tokens are cryptographically generated and stored hashed with SHA-256. Raw tokens are never exposed in audit logs or public responses.
5. **Idempotency:** Re-running the import with the same batch or overlapping numbers produces zero duplicate profiles and zero duplicate certificates.
