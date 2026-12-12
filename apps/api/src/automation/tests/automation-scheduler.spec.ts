// Test Suite: Automation Scheduler & Lunar Hijri Rules
// Purpose: Verify Asia/Dhaka cron calculations, Hijri rules, month boundaries,
//          global hijri_offset Setting persistence, Maghrib day transitions,
//          moon sighting adjustment, and job shift preview.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { AutomationSchedulerService } from "../automation-scheduler.service";
import { AutomationHijriService } from "../automation-hijri.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../audit/audit.service";
import { PrayerTimesService } from "../../common/prayer-times/prayer-times.service";

describe("AutomationSchedulerService & AutomationHijriService", () => {
  let prisma: PrismaService;
  let audit: AuditService;
  let prayerTimesService: PrayerTimesService;
  let hijriService: AutomationHijriService;
  let schedulerService: AutomationSchedulerService;

  beforeEach(() => {
    prisma = {
      setting: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
      islamicCalendarSetting: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
        findMany: vi.fn(),
      },
      automationJob: {
        findMany: vi.fn(),
        update: vi.fn(),
      },
      automationJobRun: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
      auditLog: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as any;
    audit = { logAction: vi.fn() } as any;

    prayerTimesService = new PrayerTimesService(prisma, audit);
    hijriService = new AutomationHijriService(
      prisma,
      audit,
      prayerTimesService,
    );
    schedulerService = new AutomationSchedulerService(hijriService, prisma);
  });

  describe("1. Tentative Hijri Date Computation & Localization", () => {
    it("should compute accurate tentative Hijri date with English and Bangla month names", () => {
      const date = new Date("2026-03-20T06:00:00Z"); // 12:00 PM Dhaka (1st Shawwal 1447 approx)
      const result = hijriService.computeTentativeHijriDate(date, {
        offsetDays: 0,
      });

      expect(result.year).toBe(1447);
      expect(result.month).toBe(10);
      expect(result.day).toBe(1);
      expect(result.monthNameEn).toBe("Shawwal");
      expect(result.monthNameBn).toBe("শাওয়াল");
      expect(result.dayOfWeekBn).toBe("শুক্রবার");
      expect(result.isAfterMaghrib).toBe(false);
      expect(result.offsetApplied).toBe(0);
    });

    it("should reject non-integer or out-of-range offsets outside [-1, 0, +1]", () => {
      const date = new Date("2026-03-20T06:00:00Z");
      expect(() =>
        hijriService.computeTentativeHijriDate(date, { offsetDays: 2 }),
      ).toThrow(/Invalid offsetDays/);
      expect(() =>
        hijriService.computeTentativeHijriDate(date, { offsetDays: -2 }),
      ).toThrow(/Invalid offsetDays/);
    });
  });

  describe("2. Month Boundaries & Year Rollover", () => {
    it("should transition cleanly across month boundary from Sha'ban to Ramadan", () => {
      const ramadanFirst = hijriService.hijriToGregorianDate(1447, 9, 1);
      const shabanLast = new Date(ramadanFirst.getTime() - 86400000);

      const hShaban = hijriService.computeTentativeHijriDate(shabanLast, {
        skipMaghribTransition: true,
      });
      const hRamadan = hijriService.computeTentativeHijriDate(ramadanFirst, {
        skipMaghribTransition: true,
      });

      expect(hShaban.month).toBe(8); // Sha'ban
      expect(hShaban.monthNameEn).toBe("Sha'ban");
      expect(hShaban.day).toBeGreaterThanOrEqual(29);

      expect(hRamadan.month).toBe(9); // Ramadan
      expect(hRamadan.monthNameEn).toBe("Ramadan");
      expect(hRamadan.monthNameBn).toBe("রমজান");
      expect(hRamadan.day).toBe(1);
    });

    it("should transition cleanly across year boundary from 1447 to 1448 (Dhul-Hijjah to Muharram)", () => {
      const muharramFirst = hijriService.hijriToGregorianDate(1448, 1, 1);
      const dhulHijjahLast = new Date(muharramFirst.getTime() - 86400000);

      const hEnd = hijriService.computeTentativeHijriDate(dhulHijjahLast, {
        skipMaghribTransition: true,
      });
      const hNewYear = hijriService.computeTentativeHijriDate(muharramFirst, {
        skipMaghribTransition: true,
      });

      expect(hEnd.year).toBe(1447);
      expect(hEnd.month).toBe(12); // Dhul-Hijjah
      expect(hEnd.monthNameEn).toBe("Dhul-Hijjah");

      expect(hNewYear.year).toBe(1448);
      expect(hNewYear.month).toBe(1); // Muharram
      expect(hNewYear.monthNameEn).toBe("Muharram");
      expect(hNewYear.day).toBe(1);
    });
  });

  describe("3. Sunset / Maghrib Day Transition (Asia/Dhaka Time)", () => {
    it("should advance lunar day after Maghrib on the same Gregorian date", () => {
      const gregorianDay = new Date("2026-03-20T00:00:00+06:00");
      const maghrib = prayerTimesService.getMaghribTime("Dhaka", gregorianDay);

      // Before Maghrib: 2 hours before sunset
      const beforeMaghrib = new Date(maghrib.getTime() - 2 * 3600 * 1000);
      const beforeResult = hijriService.computeTentativeHijriDate(
        beforeMaghrib,
        {
          maghribTime: maghrib,
        },
      );

      // After Maghrib: 1.5 hours after sunset on the same Gregorian date
      const afterMaghrib = new Date(maghrib.getTime() + 1.5 * 3600 * 1000);
      const afterResult = hijriService.computeTentativeHijriDate(afterMaghrib, {
        maghribTime: maghrib,
      });

      expect(beforeResult.isAfterMaghrib).toBe(false);
      expect(afterResult.isAfterMaghrib).toBe(true);

      if (beforeResult.day < 29) {
        expect(afterResult.day).toBe(beforeResult.day + 1);
        expect(afterResult.month).toBe(beforeResult.month);
      } else {
        expect(afterResult.day).toBe(1);
      }
    });
  });

  describe("4. Rules: 12th Lunar, Dhul-Hijjah, Ashura, Ramadan Preparation", () => {
    it("should calculate 12th of lunar month with Maghrib boundaries (Ayyam al-Beed reminder on 13, 14, 15)", () => {
      const res = hijriService.getTwelfthOfLunarMonth(1447, 3, 0, "Dhaka");

      expect(res.hijriYear).toBe(1447);
      expect(res.hijriMonth).toBe(3);
      expect(res.hijriDay).toBe(12);
      expect(res.monthNameEn).toBe("Rabi' al-Awwal");
      expect(res.monthNameBn).toBe("রবিউল আউয়াল");

      // Verify Maghrib boundaries
      expect(res.maghribStart.getTime()).toBeLessThan(
        res.gregorianDate.getTime(),
      );
      expect(res.maghribEnd.getTime()).toBeGreaterThan(
        res.gregorianDate.getTime(),
      );
      expect(res.ayyamAlBeedReminderTime.getTime()).toBe(
        res.maghribEnd.getTime(),
      );
    });

    it("should return the first 10 days of Dhul-Hijjah with Tarwiyah, Arafah, and Eid", () => {
      const dh = hijriService.getFirst10DaysOfDhulHijjah(1447, 0, "Dhaka");

      expect(dh.hijriYear).toBe(1447);
      expect(dh.days.length).toBe(10);
      expect(dh.days[7].isTarwiyah).toBe(true);
      expect(dh.days[8].isArafah).toBe(true);
      expect(dh.days[9].isEid).toBe(true);
      expect(dh.days[8].titleBn).toContain("আরাফার দিন");
      expect(dh.days[9].titleBn).toContain("ঈদুল আজহা");
    });

    it("should calculate Ashura (10th Muharram) and Tasu'a fasting window", () => {
      const ashura = hijriService.getAshura(1448, 0, "Dhaka");

      expect(ashura.hijriYear).toBe(1448);
      expect(ashura.day).toBe(10);
      expect(ashura.recommendedFastingWindow.tasuaFajr.getTime()).toBeLessThan(
        ashura.recommendedFastingWindow.ashuraMaghrib.getTime(),
      );
      expect(ashura.recommendedFastingWindow.descriptionBn).toContain("আশুরার");
    });

    it("should calculate Ramadan preparation window starting 15 days before Ramadan", () => {
      const prep = hijriService.getRamadanPreparationWindow(
        1447,
        0,
        15,
        "Dhaka",
      );

      expect(prep.hijriYear).toBe(1447);
      expect(prep.totalWindowDays).toBe(15);
      expect(prep.milestones.length).toBe(4);
      expect(prep.milestones[0].actionKey).toBe("CAMPAIGN_LAUNCH");
      expect(prep.milestones[3].actionKey).toBe("CRESCENT_SIGHTING");
    });
  });

  describe("5. Global Offset Setting & Moon Sighting Adjustment", () => {
    it("should read global hijri_offset from Setting table", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue({
        key: "hijri_offset",
        value: "0",
      });

      const offset = await hijriService.getActiveOffset();
      expect(offset).toBe(0);
    });

    it("should fallback to -1 for Bangladesh if Setting table has no record", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue(null);

      const offset = await hijriService.getActiveOffset();
      expect(offset).toBe(-1);
    });

    it("should apply adjustGlobalMoonSighting, write to Setting table, and audit log", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue({
        key: "hijri_offset",
        value: "-1",
      });
      (prisma.setting.upsert as any).mockResolvedValue({
        key: "hijri_offset",
        value: "1",
      });
      (prisma.islamicCalendarSetting.upsert as any).mockResolvedValue({
        hijriYear: 1447,
        hijriMonth: 10,
        offsetDays: 1,
      });

      const res = await hijriService.adjustGlobalMoonSighting(
        1,
        "admin-user-1",
        "Official national moon sighting decree",
      );

      expect(prisma.setting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: "hijri_offset" },
          update: { value: "1" },
        }),
      );
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-user-1",
        "MOON_SIGHTING_ADJUSTMENT",
        expect.objectContaining({ previousOffset: -1, newOffset: 1 }),
      );
      expect(res.success).toBe(true);
      expect(res.offsetDays).toBe(1);
    });
  });

  describe("6. Job Shift Preview & Re-planning", () => {
    it("should preview job shifts before saving moon sighting adjustment", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue({
        key: "hijri_offset",
        value: "-1",
      });

      const mockJobs = [
        {
          id: "job-1",
          name: "আশুরার রোজা বিজ্ঞপ্তি",
          description: "Ashura reminder",
          scheduleType: "HIJRI",
          hijriRule: { type: "PREDEFINED", event: "ASHURA", time: "09:00" },
          nextRunAt: new Date("2026-06-25T03:00:00Z"),
          enabled: true,
        },
      ];
      (prisma.automationJob.findMany as any).mockResolvedValue(mockJobs);

      const preview = await schedulerService.previewHijriJobShifts(0);

      expect(preview.currentOffset).toBe(-1);
      expect(preview.candidateOffset).toBe(0);
      expect(preview.totalHijriJobs).toBe(1);
      expect(preview.jobs.length).toBe(1);
      expect(preview.jobs[0].name).toBe("আশুরার রোজা বিজ্ঞপ্তি");
      expect(preview.jobs[0].ruleSummary).toContain("আশুরা");
    });

    it("should rescheduleAllHijriJobs and update nextRunAt on active jobs and re-plan runs", async () => {
      const mockJob = {
        id: "job-hijri-1",
        scheduleType: "HIJRI",
        hijriRule: { type: "MONTHLY_DAY", day: 15, time: "10:00" },
        enabled: true,
      };
      (prisma.automationJob.findMany as any).mockResolvedValue([mockJob]);
      (prisma.automationJob.update as any).mockResolvedValue(mockJob);
      (prisma.automationJobRun.findMany as any).mockResolvedValue([
        { id: "run-1", status: "PENDING" },
      ]);
      (prisma.automationJobRun.update as any).mockResolvedValue({
        id: "run-1",
      });

      const count = await schedulerService.rescheduleAllHijriJobs();

      expect(prisma.automationJob.findMany).toHaveBeenCalled();
      expect(prisma.automationJob.update).toHaveBeenCalled();
      expect(prisma.automationJobRun.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "run-1" } }),
      );
      expect(count).toBe(1);
    });
  });

  describe("7. Asia/Dhaka Timezone Boundary & Off-by-One Guard", () => {
    it("should compute next run for a Friday 9:00 AM Asia/Dhaka cron expression", async () => {
      const baseDate = new Date("2026-11-22T00:00:00Z"); // Sunday
      const nextRun = await schedulerService.computeNextRun(
        {
          scheduleType: "CRON" as any,
          cronExpression: "0 9 * * 5",
          hijriRule: null,
        },
        baseDate,
      );

      expect(nextRun).toBeInstanceOf(Date);
      expect(nextRun?.toISOString()).toBe("2026-11-27T03:00:00.000Z");
    });

    it("should compute next run for monthly lunar day 12 after Maghrib", async () => {
      const baseDate = new Date("2026-11-22T06:00:00Z");
      const nextRun = await schedulerService.computeNextRun(
        {
          scheduleType: "HIJRI" as any,
          cronExpression: null,
          hijriRule: {
            type: "MONTHLY_DAY",
            day: 12,
            afterMaghrib: true,
          } as any,
        },
        baseDate,
      );

      expect(nextRun).toBeInstanceOf(Date);
      expect(nextRun!.getTime()).toBeGreaterThan(baseDate.getTime());
    });

    it("should format Bangla day of week strictly in Asia/Dhaka", () => {
      // 2026-11-20T20:00:00Z is Friday in UTC, but Saturday in Asia/Dhaka (02:00 Saturday)
      const date = new Date("2026-11-20T20:00:00Z");
      const hijri = hijriService.calculateRawHijri(date, 0);
      expect(hijri.dayOfWeekBn).toBe("শনিবার");
    });

    it("should keep formattedDhakaDate as the true Gregorian date even after Maghrib", () => {
      // 2026-11-22 19:00:00 Asia/Dhaka (after Maghrib at ~17:13)
      const postMaghribDate = new Date("2026-11-22T13:00:00Z"); // 19:00 Dhaka
      const res = hijriService.computeTentativeHijriDate(postMaghribDate);

      expect(res.isAfterMaghrib).toBe(true);
      expect(res.formattedDhakaDate).toContain("22 Nov 2026");
    });
  });

  describe("8. Predefined Milestone Rules (Ayyam al-Beed & Ramadan Prep)", () => {
    it("should compute next run for PREDEFINED AYYAM_AL_BEED_REMINDER on the 12th after Maghrib", async () => {
      const baseDate = new Date("2026-11-22T06:00:00Z");
      const nextRun = await schedulerService.computeNextRun(
        {
          scheduleType: "HIJRI" as any,
          cronExpression: null,
          hijriRule: {
            type: "PREDEFINED",
            event: "AYYAM_AL_BEED_REMINDER",
          } as any,
        },
        baseDate,
      );

      expect(nextRun).toBeInstanceOf(Date);
      expect(nextRun!.getTime()).toBeGreaterThan(baseDate.getTime());
      const summary = schedulerService.getHijriRuleSummary({
        type: "PREDEFINED",
        event: "AYYAM_AL_BEED_REMINDER",
      });
      expect(summary).toContain("আইয়ামে বীজ");
    });

    it("should compute next run for PREDEFINED RAMADAN_PREPARATION on 15th Sha'ban", async () => {
      const baseDate = new Date("2026-11-22T06:00:00Z");
      const nextRun = await schedulerService.computeNextRun(
        {
          scheduleType: "HIJRI" as any,
          cronExpression: null,
          hijriRule: {
            type: "PREDEFINED",
            event: "RAMADAN_PREPARATION",
            time: "10:00",
          } as any,
        },
        baseDate,
      );

      expect(nextRun).toBeInstanceOf(Date);
      expect(nextRun!.getTime()).toBeGreaterThan(baseDate.getTime());
      const summary = schedulerService.getHijriRuleSummary({
        type: "PREDEFINED",
        event: "RAMADAN_PREPARATION",
      });
      expect(summary).toContain("রমজান প্রস্তুতি");
    });
  });

  describe("9. Shift Preview Resilience Against Past nextRunAt", () => {
    it("should ignore past nextRunAt in shift preview and recompute cleanly from fromDate", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue({
        key: "hijri_offset",
        value: "-1",
      });

      const mockPastJob = {
        id: "job-past",
        name: "রমজান প্রস্তুতি",
        description: "Prep reminder",
        scheduleType: "HIJRI",
        hijriRule: {
          type: "PREDEFINED",
          event: "RAMADAN_PREPARATION",
          time: "09:00",
        },
        nextRunAt: new Date("2025-01-01T03:00:00Z"), // Long in the past
        enabled: true,
      };
      (prisma.automationJob.findMany as any).mockResolvedValue([mockPastJob]);

      const fromDate = new Date("2026-11-22T06:00:00Z");
      const preview = await schedulerService.previewHijriJobShifts(0, fromDate);

      expect(preview.jobs.length).toBe(1);
      // The current next run should be recomputed from fromDate, not the past date
      expect(preview.jobs[0].currentNextRunAt!.getTime()).toBeGreaterThan(
        fromDate.getTime(),
      );
      // Delta should be reasonable (approx 24h), not 15000+ hours from 2025!
      expect(Math.abs(preview.jobs[0].shiftDeltaHours)).toBeLessThanOrEqual(48);
    });
  });
});
