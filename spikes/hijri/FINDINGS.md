# Spike Findings: Hijri Calendar & Lunar Milestones for Bangladesh

**Date:** November 2026  
**Spike Target:** Phase 5 Automation (Automated event workflows, Islamic holiday campaigns, Khutba triggers, Ramadan/Dhul-Hijjah notices)  
**Author:** Engineering Team

---

## 1. Executive Summary

Phase 5 automations require an accurate, timezone-aware Islamic (Hijri) calendar engine capable of:

1. Converting Gregorian dates to tentative Hijri dates for Bangladesh with an integer day offset (`-1, 0, +1`).
2. Shifting date boundaries at **Maghrib (sunset)** rather than midnight, adhering to Islamic timekeeping.
3. Automatically identifying critical lunar milestones: the **12th of the lunar month**, the **first 10 days of Dhul-Hijjah** (including Day of Arafah and Eid-ul-Adha), **Ashura** (10th Muharram with 9th Muharram fasting companion), and the **Ramadan preparation window**.

**Final Recommendation:** Implement a **hybrid architecture** combining **native V8 `Intl.DateTimeFormat` (`islamic-umalqura`)** for zero-dependency baseline conversions, coupled with astronomical **`adhan` Maghrib calculations** for Asia/Dhaka sunset transitions, and an **admin-configurable integer offset table (`-1, 0, +1`)** stored in the database to accommodate official moon sighting announcements from the National Moon Sighting Committee of Bangladesh.

---

## 2. Bangladesh Lunar Context & The Integer Offset

In Islamic jurisprudence, lunar months begin only upon verified physical sighting of the waxing crescent moon (_Hilal_).

In Bangladesh:

- Official Islamic dates are determined by the **National Moon Sighting Committee (জাতীয় চাঁদ দেখা কমিটি)** under the aegis of the **Islamic Foundation Bangladesh (IFB)**.
- Due to geographical longitude and meteorological conditions (monsoon cloud cover), Bangladesh is frequently **1 day behind Saudi Arabia (Umm al-Qura)**, and occasionally coincides (`0` offset) or rarely runs `+1` day ahead.
- Any hardcoded or purely astronomical calendar without offset flexibility will periodically misalign with public observance in Bangladesh, causing notification campaigns (e.g. Eid notices, Arafah fast reminders) to dispatch on incorrect days.
- **Requirement:** System must support integer offset values:
  - `-1`: Bangladesh observes the month 1 day after the Saudi baseline (most common scenario).
  - `0`: Bangladesh observes the month synchronously with the baseline.
  - `+1`: Bangladesh observes the month 1 day earlier.

---

## 3. The Maghrib (Sunset) Day Transition

A fundamental principle of the Islamic calendar is that **the day begins at sunset (Maghrib)**, not at midnight:

- On Gregorian Friday afternoon (e.g. 14:00), the Islamic date is daytime of Hijri day $N$.
- Starting at Maghrib on Friday evening (e.g. 18:15 in Dhaka), the Islamic date becomes **Hijri day $N+1$** (specifically, the eve / _Layl_ of day $N+1$).
- At midnight (00:00 Saturday), the Gregorian date rolls over, but the Islamic date remains $N+1$ until Saturday Maghrib.

For automated notification workflows (e.g. announcing 1st Ramadan Taraweeh prayers or alerting trainees of the Day of Arafah), event dispatchers must trigger immediately following **Maghrib**, rather than waiting for midnight.

---

## 4. Library & Approach Comparison

