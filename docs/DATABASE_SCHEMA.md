# Database Schema Specification

Dual persistence specification covering the primary **PostgreSQL + Prisma ORM** schema (`prisma/schema.prisma`) and the **Cloudflare D1 Edge SQLite** schema (`infra/cloudflare-api/schema.sql`).

---

## 1. Primary PostgreSQL Schema (`prisma/schema.prisma`)

### Identity, Profiles & Access Control
- **`Profile`**: Core participant entity (trainees, imams, staff, partners) indexed by `mobile` (normalized `+8801XXXXXXXXX`), `email`, geographic units (`divisionId`, `districtId`, `upazilaId`, `unionId`), verification status (`is_verified_imam`), and confidentiality fields (`stars`, `red_flag`, `total_points`).
- **`AdminUser` / `Role` / `Permission` / `AuditLog`**: Administrative accounts with TOTP 2FA secrets, granular RBAC permissions, and immutable audit trail records.
- **`OTP` / `DeviceSession` / `MagicLink` / `MobileChangeRequest`**: Passwordless authentication state using hashed OTPs, 128-bit CSPRNG magic link tokens, and active device tracking.

### Events, Forms & Attendance
- **`Event`**: Training programs, workshops, seminars, and online/offline sessions with `state`, `scheduleStart`, `scheduleEnd`, `venue`, `seats`, `bannerUrl`, and payment flags (`isPaid`, `fee`).
- **`FormDefinition` / `FormVersion` / `FormSubmission`**: Versioned dynamic application forms with screening criteria (`ScreeningCriteria`, `ScreeningResult`) and applicant notes (`ApplicantNote`).
- **`ClassSession` / `Attendance` / `CheckIn`**: Auditorium gate check-in ledger and session-level attendance tracking.
- **`CertificateTemplate` / `Certificate`**: Issued training certificates verifiable publicly at `/verify/[number]`.

### Content, Media & Geography
- **`Trainer`**: Scholar and instructor profiles linked to events.
- **`Album` / `Photo` / `EventVideo`**: Gallery photo albums, photo items, and categorized YouTube event video clips.
- **`Notice` / `Article`**: Official notices (with `isPinned` priority and category filtering) and blog articles.
- **`Resource` / `ResourceAccess` / `KhutbaSchedule`**: Approved Friday khutbah PDFs, books, slides, and access tracking.
- **`GeoUnit`**: Hierarchical Bangladesh administrative units (`division -> district -> upazila -> union`) seeded from `prisma/data/hierarchy.json`.

---

## 2. Cloudflare D1 Edge Schema (`infra/cloudflare-api/schema.sql`)

| Table | Primary Key | Purpose |
| :--- | :--- | :--- |
| `events` | `id` | Published training and workshop summaries sorted by `schedule_start` |
| `event_details` | `id` | Full hydrated event records including `trainers`, `albums`, `videos`, and `classSessions` |
| `event_forms` | `event_id` | Dynamic form field definitions attached to each event |
| `articles` | `id` | Published blog posts and research summaries |
| `notices` | `id` | Official announcements ordered by `is_pinned` and `created_at` |
| `gallery_albums` | `id` | Photo albums linked to events and standalone gallery collections |
| `trainers` | `id` | Public trainer and speaker directory entries |
| `resources` | `id` | Digital khutbah library and publication metadata |
| `geo_units` | `id` | Indexed Bangladesh administrative hierarchy (`idx_geo_units_type_parent`) |
| `newsletter_subscribers` | `id` | Public newsletter subscription intake persisted at the edge |
| `contact_inquiries` | `id` | Public contact form submissions persisted at the edge |
| `form_submissions` | `id` | Public event applications with generated `ASF-*` tracking codes |
