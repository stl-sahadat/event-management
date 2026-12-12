# Specification: 029 Launch Preparation, Production Checklist & 4-Week Hypercare

**Feature Branch:** `feat/029-launch-checklist-and-hypercare`  
**Active Directory:** `specs/029-launch-checklist-and-hypercare`  
**Status:** In Progress

---

## 1. Problem Statement & Objectives

Following complete functional implementation, hardening, security audits, and UAT verification, the As-Sunnah Foundation platform is ready for commercial go-live. To prevent launch failures, deliverability issues, and operational blindspots, the engineering team must produce and execute a rigorous, staged launch plan comprising:

1. **Production Pre-Launch Checklist:**
   - **DNS / SSL:** Production root domain, API subdomain, Let's Encrypt / Cloudflare Edge TLS 1.3, strict HSTS, CAA records, DNS TTL 300s.
   - **Environment Variables:** Production `.env` audit, CSPRNG secret strength, SSL Wireless production credentials, CORS origins lockdown.
   - **SMS Sender ID:** SSL Wireless approved Masking ID (`ASSUNNAH`), webhook signature secret, delivery report endpoint, fallback logic.
   - **Email Authentication:** SPF (`v=spf1 include:... ~all`), DKIM 2048-bit DNS TXT records, DMARC `p=reject` policy, reverse DNS PTR.
   - **Automated Backups:** Cron validation for `scripts/backup-encrypted-db.sh`, WAL archiving, encrypted offsite storage, verified restore drill.
   - **Monitoring & Alerts:** Health endpoints (`/api/v1/health`), Sentry error tracking, Prometheus/Grafana or Pino log sinks, PagerDuty alerting.
   - **Administrative Accounts & 2FA:** Enforcement of TOTP 2FA on all active administrators, locking or deleting default seed passwords.
   - **Seeded Settings:** Verification of 8 divisions, 64 districts, 495 upazilas, 4554 unions, default lunar offset `0`.
   - **Paused-by-Default Jobs Audit:** Line-by-line review of all BullMQ background jobs (J-1 Khutba, J-2 Fasting, J-3 Ayyam al-Bid, J-7 Report, J-8 Retention flags) before activation.

2. **Staged Enablement Plan:**
   - **Stage 1 (Wave 1 Pilot):** 50–100 imams in 2–3 selected districts (Dhaka, Faridpur, Comilla); initial welcome broadcast, delivery rate verification, login confirmation.
   - **Stage 2 (Controlled Automation Activation):** One job at a time (Khutba J-1 $\rightarrow$ Fasting J-2 $\rightarrow$ Ayyam al-Bid J-3 $\rightarrow$ Reporting J-7) with delivery rate and queue latency monitoring.
   - **Stage 3 (Full Cohort Rollout):** Progressive expansion to all 64 districts (5,000+ imams) with concurrency controls.

3. **4-Week Hypercare Plan:**
   - **Daily Health Checks:** Daily 08:30 morning check, 13:00 mid-day check, 18:00 evening check (Redis memory, BullMQ queues, DB connection pool, HTTP 5xx errors).
   - **Weekly Review Milestones:** Weekly tracking of delivery rate (>98%), click-through rate (>70%), monthly report submission rate (>80%), Red Flags, and support tickets.
   - **Hypercare Fix List & SLAs:** Rapid triage and deployment SLAs for bugs during the first 30 days.
   - **BAU Handover Sign-Off:** Criteria for transitioning from hypercare to business-as-usual operations.

---

## 2. Deliverables & Directory Layout

All launch deliverables will be authored in `docs/launch/`:

```text
docs/launch/
├── PRODUCTION_LAUNCH_CHECKLIST.md # Complete verification checklist with copy-paste audit commands
├── STAGED_ENABLEMENT_PLAN.md      # Wave 1 pilot, job activation sequence, and cohort expansion
└── HYPERCARE_PLAN.md              # 4-week daily health checks, weekly metrics reviews, and fix list
```
