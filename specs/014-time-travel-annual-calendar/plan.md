# Architecture Plan: Time-Travel Annual Calendar Test Harness & Verification (Phase 5.6)

## 1. Component Architecture Overview

The Time-Travel Test Harness evaluates a 365-day Gregorian solar year (e.g. 2026) in `Asia/Dhaka` (`UTC+6`). It incorporates both Solar and Lunar (Hijri) cadences, Maghrib day boundaries, and multi-month interval logic.

```mermaid
flowchart TD
    Clock[Clock Fast-Forward: Jan 1 to Dec 31] --> DayLoop[Daily Iterator: Day 1 to 365]
    DayLoop --> SolarCheck[Solar Gregorian Evaluator]
    DayLoop --> LunarCheck[Lunar Hijri Post-Maghrib Evaluator]
    DayLoop --> IntervalCheck[Interval Evaluator: Quarterly, 4-Monthly, Yearly]

    SolarCheck --> J1[J-1: Every Tuesday 09:00 - 52x]
    SolarCheck --> J2[J-2: Every Sun & Wed Asr - 104x]
    SolarCheck --> J7[J-7: 25th of Every Month 10:00 - 12x]

    LunarCheck --> J3[J-3: 12th Lunar Post-Maghrib - 12x]
    LunarCheck --> J4[J-4: Seasonal Dhul-Hijjah, Ashura, Ramadan Prep]

    IntervalCheck --> J6[J-6: Every 3 Months / Quarterly - 4x]
    IntervalCheck --> J9[J-9: Every 4 Months / Tri-annual - 3x]
    IntervalCheck --> J11[J-11: Yearly Annual Reunion - 1x]

    J1 --> WeeklyAggregator[52-Week Aggregator & Formatter]
    J2 --> WeeklyAggregator
    J3 --> WeeklyAggregator
    J4 --> WeeklyAggregator
    J6 --> WeeklyAggregator
    J7 --> WeeklyAggregator
    J9 --> WeeklyAggregator
    J11 --> WeeklyAggregator

    WeeklyAggregator --> VerificationEngine[Verification Matrix: Expected vs Actual]
    VerificationEngine --> OutputCLI[CLI Runner: stdout formatted table]
    VerificationEngine --> OutputAPI[REST Endpoint: /admin/automation/calendar/time-travel]
    VerificationEngine --> OutputTest[Vitest Assertion Suite]
```

---

## 2. Schedule Logic & Cadence Specification

1. **J-1: Every Tuesday (52x/year)**:
   - Evaluated on `dayOfWeek === 2` ("মঙ্গলবার") at `09:00 AM`.
   - Audience: Imams.

2. **J-2: Every Sunday & Wednesday (104x/year)**:
   - Evaluated on `dayOfWeek === 0` ("রবিবার") and `dayOfWeek === 3` ("বুধবার") at `16:30` (after Asr).
   - Sunday reminder prepares for Monday Nafl fast; Wednesday reminder prepares for Thursday Nafl fast.
   - Total: 52 Sundays + 52 Wednesdays = 104 runs.
   - Audience: All Trainees.

3. **J-3: The 12th of Lunar Month Post-Maghrib (12x/year)**:
   - Evaluated on `eveningHijri.day === 12` after Maghrib (18:30).
   - In a 365-day solar year, there are exactly 12 lunar months where day 12 occurs post-Maghrib.
   - Audience: All Trainees.

4. **J-7: 25th–30th Monthly Report Reminder (12x/year)**:
   - Solar trigger on the 25th day of every Gregorian month (`currentDay.getUTCDate() === 25`) at `10:00 AM`.
   - Reminds all trainees to submit their monthly field activities (Khutbas, cleanups, tree plantings, etc.) by month end (30th).
   - Audience: All Trainees.

5. **J-6: Every 3 Months / Quarterly Online Skill Session (4x/year)**:
   - Evaluated quarterly in months 3 (March), 6 (June), 9 (September), 12 (December) on the 15th of the month at `20:00`.
   - Audience: All Trainees.

6. **J-9: Every 4 Months / Tri-annual Live Consultation with Sheikh Ahmadullah (3x/year)**:
   - Evaluated every 4 months (3 times a year): month 4 (April), month 8 (August), month 12 (December) on the 20th of the month at `20:30`.
   - Audience: Imams & Trainees.

7. **J-11: Yearly Annual National Trainee Reunion / Conference (1x/year)**:
   - Evaluated once annually in month 11 (November) on the 10th of the month at `10:00 AM`.
   - Audience: All Trainees nationwide.

8. **J-4: Seasonal Milestones**:
   - First 10 days of Dhul-Hijjah: 1st, 8th, and 9th (Arafah).
   - Ashura: 9th & 10th of Muharram.
   - Ramadan Preparation: 15th of Sha'ban.

---

## 3. Data Structures & Interfaces

```typescript
export interface WeeklySimulatedSchedule {
  weekNumber: number; // 1 to 52
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  totalMessages: number;
  messages: Array<{
    date: string;
    dayOfWeek: number;
    dayOfWeekBn: string;
    time: string;
    jobCode: string;
    jobName: string;
    targetAudience: string;
    description: string;
  }>;
}

export interface VerificationMatrixItem {
  jobCode: string;
  jobName: string;
  ruleDescription: string;
  expectedCount: number;
  actualCount: number;
  status: "MATCH" | "MISMATCH";
}

export interface TimeTravelAnnualResult {
  year: number;
  totalDays: number;
  totalWeeks: number;
  annualTotals: {
    j1WeeklyKhutba: number;
    j2NaflFasts: number;
    j3AyyamAlBid: number;
    j4Seasonal: number;
    j6OnlineSessions: number;
    j7MonthlyReports: number;
    j9SheikhConsultations: number;
    j11AnnualReunion: number;
    totalMessages: number;
  };
  verificationMatrix: VerificationMatrixItem[];
  mismatchesCount: number;
  weeks: WeeklySimulatedSchedule[];
}
```

---

## 4. Implementation Steps

1. Enhance `AutomationSimulationService` (`apps/api/src/automation/automation-simulation.service.ts`) with `simulateYearWeekly()`, cadence evaluators (J-7, J-6, J-9, J-11), and 52-week aggregator.
2. Add endpoint `GET /admin/automation/calendar/time-travel` to `AutomationController` with `@Roles("super_admin", "admin", "editor")`.
3. Create standalone CLI script `scripts/time-travel-annual-simulation.ts` that prints the 52-week schedule and verification table.
4. Update Vitest test suite `apps/api/src/automation/tests/annual-calendar-simulation.spec.ts` with assertions for all rules and zero mismatches.
5. Verify with OpenAPI check, Route Guard test, Lint, and Typecheck.