| Approach / Library                                                   | Dependencies              | Maintenance         | Precision & Performance                                                                                    | Recommendation                                       |
| :------------------------------------------------------------------- | :------------------------ | :------------------ | :--------------------------------------------------------------------------------------------------------- | :--------------------------------------------------- |
| **Native V8 `Intl.DateTimeFormat`** (`calendar: 'islamic-umalqura'`) | None (built into Node.js) | Zero                | High precision, <0.1ms execution, natively supports `Asia/Dhaka` timezone                                  | **RECOMMENDED BASE**                                 |
| **`moment-hijri` / `hijri-moment`**                                  | Large (`moment.js`)       | Deprecated upstream | Mutable API, legacy architecture                                                                           | ❌ Reject (bloats bundle, deprecated)                |
| **Astronomical Crescent Modeling** (Yallop/Odeh algorithms)          | Heavy math libraries      | High                | High theoretical precision, but fails to account for regional cloud cover and government committee decrees | ❌ Over-engineered (cannot supersede human sighting) |
| **External APIs** (Aladhan API)                                      | Network / HTTP            | High                | Network latency (200-500ms), single point of failure                                                       | ❌ Reject for core cron automation                   |

---

## 5. Lunar Milestones Formulation

The spike delivers tested algorithms for all required Phase 5 milestones:

### 5.1 12th of Lunar Month After Maghrib (`getTwelfthOfLunarMonth`, `isTwelfthOfLunarMonth`)

- Computes exact Gregorian date of the 12th for any lunar month (e.g. Rabi' al-Awwal 12 for Eid-e-Miladunnabi).
- Identifies `maghribStart` (sunset of the 11th) and `maghribEnd` (sunset of the 12th).
- Provides `isTwelfthOfLunarMonth(date, options)` predicate returning true throughout the exact 24-hour Maghrib-to-Maghrib window for real-time condition evaluations in automated triggers.

### 5.2 First 10 Days of Dhul-Hijjah (`getFirst10DaysOfDhulHijjah`)

- Spans 10 sequential intervals from 1st Dhul-Hijjah (starts at Maghrib of 29/30 Dhul-Qi'dah) through 10th Dhul-Hijjah (Eid-ul-Adha).
- Automatically marks **Yawm at-Tarwiyah (8th Dhul-Hijjah)**, **Day of Arafah (9th Dhul-Hijjah)** and **Eid-ul-Adha (10th Dhul-Hijjah)** with bilingual metadata.

### 5.3 Ashura (`getAshura`)

- Computes 10th of Muharram and companion 9th of Muharram (**Tasu'a**).
- Defines the recommended Sunnah fasting window spanning both 9th and 10th Muharram.
- Enriches the fasting window with exact district prayer times (`tasuaFajr` Suhoor cutoff and `ashuraMaghrib` Iftar time) to populate notification templates directly.

### 5.4 Ramadan Preparation Window (`getRamadanPreparationWindow`)

- Computes preparation window starting 15 days before 1st Ramadan (15th Sha'ban / Shab-e-Barat).
- Generates campaign milestones:
  1. _Day -15:_ Campaign Launch & Food Package Planning.
  2. _Day -10:_ Volunteer & Iftar Logistics Finalization.
  3. _Day -3:_ Mosque & Khutba Coordination Notice.
  4. _Day -1:_ Crescent Sighting Eve (First Taraweeh prayers).

---

## 6. Architecture for Phase 5 Implementation

1. **Service Module:** Embed `HijriService` in `apps/api/src/common/hijri/` utilizing `computeTentativeHijriDate`.
2. **Database Schema:** Create a simple `IslamicCalendarConfig` table (or append to system settings):
   ```prisma
   model IslamicCalendarSetting {
     id         String   @id @default(uuid())
     hijriYear  Int
     hijriMonth Int
     offsetDays Int      @default(-1) // -1, 0, or +1
     updatedAt  DateTime @updatedAt
     @@unique([hijriYear, hijriMonth])
   }
   ```
3. **Admin UI:** Add a monthly toggle in `/admin/settings/calendar` where administrators can set the month's offset upon the National Moon Sighting Committee's crescent announcement.
4. **BullMQ Cron Integration:** Phase 5 schedulers invoke `computeTentativeHijriDate(new Date(), { offsetDays })` at Maghrib and midnight to fire automated workflows.
