# Technical Plan: 026 Production Data Preparation, Reconciliation, Pilot Onboarding, and Cutover

**Feature:** `026-production-data-and-cutover`  
**Status:** In Progress

---

## 1. Architecture & Component Design

The production data preparation subsystem resides within `apps/api/src/admin/production-data/` with CLI companion `scripts/prepare-production-data.ts`.

```
                    ┌────────────────────────────────────────┐
                    │  Production Data Seed / Uploaded File │
                    │ (JSON / CSV: Imams, Teachers, Past)    │
                    └───────────────────┬────────────────────┘
                                        │
                                        ▼
                    ┌────────────────────────────────────────┐
                    │      ProductionDataService             │
                    │  - normalizeMobile() (+8801XXXXXXXXX)  │
                    │  - GeoUnit Two-Way Resolver (BN / EN)  │
                    │  - De-duplication & Profile Merger     │
                    │  - Category & Designation Assigner     │
                    └───────┬────────────────────────┬───────┘
                            │                        │
             [Past Events & Certificates]    [Pilot Waves Engine]
                            │                        │
                            ▼                        ▼
               ┌──────────────────────┐    ┌──────────────────┐
               │ - Event CheckIn      │    │ - MagicLink Gen  │
               │ - FormSubmission     │    │ - Bangla SMS Tpl │
               │ - DigitalCertificate │    │ - Wave Tracking  │
               └──────────────────────┘    └──────────────────┘
                            │                        │
                            └───────────┬────────────┘
                                        ▼
                    ┌────────────────────────────────────────┐
                    │ Reconciliation Report & Audit Log      │
                    │ Atomic Batch Rollback (importBatchId)  │
                    └────────────────────────────────────────┘
```

---

## 2. Data Models & Metadata Schema

We utilize the existing schema with zero destructive migrations:

1. **`Profile.metadata` additions:**
   ```json
   {
     "designation": "IMAM" | "MADRASA_TEACHER" | "VOLUNTEER" | "PAST_PARTICIPANT",
     "importBatchId": "batch_20261123_xxxx",
     "importedAt": "2026-11-23T11:00:00.000Z",
     "originalMobile": "01711-223344",
     "pilotDistrict": "Dhaka",
     "pilotWave": 1,
     "pilotStatus": "INVITED" | "ACCESSED" | "ONBOARDED",
     "isTrainee": true,
     "completedEventIds": ["ASF-EVT-2024-IMAM"]
   }
   ```
2. **`Certificate` generation:**
   - Pre-populates `Certificate` with unique `certificateNumber` (e.g. `ASF-CERT-2024-XXXXX`), `qrToken`, and `grade: "উত্তীর্ণ (A+)"`.
3. **`CheckIn` & `FormSubmission` generation:**
   - Pre-populates `CheckIn` with `status: CHECKED_IN`, `syncStatus: SYNCED`.
   - Creates intake `FormSubmission` linked to the event's default form version.

---

## 3. Endpoints & API Contract

### Super Admin Endpoints (`apps/api/src/admin/production-data/production-data.controller.ts`)

- **`POST /admin/production-data/import`**:
  - Request Body: `{ records?: TraineeImportRecord[], dryRun?: boolean, batchId?: string }`
  - Response: `ReconciliationReport`
- **`GET /admin/production-data/reconciliation-report`**:
  - Query: `?batchId=...`
  - Response: Latest or specified batch reconciliation report
- **`POST /admin/production-data/pilot-onboarding`**:
  - Request Body: `{ districts: string[], limitPerDistrict?: number, dryRun?: boolean }`
  - Response: `{ waves: PilotWaveResult[], totalOnboarded: number }`
- **`POST /admin/production-data/rollback`**:
  - Request Body: `{ batchId: string, confirm: boolean }`
  - Response: `{ success: boolean, deletedProfiles: number, deletedCertificates: number, deletedCheckIns: number }`
- **`GET /admin/production-data/cutover-checklist`**:
  - Response: `{ checklist: CutoverChecklistItem[], readinessScore: number }`

---

## 4. Verification & Testing Strategy

1. **Unit & Integration Tests (`production-data.spec.ts`):**
   - Mobile normalization: `01711223344` -> `+8801711223344`.
   - Duplicate collision: Two records with same mobile merged into single profile with combined metadata.
   - Location resolution: "কুমিল্লা" / "Cumilla" resolves to correct district GeoUnit ID.
   - Past participation: Certificate, CheckIn, and FormSubmission created and verified.
   - Pilot wave distribution: Imams segregated by district and issued valid Magic Links with Bangla template.
   - Batch rollback: Atomically deletes all batch records, preserving pre-existing profiles.
2. **Security Verification (Strix Playbook):**
   - Confirm only `super_admin` can trigger import, rollback, or pilot onboarding.
   - Ensure CSV reconciliation exports are stripped of formula injection prefixes (`=`, `+`, `-`, `@`).
   - Validate Magic Link single-use property and SHA-256 token hashing.
3. **Regression Tests:**
   - Ensure all 881 Vitest tests remain green.
   - Ensure Turborepo typecheck and lint pass with 0 errors.
