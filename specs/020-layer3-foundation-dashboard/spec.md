# Specification: 020-layer3-foundation-dashboard

## 1. Executive Summary & Goals

The **Layer 3 Foundation Console** is the centralized executive command center for the As-Sunnah Foundation leadership, operations staff, and regional coordinators. It provides real-time situational awareness of nationwide field activities, imam engagement, automated operational metrics, and performance leaderboards.

Key Pillars:

1. **Live Work Feed:** Real-time stream of incoming activity submissions delivered via Server-Sent Events (SSE). Each event displays imam photo, name, district, activity type, points awarded, and current cumulative score. Operators can hide or cancel items with instant point reversal. Includes a projector-ready "Big-Screen Mode".
2. **Auto-Ranking Leaderboards:** Real-time leaderboard supporting monthly, 4-month (tertiary cycle), and annual aggregation horizons, filterable by division, district, and category. Star ratings are strictly gated behind `rating.view` permissions.
3. **Executive KPI Widgets:** Real-time operational widgets tracking active imam percentage against the 60% KPI, weekly khutba delivery against the 50% KPI, khutba read/download rates, online class attendance, active red flag count, upcoming automated jobs, and nationwide message delivery health.
4. **District Activity Map:** High-level interactive visualization covering Bangladesh's 64 districts, color-coded by submission volume and active participation.
5. **Scale & SLA Verification:** Real-time feed delivery latency under 3 seconds from submission to client; sub-500ms dashboard responsiveness under a 10,000-profile workload.

---

## 2. User Stories & Acceptance Criteria

### User Story 1: Real-Time Live Work Feed & Big-Screen Mode (P1)

**As a** Foundation operations manager,
**I want** a real-time newsfeed of trainee submissions appearing within 3 seconds,
**So that** leadership can observe grassroots impact as it happens and spotlight outstanding efforts.

- **Given** an imam submits evidence (e.g. cleanup campaign, khutba, tree planting),
- **When** the submission is processed and points are posted,
- **Then** an SSE event `activity_submission` is broadcasted to all connected admin clients within 3 seconds.
- **Then** the feed item renders:
  - Trainee name and primary photo
  - District and division
  - Activity name (Bangla & English)
  - Points awarded and updated total points balance
  - Formatted message: e.g., _"Maulana Abdur Rahman of Cumilla completed a cleanup campaign today; current points 80"_
- **Given** an admin viewing the live feed,
- **When** the admin clicks "হাইড করুন" (Hide),
- **Then** the item is hidden from the public feed (`feedHidden = true`) without canceling points.
- **When** the admin clicks "বাতিল করুন" (Cancel),
- **Then** the submission is cancelled, points are reversed with a compensating ledger entry, and the feed item reflects the cancellation.
- **Given** the "Big-Screen Mode" toggle is activated,
- **Then** the UI transitions into a full-screen, high-contrast, dark-mode presentation with large typography, auto-ticker scrolling, and zero distraction.

### User Story 2: Multi-Horizon Leaderboards with Permission-Gated Stars (P1)

**As an** operations coordinator,
**I want** filterable leaderboards across month, 4-month, and annual windows,
**So that** we can identify high-performing imams for recognition and leadership roles.

- **Given** leaderboards for `month`, `4_months`, and `year`,
- **When** an admin applies filters (division, district, category),
- **Then** ranks and totals are derived dynamically and accurately from the points ledger.
- **Given** a user **with** `rating.view` permission,
- **Then** star ratings (1 to 5 stars) are displayed in the leaderboard table and can be filtered by minimum stars.
- **Given** a user **without** `rating.view` permission,
- **Then** the star column is completely omitted from the API payload and UI.

### User Story 3: Strategic KPI & Operations Widgets (P1)

**As an** executive director,
**I want** high-level widgets comparing live metrics against foundation KPIs,
**So that** I can assess health across our nationwide network at a glance.

- **Widgets:**
  1. **Active Percentage:** (Profiles with activity in last 60 days / Total profiles) vs **60% KPI**.
  2. **Khutba Delivery:** (Khutba submissions in current cycle / Total eligible imams) vs **50% KPI**.
  3. **Khutba Read/Download Rate:** Ratio of delivered khutba messages opened/downloaded.
  4. **Online Class Attendance:** Average attendance rate from online session modules.
  5. **Red Flag Count:** Current count of inactive imams with `red_flag = true`.
  6. **Upcoming Jobs:** Next scheduled runs from J-1 through J-8 with execution timings.
  7. **Message Delivery Health:** Nationwide delivery success rate percentage and retry queue depth.

### User Story 4: District Activity Map (P1)

**As a** regional coordinator,
**I want** a geographical visualization of activity across all 64 districts of Bangladesh,
**So that** regional disparities can be identified and targeted.

- **Given** district-level aggregation,
- **When** rendered on the dashboard,
- **Then** districts are styled by activity intensity (e.g., low, medium, high activity).
- **When** a district is clicked or hovered,
- **Then** a detail card appears showing district name, total submissions, total points, active imams, and top activity type.

### User Story 5: 10,000 Profile Responsiveness SLA (P1)

**As a** system architect,
**I want** dashboard queries to complete under 500ms even with 10,000 active profiles,
**So that** the Foundation console remains fast, stable, and responsive under peak load.

- **Given** a database seeded with 10,000 profile records and associated ledger entries,
- **When** fetching widgets, leaderboards, and district stats,
- **Then** response time is under 500ms using indexed SQL aggregations and caching.
