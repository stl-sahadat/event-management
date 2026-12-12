# Specification: 031 Strict Phase Review, Deep Vulnerability Audit & Hardening

**Feature Branch:** `feat/031-strict-review-and-hardening`  
**Active Directory:** `specs/031-strict-review-and-hardening`  
**Status:** In Progress

---

## 1. Problem Statement & Scope

As an adversarial, strict software reviewer, evaluate all deliverables and code produced in this phase (Features 026 to 030: Production Data Preparation, UAT Scripts & Defect Tracker, Handover Pack, Launch Checklist & Hypercare, Final Proposal Audit) against the core proposal rules and engineering constraints.

The review must explicitly:

1. **List every requirement of this phase and mark Done / Partial / Missing with file references:**
   - Production Data Import & Reconciliation
   - Historical Participation Backfill & Certificates
   - Pilot Group Onboarding & Cutover Checklist with Rollback
   - UAT Test Scripts (22 scenarios) & Spreadsheet Matrix
   - Defect Template & Severity Classification
   - Admin Guide with 14 live screenshots
   - Trainee 1-page Quick Guide & 2:45 min Video Script
   - Technical Runbook with Deploy, Rollback, Backup Drill, Monitoring & 3 Incident Playbooks
   - 262-Route OpenAPI Specification & Architecture Overview
   - Production Pre-Launch Checklist (9 sections) & Staged Enablement Plan
   - 4-Week Hypercare Plan & Diagnostic Helper Tool
   - Final Proposal Audit Matrix with signed-off checklist
2. **Deep-Dive Security & Code Quality Audit:**
   - **RBAC & Authorization:** Route guards (`RolesGuard`, `JwtAuthGuard`), admin permission checks.
   - **Input Validation & Sanitization:** DTO class-validator rules, string trimming, injection sanitization.
   - **Rate Limits & Abuse Defense:** ThrottlerGuard on public intake, login, OTP endpoints.
   - **Token Handling & Cryptography:** 128-bit CSPRNG tokens, Argon2id passwords, secure cookie flags (`httpOnly`, `secure`, `sameSite: lax`).
   - **Bangla UI Coverage:** Missing translation keys, font rendering, responsive layout on 360px and 1440px viewports.
   - **Error & Empty States:** Handling 404, 500, network loss, and empty list states across web pages.
   - **Logging & Audit Trail:** `AuditLog` coverage, user IP recording, sensitive data masking.
   - **Test Coverage:** All 79 Vitest test suites (890 tests).
3. **Flaw Detection (Bugs, Race Conditions, Double-Sends, Data Privacy):**
   - Verify zero leakage of staff star ratings (1–5), internal notes, or coordinator tiers to trainees.
   - Verify double-send risks in BullMQ job dispatching, SMS gateway retry loops, and RSVP clicks.
   - Check race conditions in concurrent gate check-ins, form submissions, or points allocation.
4. **Prioritised Fix List & Remediation:**
   - Categorize all findings into Critical (P0), High (P1), Medium (P2), Low (P3).
   - Implement root-cause fixes for all Critical and High items immediately.
   - Ensure zero regressions (890/890 tests green, 0 lint/typecheck errors).
   - Do NOT add new features.
