# As-Sunnah Foundation Platform: Production Cut-Over Checklist

**Target Go-Live Date:** November 2026  
**Audience:** Release Engineering, DevOps, Lead Architect, Lead Project Coordinator  
**System Scope:** Web Frontend (`apps/web`), API Backend (`apps/api`), Shared Packages (`packages/*`), PostgreSQL 16, Redis 7, BullMQ, SSL Wireless SMS Gateway.

---

## 1. Timeline & Phasing Overview

```
 [T - 72h] Final Dry-Run & Staging Verification
    │
 [T - 24h] Freeze Code & Pre-Flight Infrastructure Checks
    │
 [T - 4h]  Maintenance Window Opens & Full DB Backup
    │
 [T - 1h]  DNS & Ingress Validation
    │
 [T - 0]   CUTOVER: Production Data Import & Pilot Wave Launch
    │
 [T + 1h]  Smoke Tests & Portal Verification
    │
 [T + 24h] Pilot Cohort Engagement Monitoring & Full Handoff
```

---

## 2. Phase 1: Pre-Cutover Verification (T - 72h to T - 24h)

- [ ] **Infrastructure & DNS:**
  - [ ] Cloudflare / Ingress SSL certificate issued and valid for `assunnah.org` and `api.assunnah.org`.
  - [ ] Cloudflare Bot Management & Turnstile keys verified in production environment.
  - [ ] DNS TTL reduced from 86,400s (24h) to 300s (5m) to allow rapid routing.
- [ ] **Database & Caching Clusters:**
  - [ ] PostgreSQL 16 primary instance healthy, max connections set $\ge 200$.
  - [ ] Prisma composite indexes verified (`@@index([status, category])`, `@@index([districtId, status])`).
  - [ ] Bangladesh 4-tier `GeoUnit` hierarchy verified (5,107 units across all divisions, districts, upazilas, and unions).
  - [ ] Redis 7 cluster online (`127.0.0.1:6379`), memory eviction policy configured (`volatile-lru`).
- [ ] **Security & Secret Provisioning:**
  - [ ] `JWT_SECRET` generated with 256-bit entropy.
  - [ ] `ADMIN_SEED_PASSWORD` updated to secure enterprise passphrase.
  - [ ] Super admin TOTP two-factor authentication enabled on all admin accounts.
  - [ ] SMS Gateway credentials (`SSL_WIRELESS_API_TOKEN`, `SID`) verified with active credit balance.
  - [ ] Pre-migration full database encrypted snapshot executed (`./scripts/backup-encrypted-db.sh`).

---

## 3. Phase 2: Cutover Window Execution (T - 4h to T - 0)

1. **Enable Maintenance Banner (T - 4h):**
   - [ ] Switch Public Web router to maintenance announcement if required, preserving public informational notice.
2. **Execute Final Production Data Ingestion (T - 1h):**
   - [ ] Run dry-run reconciliation:
     ```bash
     npm run data:prepare -- --dry-run
     ```
   - [ ] Verify Reconciliation Report:
     - Match rate $\ge 98\%$.
     - Duplicate mobile numbers successfully merged into unified profiles.
     - Zero unhandled exceptions or fatal halts.
   - [ ] Execute Live Production Import:
     ```bash
     npm run data:prepare -- --export-csv
     ```
   - [ ] Download & archive reconciliation CSV to secure foundation storage.
3. **Verify Historical Participation & Certificate Backfill (T - 30m):**
   - [ ] Confirm events `ASF-EVT-2024-IMAM`, `ASF-EVT-2023-DAWAH`, `ASF-EVT-2022-RELIEF` are in `COMPLETED` state.
   - [ ] Confirm digital certificates issued with unique `ASF-CERT-YYYY-XXXXX` identifiers and valid QR verification tokens.
4. **Initiate Pilot Wave Onboarding (T - 0):**
   - [ ] Launch pilot onboarding waves across target districts (Dhaka, Cumilla, Kurigram):
     ```bash
     npm run data:prepare -- --pilot
     ```
   - [ ] Verify Wave 1 (Dhaka ~30 imams), Wave 2 (Cumilla ~27 imams), Wave 3 (Kurigram ~22 imams).
   - [ ] Confirm SMS delivery queue jobs processed by BullMQ without error.

---

## 4. Phase 3: Post-Cutover Verification & Smoke Tests (T + 1h)

- [ ] **Public Portal Smoke Test:**
  - [ ] Homepage loads in $< 600\text{ ms}$ (cached TTFB).
  - [ ] Bangla typography renders correctly with complex conjuncts (যুক্তাক্ষর).
  - [ ] Public Event Application (`/events`) accepts test submission.
- [ ] **Trainee Portal Verification:**
  - [ ] Pilot Imam taps SMS Magic Link on mobile (360px viewport).
  - [ ] Instant login without password to `/bn/trainee/dashboard`.
  - [ ] Trainee sees past event certificates and can preview/download PDF.
  - [ ] Trainee can submit Friday Khutba report or activity photo.
- [ ] **Admin & Security Console:**
  - [ ] Super Admin logs into `/admin` with TOTP 2FA.
  - [ ] Production Data & Cutover dashboard displays 100% readiness score.
  - [ ] Audit logs reflect all migration and onboarding actions.
- [ ] **System Observability:**
  - [ ] NestJS API error log clean.
  - [ ] Redis memory usage normal ($< 250\text{ MB}$).
  - [ ] Zero database deadlocks or query timeouts.

---

## 5. Emergency Contacts & Escalation Matrix

| Role                     | Contact Channel                     | Escalation Scope                                |
| :----------------------- | :---------------------------------- | :---------------------------------------------- |
| **Release Lead**         | `release-lead@assunnah.org` / Phone | Go/No-Go Decision, Rollback Trigger             |
| **Lead DevOps**          | `devops@assunnah.org` / Phone       | Database PITR, Cloudflare DNS, Server Resources |
| **Platform Coordinator** | `operations@assunnah.org` / Phone   | Pilot Imam Liaison, SMS Gateway Escalation      |
