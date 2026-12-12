// Module: Bangladesh Prayer Times Engine (Spike)
// Purpose: Provide authoritative Asr and Maghrib calculations for Bangladesh
//          using astronomical library (Adhan) with Karachi method & Hanafi madhab,
//          per-district coordinate resolution, and IFB table offset comparisons.
// Key Features: Hanafi/Shafii Asr, Asia/Dhaka timezone formatting, 64-district coordinates,
//               sunset precautionary buffer (Ihtiyat), and IFB comparison metrics.

import * as adhan from "adhan";
import { BANGLADESH_DISTRICTS, DistrictInfo, findDistrict } from "./districts";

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
    latitude: number;
    longitude: number;
    method: "Karachi";
    madhab: JuristicSchool;
    maghribIhtiyatMinutes: number;
    timeZone: string;
    source: "astronomical-adhan" | "ifb-table-offset";
  };
}

const DEFAULT_TIMEZONE = "Asia/Dhaka";
const DHAKA_DEFAULT_COORDS = { latitude: 23.8103, longitude: 90.4125 };

/**
 * Format a Date object as HH:mm in Asia/Dhaka time.
 */
export function formatDhakaTime(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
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
export function getBangladeshCalculationParams(
  madhab: JuristicSchool = "Hanafi",
): adhan.CalculationParameters {
  const params = adhan.CalculationMethod.Karachi();
  params.madhab =
    madhab === "Hanafi" ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi;
  return params;
}

/**
 * Compute prayer times for explicit geographic coordinates.
 */
export function getPrayerTimesForCoordinates(
  coords: { latitude: number; longitude: number },
  date: Date = new Date(),
  options: PrayerTimesOptions = {},
): PrayerTimesResult {
  const madhab: JuristicSchool = options.madhab || "Hanafi";
  const ihtiyat = options.maghribIhtiyatMinutes ?? 2;
  const timeZone = options.timeZone || DEFAULT_TIMEZONE;

  const coordinates = new adhan.Coordinates(coords.latitude, coords.longitude);
  const params = getBangladeshCalculationParams(madhab);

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
      fajr: formatDhakaTime(pt.fajr, timeZone),
      sunrise: formatDhakaTime(pt.sunrise, timeZone),
      dhuhr: formatDhakaTime(pt.dhuhr, timeZone),
      asr: formatDhakaTime(pt.asr, timeZone),
      maghrib: formatDhakaTime(maghribWithIhtiyat, timeZone),
      isha: formatDhakaTime(pt.isha, timeZone),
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
 * Compute prayer times for a Bangladesh district by name or key.
 */
export function getPrayerTimesForDistrict(
  districtName: string,
  date: Date = new Date(),
  options: PrayerTimesOptions = {},
): PrayerTimesResult {
  const district = findDistrict(districtName);
  const coords = district ? district.coordinates : DHAKA_DEFAULT_COORDS;

  const res = getPrayerTimesForCoordinates(coords, date, options);
  if (district) {
    res.metadata.district = district.name;
    res.metadata.division = district.division;
  }
  return res;
}

/**
 * Convenience helper: Get exact Asr time for a given district or coordinates.
 */
export function getAsrTime(
  target: string | { latitude: number; longitude: number } = "Dhaka",
  date: Date = new Date(),
  madhab: JuristicSchool = "Hanafi",
): Date {
  if (typeof target === "string") {
    return getPrayerTimesForDistrict(target, date, { madhab }).asr;
  }
  return getPrayerTimesForCoordinates(target, date, { madhab }).asr;
}

/**
 * Convenience helper: Get exact Maghrib (sunset) time for a given district or coordinates.
 */
export function getMaghribTime(
  target: string | { latitude: number; longitude: number } = "Dhaka",
  date: Date = new Date(),
  maghribIhtiyatMinutes: number = 2,
): Date {
  if (typeof target === "string") {
    return getPrayerTimesForDistrict(target, date, {
      maghribIhtiyatMinutes,
    }).maghrib;
  }
  return getPrayerTimesForCoordinates(target, date, {
    maghribIhtiyatMinutes,
  }).maghrib;
}

/**
 * Compute prayer times using the traditional Islamic Foundation Bangladesh (IFB)
 * printed table method: Dhaka baseline +/- district minute offset.
 */
export function getPrayerTimesViaIfbOffset(
  districtName: string,
  date: Date = new Date(),
  options: PrayerTimesOptions = {},
): PrayerTimesResult {
  const district = findDistrict(districtName);
  const offsetMinutes = district ? district.ifbOffsetMinutes : 0;
  const dhakaTimes = getPrayerTimesForDistrict("Dhaka", date, options);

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
      fajr: formatDhakaTime(fajr, timeZone),
      sunrise: formatDhakaTime(sunrise, timeZone),
      dhuhr: formatDhakaTime(dhuhr, timeZone),
      asr: formatDhakaTime(asr, timeZone),
      maghrib: formatDhakaTime(maghrib, timeZone),
      isha: formatDhakaTime(isha, timeZone),
    },
    metadata: {
      district: district?.name || "Dhaka",
      division: district?.division || "Dhaka",
      latitude: district?.coordinates.latitude || DHAKA_DEFAULT_COORDS.latitude,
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
 * Compare astronomical Adhan calculation against the IFB minute-offset table for any district.
 * Returns delta in minutes for Asr and Maghrib.
 */
export function compareCalculationWithIfbTable(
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

  const astro = getPrayerTimesForDistrict(district.name, date, options);
  const ifb = getPrayerTimesViaIfbOffset(district.name, date, options);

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
