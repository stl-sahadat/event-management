# Specification: 019-inactive-imams-follow-up

## 1. Executive Summary & Goals

The **Inactive Imams Follow-Up & Retention Engine** automates the identification and nurturing of disengaged imams, madrasa teachers, and trainees across Bangladesh.

Key pillars:

1. **J-8 Daily Inactivity Sweep:** Detects any imam without an active response for 60 consecutive days and triggers a confidential `red_flag = true`. The definition of "response" is configurable (link click, portal visit, activity submission, or any).
2. **J-7 Monthly Report Reminder:** Automated campaign running on the 25th of each month (with follow-up window through the 30th) sending a personalized Magic Link to submit monthly activity reports and photos.
3. **Staff Red Flag Panel (`/admin/retention`):** A focused administrative workspace isolating the ~5-10% flagged cohort. Call officers conduct structured phone outreach, recording standard result codes, qualitative notes, next action, and scheduled callback dates.
4. **Autonomous Flag Clearance:** Any incoming verified response (magic link click, portal visit, activity submission) automatically clears the red flag, resets `last_activity_at`, and preserves call history permanently for future audits.
5. **Time-Travel Verifiability:** Seamlessly asserted in the automated simulation harness across chronological fast-forwarding.

---

## 2. User Stories & Acceptance Criteria

### User Story 1: J-8 Daily Inactivity Detection (P1)

**As a** system administrator,
**I want** a daily background job (J-8) to scan all registered imams and flag those inactive for 60 consecutive days,
**So that** disengaged community leaders can be promptly identified before complete drop-off.

- **Given** an imam profile whose latest response is older than 60 days based on the active response criteria setting,
- **When** the J-8 daily job executes,
- **Then** the profile's `red_flag` is updated to `true`, and an audit log entry (`IMAM_RED_FLAG_TRIGGERED`) is recorded.
- **Given** the response criteria setting is configured to `SUBMISSION`,
- **When** evaluated,
- **Then** only formal activity submissions count as a response; mere link clicks or logins are ignored.

### User Story 2: J-7 Monthly Report Reminder (25th–30th) (P1)

**As an** imam in the field,
**I want** a monthly reminder on the 25th with a direct Magic Link,
**So that** I can upload my monthly khutba, cleanup, and dawah activity photos without needing passwords.

- **Given** active imams in the nationwide roster,
- **When** the clock reaches the 25th of the month at 10:00 Asia/Dhaka,
- **Then** J-7 dispatches a personalized SMS/Email with a secure Magic Link pointing directly to the monthly submission interface, valid through the 30th.

### User Story 3: Call Officer Outreach & Permanent Logging (P1)

**As a** retention officer,
**I want** a dedicated Red Flag panel displaying only the 5–10% flagged imams with tools to log outreach calls,
**So that** we can capture reasons for inactivity and plan follow-up actions.

- **Given** an authorized staff member in the `/admin/retention` console,
- **When** viewing the candidate queue,
- **Then** only imams with `red_flag = true` are shown, along with duration of inactivity, district, phone number, and prior call logs.
- **When** a call is logged with result code (`REACHED_WILL_RESUME`, `WRONG_NUMBER`, `RELOCATED`, `UNWELL`, `NOT_INTERESTED`, `ESCALATE`), note, next action, and callback date,
- **Then** a permanent `CallLog` entry is saved, and the officer can optionally clear the red flag immediately.

### User Story 4: Autonomous Flag Clearance & Permanent History (P1)

**As an** imam who was previously flagged as inactive,
**When** I click a magic link, log into the portal, or submit a photo,
**Then** my `red_flag` is automatically cleared (`red_flag = false`), `last_activity_at` is updated to `now()`, and all previous `CallLog` records remain permanently intact in the system.

### User Story 5: Time-Travel Verification (P1)

**As a** QA engineer,
**I want** an automated test that advances the simulated system clock across 60+ days,
**Then** asserts that:

1. Day 1–59: imam remains unflagged (`red_flag = false`).
2. Day 60+: imam receives `red_flag = true`.
3. Day 65: imam clicks magic link or submits photo -> `red_flag` immediately reverts to `false`.
4. Call history remains permanently accessible.
