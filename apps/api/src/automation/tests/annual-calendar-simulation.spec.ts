import { describe, it, expect, beforeEach } from "vitest";
import { AutomationSimulationService } from "../automation-simulation.service";
import { AutomationHijriService } from "../automation-hijri.service";

describe("Annual Calendar 12-Month Simulation Suite", () => {
  let simulationService: AutomationSimulationService;
  let hijriService: AutomationHijriService;

  beforeEach(() => {
    const mockPrisma = {
      setting: { findUnique: () => null, upsert: () => null },
      islamicCalendarSetting: {
        findUnique: () => null,
        upsert: () => null,
        findMany: () => [],
      },
      auditLog: { create: () => null },
    };
    const mockAudit = { logAction: () => null };

    hijriService = new AutomationHijriService(
      mockPrisma as any,
      mockAudit as any,
    );
    simulationService = new AutomationSimulationService(hijriService);
  });

  it("should simulate a full 365-day Gregorian calendar year (2026) in Asia/Dhaka time", async () => {
    const result = await simulationService.simulateYear(2026, -1);

    expect(result.year).toBe(2026);
    expect(result.totalDaysSimulated).toBe(365);
    expect(result.events.length).toBe(365);
  });

  it("should trigger J-1 Weekly Jumu'ah Khutba on exactly 52 Tuesdays across the year", async () => {
    const result = await simulationService.simulateYear(2026, -1);

    expect(result.counts.j1WeeklyKhutba).toBe(52);

    // Verify all J-1 triggers occur exclusively on Tuesdays (dayOfWeek === 2)
    const j1Events = result.events.filter((e) =>
      e.triggeredJobs.some((j) => j.jobCode === "J-1"),
    );
    expect(j1Events.length).toBe(52);
    for (const event of j1Events) {
      expect(event.dayOfWeek).toBe(2);
      expect(event.dayOfWeekBn).toBe("মঙ্গলবার");
    }
  });

  it("should trigger J-2 Nafl Fast Reminders on exactly 104 days (52 Sundays & 52 Wednesdays)", async () => {
    const result = await simulationService.simulateYear(2026, -1);

    expect(result.counts.j2NaflFasts).toBe(104);

    const j2Events = result.events.filter((e) =>
      e.triggeredJobs.some((j) => j.jobCode === "J-2"),
    );
    expect(j2Events.length).toBe(104);

    const sundays = j2Events.filter((e) => e.dayOfWeek === 0);
    const wednesdays = j2Events.filter((e) => e.dayOfWeek === 3);

    expect(sundays.length).toBe(52);
    expect(wednesdays.length).toBe(52);
  });

  it("should trigger J-3 Ayyam al-Bid Reminder on the 12th of each lunar month after Maghrib (12-13 times per solar year)", async () => {
    const result = await simulationService.simulateYear(2026, -1);

    // In a 365-day solar year, there are 12 to 13 lunar month cycles (~29.5 days per lunar month)
    expect(result.counts.j3AyyamAlBid).toBeGreaterThanOrEqual(12);
    expect(result.counts.j3AyyamAlBid).toBeLessThanOrEqual(13);

    const j3Events = result.events.filter((e) =>
      e.triggeredJobs.some((j) => j.jobCode === "J-3"),
    );
    expect(j3Events.length).toBe(result.counts.j3AyyamAlBid);

    // Verify each Ayyam al-Bid event corresponds to a distinct lunar month
    const triggeredMonths = new Set(
      j3Events.map((e) => `${e.hijriYear}-${e.hijriMonth}`),
    );
    expect(triggeredMonths.size).toBe(result.counts.j3AyyamAlBid);
  });

  it("should trigger J-7 Monthly Activity Report Reminder on exactly the 25th of every month (12 times a year)", async () => {
    const result = await simulationService.simulateYear(2026, -1);

    expect(result.counts.j7MonthlyReports).toBe(12);

    const j7Events = result.events.filter((e) =>
      e.triggeredJobs.some((j) => j.jobCode === "J-7"),
    );
    expect(j7Events.length).toBe(12);

    // Verify each trigger occurs on the 25th of month (YYYY-MM-25)
    for (const event of j7Events) {
      expect(event.dateString.endsWith("-25")).toBe(true);
    }
  });

  it("should trigger J-6 Quarterly Online Skill Sessions exactly 4 times a year (every 3 months)", async () => {
    const result = await simulationService.simulateYear(2026, -1);

    expect(result.counts.j6OnlineSessions).toBe(4);

    const j6Events = result.events.filter((e) =>
      e.triggeredJobs.some((j) => j.jobCode === "J-6"),
    );
    expect(j6Events.length).toBe(4);

    const months = j6Events.map((e) =>
      parseInt(e.dateString.split("-")[1], 10),
    );
    expect(months).toEqual([3, 6, 9, 12]);
  });

  it("should trigger J-9 Live Consultations with Sheikh Ahmadullah exactly 3 times a year (every 4 months)", async () => {
    const result = await simulationService.simulateYear(2026, -1);

    expect(result.counts.j9SheikhConsultations).toBe(3);

    const j9Events = result.events.filter((e) =>
      e.triggeredJobs.some((j) => j.jobCode === "J-9"),
    );
    expect(j9Events.length).toBe(3);

    const months = j9Events.map((e) =>
      parseInt(e.dateString.split("-")[1], 10),
    );
    expect(months).toEqual([4, 8, 12]);
  });

  it("should trigger J-11 Annual National Trainee Gathering exactly once a year", async () => {
    const result = await simulationService.simulateYear(2026, -1);

    expect(result.counts.j11AnnualReunion).toBe(1);

    const j11Events = result.events.filter((e) =>
      e.triggeredJobs.some((j) => j.jobCode === "J-11"),
    );
    expect(j11Events.length).toBe(1);
    expect(j11Events[0].dateString).toBe("2026-11-10");
  });

  it("should trigger J-4 Seasonal Milestones for Dhul-Hijjah, Ashura, and Ramadan preparation", async () => {
    const result = await simulationService.simulateYear(2026, -1);

    expect(result.counts.j4Seasonal.total).toBeGreaterThan(0);
    expect(result.counts.j4Seasonal.dhulHijjah).toBeGreaterThanOrEqual(1);
    expect(result.counts.j4Seasonal.ashura).toBeGreaterThanOrEqual(1);
    expect(result.counts.j4Seasonal.ramadanPreparation).toBe(1);

    // Verify Ramadan prep triggers on Month 8 (Sha'ban), Day 15
    const ramadanPrep = result.events.find((e) =>
      e.triggeredJobs.some((j) => j.jobName.includes("রমজানের পূর্বপ্রস্তুতি")),
    );
    expect(ramadanPrep).toBeDefined();
    expect(ramadanPrep?.hijriMonth).toBe(8);
  });

  it("should adapt correctly to an alternate Moon Sighting Offset (offset = 0 or +1)", async () => {
    const resultZero = await simulationService.simulateYear(2026, 0);
    const resultPlusOne = await simulationService.simulateYear(2026, 1);

    expect(resultZero.counts.j1WeeklyKhutba).toBe(52);
    expect(resultZero.counts.j2NaflFasts).toBe(104);
    expect(resultZero.counts.j3AyyamAlBid).toBeGreaterThanOrEqual(12);
    expect(resultZero.counts.j7MonthlyReports).toBe(12);
    expect(resultZero.counts.j6OnlineSessions).toBe(4);
    expect(resultZero.counts.j9SheikhConsultations).toBe(3);
    expect(resultZero.counts.j11AnnualReunion).toBe(1);

    expect(resultPlusOne.counts.j1WeeklyKhutba).toBe(52);
    expect(resultPlusOne.counts.j2NaflFasts).toBe(104);
    expect(resultPlusOne.counts.j3AyyamAlBid).toBeGreaterThanOrEqual(12);
    expect(resultPlusOne.counts.j7MonthlyReports).toBe(12);
    expect(resultPlusOne.counts.j6OnlineSessions).toBe(4);
    expect(resultPlusOne.counts.j9SheikhConsultations).toBe(3);
    expect(resultPlusOne.counts.j11AnnualReunion).toBe(1);
  });

  it("should produce a complete 52-week breakdown and verify zero mismatches against master schedule", async () => {
    const weeklyResult = await simulationService.simulateYearWeekly(2026, -1);

    expect(weeklyResult.totalWeeks).toBe(52);
    expect(weeklyResult.weeks.length).toBe(52);
    expect(weeklyResult.mismatchesCount).toBe(0);

    for (const matrixItem of weeklyResult.verificationMatrix) {
      expect(matrixItem.status).toBe("MATCH");
    }

    // Verify week 1 has valid date range and message structure
    expect(weeklyResult.weeks[0].weekNumber).toBe(1);
    expect(weeklyResult.weeks[0].startDate).toBe("2026-01-01");
    expect(weeklyResult.weeks[0].messages.length).toBeGreaterThan(0);

    // Verify week 52 has valid date range ending Dec 31
    expect(weeklyResult.weeks[51].weekNumber).toBe(52);
    expect(weeklyResult.weeks[51].endDate).toBe("2026-12-31");
  });
});
