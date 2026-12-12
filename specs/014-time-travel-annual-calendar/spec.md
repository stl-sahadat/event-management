# Specification: Time-Travel Annual Calendar Test Harness & Verification (Phase 5.6)

## 1. Overview & Purpose

This specification defines the **Time-Travel Test Harness and Annual Calendar Verification Engine** for the As-Sunnah Foundation Event Management & Post-Training Follow-up Platform.
The time-travel harness simulates a continuous, deterministic fast-forward of time across a full 365-day Gregorian calendar year (e.g. 2026) in `Asia/Dhaka` time (`UTC+6`).
It systematically asserts that all recurring automation jobs—solar, lunar, quarterly, quadrimestral, and annual—fire on their exact scheduled days and times, produces a weekly output breakdown (Week 1 to Week 52) of all generated messages, and verifies the results against the platform's Master Annual Calendar with zero mismatches.

---

## 2. Annual Calendar Schedule Matrix (Master Plan Baseline)

| Cadence Rule                    | Job Code | Description                                 | Schedule & Timing (Asia/Dhaka)                      | Expected Annual Frequency        | Target Audience  |
| :------------------------------ | :------- | :------------------------------------------ | :-------------------------------------------------- | :------------------------------- | :--------------- |
| **Every Tuesday**               | **J-1**  | Weekly Jumu'ah Khutba Preparation           | Every Tuesday at 09:00 AM                           | **52 times** / year              | Imams            |
| **Every Sunday & Wednesday**    | **J-2**  | Monday & Thursday Nafl Fast Reminders       | Every Sun & Wed after Asr (~16:30)                  | **104 times** (52 Sun + 52 Wed)  | All Trainees     |
| **12th of Lunar Month**         | **J-3**  | Ayyam al-Bid Fast Reminders (13, 14, 15)    | 12th of each Hijri month post-Maghrib (~18:30)      | **12 times** (1 per lunar month) | All Trainees     |
| **25th of Solar Month**         | **J-7**  | Monthly Activity Report Reminder            | 25th of every month at 10:00 AM (window: 25th–30th) | **12 times** / year              | All Trainees     |
| **Every 3 Months (Quarterly)**  | **J-6**  | Online Contemporary Skill Session           | Every 3 months (Mar, Jun, Sep, Dec) at 20:00        | **4 times** / year               | All Trainees     |
| **Every 4 Months (Tri-annual)** | **J-9**  | Live Consultation with Sheikh Ahmadullah    | Every 4 months (Apr, Aug, Dec) at 20:30             | **3 times** / year               | Imams & Trainees |
| **Yearly (Annual Milestone)**   | **J-11** | Annual National Trainee Gathering / Reunion | Once a year (November 10th) at 10:00 AM             | **1 time** / year                | All Trainees     |
| **Seasonal Milestones**         | **J-4**  | Seasonal Special Amal Campaigns             | Dhul-Hijjah 1, 8, 9; Ashura 9, 10; Sha'ban 15       | **6 times** / year               | All Trainees     |

---

## 3. User Stories

### P1: Deterministic 365-Day Time-Travel Execution

- **As an** Engineering Lead or QA Engineer,
- **I want to** fast-forward time from Jan 1st 00:00 to Dec 31st 23:59 in Asia/Dhaka time day by day,
- **So that** I can verify that all 24x7 scheduled automation triggers fire on the exact right dates without having to wait a real year.

### P1: Strict Cadence Assertions

- **As a** Platform Operator,
- **I want** the test harness to assert exact frequencies: 52 Tuesdays, 104 Sundays/Wednesdays, 12 lunar 12th dates, 12 monthly 25th dates, 4 quarterly sessions, 3 Sheikh consultations, and 1 annual gathering,
- **So that** no scheduled job is skipped or double-triggered across month or year boundaries.

### P1: Weekly Message Output & Verification Report

- **As an** Operations Lead,
- **I want** the harness to output a structured weekly schedule of all generated messages (Week 1 through Week 52) with dates, times, Bengali names, and recipient groups,
- **So that** we can audit the complete annual communication footprint week by week.

### P2: Moon Sighting Offset Invariance

- **As an** Administrator,
- **I want** the simulation to adapt properly when an alternate Moon Sighting Offset (`-1`, `0`, `+1`) is configured,
- **So that** solar jobs remain constant on their Gregorian days while lunar jobs shift synchronously with zero drift.

---

## 4. Acceptance Criteria

- **AC1: 52 Tuesday Khutbas (J-1):**
  - Exactly 52 runs in a standard 365-day Gregorian year (e.g. 2026).
  - Every single trigger must have `dayOfWeek === 2` ("মঙ্গলবার").

- **AC2: 104 Nafl Fast Reminders (J-2):**
  - Exactly 104 runs across the year: exactly 52 on Sundays (`dayOfWeek === 0`) and 52 on Wednesdays (`dayOfWeek === 3`).

- **AC3: 12 Ayyam al-Bid Reminders (J-3):**
  - Exactly 12 triggers occurring on the 12th of each lunar month evaluated after Maghrib (sunset transition).
  - Each trigger corresponds to a unique Hijri month.

- **AC4: 12 Monthly 25th Report Reminders (J-7):**
  - Exactly 12 triggers occurring on the 25th day of every Gregorian solar month (Jan 25 to Dec 25) at 10:00 AM Asia/Dhaka time.

- **AC5: 4 Quarterly Online Skill Sessions (J-6):**
  - Exactly 4 sessions triggered across the year (every 3 months: March, June, September, December).

- **AC6: 3 Sheikh Ahmadullah Live Consultations (J-9):**
  - Exactly 3 sessions triggered across the year (every 4 months: April, August, December).

- **AC7: 1 Annual National Gathering (J-11):**
  - Exactly 1 annual convention reminder triggered during the designated annual window (November).

- **AC8: Seasonal Amal Messages (J-4):**
  - First 10 days of Dhul-Hijjah (1st, 8th, 9th/Arafah).
  - Ashura (9th & 10th of Muharram).
  - Ramadan Preparation (15th of Sha'ban).

- **AC9: Weekly Output Breakdown:**
  - Aggregated array of 52 weeks with start date, end date, total messages, and detailed list of messages per week.
  - Verification table proving 0 mismatches between expected and actual counts.

---

## 5. Non-Functional Requirements & Safety

- **Zero Real External I/O:** The test harness must run in-memory and execute within < 5 seconds without hitting external SMS gateways or real emails.
- **Timezone Fidelity:** All calculations must anchor strictly to `Asia/Dhaka` (`UTC+6`).
- **Idempotency:** Re-running the simulation on the same year must produce byte-for-byte identical results.
