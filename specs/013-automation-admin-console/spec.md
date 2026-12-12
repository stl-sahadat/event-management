# Specification: Automation Admin Console, Monitoring & Operational Controls (Phase 5.5)

## 1. Overview & Purpose

This specification defines the administrative control and monitoring console for the 24x7 Automation Engine in the As-Sunnah Foundation Event Management & Post-Training Follow-up Platform.
The console provides operators and administrators with live visibility into scheduled jobs, past execution runs, audience metrics, delivery/click rates, cost estimation, retry mechanisms for failed messages, emergency kill switch controls, quiet hours protection, opt-out handling, and automated failure/spike alerting.
The primary operational milestone is to enable an operator to definitively answer: **"Did Tuesday's Khutba go out and who opened it?" in under 30 seconds**.

---

## 2. User Stories

### P1: Job Performance Dashboard & Operational Visibility

- **As an** Administrator or Operations Lead,
- **I want to** view a consolidated dashboard of all automated jobs showing next run time, last run result, audience size, delivery rate, click rate, and BDT cost,
- **So that** I have immediate visibility into the health and engagement of our communication engine.

### P1: Run History Drill-Down & Delivery Inspection (30-Second Audit)

- **As an** Operator,
- **I want to** drill down into any historical job run (such as J-1 Tuesday Khutba) to inspect individual recipients, delivery statuses, error reasons, and exact link open/click timestamps,
- **So that** I can answer questions about message delivery and trainee engagement in seconds.

### P1: Failed Delivery Retry Controls

- **As an** Operator,
- **I want to** trigger a targeted retry of failed deliveries from a specific run without duplicating messages to recipients who already received them,
- **So that** transient network or SMS gateway hiccups can be remediated safely.

### P1: Emergency Global Kill Switch & Per-Job Pause

- **As a** Super Administrator,
- **I want to** activate a platform-wide kill switch to immediately halt all outbound automation, or pause individual jobs,
- **So that** catastrophic message spam or unintended dispatches can be stopped instantaneously during an incident.

### P2: Quiet Hours Nighttime Protection (Asia/Dhaka)

- **As an** Imam or Trainee,
- **I want** the system to refrain from sending non-emergency notifications during nighttime (22:00 to 06:00 Asia/Dhaka),
- **So that** I am not disturbed late at night with routine reminders.

### P2: Per-Profile Preferences & Opt-Out Handling

- **As a** Trainee,
- **I want to** manage my notification preferences or opt out of specific broadcast channels,
- **So that** the platform respects my communication choices and skips me during audience dispatches.

### P2: Automated Alerts for Run Failures and Unscheduled Spikes

- **As an** Administrator,
- **I want** the system to automatically generate alerts and notify staff if a job run has a high failure rate (>10%) or triggers an unexpected recipient spike (>5,000 messages),
- **So that** our team can intervene before larger issues propagate.

---

## 3. Acceptance Criteria

### AC1: Jobs Dashboard & Aggregated Metrics

- **Given** an authorized administrator,
- **When** navigating to `/admin/automation`,
- **Then** the console displays summary KPI cards (Total Active Jobs, Successful Deliveries Today, Average Click Rate, Total Cost) and a table of all catalog jobs (J-1..J-6, J-9, J-12).
- **Then** each job row shows: Next Run (Asia/Dhaka), Last Run Result (`SUCCESS`, `PARTIAL_SUCCESS`, `FAILED`), Audience Size, Delivery Rate (%), Click Rate (%), and Total BDT Cost.

### AC2: 30-Second Verification: Did Tuesday Khutba Go Out and Who Opened It?

- **Given** an operator auditing J-1 (Tuesday Khutba),
- **When** clicking on J-1's latest run,
- **Then** the drill-down inspector displays the list of Imams who received the message with status (`SENT`), timestamp, and exact `clickedAt` open timestamp.
- **Then** the operator can filter by "Opened Only" or search by phone/name in under 30 seconds.

### AC3: Failed Delivery Retry

- **Given** a run with `failedCount > 0`,
- **When** an operator clicks "Retry Failed",
- **Then** the system identifies only recipients with `status: "FAILED"`, queues them with idempotency tokens, updates the run metrics, and logs the retry action.

### AC4: Global Kill Switch & Job Pause

- **Given** the global kill switch is toggled `ON`,
- **When** an automated job or manual trigger is initiated,
- **Then** the dispatcher immediately halts execution, logs a `KILL_SWITCH_ACTIVE` warning, and leaves pending messages untouched.
- **Given** an individual job is paused (`enabled: false`),
- **When** the scheduled time arrives,
- **Then** the scheduler skips execution.

### AC5: Quiet Hours Enforcement

- **Given** non-emergency automated dispatches (khutba, nafl fasting, seasonal reminders),
- **When** current time in `Asia/Dhaka` is between 22:00 and 06:00,
- **Then** dispatch is deferred or marked with quiet hours protection, while emergency alerts bypass the restriction.

### AC6: Profile Notification Preferences & Opt-Out

- **Given** a trainee profile with `optedOut: true` or `sms: false`,
- **When** an audience is generated for an SMS job,
- **Then** that profile is excluded or marked `SKIPPED (OPTED_OUT)` in the execution log.

### AC7: Automated Incident Alerting

- **Given** an automated run with failure rate exceeding 10% or audience size spiking above 5,000,
- **When** the run completes,
- **Then** an `AutomationAlert` is recorded with `severity: "HIGH"` or `"CRITICAL"`, and an alert message is dispatched to designated admin channels.

---

## 4. Out of Scope

- Building Phase 6 points ledger writing or activity verification.
- Direct telecom carrier SMPP protocol connections (all sends go through standard adapters like SSL Wireless / email).
