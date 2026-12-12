# Technical Plan: Event-Level Management Screens

## 1. Architecture Overview
This module equips the admin portal with real-time operational insights, batch exports, and applicant management for specific events.

```
+-------------------------------------------------------------------+
|                        Next.js Frontend                           |
|  /admin/events/[id]                                               |
|  ├── EventAnalyticsDashboard (Metric Cards, Timeline, Charts)    |
|  ├── EventExports (CSV / Print-Ready PDF with Bangla Font)        |
|  └── EventInquiriesAndNotes (Notes Drawer & Inquiries List)       |
+---------------------------------+---------------------------------+
                                  | HTTP (JWT + RBAC)
+---------------------------------v---------------------------------+
|                         NestJS Backend                            |
|  EventsManagementController (/events/:id/...)                     |
|  ├── EventsManagementService                                      |
|  │   ├── getAnalytics(eventId)                                    |
|  │   ├── exportApplicants(eventId, format)                        |
|  │   ├── exportSelected(eventId, format)                          |
|  │   ├── exportAttendance(eventId, format)                        |
|  │   ├── getInquiries(eventId)                                    |
|  │   └── addApplicantNote(submissionId, note, authorId)           |
|  └── AuditService (Log export and note actions)                   |
+---------------------------------+---------------------------------+
                                  |
+---------------------------------v---------------------------------+
|                       Prisma 8 / PostgreSQL                       |
|  Event, FormSubmission, ScreeningResult, CheckIn, Note, GeoUnit  |
+-------------------------------------------------------------------+
```

---

## 2. Data Models & Database Additions
In `prisma/schema.prisma`:
```prisma
model ApplicantNote {
  id           String         @id @default(uuid())
  submissionId String
  submission   FormSubmission @relation(fields: [submissionId], references: [id])
  authorName   String
  authorId     String
  note         String
  createdAt    DateTime       @default(now())

  @@index([submissionId])
}
```
And optional `eventId` linkage on `ContactInquiry`.

---

## 3. API Contracts

### 3.1 `GET /events/:id/analytics`
- **Response:**
```json
{
  "eventId": "uuid",
  "eventTitle": "Tech Conference 2026",
  "totalSeats": 500,
  "seatsFilled": 320,
  "occupancyPercentage": 64.0,
  "totalApplications": 1250,
  "applicationsTimeline": [
    { "date": "2026-11-01", "count": 45 },
    { "date": "2026-11-02", "count": 120 }
  ],
  "districtDistribution": [
    { "district": "Dhaka", "count": 650 },
    { "district": "Chittagong", "count": 210 }
  ],
  "categoryDistribution": [
    { "category": "USER", "count": 1100 },
    { "category": "PARTNER", "count": 100 },
    { "category": "STAFF", "count": 50 }
  ],
  "screeningResults": {
    "eligible": 450,
    "waitlist": 150,
    "notEligible": 650,
    "pending": 0
  },
  "messagesDelivery": {
    "total": 600,
    "sent": 580,
    "delivered": 570,
    "failed": 20
  }
}
```

### 3.2 `GET /events/:id/export/:type?format=csv|pdf`
- Types: `applicants`, `selected`, `attendance`
- Formats:
  - `csv`: Content-Type `text/csv; charset=utf-8` with `\uFEFF` BOM.
  - `pdf`: Content-Type `text/html; charset=utf-8` or `application/pdf` with print CSS and `@media print` optimized for Bangla fonts.

### 3.3 Notes & Inquiries
- `GET /events/:id/inquiries`: Returns inquiries for the event.
- `GET /events/:id/applicants/:submissionId/notes`: Returns notes for a submission.
- `POST /events/:id/applicants/:submissionId/notes`: `{ "note": string }`.

---

## 4. Frontend Component Breakdown
1. `apps/web/app/admin/events/[id]/page.tsx` - Layout with Tab navigation:
   - Tab 1: **Dashboard** (`EventAnalyticsDashboard.tsx`)
   - Tab 2: **Exports & Lists** (`EventExports.tsx`)
   - Tab 3: **Inquiries & Notes** (`EventInquiriesAndNotes.tsx`)
2. Styling:
   - Tailwind CSS with responsive layout (collapsible grid on mobile).
   - Printable HTML/PDF view with `@font-face` support for Bangla (`Kalpurush`, `Noto Sans Bengali`).
