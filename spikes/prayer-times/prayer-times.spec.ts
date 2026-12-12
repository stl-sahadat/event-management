// Test Suite: Bangladesh Prayer Times Spike
// Purpose: Verify Asr and Maghrib calculation accuracy, district coordinate resolution,
//          Hanafi juristic shadow factor, seasonal solstice variations, and IFB table parity.

import { describe, it, expect } from "vitest";
import {
  getPrayerTimesForCoordinates,
  getPrayerTimesForDistrict,
  getAsrTime,
  getMaghribTime,
  getPrayerTimesViaIfbOffset,
  compareCalculationWithIfbTable,
  formatDhakaTime,
} from "./prayer-times";
import { BANGLADESH_DISTRICTS, findDistrict } from "./districts";

describe("spikes/prayer-times: Bangladesh Asr & Maghrib Times", () => {
  const dhakaEquinoxDate = new Date("2026-03-20T06:00:00Z"); // March 20, 2026

  describe("1. Dhaka Baseline Calculations", () => {
    it("should calculate valid prayer times for Dhaka on spring equinox", () => {
      const result = getPrayerTimesForDistrict("Dhaka", dhakaEquinoxDate);

      expect(result.metadata.district).toBe("Dhaka");
      expect(result.metadata.method).toBe("Karachi");
      expect(result.metadata.madhab).toBe("Hanafi");
      expect(result.metadata.timeZone).toBe("Asia/Dhaka");

      // Verify all timestamps are valid Date objects in ascending chronological order
      expect(result.fajr.getTime()).toBeLessThan(result.sunrise.getTime());
      expect(result.sunrise.getTime()).toBeLessThan(result.dhuhr.getTime());
      expect(result.dhuhr.getTime()).toBeLessThan(result.asr.getTime());
      expect(result.asr.getTime()).toBeLessThan(result.maghrib.getTime());
      expect(result.maghrib.getTime()).toBeLessThan(result.isha.getTime());

      // In March, in Dhaka (UTC+6):
      // Dhuhr is around ~12:05-12:10, Asr ~16:25-16:35, Maghrib ~18:05-18:15
      expect(result.formatted.dhuhr).toMatch(/^12:0[0-9]$/);
      expect(result.formatted.asr).toMatch(/^16:2[0-9]$/);
      expect(result.formatted.maghrib).toMatch(/^18:1[0-9]$/);
    });

    it("should add precautionary buffer (Ihtiyat) to Maghrib", () => {
      const withBuffer = getPrayerTimesForDistrict("Dhaka", dhakaEquinoxDate, {
        maghribIhtiyatMinutes: 2,
      });
      const withoutBuffer = getPrayerTimesForDistrict(
        "Dhaka",
        dhakaEquinoxDate,
        {
          maghribIhtiyatMinutes: 0,
        },
      );

      const diffMs =
        withBuffer.maghrib.getTime() - withoutBuffer.maghrib.getTime();
      expect(diffMs).toBe(2 * 60 * 1000);
    });
  });

  describe("2. Asr Calculation: Hanafi (Mithlayn) vs Shafi'i (Mithl)", () => {
    it("should calculate Hanafi Asr strictly later than Shafi'i Asr", () => {
      const hanafiTimes = getPrayerTimesForDistrict("Dhaka", dhakaEquinoxDate, {
        madhab: "Hanafi",
      });
      const shafiiTimes = getPrayerTimesForDistrict("Dhaka", dhakaEquinoxDate, {
        madhab: "Shafii",
      });

      // Hanafi Asr (shadow factor = 2) occurs significantly later than Shafi'i (shadow factor = 1)
      const diffMinutes =
        (hanafiTimes.asr.getTime() - shafiiTimes.asr.getTime()) / 60000;

      // Typically ~45 to 60 minutes later in Dhaka
      expect(diffMinutes).toBeGreaterThan(40);
      expect(diffMinutes).toBeLessThan(75);
      expect(hanafiTimes.asr.getTime()).toBeGreaterThan(
        shafiiTimes.asr.getTime(),
      );
    });

    it("should return correct Asr Date via helper getAsrTime", () => {
      const asrHanafi = getAsrTime("Dhaka", dhakaEquinoxDate, "Hanafi");
      const asrShafii = getAsrTime("Dhaka", dhakaEquinoxDate, "Shafii");

      expect(asrHanafi.getTime()).toBeGreaterThan(asrShafii.getTime());
    });
  });

  describe("3. Geographic Variations Across Bangladesh Districts", () => {
    it("should calculate earlier Maghrib in eastern districts (Sylhet, Chittagong)", () => {
      const dhaka = getPrayerTimesForDistrict("Dhaka", dhakaEquinoxDate);
      const sylhet = getPrayerTimesForDistrict("Sylhet", dhakaEquinoxDate);
      const chittagong = getPrayerTimesForDistrict(
        "Chittagong",
        dhakaEquinoxDate,
      );

      // Sylhet is east of Dhaka -> sunset is earlier
      expect(sylhet.maghrib.getTime()).toBeLessThan(dhaka.maghrib.getTime());

      // Chittagong is east of Dhaka -> sunset is earlier
      expect(chittagong.maghrib.getTime()).toBeLessThan(
        dhaka.maghrib.getTime(),
      );
    });

    it("should calculate later Maghrib in western districts (Rajshahi, Satkhira)", () => {
      const dhaka = getPrayerTimesForDistrict("Dhaka", dhakaEquinoxDate);
      const rajshahi = getPrayerTimesForDistrict("Rajshahi", dhakaEquinoxDate);
      const satkhira = getPrayerTimesForDistrict("Satkhira", dhakaEquinoxDate);

      // Rajshahi is west of Dhaka -> sunset is later
      expect(rajshahi.maghrib.getTime()).toBeGreaterThan(
        dhaka.maghrib.getTime(),
      );

      // Satkhira is west of Dhaka -> sunset is later
      expect(satkhira.maghrib.getTime()).toBeGreaterThan(
        dhaka.maghrib.getTime(),
      );
    });

    it("should maintain east-to-west sunset sequence across Bangladesh", () => {
      const sylhet = getMaghribTime("Sylhet", dhakaEquinoxDate);
      const dhaka = getMaghribTime("Dhaka", dhakaEquinoxDate);
      const rajshahi = getMaghribTime("Rajshahi", dhakaEquinoxDate);

      // Sequence: Sylhet sunset < Dhaka sunset < Rajshahi sunset
      expect(sylhet.getTime()).toBeLessThan(dhaka.getTime());
      expect(dhaka.getTime()).toBeLessThan(rajshahi.getTime());
    });
  });

  describe("4. 64 Districts Coverage & Integrity", () => {
    it("should contain exactly 64 distinct districts in BANGLADESH_DISTRICTS", () => {
      const districtKeys = Object.keys(BANGLADESH_DISTRICTS);
      expect(districtKeys.length).toBe(64);
    });

    it("should compute valid prayer times without NaN for every single one of the 64 districts", () => {
      for (const [key, info] of Object.entries(BANGLADESH_DISTRICTS)) {
        const result = getPrayerTimesForDistrict(key, dhakaEquinoxDate);

        expect(result.metadata.district).toBe(info.name);
        expect(Number.isNaN(result.fajr.getTime())).toBe(false);
        expect(Number.isNaN(result.asr.getTime())).toBe(false);
        expect(Number.isNaN(result.maghrib.getTime())).toBe(false);

        expect(result.formatted.asr).toMatch(/^\d{2}:\d{2}$/);
        expect(result.formatted.maghrib).toMatch(/^\d{2}:\d{2}$/);
      }
    });

    it("should fallback gracefully to Dhaka coordinates if unknown district is passed", () => {
      const result = getPrayerTimesForDistrict(
        "NonExistentDistrict",
        dhakaEquinoxDate,
      );
      expect(result.metadata.latitude).toBeCloseTo(23.8103, 3);
      expect(result.metadata.longitude).toBeCloseTo(90.4125, 3);
    });

    it("should find districts by Bengali name and handle Unicode NFC/NFD variations", () => {
      const d1 = findDistrict("সিলেট");
      expect(d1?.name).toBe("Sylhet");

      const d2 = findDistrict("চট্টগ্রাম");
      expect(d2?.name).toBe("Chittagong");

      const d3 = findDistrict("খুলনা");
      expect(d3?.name).toBe("Khulna");

      // Decomposed nukta and spelling variants from administrative records
      const dPatuakhali = findDistrict("পটুয়াখালী");
      expect(dPatuakhali?.name).toBe("Patuakhali");

      const dBogra = findDistrict("বগুড়া");
      expect(dBogra?.name).toBe("Bogra");

      const dBrahmanbaria = findDistrict("ব্রাহ্মণবাড়ীয়া");
      expect(dBrahmanbaria?.name).toBe("Brahmanbaria");
    });

    it("should resolve districts by 2018 official government English renames", () => {
      expect(findDistrict("Chattogram")?.name).toBe("Chittagong");
      expect(findDistrict("Barishal")?.name).toBe("Barisal");
      expect(findDistrict("Cumilla")?.name).toBe("Comilla");
      expect(findDistrict("Jashore")?.name).toBe("Jessore");
      expect(findDistrict("Bogura")?.name).toBe("Bogra");
      expect(findDistrict("Netrakona")?.name).toBe("Netrokona");
      expect(findDistrict("Chapainababganj")?.name).toBe("Chapai Nawabganj");
      expect(findDistrict("Nawabganj")?.name).toBe("Chapai Nawabganj");
    });

    it("should resolve districts by official BBS GeoUnit ID (e.g. Profile.districtId)", () => {
      expect(findDistrict("BD3026")?.name).toBe("Dhaka");
      expect(findDistrict("BD2015")?.name).toBe("Chittagong");
      expect(findDistrict("BD6091")?.name).toBe("Sylhet");
      expect(findDistrict("BD1006")?.name).toBe("Barisal");
      expect(findDistrict("bd3026")?.name).toBe("Dhaka");
    });

    it("should resolve 100% of all 64 districts in prisma/data/hierarchy.json across English, Bengali, and GeoUnit ID", () => {
      const fs = require("fs");
      const path = require("path");
      const hierarchyPath = path.resolve(
        __dirname,
        "../../prisma/data/hierarchy.json",
      );
      const data = JSON.parse(fs.readFileSync(hierarchyPath, "utf-8")).data;

      for (const div of data) {
        for (const d of div.district) {
          const matchEn = findDistrict(d.name.en);
          const matchBn = findDistrict(d.name.local);
          const matchId = findDistrict(d.id);

          expect(matchEn).toBeDefined();
          expect(matchBn).toBeDefined();
          expect(matchId).toBeDefined();
          expect(matchEn?.id).toBe(d.id);
          expect(matchBn?.id).toBe(d.id);
          expect(matchId?.id).toBe(d.id);
        }
      }
    });
  });

  describe("5. Seasonal Solstice Shifts (Summer vs Winter)", () => {
    it("should reflect summer solstice (late Maghrib ~18:50) vs winter solstice (early Maghrib ~17:15) in Dhaka", () => {
      const summerSolstice = new Date("2026-06-21T06:00:00Z"); // June 21
      const winterSolstice = new Date("2026-12-21T06:00:00Z"); // December 21

      const summerTimes = getPrayerTimesForDistrict("Dhaka", summerSolstice);
      const winterTimes = getPrayerTimesForDistrict("Dhaka", winterSolstice);

      // In summer, days are long: Maghrib is around 18:50
      expect(summerTimes.formatted.maghrib).toMatch(/^18:5[0-9]$/);

      // In winter, days are short: Maghrib is around 17:15-17:20
      expect(winterTimes.formatted.maghrib).toMatch(/^17:1[5-9]$|^17:2[0-5]$/);

      // Difference in sunset between summer and winter is ~1.5 hours (>80 minutes)
      const diffMinutes =
        (summerTimes.maghrib.getTime() -
          new Date(summerSolstice.toDateString()).getTime()) /
          60000 -
        (winterTimes.maghrib.getTime() -
          new Date(winterSolstice.toDateString()).getTime()) /
          60000;

      // Summer sunset is noticeably later in clock time
      const summerMinutes =
        summerTimes.maghrib.getUTCHours() * 60 +
        summerTimes.maghrib.getUTCMinutes();
      const winterMinutes =
        winterTimes.maghrib.getUTCHours() * 60 +
        winterTimes.maghrib.getUTCMinutes();
      expect(summerMinutes - winterMinutes).toBeGreaterThan(80);
    });
  });

  describe("6. Parity with Islamic Foundation Bangladesh (IFB) Offset Table", () => {
    it("should compare within 2 minutes of IFB published offsets for all divisional headquarters", () => {
      const divisionalHQs = [
        "Chittagong",
        "Sylhet",
        "Rajshahi",
        "Khulna",
        "Barisal",
        "Rangpur",
        "Mymensingh",
      ];

      for (const hq of divisionalHQs) {
        const comparison = compareCalculationWithIfbTable(hq, dhakaEquinoxDate);

        // Absolute delta between astronomical calculation and IFB table offset must be <= 2 minutes
        expect(Math.abs(comparison.deltaMinutes.asr)).toBeLessThanOrEqual(2);
        expect(Math.abs(comparison.deltaMinutes.maghrib)).toBeLessThanOrEqual(
          2,
        );
      }
    });
  });
});
