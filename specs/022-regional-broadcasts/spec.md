# Specification: 022-regional-broadcasts

## 1. Executive Summary & Goals

The **Regional Broadcasts Engine** empowers As-Sunnah Foundation leadership and regional coordinators to dispatch targeted SMS and multi-channel notifications strictly segmented by Bangladesh's administrative geographic hierarchy: **Division, District, Upazila, and Union**.

Rather than nationwide bulk spam, regional broadcasts ensure hyper-targeted, relevant communication tailored to grassroots activities:

1. **Dawatus Sunnah Halaqa Alerts:** When a Halaqa is scheduled in a specific upazila or union, only imams and trainees residing in that exact administrative zone receive event details, location directions, and a call to participate.
2. **Sheikh Visit Notices:** When Sheikh Ahmadullah or Foundation leadership schedules a visit to a district on specific dates, only that district's imams receive notifications to arrange attendance, consultations, and meetings.
3. **Safety & Verification First:**
   - Real-time **Audience Count** and **Message Preview** before any message is sent.
   - **Dry-Run Mode** providing a risk-free delivery simulation with audience breakdowns.
   - **Rate Limiting & Cooldowns** preventing message exhaustion or accidental duplicate spamming.
   - Comprehensive **Audit Logging** tracking who initiated each broadcast, filters used, and recipient counts.
   - Optional **One-Tap RSVP via Smart Magic Link** allowing recipients to confirm attendance with zero password friction.
4. **The Absolute Done Criterion:** Automated tests mathematically prove that **nobody outside the selected geographic boundary** receives the message.

---

## 2. User Stories & Acceptance Criteria

### User Story 1: Geographic Hierarchy Audience Segmentation (P1)

**As an** administrative coordinator,  
**I want** to filter recipients dynamically by Division, District, Upazila, or Union using their stored profile coordinates,  
**So that** messages are delivered with pinpoint geographic accuracy.

- **Given** an admin selecting geographic coordinates (e.g., District: "Rangpur" or Upazila: "Pirgachha"),
- **When** querying the audience count or initiating a broadcast,
- **Then** the system queries `Profile` records matching the exact geographic hierarchy (`divisionId`, `districtId`, `upazilaId`, `unionId`),
- **Then** only active, verified profiles (`status: ACTIVE`, not deleted, not merged) belonging to the target boundary are included,
- **Then** profiles residing in adjacent districts or other upazilas are strictly excluded.

---

### User Story 2: Halaqa Alert Workflow (P1)

**As a** Dawah coordinator,  
**I want** to enter a Halaqa's location, date/time, and alert message,  
**So that** local imams in that specific area are summoned to join the session.

- **Given** an authorized admin selecting a target area (e.g., Union or Upazila) and entering:
  - Venue / Location Name (e.g., "বায়তুল আমান জামে মসজিদ, পীরগাছা")
  - Scheduled Date & Time
  - Custom note / agenda
- **When** the broadcast is confirmed and dispatched,
- **Then** formatted SMS notifications are sent to the local imams in that area containing venue, time, and invitation,
- **Then** zero imams outside that upazila/union receive the alert.

---

### User Story 3: Sheikh Visit District Notice (P1)

**As an** event manager,  
**I want** to select a district and dates for Sheikh Ahmadullah's upcoming tour,  
**So that** only that district's imams receive the official protocol to meet him.

- **Given** an admin selecting a target District (e.g., "Sylhet") and visit dates (e.g., "২৮-২৯ নভেম্বর ২০২৬"),
- **When** the Sheikh Visit notice is dispatched,
- **Then** every registered imam within "Sylhet" district receives the notice with meeting schedules,
- **Then** imams in Sunamganj, Moulvibazar, or Habiganj receive **zero** messages.

---

### User Story 4: Live Audience Count, Preview & Safe Dry-Run (P1)

**As an** operations supervisor,  
**I want** to see live audience counts, preview the final formatted text, and execute a dry-run before live dispatch,  
**So that** budget waste and incorrect targeting are eliminated before any SMS is transmitted.

- **Given** an admin adjusting geographic dropdowns,
- **When** the selection changes,
- **Then** the system returns the exact live count of eligible recipients within 200ms,
- **Given** an admin clicking "ড্রাই রান (Dry-Run)",
- **Then** the system executes a full simulation, logs the dry-run, returns sample recipients with masked phone numbers, and sends zero real SMS.

---

### User Story 5: Rate Limiting, Audit Logging & Non-Leak Guarantee (P1)

**As a** system security officer,  
**I want** strict broadcast rate limits and immutable audit logging,  
**So that** malicious or accidental high-frequency blasts are blocked.

- **Given** a regional broadcast sent to a specific district/upazila,
- **When** another non-emergency broadcast is attempted to the same geographic node within a 12-hour cooldown window,
- **Then** the system rejects the request with `429 Too Many Requests` unless an emergency bypass is approved,
- **Then** every broadcast attempt (preview, dry-run, live send) generates an immutable `AuditLog` entry detailing `adminId`, `broadcastType`, `geoFilters`, `recipientCount`, and `costEstimate`.

---

### User Story 6: Optional One-Tap RSVP via Magic Link (P2)

**As a** field organizer,  
**I want** to include an optional RSVP link in regional broadcasts,  
**So that** imams can tap once to confirm whether they will attend the Halaqa or Sheikh meeting.

- **Given** a broadcast with `includeRsvp: true`,
- **When** the message is dispatched,
- **Then** an individualized `MagicLink` with purpose `BROADCAST_RSVP` is generated and appended as a short URL,
- **When** the recipient clicks the link on mobile,
- **Then** an ultra-simple 1-tap confirmation page opens (`/bn/magic/rsvp`), allowing them to tap "উপস্থিত থাকব (Will Attend)" or "উপস্থিত থাকতে পারছি না (Cannot Attend)",
- **Then** the response is recorded in real-time on the Admin Broadcast dashboard.

---

### User Story 7: Admin UI Console for Regional Broadcasts (P1)

**As an** admin user,  
**I want** a dedicated, accessible management interface at `/admin/broadcasts`,  
**So that** I can compose, preview, simulate, and monitor regional dispatches.

- Built strictly using existing Design System components (`Button`, `Card`, `Badge`, `Select`, `Input`, `Textarea`, `Modal`, `Table`, `StatTile`).
- Fully accessible (zero serious/critical `axe-core` violations, universal focus rings).
- Responsive down to 360px mobile viewports.
- All Bengali copy served through i18n (`messages/bn.json`).

---

## 3. "Done When" Verification Criteria

1. **Geographic Exclusivity Proof:** Automated unit & integration tests establish a multi-district, multi-upazila test cohort and prove that sending to District A results in **exactly 0** messages delivered to District B, and sending to Upazila X results in **exactly 0** messages to Upazila Y.
2. **Full Test Suite Clean:** All existing 909 tests (852 Vitest + 57 Playwright) continue passing without any removed test cases.
3. **Security Audit & Strix Validation:** Security assessment proves zero IDOR, zero SQL/NoSQL injection in geo queries, and proper RBAC protection (`@Roles('admin', 'event_manager')`).
