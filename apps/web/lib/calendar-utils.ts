import { Event } from "@as-sunnah/shared";

function getIslamicTag(locale = "bn"): string {
  if (locale === "en") return "en-u-ca-islamic-umalqura";
  if (locale === "ar") return "ar-SA-u-ca-islamic-umalqura";
  return "bn-BD-u-ca-islamic-umalqura";
}

/**
 * Format a Gregorian date (year, 0-indexed month, day) into a Bengali Hijri day string
 * using the Umm al-Qura calendar. Falls back gracefully if ICU data is unavailable.
 */
export function getHijriDayLabel(
  year: number,
  monthZeroIndexed: number,
  day: number,
  locale = "bn",
): string {
  try {
    const date = new Date(Date.UTC(year, monthZeroIndexed, day, 12, 0, 0));
    return new Intl.DateTimeFormat(getIslamicTag(locale), {
      day: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return "";
  }
}

/**
 * Format a Gregorian month/year into a localized Hijri month + year range label.
 */
export function getHijriMonthYearLabel(
  year: number,
  monthZeroIndexed: number,
  locale = "bn",
): string {
  try {
    const start = new Date(Date.UTC(year, monthZeroIndexed, 1, 12, 0, 0));
    const end = new Date(Date.UTC(year, monthZeroIndexed + 1, 0, 12, 0, 0));
    const fmt = new Intl.DateTimeFormat(getIslamicTag(locale), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    const a = fmt.format(start).replace(/\s*যুগ\s*$/u, "");
    const b = fmt.format(end).replace(/\s*যুগ\s*$/u, "");
    const combined = a === b ? a : `${a.split(" ")[0]} – ${b}`;
    return locale === "bn" ? `${combined} হিজরি` : combined;
  } catch {
    return locale === "en" ? "Hijri 1448 AH" : locale === "ar" ? "١٤٤٨ هـ" : "হিজরি ১৪৪৮";
  }
}

/**
 * Format an ISO date string (YYYY-MM-DD) into a full localized Hijri date string.
 */
export function getHijriFullDateLabel(
  isoDateStr: string,
  locale = "bn",
): string {
  try {
    const parts = isoDateStr.split("-").map((p) => parseInt(p, 10));
    if (parts.length !== 3 || parts.some(Number.isNaN)) return "";
    const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
    return new Intl.DateTimeFormat(getIslamicTag(locale), {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return "";
  }
}

function toIcsUtcStamp(iso?: string | null, fallbackHoursOffset = 2): string {
  const base = iso ? new Date(iso) : new Date();
  const valid = Number.isNaN(base.getTime())
    ? new Date(Date.now() + fallbackHoursOffset * 3600000)
    : base;
  return valid
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

/**
 * Build a "Add to Google Calendar" template URL for an event.
 */
export function buildGoogleCalendarUrl(
  ev: Pick<
    Event,
    "title" | "objective" | "venue" | "scheduleStart" | "scheduleEnd"
  >,
  locale = "bn",
): string {
  const isEn = locale === "en";
  const start = toIcsUtcStamp(ev.scheduleStart, 0);
  const end = ev.scheduleEnd
    ? toIcsUtcStamp(ev.scheduleEnd, 2)
    : toIcsUtcStamp(
        ev.scheduleStart
          ? new Date(
              new Date(ev.scheduleStart).getTime() + 2 * 3600000,
            ).toISOString()
          : undefined,
        2,
      );
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.title || (isEn ? "As-Sunnah Event" : "আস্-সুন্নাহ ইভেন্ট"),
    dates: `${start}/${end}`,
    details:
      ev.objective ||
      (isEn
        ? "As-Sunnah Foundation Training & Event"
        : "আস্-সুন্নাহ ফাউন্ডেশন প্রশিক্ষণ ও ইভেন্ট"),
    location:
      ev.venue ||
      (isEn
        ? "As-Sunnah Auditorium, Dhaka"
        : "আস্-সুন্নাহ মিলনায়তন, ঢাকা"),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Generate and download an RFC-5545 .ics calendar invite for an event.
 */
export function downloadEventIcs(
  ev: Pick<
    Event,
    "id" | "title" | "objective" | "venue" | "scheduleStart" | "scheduleEnd"
  >,
  locale = "bn",
): void {
  const isEn = locale === "en";
  const start = toIcsUtcStamp(ev.scheduleStart, 0);
  const end = ev.scheduleEnd
    ? toIcsUtcStamp(ev.scheduleEnd, 2)
    : toIcsUtcStamp(
        ev.scheduleStart
          ? new Date(
              new Date(ev.scheduleStart).getTime() + 2 * 3600000,
            ).toISOString()
          : undefined,
        2,
      );
  const escapeIcs = (val: string) =>
    val.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//As-Sunnah Foundation//Event Calendar//${isEn ? "EN" : "BN"}`,
    "BEGIN:VEVENT",
    `UID:${ev.id || "event"}@assunnahfoundation.org`,
    `DTSTAMP:${toIcsUtcStamp(undefined, 0)}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcs(ev.title || (isEn ? "As-Sunnah Event" : "আস্-সুন্নাহ ইভেন্ট"))}`,
    `DESCRIPTION:${escapeIcs(ev.objective || (isEn ? "As-Sunnah Foundation Training Program" : "আস্-সুন্নাহ ফাউন্ডেশন প্রশিক্ষণ কার্যক্রম"))}`,
    `LOCATION:${escapeIcs(ev.venue || (isEn ? "As-Sunnah Auditorium, Dhaka" : "আস্-সুন্নাহ মিলনায়তন, ঢাকা"))}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `as-sunnah-event-${ev.id || "schedule"}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
