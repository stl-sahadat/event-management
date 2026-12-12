// Test Suite: PrayerTimesService & PrayerTimesController
// Purpose: Verify astronomical Asr and Maghrib calculations, Hanafi vs Shafi'i madhab,
//          Maghrib +2 min buffer (Ihtiyat), 64-district coordinates, BBS GeoUnit ID lookup,
//          IFB offset comparison, and admin overrides persistence with audit logging.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { PrayerTimesService } from "../prayer-times.service";
import { PrayerTimesController } from "../prayer-times.controller";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuditService } from "../../../audit/audit.service";
import { BANGLADESH_DISTRICTS, findDistrict } from "../districts";

describe("PrayerTimesService & PrayerTimesController", () => {
  let prisma: PrismaService;
  let audit: AuditService;
  let service: PrayerTimesService;
  let controller: PrayerTimesController;

  const equinoxDate = new Date("2026-03-20T06:00:00Z"); // 12:00 PM Asia/Dhaka

  beforeEach(() => {
    prisma = {
      setting: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
    } as any;
    audit = {
      logAction: vi.fn(),
    } as any;

    service = new PrayerTimesService(prisma, audit);
    controller = new PrayerTimesController(service);
  });

  describe("1. Dhaka Baseline Calculations & Formatting", () => {
    it("should calculate valid prayer times for Dhaka with Karachi method and Hanafi madhab", () => {
      const result = service.getPrayerTimesForDistrict("Dhaka", equinoxDate);

      expect(result.metadata.district).toBe("Dhaka");
      expect(result.metadata.method).toBe("Karachi");
      expect(result.metadata.madhab).toBe("Hanafi");
      expect(result.metadata.timeZone).toBe("Asia/Dhaka");
      expect(result.metadata.maghribIhtiyatMinutes).toBe(2);

      // Chronological order verification
      expect(result.fajr.getTime()).toBeLessThan(result.sunrise.getTime());
      expect(result.sunrise.getTime()).toBeLessThan(result.dhuhr.getTime());
      expect(result.dhuhr.getTime()).toBeLessThan(result.asr.getTime());
      expect(result.asr.getTime()).toBeLessThan(result.maghrib.getTime());
      expect(result.maghrib.getTime()).toBeLessThan(result.isha.getTime());

      // Formatted times in Asia/Dhaka
      expect(result.formatted.dhuhr).toMatch(/^12:0[0-9]$/);
      expect(result.formatted.asr).toMatch(/^16:2[0-9]$/);
      expect(result.formatted.maghrib).toMatch(/^18:1[0-9]$/);
    });

    it("should apply precautionary buffer (Ihtiyat) to Maghrib by default (+2 min)", () => {
      const withBuffer = service.getPrayerTimesForDistrict(
        "Dhaka",
        equinoxDate,
        {
          maghribIhtiyatMinutes: 2,
        },
      );
      const zeroBuffer = service.getPrayerTimesForDistrict(
        "Dhaka",
        equinoxDate,
        {
          maghribIhtiyatMinutes: 0,
        },
      );

      const diffMs =
        withBuffer.maghrib.getTime() - zeroBuffer.maghrib.getTime();
      expect(diffMs).toBe(2 * 60 * 1000);
    });

    it("should return exact helper values from getAsrTime and getMaghribTime", () => {
      const asr = service.getAsrTime("Dhaka", equinoxDate);
      const maghrib = service.getMaghribTime("Dhaka", equinoxDate);

      expect(asr).toBeInstanceOf(Date);
      expect(maghrib).toBeInstanceOf(Date);
      expect(asr.getTime()).toBeLessThan(maghrib.getTime());
    });
  });

  describe("2. Asr Madhab: Hanafi (Mithlayn) vs Shafi'i (Mithl)", () => {
    it("should calculate Hanafi Asr strictly later than Shafi'i Asr by 40-75 minutes", () => {
      const hanafiTimes = service.getPrayerTimesForDistrict(
        "Dhaka",
        equinoxDate,
        {
          madhab: "Hanafi",
        },
      );
      const shafiiTimes = service.getPrayerTimesForDistrict(
        "Dhaka",
        equinoxDate,
        {
          madhab: "Shafii",
        },
      );

      const diffMinutes =
        (hanafiTimes.asr.getTime() - shafiiTimes.asr.getTime()) / 60000;

      expect(diffMinutes).toBeGreaterThan(40);
      expect(diffMinutes).toBeLessThan(75);
    });
  });

  describe("3. 64-District Resolution & BBS GeoUnit ID Lookup", () => {
    it("should contain all 64 districts in registry", () => {
      const all = service.getAllDistricts();
      expect(Object.keys(all).length).toBe(64);
    });

    it("should resolve districts by BBS GeoUnit ID (e.g. BD3026 for Dhaka)", () => {
      const dhaka = findDistrict("BD3026");
      expect(dhaka?.name).toBe("Dhaka");

      const ctg = findDistrict("BD2015");
      expect(ctg?.name).toBe("Chittagong");

      const sylhet = findDistrict("BD6091");
      expect(sylhet?.name).toBe("Sylhet");
    });

    it("should resolve districts by 2018 official renames (Chattogram, Cumilla, Bogura, etc.)", () => {
      expect(findDistrict("Chattogram")?.name).toBe("Chittagong");
      expect(findDistrict("Cumilla")?.name).toBe("Comilla");
      expect(findDistrict("Barishal")?.name).toBe("Barisal");
      expect(findDistrict("Jashore")?.name).toBe("Jessore");
      expect(findDistrict("Bogura")?.name).toBe("Bogra");
      expect(findDistrict("Netrakona")?.name).toBe("Netrokona");
    });

    it("should resolve districts by Bengali name with Unicode NFC/NFD handling", () => {
      expect(findDistrict("ঢাকা")?.name).toBe("Dhaka");
      expect(findDistrict("চট্টগ্রাম")?.name).toBe("Chittagong");
      expect(findDistrict("সিলেট")?.name).toBe("Sylhet");
      expect(findDistrict("বগুড়া")?.name).toBe("Bogra");
    });

    it("should resolve districts with ZWJ, ZWNJ, and composite Unicode accents", () => {
      // Dhaka with ZWNJ (\u200C) and ZWJ (\u200D)
      expect(findDistrict("ঢ\u200Cাকা")?.name).toBe("Dhaka");
      expect(findDistrict("ঢ\u200Dাকা")?.name).toBe("Dhaka");
      // Chattogram with ZWJ in conjunct
      expect(findDistrict("চট্ট\u200Dগ্রাম")?.name).toBe("Chittagong");
    });

    it("should resolve districts with English/Bangla district/জেলা suffixes and aliases", () => {
      expect(findDistrict("Dhaka District")?.name).toBe("Dhaka");
      expect(findDistrict("ঢাকা জেলা")?.name).toBe("Dhaka");
      expect(findDistrict("B.Baria")?.name).toBe("Brahmanbaria");
      expect(findDistrict("Cox Bazar")?.name).toBe("Cox's Bazar");
    });

    it("should maintain geographic sunset progression (Eastern districts sunset earlier than Western)", () => {
      const sylhet = service.getMaghribTime("Sylhet", equinoxDate);
      const dhaka = service.getMaghribTime("Dhaka", equinoxDate);
      const rajshahi = service.getMaghribTime("Rajshahi", equinoxDate);

      // East (Sylhet) < Central (Dhaka) < West (Rajshahi)
      expect(sylhet.getTime()).toBeLessThan(dhaka.getTime());
      expect(dhaka.getTime()).toBeLessThan(rajshahi.getTime());
    });

    it("should match IFB table offset within 2 minutes for divisional headquarters", () => {
      const hqs = ["Chittagong", "Sylhet", "Rajshahi", "Khulna", "Barisal"];
      for (const hq of hqs) {
        const comp = service.compareCalculationWithIfbTable(hq, equinoxDate);
        expect(Math.abs(comp.deltaMinutes.asr)).toBeLessThanOrEqual(2);
        expect(Math.abs(comp.deltaMinutes.maghrib)).toBeLessThanOrEqual(2);
      }
    });
  });

  describe("4. Admin Overrides Persistence & Audit Logging", () => {
    it("should load overrides from database Setting table and apply them to district times", async () => {
      const mockOverrides = {
        globalIhtiyatMinutes: 3,
        districts: {
          dhaka: {
            asrOffsetMinutes: 5,
            maghribOffsetMinutes: -2,
            reason: "Local mosque committee adjustment",
          },
        },
      };

      (prisma.setting.findUnique as any).mockResolvedValue({
        key: "prayer_time_overrides",
        value: JSON.stringify(mockOverrides),
      });

      const res = await service.getPrayerTimesForDistrictWithOverrides(
        "Dhaka",
        equinoxDate,
      );

      expect(res.metadata.adminOverrideApplied).toBe(true);
      expect(res.metadata.overrideDetails?.reason).toBe(
        "Local mosque committee adjustment",
      );
      expect(res.metadata.maghribIhtiyatMinutes).toBe(3);
    });

    it("should save admin overrides to Setting table and record audit log", async () => {
      const overrides = {
        globalIhtiyatMinutes: 4,
        districts: {
          sylhet: {
            maghribOffsetMinutes: 1,
            reason: "Ramadan moon sighting adjustment",
          },
        },
      };

      (prisma.setting.upsert as any).mockResolvedValue({
        key: "prayer_time_overrides",
        value: JSON.stringify(overrides),
      });

      await service.setPrayerTimeOverrides(
        overrides,
        "admin-user-42",
        "Updated Ihtiyat for Ramadan",
      );

      expect(prisma.setting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: "prayer_time_overrides" },
        }),
      );
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-user-42",
        "SET_PRAYER_TIME_OVERRIDES",
        expect.objectContaining({ reason: "Updated Ihtiyat for Ramadan" }),
      );
    });
  });

  describe("5. PrayerTimesController Endpoints", () => {
    it("should return district prayer times via controller GET /admin/prayer-times", async () => {
      (prisma.setting.findUnique as any).mockResolvedValue(null);

      const res = await controller.getPrayerTimes(
        "Chittagong",
        "2026-03-20T06:00:00Z",
        "Hanafi",
      );
      expect(res.metadata.district).toBe("Chittagong");
      expect(res.formatted.maghrib).toBeDefined();
      expect(res.formatted.asr).toBeDefined();
    });

    it("should reject invalid date strings with BadRequestException", async () => {
      await expect(
        controller.getPrayerTimes("Dhaka", "not-a-valid-date"),
      ).rejects.toThrow(/Invalid date provided/);
    });

    it("should return all 64 districts via controller GET /admin/prayer-times/districts", async () => {
      const res = await controller.listDistricts();
      expect(res.total).toBe(64);
      expect(res.districts.length).toBe(64);
    });

    it("should update overrides via controller PUT /admin/prayer-times/overrides", async () => {
      (prisma.setting.upsert as any).mockResolvedValue({
        key: "prayer_time_overrides",
        value: "{}",
      });

      const req = { user: { id: "admin-1" } };
      const body = {
        config: { globalIhtiyatMinutes: 3 },
        reason: "Test adjustment",
      };

      const res = await controller.updateOverrides(body, req);
      expect(res.globalIhtiyatMinutes).toBe(3);
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-1",
        "SET_PRAYER_TIME_OVERRIDES",
        expect.anything(),
      );
    });
  });
});
