# Feature Specification: 024-recognition-workflows

## 1. Overview

Recognition and motivation are central to empowering imams and da'ees in the Dawatus Sunnah and As-Sunnah Foundation network. This feature implements three integrated recognition workflows:

1. **Social Media Promotion Kit:** Auto-generates shareable Bangla visual text cards and copy from outstanding submissions (activities, khutbas, field work) for manual publishing on official channels.
2. **Every-4-Months Awards (চতুর্মাসিক সম্মাননা ও পুরস্কার):** Automatically ranks top performers by cumulative points, enables administrators to review and mark winners (1st, 2nd, 3rd, and Top Tier), dispatches personalized congratulation messages, and issues verified digital honour certificates.
3. **J-11 Annual Reunion (বাৎসরিক জাতীয় ইমাম মিলনমেলা):** Organizes the annual gathering, issues invitations with one-tap RSVP Magic Links, manages seating/table allocations, reuses the existing QR check-in gate scanner, and highlights special honours for top-performing imams.

**Done When Acceptance Criteria:**

- The complete awards workflow (cycle ranking, winner marking, honour certificate issuance, and congratulation message dispatch) can be run from the dashboard in under 10 minutes.

---

## 2. User Stories & Acceptance Criteria

### User Story 1 (P1): Social Media Promotion Kit

**As an** As-Sunnah Foundation Media/PR Coordinator  
**I want to** pick an outstanding submission and auto-generate ready-to-share Bangla text and visual cards  
**So that** inspirational grassroots imam achievements can be shared with the public and media channels.

- **Acceptance Criteria 1.1:** Admin can browse approved/featured activity submissions and select an outstanding one for social promotion.
- **Acceptance Criteria 1.2:** System auto-generates a formatted Bangla social copy including title, imam name, mosque/area, excerpt/quote, and official hashtags (`#আস্_সুন্নাহ_ফাউন্ডেশন #সেরা_ইমাম #দাওয়াতুস_সুন্নাহ`).
- **Acceptance Criteria 1.3:** System generates a visual graphic card (SVG/PNG preview with tokenized Emerald-Gold typography, badge, and quote) with one-click copy and download buttons.

### User Story 2 (P1): Every-4-Months Awards Engine

**As an** Event Manager / Administrator  
**I want to** evaluate a 4-month cycle, view top performers ranked by points, mark winners, issue honour certificates, and send congratulation SMS  
**So that** high-achieving imams receive timely institutional recognition and motivation.

- **Acceptance Criteria 2.1:** Cycles can be created or selected (e.g. "চতুর্মাসিক সম্মাননা ২০২৬ - পর্ব ১").
- **Acceptance Criteria 2.2:** Top performers are automatically calculated and ranked by cumulative points from approved activities, monthly reports, and attendance.
- **Acceptance Criteria 2.3:** Admin can mark winners with rank tiers (1st, 2nd, 3rd, Top 10) with one click.
- **Acceptance Criteria 2.4:** System issues digital honour certificates (`HONOUR` type with unique certificate number, cryptographic QR verification token, and metadata).
- **Acceptance Criteria 2.5:** System dispatches personalized congratulation SMS messages to all selected winners.
- **Acceptance Criteria 2.6:** The entire award process (review -> mark -> issue certs -> send SMS) completes in under 10 minutes from the dashboard (and in seconds via API).

### User Story 3 (P1): J-11 Annual Reunion Management & RSVP

**As an** Administrator and Trainee Imam  
**I want to** organize the annual national reunion, dispatch RSVP invites, assign seating, and reuse the existing QR check-in scanner  
**So that** top performers and active imams gather smoothly with reserved seating and expedited entry.

- **Acceptance Criteria 3.1:** Admin can create the annual reunion event (e.g. J-11 "বাৎসরিক জাতীয় ইমাম মিলনমেলা ২০২৬") with venue, date, and seating plan.
- **Acceptance Criteria 3.2:** System generates invitations with 128-bit unguessable magic tokens for one-tap RSVP.
- **Acceptance Criteria 3.3:** Mobile RSVP screen (`/bn/magic/reunion?t=<token>`) renders 48px touch targets for [উপস্থিত থাকব] / [উপস্থিত হতে পারছি না] with seat details.
- **Acceptance Criteria 3.4:** Top performers are tagged with `isTopPerformer: true` and assigned VIP/front-row seats with special honour notes.
- **Acceptance Criteria 3.5:** Reuses existing QR check-in system (`CheckInService`) for fast gate pass validation upon arrival.

---

## 3. Security & Quality Requirements (Strix-Compliant)

- **RBAC & Authorization:** All administrative endpoints are protected with `@UseGuards(RolesGuard)` and `@Roles('admin', 'super_admin', 'event_manager')`.
- **IDOR / BOLA Prevention:** Public RSVP magic links use CSPRNG random 128-bit tokens.
- **CSRF & Injection Mitigation:** All state-changing mutations require `x-csrf-token`. CSV exports neutralize formula injection (CWE-1236).
- **Design System Quality Bar:** Follows `docs/design/DESIGN_GUIDE.md` (no raw hex, semantic tokens, 44px/48px touch targets, mobile 360px responsive, full Bengali i18n).
- **Audit Logging:** Every award cycle completion, certificate issuance, and invitation broadcast is audit-logged with admin ID and timestamp.
