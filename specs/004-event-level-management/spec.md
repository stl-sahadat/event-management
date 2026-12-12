# Specification: Event-Level Management Screens

## 1. Overview
The Event-Level Management screen enables an event manager to supervise and orchestrate an event end-to-end without technical/developer assistance. It delivers a comprehensive dashboard, real-time analytics, export capabilities (CSV & print-friendly PDF with Bangla font support), contact inquiry triage, and internal applicant notes.

---

## 2. User Stories

### Story 1: Per-Event Analytics Dashboard (Priority: P1)
**As an** Event Manager,  
**I want to** view live visual metrics for an event (applications over time, demographic/district breakdown, screening results, seat occupancy, and message delivery status),  
**So that** I have a single pane of glass to track application velocity, geographic diversity, and operational capacity.

- **Acceptance Criteria:**
  - **Given** an event with submissions,  
    **When** the manager opens `/admin/events/[id]`,  
    **Then** the dashboard displays:
      1. Total applications and timeline (daily submission velocity).
      2. Distribution by district (`GeoUnit`) and profile category.
      3. Screening pipeline status (ELIGIBLE, WAITLIST, NOT_ELIGIBLE).
      4. Seat quota filled vs remaining seats (with percentage progress).
      5. Notification delivery metrics (sent, delivered, failed).

### Story 2: Data Exports & Print-Friendly Sheets (Priority: P1)
**As an** Event Coordinator,  
**I want to** download applicant lists, selected participant lists, and gate attendance sheets in CSV and print-friendly PDF formats with Bangla font rendering,  
**So that** on-ground staff can cross-reference physical lists and archival records can be preserved.

- **Acceptance Criteria:**
  - **Given** an event manager requests an export,  
    **When** clicking "Download CSV" or "Print/PDF",  
    **Then** the server streams the generated file with UTF-8 encoding (supporting Bangla names like 'মোঃ হাসান') and proper pagination headers for PDF printing.
  - Formats supported:
    - `applicant-list.csv` / `.pdf`
    - `selected-list.csv` / `.pdf`
    - `attendance-sheet.csv` / `.pdf`

### Story 3: Inquiries & Applicant Notes (Priority: P2)
**As an** Event Manager,  
**I want to** view inquiries submitted for this event and attach internal notes to specific applicants,  
**So that** our team can resolve attendee issues and record evaluation comments collaboratively.

- **Acceptance Criteria:**
  - **Given** a manager viewing an applicant's submission,  
    **When** the manager adds an internal note (e.g. "Verified college ID over phone"),  
    **Then** the note is saved with timestamp and author name, visible only to admin roles.
  - **Given** incoming contact inquiries related to the event,  
    **When** the manager views the inquiries tab,  
    **Then** inquiries can be marked as READ, RESOLVED, or SPAM with direct email/SMS reply triggers.

---

## 3. Functional Requirements
1. **API Endpoints:**
   - `GET /events/:id/analytics` -> Returns summary stats, submission timeline, district/category distributions, screening tally, seats, and message delivery.
   - `GET /events/:id/export/applicants?format=csv|pdf` -> Streams applicant list.
   - `GET /events/:id/export/selected?format=csv|pdf` -> Streams selected candidates list.
   - `GET /events/:id/export/attendance?format=csv|pdf` -> Streams check-in attendance list.
   - `GET /events/:id/inquiries` -> Returns event-linked inquiries.
   - `GET /events/:id/applicants/:submissionId/notes` -> Returns notes.
   - `POST /events/:id/applicants/:submissionId/notes` -> Creates note.
2. **Bangla Font Support:**
   - PDF exports must include UTF-8 font support (e.g., SolaimanLipi / Kalpurush / Noto Sans Bengali fallback) or clean HTML-to-print stylesheet with `@media print` ensuring Bangla characters don't break or render as question marks.
3. **Security & Permissions:**
   - All management endpoints protected by `JwtAuthGuard` and `RolesGuard` requiring `admin` or `event_manager` role.
   - Audit log recorded whenever exports are downloaded or internal notes are created.

---

## 4. Edge Cases & Constraints
- **Zero Submissions:** Dashboard cards gracefully display 0 and empty state charts without crashing.
- **High Volume Submissions (>5,000):** Aggregations must run via SQL `COUNT` and `GROUP BY`, not loading all records into memory.
- **Bangla Text Rendering:** UTF-8 BOM (`\uFEFF`) included in CSV exports for proper Excel display.
- **Offline/Network Errors:** Management UI displays error toast and retry action.

---

## 5. Out of Scope
- Direct bank refund processing.
- Multi-camera CCTV surveillance integration.
