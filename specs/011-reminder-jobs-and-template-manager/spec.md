# Feature Specification: Reminder Jobs (J-1..J-5, J-12), Bangla Template Manager & 12-Month Calendar Simulation

**Feature ID:** `011-reminder-jobs-and-template-manager`  
**Target Milestone:** Phase 5.3  
**Status:** Approved

---

## 1. Executive Summary & Goals

This specification details the catalog of recurring background jobs (J-1, J-2, J-3, J-4, J-5, J-12), their natural Bengali notification templates, an administrative Template Manager UI with variable previews and version history, and a deterministic 12-month calendar simulation engine verifying that every job fires on its designated days without duplicates or omissions.

---

## 2. Job Catalogue Specifications

### 2.1 J-1: Weekly Jumu'ah Khutba Release

- **Schedule:** Every Tuesday morning at 09:00 (`0 9 * * 2` Asia/Dhaka).
- **Target Audience:** All registered trainees with category `IMAM` (plus imams identified across past batches).
- **Channels:** `["SMS", "EMAIL"]`.
- **Payload & Action:** Dispatches Jumu'ah khutba topic overview and a personalized Smart Magic Link pointing to the portal PDF resource.
- **Tracking:** Opens and downloads are recorded against `ResourceAccess` and displayed in the live work feed.

### 2.2 J-2: Sun/Wed Nafl Fasting Reminders

- **Schedule:** Every Sunday and Wednesday after Asr prayer time (16:30 Asia/Dhaka or dynamic local Asr).
- **Target Audience:** All active trainees (`status = 'ACTIVE'`).
- **Channels:** `["SMS"]` (primary), `["EMAIL"]` (optional).
- **Payload & Action:** Reminds trainees of the Sunnah fasting days on Monday and Thursday with brief virtues (ফজিলত).

### 2.3 J-3: Monthly Ayyam al-Bid Fasting Reminders

- **Schedule:** Monthly on the 12th of each lunar month immediately after Maghrib (sunset transition).
- **Target Audience:** All active trainees.
- **Channels:** `["SMS"]`.
- **Payload & Action:** Reminds trainees of the White Days (আইয়ামে বিজ) fasts on the 13th, 14th, and 15th of the lunar month.
- **Lunar Awareness:** Shifts dynamically whenever the admin Moon Sighting Offset (`-1, 0, +1`) is updated.

### 2.4 J-4: Seasonal Islamic Milestone Workflows

- **Milestones:**
  1. **First 10 Days of Dhul-Hijjah:** Daily/periodic reminders starting 1st Dhul-Hijjah through 10th (Yawm at-Tarwiyah, Day of Arafah, Eid-ul-Adha).
  2. **Ashura (Muharram):** Fasting reminder for 9th (Tasu'a) and 10th of Muharram with local Suhoor/Iftar prayer times.
  3. **Ramadan Preparation Window:** 15 days before 1st Ramadan (15th Sha'ban) with community outreach guidance.
- **Channels:** `["SMS", "EMAIL"]`.

### 2.5 J-5: Immediate Resource Upload Notification

- **Trigger:** Event-driven trigger when an admin or trainer publishes a new resource (`Resource.isPublished = true`).
- **Target Audience:** Segmented by resource target criteria (e.g. imams, specific event participants, or all).
- **Tracking:** Unique HMAC-signed download URLs track view and download metrics.

### 2.6 J-12: Event Lifecycle Reminders

- **Triggers:**
  1. **Application Deadline:** 24h before `applicationWindowEnd` to pending draft applicants.
  2. **Selection Result Announcement:** Dispatches immediate selection status (Eligible vs Waitlist) upon screening finalization.
  3. **T-1 Day Venue Reminder:** 24h before `scheduleStart` to confirmed attendees with venue address and QR pass link.
  4. **T-2 Hours Venue Reminder:** 2 hours before `scheduleStart` with check-in gate instructions.

---

## 3. Bangla Template Manager UI

### 3.1 Functional Requirements

- **Administrative Access:** Route `/admin/templates` guarded with `@Roles('super_admin', 'admin', 'editor')`.
- **Bangla Text & Conjuncts:** 100% natural Bengali typography and placeholder syntax (`{নাম}`, `{মোবাইল}`, `{লিংক}`, `{ইভেন্ট}`, `{তারিখ}`, `{সময়}`, `{ভেন্যু}`).
- **Variable Inserter:** 1-click button pills to insert common variables into the active text cursor.
- **Live Preview:** Real-time side-by-side rendering using sample trainee data, calculating Unicode SMS segment length (70 single / 67 multipart) and estimated BDT delivery cost.
- **Version History & Immutability:** Updating an active template archives the prior version (`version: N`) and creates `version: N + 1`, maintaining an immutable audit log of wording changes.

---

## 4. 12-Month Calendar Simulation Engine

- **Engine Logic:** Steps through 365 calendar days across a designated test year in `Asia/Dhaka` timezone.
- **Verification Criteria:**
  - Exactly 52 Tuesday Khutba dispatches (J-1).
  - Exactly 104 Sunday & Wednesday fast reminders (J-2).
  - Exactly 12 Ayyam al-Bid reminders on the 12th of each lunar month after Maghrib (J-3).
  - Proper activation of seasonal windows (J-4).
  - Zero double-sends on any given calendar date.
