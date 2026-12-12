# Technical Plan: 027 UAT Scripts, Traceability Matrix & Defect Tracker

**Feature:** `027-uat-scripts-and-defect-tracker`  
**Status:** In Progress

---

## 1. Document Architecture & File Locations

All deliverables will be created under `docs/uat/`:

```
docs/uat/
├── UAT_SCRIPTS_BILINGUAL.md   # Complete Traceability Matrix & bilingual step-by-step test scripts
├── UAT_TRACKER.csv            # Import-ready spreadsheet with CSV formula protection (CWE-1236)
├── UAT_TRACKER.md             # Markdown table replica for GitHub/IDE browsing
├── DEFECT_TEMPLATE.md         # Standard defect report template for Foundation QA & field team
└── UAT_EXECUTION_GUIDE.md     # Bilingual guide explaining tester roles, test credentials, and workflows
```

---

## 2. Traceability Matrix Mappings

| Test ID   | Proposal Ref  | Functional Area   | Primary Focus                                                                            |
| :-------- | :------------ | :---------------- | :--------------------------------------------------------------------------------------- |
| `UAT-001` | J-0 Core      | Event Lifecycle   | Event publish $\rightarrow$ automated public notice board creation                       |
| `UAT-002` | J-0 Core      | Public Schedule   | Calendar behaviour (Hijri date conversion, Asia/Dhaka time, lunar offset)                |
| `UAT-003` | J-0 Core      | Intake            | Apply without login (Guest registration with 11-digit mobile entry)                      |
| `UAT-004` | J-0 Core      | Authentication    | OTP auto-fill via WebOTP API and manual fallback                                         |
| `UAT-005` | J-0 Core      | Intake            | Auto-screening engine (Scoring threshold evaluation: PASS/REJECT/WAITLIST)               |
| `UAT-006` | J-0 Core      | On-Site Check-In  | QR code scanning, offline PWA cache, duplicate check-in prevention                       |
| `UAT-007` | J-10 Core     | Onboarding        | Completion trigger $\rightarrow$ smart magic link $\rightarrow$ trainee portal dashboard |
| `UAT-008` | J-1 Routine   | Weekly khutba     | Tuesday-morning khutba reminder & verified notes download                                |
| `UAT-009` | J-2 Routine   | Sun/Wed fasting   | Sunday & Wednesday Nafl fasting reminders (104 times per year)                           |
| `UAT-010` | J-3 Routine   | Lunar calendar    | 12th-day Ayyam al-Bid reminder with Moon-Sighting offset (+0 / +1)                       |
| `UAT-011` | J-7 Routine   | Monthly reporting | 25th-day monthly activity reporting reminder & submission window                         |
| `UAT-012` | J-6 Routine   | Skill sessions    | Online class join via smart link $\rightarrow$ automatic attendance logging              |
| `UAT-013` | J-8 Ops       | Broadcasts        | Halaqa alert with geographic boundary isolation (division/district/upazila)              |
| `UAT-014` | J-8 Ops       | Broadcasts        | Sheikh visit notice targeted to specific district imams only                             |
| `UAT-015` | J-8 Ops       | Emergency         | Disaster poll: priority-lane alert, [Yes/No] RSVP, Local Relief Team creation            |
| `UAT-016` | J-5 Scoring   | Points & Ledger   | Activity photo submission (cleanup/tree planting), GPS variance, ledger credit           |
| `UAT-017` | J-5 Scoring   | Moderation        | Admin moderation rejection $\rightarrow$ points clawback & trainee notification          |
| `UAT-018` | SEC-1 Privacy | Data boundary     | Star rating confidentiality: 1–5 stars NEVER visible in trainee responses                |
| `UAT-019` | J-8 Ops       | Retention         | Inactive imam follow-up, Red Flag trigger, coordinator call log & resolve                |
| `UAT-020` | J-10 Review   | Annual reporting  | One-click J-10 annual review pack PDF generation with complex conjuncts                  |
| `UAT-021` | J-11 Awards   | Recognition       | Social media promo kit, 4-month awards leaderboard, J-11 reunion seating                 |
| `UAT-022` | OPS Cutover   | Data Migration    | Production data import, de-duplication, and atomic batch rollback                        |

---

## 3. Spreadsheet Format Specifications (RFC-4180 & Formula Sanitization)

To ensure zero formula injection risks when loaded in Microsoft Excel or Google Sheets:

- Cells containing text starting with `=`, `+`, `-`, `@`, `\t`, or `\r` will be escaped with leading single quotes.
- File encoded strictly in UTF-8 with BOM (`\uFEFF`) to preserve complex Bengali conjuncts (যুক্তাক্ষর যেমন: প্রশিক্ষণ, আস্-সুন্নাহ, জাজাকুমুল্লাহ).
