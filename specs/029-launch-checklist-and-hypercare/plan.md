# Technical Plan: 029 Launch Preparation, Production Checklist & 4-Week Hypercare

**Feature Branch:** `feat/029-launch-checklist-and-hypercare`  
**Active Directory:** `specs/029-launch-checklist-and-hypercare`  
**Status:** In Progress

---

## 1. Technical Strategy

1. **Pre-Launch Checklist Construction:**
   - Define deterministic audit commands for DNS (dig, nslookup), TLS (openssl s_client), environment variables, SSL Wireless API credentials, email DNS records (dig txt), backup cron validation, and database setting queries.
   - Enforce explicit verification steps for each of the 9 required checklist sections.

2. **Staged Enablement Sequencing:**
   - Define exact database queries and CLI commands to inspect pilot user cohorts.
   - Specify the activation sequence for BullMQ repeatable automation jobs with delivery observation intervals:
     - Step 1: J-1 Weekly Khutba (Tuesday 09:00)
     - Step 2: J-2 Nafl Fasting (Sunday & Wednesday 18:00)
     - Step 3: J-3 Ayyam al-Bid (12th day Maghrib)
     - Step 4: J-7 Monthly Reporting (25th day 10:00)
     - Step 5: J-8 Retention Follow-Up (Daily 02:00)

3. **4-Week Hypercare Architecture:**
   - Define daily operational monitoring scripts (`scripts/hypercare-health-check.sh`).
   - Define weekly KPI target thresholds:
     - SMS Delivery Rate: $\ge 98.0\%$
     - Magic Link Click-Through Rate: $\ge 70.0\%$
     - Monthly Report Submission Rate: $\ge 80.0\%$
     - Red Flag Inactivity: $< 5.0\%$ of active imams
     - Support Ticket Resolution: P0 $< 2$ hours, P1 $< 6$ hours.
   - Define a live Issue Fix List template to track rapid remediation during hypercare.

---

## 2. Verification Strategy

1. Verify all markdown artifacts adhere to GitHub Flavored Markdown and formatting guidelines.
2. Verify all 890 existing automated Vitest tests pass with 100% green.
3. Verify monorepo typecheck and linting pass with 0 errors.
4. Update `HANDOFF.md` and commit to `feat/029-launch-checklist-and-hypercare`.
