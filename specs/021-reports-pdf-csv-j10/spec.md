# Specification: 021-reports-pdf-csv-j10

## 1. Executive Summary & Goals

The **Reports & Analytics Engine** equips the As-Sunnah Foundation leadership with automated, publication-quality executive documentation. It enables one-click generation of Monthly and Annual PDF reports with native Bangla typography, granular CSV data exports with permission gates and audit trails, automated 4-monthly leadership review packs (J-10), and scheduled email distribution.

Key Pillars:

1. **One-Click Monthly & Annual PDF:** Full-fidelity Bangla reports incorporating KPI summaries, activity counts, top performers, district distribution, red-flag outcomes, online class attendance, event metrics, and embedded visual charts.
2. **Permissioned & Audit-Logged CSV Exports:** Structured datasets exportable for offline analysis, gated behind `reports.export` permission and recorded in the audit log.
3. **J-10 4-Monthly Review Pack:** Automation job executing every 4 months (April, August, December) producing awards candidates and retention outreach cohorts.
4. **Scheduled Email Dispatch:** Automated mailing of the generated monthly PDF to designated recipient lists.
5. **Performance & Rendering SLA:** Annual PDF generation for an entire year of data completes in under 60 seconds and renders all Bengali conjuncts accurately.

---

## 2. User Stories & Acceptance Criteria

### User Story 1: One-Click Monthly & Annual Bangla PDF Report (P1)

**As an** executive director,
**I want** to generate comprehensive Monthly and Annual reports in PDF format with native Bangla font,
**So that** leadership can review grassroots progress and present official reports to stakeholders.

- **Given** an authorized admin selecting a month (e.g. `2026-11`) or year (e.g. `2026`),
- **When** clicking "পিডিএফ ডাউনলোড করুন",
- **Then** a styled A4 multi-page PDF is generated and downloaded containing:
  - Foundation header, logo, report title, and generation timestamp
  - Executive KPI summary (Active % vs 60%, Khutba delivery vs 50%, attendance, health)
  - Activity breakdown table (Khutba, Cleanup, Tree Planting, Online Class, Halaqa, etc.)
  - Top performers list (Ranks 1–10 with district, category, and points)
  - District activity breakdown table and visual chart
  - Red-flag and inactive imam follow-up outcome statistics
  - Online class attendance and event check-in summary
  - Visual HTML/SVG charts (progress bars, distribution charts)
- **Then** all Bangla text renders with correct glyph conjuncts (যুক্তবর্ণ) using `Noto Sans Bengali`.

### User Story 2: Permissioned & Audit-Logged CSV Exports (P1)

**As an** operations analyst,
**I want** to export raw report data in CSV format,
**So that** we can perform custom statistical modeling in spreadsheets.

- **Given** a user with `reports.export` permission,
- **When** requesting a CSV export for a reporting period,
- **Then** a sanitized CSV file is returned with UTF-8 BOM encoding for Excel compatibility.
- **Then** an audit log entry (`REPORT_CSV_EXPORTED`) is recorded with the admin's ID, period, and client IP.
- **Given** a user without `reports.export` permission,
- **Then** the request is rejected with `403 Forbidden`.

### User Story 3: J-10 4-Monthly Top Performers & Leadership Review Pack (P1)

**As a** program coordinator,
**I want** an automated job (J-10) running every 4 months,
**So that** awards candidates and inactive follow-up lists are generated systematically.

- **Given** the conclusion of a 4-month tertiary cycle (T1, T2, or T3),
- **When** J-10 executes,
- **Then** a "Leadership Review Pack" is created and archived containing:
  - Top performers eligible for awards and recognition (Top 5% of active cohort)
  - Inactive follow-up cohort flagged for call officer outreach
  - Termester summary statistics
- **Then** an audit event (`J10_REVIEW_PACK_GENERATED`) is emitted.

### User Story 4: Scheduled Email Dispatch of Monthly PDF (P1)

**As a** foundation administrator,
**I want** the monthly PDF automatically emailed to chosen recipients on the 1st of each month,
**So that** leadership receives reporting digests without manual prompting.

- **Given** configured recipient email addresses in report settings,
- **When** the scheduled dispatch job triggers,
- **Then** the previous month's PDF is generated and attached to an email dispatched via `NotificationService`.
- **When** triggered on demand via the console,
- **Then** the PDF is sent immediately to the specified recipients.

### User Story 5: Annual PDF Generation SLA (< 60s) (P1)

**As a** system engineer,
**I want** the annual PDF generator to finish under 60 seconds even for an entire year's simulated dataset,
**So that** server resources remain stable and web requests do not timeout.

- **Given** a simulated annual database with 12 months of activities and submissions,
- **When** generating the full annual PDF,
- **Then** execution completes in under 60 seconds (target: < 10 seconds).
