# Specification: 027 UAT Scripts, Traceability Matrix & Defect Tracker

**Feature Branch:** `feat/027-uat-scripts-and-defect-tracker`  
**Active Directory:** `specs/027-uat-scripts-and-defect-tracker`  
**Status:** In Progress

---

## 1. Problem Statement & Objectives

Prior to general deployment, the As-Sunnah Foundation leadership, regional coordinators, and selected field imams will perform extensive User Acceptance Testing (UAT). To ensure rigorous testing and total alignment with the project proposal and functional requirements, the project requires:

1. **Bilingual UAT Test Scripts (Bangla/English):** Every single requirement in the proposal must map to a concrete test case in a Traceability Matrix (`Proposal Ref -> Requirement -> Preconditions -> Step-by-Step Actions -> Expected Result -> Pass/Fail/Notes`).
2. **Explicit Coverage of 20+ Mandated Scenarios:**
   - Event publish -> auto notice
   - Calendar behaviour (Hijri + Gregorian sync, Asia/Dhaka)
   - Apply without login (Guest application flow)
   - OTP auto-fill (WebOTP API & fallback)
   - Auto-screening engine (Criteria evaluation, pass/reject/waitlist)
   - QR check-in (Scanner, offline support, duplicate scan prevention)
   - Portal activation (Completion trigger -> magic link -> trainee portal)
   - Tuesday khutba (Weekly automated reminder & notes download)
   - Sunday/Wednesday reminders (Nafl fast reminders on Sun/Wed)
   - 12th-day reminder with moon-sighting adjustment (Ayyam al-Bid, lunar offset 0/+1)
   - 25th report reminder (Monthly activity report submission reminder)
   - Auto attendance (Online class join via magic link -> auto present)
   - Halaqa alert (Regional broadcast: geographic hierarchy targeting)
   - Sheikh visit notice (Targeted district imams only)
   - Disaster poll (Emergency priority-lane message, [Yes, ready]/[No], Local Relief Team)
   - Points on a cleanup photo (Activity submission, GPS variance check, ledger credit)
   - Admin photo cancel (Moderation rejection, points rollback/clawback)
   - Star rating visibility (Confidentiality check: trainee NEVER sees 1-5 stars, only admins)
   - Red Flag and call log (Follow-up list, coordinator call log, resolution)
   - One-click PDF (Annual J-10 activity & performance review pack generation)
   - Social media promo kit & 4-months awards (Recognition flow)
   - Production data import & rollback (Migration safety verification)
3. **UAT Tracker Spreadsheet:** Formatted as both a web-viewable Markdown matrix and an RFC-4180 compliant CSV file (`UAT_TRACKER.csv`) suitable for direct import into Google Sheets and Microsoft Excel.
4. **Standardized Defect Reporting Template:** Standard bug report document (`DEFECT_TEMPLATE.md`) with severity taxonomy (Critical, High, Medium, Low), reproduction steps, expected vs. actual outcomes, logs/screenshots, and fix-verification gates.
5. **UAT Execution Guide:** Practical instructions for non-technical Foundation testers explaining user roles, test environments, and pass/fail criteria.

---

## 2. Traceability Schema & Structure

Each test case row follows the strict schema:

- **Test ID:** Unique identifier (e.g. `UAT-001`, `UAT-002`)
- **Proposal Ref:** Exact proposal section (e.g. `J-0`, `J-1`, `J-2`, `J-3`, `J-4`, `J-5`, `J-6`, `J-7`, `J-8`, `J-9`, `J-10`, `J-11`, `SEC-1`, `ADM-1`)
- **Requirement Summary (EN/BN):** What system capability is being tested
- **Preconditions / Setup:** System state, logged in user or guest, mock dates or environment flags
- **Test Steps (Bilingual):** Exact button clicks, URL navigations, input data
- **Expected Result (Bilingual):** Verifiable system response, database state, SMS content, UI presentation
- **Status / Execution Record:** Pass / Fail / Blocked / Untested, Date, Tester Name, Defect Reference, Notes

---

## 3. Defect Taxonomy & Severity Levels

- **Critical (P0):** Platform crash, security boundary breach (e.g. star ratings visible to trainees), data corruption, or inability to apply/log in.
- **High (P1):** Core workflow failure with no workaround (e.g. QR check-in failing, reminder not sending, points ledger mismatch).
- **Medium (P2):** Workflow failure with viable workaround, localized UI rendering bug, or missing translation.
- **Low (P3):** Cosmetic issue, minor spacing/alignment quirk, or typographical suggestion.
