# Feature Specification: 023-emergency-support

## 1. Overview

In natural disasters and crisis situations (e.g. sudden floods, cyclones, fires), As-Sunnah Foundation coordinates grassroots relief efforts through local mosques, madrasas, and islamic centres. This feature empowers administrators to trigger priority-lane emergency mobilizations targeting imams in affected geographic boundaries, collect instant availability through one-tap Magic Links, assemble a live Local Relief Team with mosque locations and coordinates, monitor poll responses on a live dashboard, dispatch reminders to non-responders, export team rosters, and broadcast follow-up instructions exclusively to confirmed relief volunteers.

## 2. User Stories & Acceptance Criteria

### User Story 1 (P1): Emergency Mobilization & Priority-Lane Dispatch

**As an** As-Sunnah Foundation Disaster Response Coordinator / Admin  
**I want to** select an affected geographic area and trigger an emergency priority-lane poll  
**So that** all active imams in that crisis area receive an immediate mobilization request bypassing standard quiet hours.

- **Acceptance Criteria 1.1:** Admin selects administrative boundaries (Division, District, Upazila, Union) or names the disaster zone.
- **Acceptance Criteria 1.2:** Message template is generated with high urgency: "আপনার মসজিদ/মারকাজ কি আস্-সুন্নাহ ত্রান কার্যক্রমে যুক্ত হতে প্রস্তুত?" along with one-tap magic response links.
- **Acceptance Criteria 1.3:** Emergency messages bypass quiet hours restrictions (e.g., late night / dawn) because time-critical life safety takes precedence.
- **Acceptance Criteria 1.4:** The mobilization event is fully recorded in the audit log with `EMERGENCY_MOBILIZATION_DISPATCH` action, administrator ID, timestamp, and target geo bounds.

### User Story 2 (P1): Instant One-Tap Response & Relief Team Formation

**As an** Imam receiving an emergency SMS  
**I want to** click a single link and tap "[Yes, ready] / [হ্যাঁ, প্রস্তুত]" or "[No] / [না]"  
**So that** my readiness status is instantly recorded without needing login passwords or complex forms.

- **Acceptance Criteria 2.1:** Magic link token authenticates the imam securely without credential entry.
- **Acceptance Criteria 2.2:** When the imam taps "হ্যাঁ, প্রস্তুত (Yes, ready)", a `LocalReliefTeam` record is formed instantly with their name, verified mobile, and mosque name/address (with optional GPS coordinates / map pin).
- **Acceptance Criteria 2.3:** Tapping "না (No)" updates the poll status to `NO_UNABLE` and gracefully confirms receipt without creating a relief team entry.

### User Story 3 (P1): Live Coordinator Dashboard & Map

**As a** Field Relief Coordinator  
**I want to** see a live dashboard with poll breakdown, team list, and geographic pins  
**So that** relief supply trucks and volunteer teams know exact distribution hubs and available mosque bases.

- **Acceptance Criteria 3.1:** Live metrics display Total Contacted, Yes (Ready), No (Unable), and Pending (No response yet).
- **Acceptance Criteria 3.2:** Interactive live list with mosque names, imam contacts, and location pins.
- **Acceptance Criteria 3.3:** Interactive map visualization rendering pin markers for all mosques whose imams tapped "Yes".

### User Story 4 (P2): Reminders to Non-Responders

**As an** Administrator  
**I want to** dispatch a reminder to imams who have not yet responded  
**So that** we maximize coverage in the affected area within the first few golden hours of disaster onset.

- **Acceptance Criteria 4.1:** "রিমাইন্ডার পাঠান" action queries only recipients whose status is still `PENDING`.
- **Acceptance Criteria 4.2:** Each recipient increments `reminderCount` and records `lastReminderAt`.

### User Story 5 (P2): Team Roster Export & Exclusive Follow-Up Broadcast

**As a** Relief Team Logistics Manager  
**I want to** export the confirmed relief team roster to CSV and send follow-up instructions strictly to them  
**So that** ground operations have offline rosters and confirmed volunteers receive operational instructions without spamming non-participants.

- **Acceptance Criteria 5.1:** CSV export provides `Name, Mobile, Mosque Name, Address, Latitude, Longitude, JoinedAt`.
- **Acceptance Criteria 5.2:** Follow-up broadcast sends instructions ONLY to members of `LocalReliefTeam` for this campaign.

### User Story 6 (P1): Sandbox 200-Recipient Drill Proof

**As a** System Auditor  
**I want to** execute an end-to-end sandbox drill with 200 simulated recipients  
**So that** we mathematically prove the system processes responses, updates counters, and forms a verified Local Relief Team within minutes under emergency conditions.

- **Acceptance Criteria 6.1:** Automated drill test creates 200 sandbox recipients, simulates 140 "Yes" responses and 40 "No" responses, and asserts 140 relief team records are formed with 100% data integrity and zero race conditions.
