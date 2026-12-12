// Module: Bangladesh Prayer Times Engine Service
// Purpose: Authoritative Asr and Maghrib calculations for Bangladesh using astronomical library (Adhan)
//          with Karachi method, Hanafi madhab, +2 min Maghrib buffer (Ihtiyat), 64-district coordinates,
//          and database-backed admin overrides.
// Key Features: Hanafi/Shafi'i Asr, Asia/Dhaka timezone, BBS GeoUnit ID lookup, IFB parity, audit logging.

import { Injectable, Logger } from "@nestjs/common";
import * as adhan from "adhan";
import { BANGLADESH_DISTRICTS, DistrictInfo, findDistrict } from "./districts";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../audit/audit.service";

export type JuristicSchool = "Hanafi" | "Shafii";

export interface PrayerTimesOptions {
  madhab?: JuristicSchool;
  /**
   * Precautionary buffer added to Maghrib (sunset) in minutes (Ihtiyat).
   * Islamic Foundation Bangladesh (IFB) calendars traditionally incorporate
   * a 2-3 minute buffer after geometric sunset. Default: 2 minutes.
   */
  maghribIhtiyatMinutes?: number;
  timeZone?: string;
  applyAdminOverrides?: boolean;
}

export interface PrayerTimesFormatted {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface PrayerTimesResult {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
  formatted: PrayerTimesFormatted;
  metadata: {
    district?: string;
    division?: string;
    districtId?: string;
    latitude: number;
    longitude: number;
    method: "Karachi";
    madhab: JuristicSchool;
    maghribIhtiyatMinutes: number;
    timeZone: string;
    source: "astronomical-adhan" | "ifb-table-offset";
    adminOverrideApplied?: boolean;
    overrideDetails?: DistrictPrayerOverride;
  };
}

export interface DistrictPrayerOverride {
  asrOffsetMinutes?: number; // Adjust Asr time by +/- N minutes
  maghribOffsetMinutes?: number; // Adjust Maghrib time by +/- N minutes
  maghribIhtiyatMinutes?: number; // Custom ihtiyat buffer
  fixedTimes?: {
    asr?: string; // "HH:mm" in Asia/Dhaka
    maghrib?: string; // "HH:mm" in Asia/Dhaka
  };
  reason?: string;
}

export interface PrayerTimeOverridesConfig {
  globalIhtiyatMinutes?: number;
  defaultMadhab?: JuristicSchool;
  districts?: Record<string, DistrictPrayerOverride>;
}

const DEFAULT_TIMEZONE = "Asia/Dhaka";
const DHAKA_DEFAULT_COORDS = { latitude: 23.8103, longitude: 90.4125 };

@Injectable()
export class PrayerTimesService {
  private readonly logger = new Logger(PrayerTimesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Format a Date object as HH:mm in Asia/Dhaka time.
   */
  formatDhakaTime(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  }

  /**
   * Build calculation parameters using University of Islamic Sciences, Karachi method,
   * which is standard across Bangladesh and the Indian subcontinent (18° Fajr, 18° Isha).
   */
  getBangladeshCalculationParams(
    madhab: JuristicSchool = "Hanafi",
  ): adhan.CalculationParameters {
    const params = adhan.CalculationMethod.Karachi();
    params.madhab =
      madhab === "Hanafi" ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi;
    return params;
  }

  /**
   * Read stored admin prayer time overrides from database Setting table.
   */
  async getPrayerTimeOverrides(): Promise<PrayerTimeOverridesConfig> {
    try {
      const setting = await this.prisma.setting.findUnique({
        where: { key: "prayer_time_overrides" },
      });
      if (setting && setting.value) {
        return JSON.parse(setting.value);
      }
    } catch (err: any) {
      this.logger.warn(`Failed to read prayer_time_overrides: ${err.message}`);
    }
    return {};
  }

  /**
   * Save admin prayer time overrides and record an audit log.
   */
  async setPrayerTimeOverrides(
    config: PrayerTimeOverridesConfig,
    adminId?: string,
    reason?: string,
  ): Promise<PrayerTimeOverridesConfig> {
    const jsonStr = JSON.stringify(config);
    await this.prisma.setting.upsert({
      where: { key: "prayer_time_overrides" },
      create: { key: "prayer_time_overrides", value: jsonStr },
      update: { value: jsonStr },
    });

    if (adminId) {
      await this.audit.logAction(adminId, "SET_PRAYER_TIME_OVERRIDES", {
        config,
        reason,
      });
    }

    this.logger.log(`Prayer time overrides updated by ${adminId || "system"}`);
    return config;
  }

  /**
   * Compute prayer times for explicit geographic coordinates.
   */
  getPrayerTimesForCoordinates(
    coords: { latitude: number; longitude: number },
    date: Date = new Date(),
    options: PrayerTimesOptions = {},
  ): PrayerTimesResult {
    const madhab: JuristicSchool = options.madhab || "Hanafi";
    const ihtiyat = options.maghribIhtiyatMinutes ?? 2;
    const timeZone = options.timeZone || DEFAULT_TIMEZONE;

    const coordinates = new adhan.Coordinates(
      coords.latitude,
      coords.longitude,
    );
    const params = this.getBangladeshCalculationParams(madhab);

    const pt = new adhan.PrayerTimes(coordinates, date, params);

    // Apply precautionary buffer to Maghrib (Ihtiyat)
    const maghribWithIhtiyat = new Date(
      pt.maghrib.getTime() + ihtiyat * 60 * 1000,
    );

    return {
      fajr: pt.fajr,
      sunrise: pt.sunrise,
      dhuhr: pt.dhuhr,
      asr: pt.asr,
      maghrib: maghribWithIhtiyat,
      isha: pt.isha,
      formatted: {
        fajr: this.formatDhakaTime(pt.fajr, timeZone),
        sunrise: this.formatDhakaTime(pt.sunrise, timeZone),
        dhuhr: this.formatDhakaTime(pt.dhuhr, timeZone),
        asr: this.formatDhakaTime(pt.asr, timeZone),
        maghrib: this.formatDhakaTime(maghribWithIhtiyat, timeZone),
        isha: this.formatDhakaTime(pt.isha, timeZone),
      },
      metadata: {
        latitude: coords.latitude,
        longitude: coords.longitude,
        method: "Karachi",
        madhab,
        maghribIhtiyatMinutes: ihtiyat,
        timeZone,
        source: "astronomical-adhan",
      },
    };
  }

  /**
   * Compute prayer times for a Bangladesh district by name, key, or BBS GeoUnit ID.
   * Synchronously computes the astronomical baseline.
   */
  getPrayerTimesForDistrict(
    districtName: string,
    date: Date = new Date(),
    options: PrayerTimesOptions = {},
    override?: DistrictPrayerOverride,
  ): PrayerTimesResult {
    const district = findDistrict(districtName);
    const coords = district ? district.coordinates : DHAKA_DEFAULT_COORDS;

    const ihtiyat =
      override?.maghribIhtiyatMinutes ?? options.maghribIhtiyatMinutes ?? 2;

    const res = this.getPrayerTimesForCoordinates(coords, date, {
      ...options,
      maghribIhtiyatMinutes: ihtiyat,
    });

    if (district) {
      res.metadata.district = district.name;
      res.metadata.division = district.division;
      res.metadata.districtId = district.id;
    }

    // Apply any explicit admin overrides
    if (override) {
      res.metadata.adminOverrideApplied = true;
      res.metadata.overrideDetails = override;

      if (override.asrOffsetMinutes) {
        res.asr = new Date(
          res.asr.getTime() + override.asrOffsetMinutes * 60 * 1000,
        );
        res.formatted.asr = this.formatDhakaTime(
          res.asr,
          res.metadata.timeZone,
        );
      }
      if (override.maghribOffsetMinutes) {
        res.maghrib = new Date(
          res.maghrib.getTime() + override.maghribOffsetMinutes * 60 * 1000,
        );
        res.formatted.maghrib = this.formatDhakaTime(
          res.maghrib,
          res.metadata.timeZone,
        );
      }
      if (override.fixedTimes?.asr) {
        res.formatted.asr = override.fixedTimes.asr;
      }
      if (override.fixedTimes?.maghrib) {
        res.formatted.maghrib = override.fixedTimes.maghrib;
      }
    }

    return res;
  }

  /**
   * Async district computation that automatically loads and applies admin overrides from database.
   */
  async getPrayerTimesForDistrictWithOverrides(
    districtName: string,
    date: Date = new Date(),
    options: PrayerTimesOptions = {},
  ): Promise<PrayerTimesResult> {
    const overridesConfig = await this.getPrayerTimeOverrides();
    const district = findDistrict(districtName);
    const districtKey = district
      ? district.name.toLowerCase()
      : districtName.toLowerCase();
    const override = overridesConfig.districts?.[districtKey];

    const madhab = options.madhab || overridesConfig.defaultMadhab || "Hanafi";
    const ihtiyat =
      options.maghribIhtiyatMinutes ??
      overridesConfig.globalIhtiyatMinutes ??
      2;

    return this.getPrayerTimesForDistrict(
      districtName,
      date,
      { ...options, madhab, maghribIhtiyatMinutes: ihtiyat },
      override,
    );
  }

  /**
   * Convenience helper: Get exact Asr time for a given district or coordinates.
   */
  getAsrTime(
    target: string | { latitude: number; longitude: number } = "Dhaka",
    date: Date = new Date(),
    madhab: JuristicSchool = "Hanafi",
  ): Date {
    if (typeof target === "string") {
      return this.getPrayerTimesForDistrict(target, date, { madhab }).asr;
    }
    return this.getPrayerTimesForCoordinates(target, date, { madhab }).asr;
  }

  /**
   * Convenience helper: Get exact Maghrib (sunset) time for a given district or coordinates.
   */
  getMaghribTime(
    target: string | { latitude: number; longitude: number } = "Dhaka",
    date: Date = new Date(),
    maghribIhtiyatMinutes: number = 2,
  ): Date {
    if (typeof target === "string") {
      return this.getPrayerTimesForDistrict(target, date, {
        maghribIhtiyatMinutes,
      }).maghrib;
    }
    return this.getPrayerTimesForCoordinates(target, date, {
      maghribIhtiyatMinutes,
    }).maghrib;
  }

  /**
   * Compute prayer times using traditional IFB table offset relative to Dhaka.
   */
  getPrayerTimesViaIfbOffset(
    districtName: string,
    date: Date = new Date(),
    options: PrayerTimesOptions = {},
  ): PrayerTimesResult {
    const district = findDistrict(districtName);
    const offsetMinutes = district ? district.ifbOffsetMinutes : 0;
    const dhakaTimes = this.getPrayerTimesForDistrict("Dhaka", date, options);

    const applyOffset = (d: Date) =>
      new Date(d.getTime() + offsetMinutes * 60 * 1000);

    const fajr = applyOffset(dhakaTimes.fajr);
    const sunrise = applyOffset(dhakaTimes.sunrise);
    const dhuhr = applyOffset(dhakaTimes.dhuhr);
    const asr = applyOffset(dhakaTimes.asr);
    const maghrib = applyOffset(dhakaTimes.maghrib);
    const isha = applyOffset(dhakaTimes.isha);

    const timeZone = options.timeZone || DEFAULT_TIMEZONE;

    return {
      fajr,
      sunrise,
      dhuhr,
      asr,
      maghrib,
      isha,
      formatted: {
        fajr: this.formatDhakaTime(fajr, timeZone),
        sunrise: this.formatDhakaTime(sunrise, timeZone),
        dhuhr: this.formatDhakaTime(dhuhr, timeZone),
        asr: this.formatDhakaTime(asr, timeZone),
        maghrib: this.formatDhakaTime(maghrib, timeZone),
        isha: this.formatDhakaTime(isha, timeZone),
      },
      metadata: {
        district: district?.name || "Dhaka",
        division: district?.division || "Dhaka",
        districtId: district?.id,
        latitude:
          district?.coordinates.latitude || DHAKA_DEFAULT_COORDS.latitude,
        longitude:
          district?.coordinates.longitude || DHAKA_DEFAULT_COORDS.longitude,
        method: "Karachi",
        madhab: options.madhab || "Hanafi",
        maghribIhtiyatMinutes: options.maghribIhtiyatMinutes ?? 2,
        timeZone,
        source: "ifb-table-offset",
      },
    };
  }

  /**
   * Compare astronomical calculation against IFB table offset.
   */
  compareCalculationWithIfbTable(
    districtName: string,
    date: Date = new Date(),
    options: PrayerTimesOptions = {},
  ): {
    district: string;
    ifbOffsetMinutes: number;
    astronomical: { asr: string; maghrib: string };
    ifbTable: { asr: string; maghrib: string };
    deltaMinutes: { asr: number; maghrib: number };
  } {
    const district = findDistrict(districtName);
    if (!district) {
      throw new Error(`District "${districtName}" not found in 64 districts.`);
    }

    const astro = this.getPrayerTimesForDistrict(district.name, date, options);
    const ifb = this.getPrayerTimesViaIfbOffset(district.name, date, options);

    const deltaAsr = Math.round(
      (astro.asr.getTime() - ifb.asr.getTime()) / 60000,
    );
    const deltaMaghrib = Math.round(
      (astro.maghrib.getTime() - ifb.maghrib.getTime()) / 60000,
    );

    return {
      district: district.name,
      ifbOffsetMinutes: district.ifbOffsetMinutes,
      astronomical: {
        asr: astro.formatted.asr,
        maghrib: astro.formatted.maghrib,
      },
      ifbTable: {
        asr: ifb.formatted.asr,
        maghrib: ifb.formatted.maghrib,
      },
      deltaMinutes: {
        asr: deltaAsr,
        maghrib: deltaMaghrib,
      },
    };
  }

  /**
   * Get all 64 districts registry metadata.
   */
  getAllDistricts(): Record<string, DistrictInfo> {
    return BANGLADESH_DISTRICTS;
  }
}
