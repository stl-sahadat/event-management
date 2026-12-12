// Test Suite: Bangladesh Hijri Calendar & Lunar Milestones Spike
// Purpose: Validate tentative Hijri date computation for Bangladesh, integer offsets (-1, 0, +1),
//          Asia/Dhaka timezone, Maghrib sunset boundary transitions, month & year boundaries,
//          12th of lunar month, first 10 days of Dhul-Hijjah, Ashura, and Ramadan preparation window.

import { describe, it, expect } from "vitest";
import {
  computeTentativeHijriDate,
  getTwelfthOfLunarMonth,
  isTwelfthOfLunarMonth,
  getFirst10DaysOfDhulHijjah,
  getAshura,
  getRamadanPreparationWindow,
  hijriToGregorianDate,
  ISLAMIC_MONTHS,
} from "./hijri";
import { getMaghribTime } from "../prayer-times/prayer-times";

describe("spikes/hijri: Bangladesh Hijri Calendar & Lunar Milestones", () => {
  describe("1. Tentative Hijri Date Computation & Localization", () => {
    it("should compute accurate tentative Hijri date with English and Bangla month names", () => {
      // 2026-03-20 12:00:00 Asia/Dhaka is Shawwal 1, 1447 AH (Eid-ul-Fitr approx)
      const date = new Date("2026-03-20T06:00:00Z"); // 12:00 PM Dhaka
      const result = computeTentativeHijriDate(date);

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
      expect(() => computeTentativeHijriDate(date, { offsetDays: 2 })).toThrow(
        /Invalid offsetDays/,
      );
      expect(() => computeTentativeHijriDate(date, { offsetDays: -2 })).toThrow(
        /Invalid offsetDays/,
      );
    });

    it("should reject invalid Date objects with descriptive error", () => {
      expect(() => computeTentativeHijriDate(new Date("invalid-date"))).toThrow(
        /Invalid Date provided/,
      );
    });
  });

  describe("2. Integer Offsets (-1, 0, +1) for Bangladesh Moon Sighting Parity", () => {
    const testDate = new Date("2026-03-20T06:00:00Z"); // Midday in Dhaka

    it("should shift Hijri day backwards by 1 when offset is -1", () => {
      const baseline = computeTentativeHijriDate(testDate, { offsetDays: 0 });
      const minusOne = computeTentativeHijriDate(testDate, { offsetDays: -1 });

      // In Bangladesh, if crescent is sighted 1 day later than Saudi Arabia,
      // the local date is 1 day behind baseline.
      if (baseline.day > 1) {
        expect(minusOne.day).toBe(baseline.day - 1);
        expect(minusOne.month).toBe(baseline.month);
      } else {
        // Month boundary wrap (e.g. 1st Shawwal minus 1 -> 29th or 30th Ramadan)
        expect(minusOne.month).toBe(baseline.month - 1);
        expect(minusOne.day).toBeGreaterThanOrEqual(29);
      }
      expect(minusOne.offsetApplied).toBe(-1);
    });

    it("should shift Hijri day forward by 1 when offset is +1", () => {
      const baseline = computeTentativeHijriDate(testDate, { offsetDays: 0 });
      const plusOne = computeTentativeHijriDate(testDate, { offsetDays: 1 });

      if (baseline.day < 29) {
        expect(plusOne.day).toBe(baseline.day + 1);
        expect(plusOne.month).toBe(baseline.month);
      } else {
        // Month boundary rollover
        expect(plusOne.day).toBe(1);
      }
      expect(plusOne.offsetApplied).toBe(1);
    });
  });

  describe("3. Sunset / Maghrib Day Transition (Asia/Dhaka Time)", () => {
    it("should advance lunar day after Maghrib on the same Gregorian date", () => {
      // For Dhaka on 2026-03-20, Maghrib is approximately 18:11 Dhaka time (12:11 UTC)
      const gregorianDay = new Date("2026-03-20T00:00:00+06:00");
      const maghrib = getMaghribTime("Dhaka", gregorianDay);

      // Before Maghrib: 14:00 (2:00 PM) Dhaka time
      const beforeMaghrib = new Date(maghrib.getTime() - 2 * 3600 * 1000);
      const beforeResult = computeTentativeHijriDate(beforeMaghrib, {
        maghribTime: maghrib,
      });

      // After Maghrib: 19:30 (7:30 PM) Dhaka time on the same Gregorian day
      const afterMaghrib = new Date(maghrib.getTime() + 1.5 * 3600 * 1000);
      const afterResult = computeTentativeHijriDate(afterMaghrib, {
        maghribTime: maghrib,
      });

      expect(beforeResult.isAfterMaghrib).toBe(false);
      expect(afterResult.isAfterMaghrib).toBe(true);

      // In Islamic timekeeping, after Maghrib belongs to the NEXT lunar day
      if (beforeResult.day < 29) {
        expect(afterResult.day).toBe(beforeResult.day + 1);
        expect(afterResult.month).toBe(beforeResult.month);
      } else {
        expect(afterResult.day).toBe(1);
      }
    });
  });

  describe("4. Month Boundaries & Year Rollover", () => {
    it("should transition cleanly across month boundary from Sha'ban to Ramadan", () => {
      // 1st Ramadan 1447 is approx 2026-02-18
      const ramadanFirst = hijriToGregorianDate(1447, 9, 1);
      const shabanLast = new Date(ramadanFirst.getTime() - 86400000);

      const hShaban = computeTentativeHijriDate(shabanLast, {
        skipMaghribTransition: true,
      });
      const hRamadan = computeTentativeHijriDate(ramadanFirst, {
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
      // 1st Muharram 1448 is approx 2026-06-16
      const muharramFirst = hijriToGregorianDate(1448, 1, 1);
      const dhulHijjahLast = new Date(muharramFirst.getTime() - 86400000);

      const hEnd = computeTentativeHijriDate(dhulHijjahLast, {
        skipMaghribTransition: true,
      });
      const hNewYear = computeTentativeHijriDate(muharramFirst, {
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

    it("should reject invalid month or day bounds", () => {
      expect(() => hijriToGregorianDate(1447, 0, 1)).toThrow(
        /Invalid hijriMonth/,
      );
      expect(() => hijriToGregorianDate(1447, 13, 1)).toThrow(
        /Invalid hijriMonth/,
      );
      expect(() => hijriToGregorianDate(1447, 1, 0)).toThrow(
        /Invalid hijriDay/,
      );
      expect(() => hijriToGregorianDate(1447, 1, 31)).toThrow(
        /Invalid hijriDay/,
      );
    });
  });

  describe("5. 12th of Lunar Month After Maghrib", () => {
    it("should compute exact 12th of Rabi' al-Awwal (Eid-e-Miladunnabi)", () => {
      const res = getTwelfthOfLunarMonth(1447, 3, 0, "Dhaka");

      expect(res.hijriYear).toBe(1447);
      expect(res.hijriMonth).toBe(3);
      expect(res.hijriDay).toBe(12);
      expect(res.monthNameEn).toBe("Rabi' al-Awwal");
      expect(res.monthNameBn).toBe("রবিউল আউয়াল");

      // Verify that 12th begins at Maghrib on the preceding evening
      expect(res.maghribStart.getTime()).toBeLessThan(
        res.gregorianDate.getTime(),
      );
      // And ends at Maghrib on the 12th evening
      expect(res.maghribEnd.getTime()).toBeGreaterThan(
        res.gregorianDate.getTime(),
      );

      // Verify that after maghribStart, the date evaluates to 12th
      const testEve = new Date(res.maghribStart.getTime() + 10 * 60 * 1000); // 10 mins after sunset
      const hijriCheck = computeTentativeHijriDate(testEve, {
        maghribTime: res.maghribStart,
      });
      expect(hijriCheck.day).toBe(12);
      expect(hijriCheck.month).toBe(3);
      expect(hijriCheck.isAfterMaghrib).toBe(true);
    });

    it("should compute 12th for any requested lunar month (e.g. Ramadan, Shawwal)", () => {
      const r12 = getTwelfthOfLunarMonth(1447, 9, 0, "Dhaka");
      expect(r12.hijriMonth).toBe(9);
      expect(r12.monthNameEn).toBe("Ramadan");
      expect(r12.hijriDay).toBe(12);

      const s12 = getTwelfthOfLunarMonth(1447, 10, 0, "Dhaka");
      expect(s12.hijriMonth).toBe(10);
      expect(s12.monthNameEn).toBe("Shawwal");
      expect(s12.hijriDay).toBe(12);
    });

    it("should verify isTwelfthOfLunarMonth helper accurately reflects Maghrib transition", () => {
      const res = getTwelfthOfLunarMonth(1447, 9, 0, "Dhaka");
      const beforeStart = new Date(res.maghribStart.getTime() - 5 * 60 * 1000);
      const duringTwelfth = new Date(
        res.maghribStart.getTime() + 15 * 60 * 1000,
      );
      const afterEnd = new Date(res.maghribEnd.getTime() + 5 * 60 * 1000);

      expect(isTwelfthOfLunarMonth(beforeStart)).toBe(false);
      expect(isTwelfthOfLunarMonth(duringTwelfth)).toBe(true);
      expect(isTwelfthOfLunarMonth(afterEnd)).toBe(false);
    });
  });

  describe("6. First 10 Days of Dhul-Hijjah & Day of Arafah", () => {
    it("should return exactly 10 sequential days spanning Dhul-Hijjah 1 to 10", () => {
      const dh = getFirst10DaysOfDhulHijjah(1447, 0, "Dhaka");

      expect(dh.hijriYear).toBe(1447);
      expect(dh.days.length).toBe(10);

      // Verify sequence of days 1 to 10
      for (let i = 0; i < 10; i++) {
        expect(dh.days[i].hijriDay).toBe(i + 1);
        expect(dh.days[i].maghribStart.getTime()).toBeLessThan(
          dh.days[i].maghribEnd.getTime(),
        );
      }

      // Day 8 is Yawm at-Tarwiyah
      expect(dh.days[7].isTarwiyah).toBe(true);
      expect(dh.days[7].titleEn).toContain("Tarwiyah");
      expect(dh.days[7].titleBn).toContain("তারবিয়াহ");

      // Day 9 is Day of Arafah
      expect(dh.days[8].isArafah).toBe(true);
      expect(dh.days[8].titleEn).toContain("Arafah");
      expect(dh.days[8].titleBn).toContain("আরাফার দিন");
      expect(dh.arafahDate.getTime()).toBe(dh.days[8].gregorianDate.getTime());

      // Day 10 is Eid-ul-Adha
      expect(dh.days[9].isEid).toBe(true);
      expect(dh.days[9].titleEn).toContain("Eid-ul-Adha");
      expect(dh.days[9].titleBn).toContain("ঈদুল আজহা");
      expect(dh.eidDate.getTime()).toBe(dh.days[9].gregorianDate.getTime());

      // Total range starts at 1st Maghrib and ends at 10th Maghrib
      expect(dh.startDate.getTime()).toBe(dh.days[0].maghribStart.getTime());
      expect(dh.endDate.getTime()).toBe(dh.days[9].maghribEnd.getTime());
    });
  });

  describe("7. Ashura (10th of Muharram) & Tasu'a Fasting Window", () => {
    it("should calculate exact 10th of Muharram with 9th of Muharram companion", () => {
      const ashura = getAshura(1448, 0, "Dhaka");

      expect(ashura.hijriYear).toBe(1448);
      expect(ashura.day).toBe(10);

      // Tasu'a is 1 day before Ashura
      const dayDiffMs =
        ashura.ashuraDate.getTime() - ashura.tasuaDate.getTime();
      expect(dayDiffMs).toBe(86400000);

      // Verify fasting window bounds
      expect(ashura.recommendedFastingWindow.startDate.getTime()).toBe(
        getMaghribTime(
          "Dhaka",
          new Date(ashura.tasuaDate.getTime() - 86400000),
        ).getTime(),
      );
      expect(ashura.recommendedFastingWindow.endDate.getTime()).toBe(
        ashura.maghribEnd.getTime(),
      );
      expect(ashura.recommendedFastingWindow.descriptionBn).toContain("আশুরার");

      // Verify prayer timings for Suhoor cutoff (Fajr) and Iftar (Maghrib)
      expect(ashura.recommendedFastingWindow.tasuaFajr.getTime()).toBeLessThan(
        ashura.recommendedFastingWindow.ashuraMaghrib.getTime(),
      );
      expect(
        Number.isNaN(ashura.recommendedFastingWindow.tasuaFajr.getTime()),
      ).toBe(false);
      expect(
        Number.isNaN(ashura.recommendedFastingWindow.ashuraMaghrib.getTime()),
      ).toBe(false);
    });
  });

  describe("8. Ramadan Preparation Window", () => {
    it("should calculate preparation window from mid-Sha'ban to Ramadan sighting eve", () => {
      const prep = getRamadanPreparationWindow(1447, 0, 15, "Dhaka");

      expect(prep.hijriYear).toBe(1447);
      expect(prep.totalWindowDays).toBe(15);

      // Window starts 15 days before 1st Ramadan
      const diffDays = Math.round(
        (prep.ramadanFirstDay.getTime() - prep.windowStartDate.getTime()) /
          86400000,
      );
      expect(diffDays).toBe(15);

      // Window ends on sighting eve
      expect(prep.windowEndDate.getTime()).toBe(
        new Date(prep.ramadanFirstDay.getTime() - 86400000).getTime(),
      );

      // Taraweeh begins at Maghrib of the sighting night
      expect(prep.taraweehFirstNight.getTime()).toBe(
        getMaghribTime("Dhaka", prep.ramadanSightingEve).getTime(),
      );

      // Verify all 4 preparation campaign milestones exist
      expect(prep.milestones.length).toBe(4);
      const keys = prep.milestones.map((m) => m.actionKey);
      expect(keys).toContain("CAMPAIGN_LAUNCH");
      expect(keys).toContain("VOLUNTEER_FINALIZATION");
      expect(keys).toContain("KHUTBA_COORDINATION");
      expect(keys).toContain("CRESCENT_SIGHTING");

      for (const m of prep.milestones) {
        expect(m.titleBn.length).toBeGreaterThan(0);
        expect(Number.isNaN(m.gregorianDate.getTime())).toBe(false);
      }
    });
  });
});
