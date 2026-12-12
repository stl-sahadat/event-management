/**
 * Pure date and timezone utility functions safe for both Server and Client Components.
 */

/**
 * Parses date ensuring Asia/Dhaka (+06:00) timezone interpretation if not explicit.
 */
export function parseDhakaEpoch(
  dateInput: string | Date | number | undefined | null,
): number {
  if (!dateInput) return 0;
  if (typeof dateInput === "number") return dateInput;
  if (dateInput instanceof Date) return dateInput.getTime();
  if (typeof dateInput === "string") {
    const trimmed = dateInput.trim();
    if (!trimmed) return 0;
    // If timezone is already present (Z or +/-HH:MM or +/-HHMM)
    if (/Z|[+-]\d{2}(:?\d{2})?$/i.test(trimmed)) {
      const parsed = new Date(trimmed).getTime();
      return isNaN(parsed) ? 0 : parsed;
    }
    // Append +06:00 for Asia/Dhaka standard time
    const iso = trimmed.replace(" ", "T");
    const parsed = new Date(`${iso}+06:00`).getTime();
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function padZero(num: number): string {
  return num < 10 ? `0${Math.max(0, num)}` : `${Math.max(0, num)}`;
}

export function toBengaliDigits(input: string | number): string {
  const bengaliDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(input).replace(
    /[0-9]/g,
    (digit) => bengaliDigits[parseInt(digit, 10)],
  );
}

const BENGALI_MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
];

const ENGLISH_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Deterministic Asia/Dhaka (UTC+6) date and time formatter.
 * Does not use Date.now, Math.random, or locale-dependent runtime formatting.
 */
export function formatDhakaDateTimeDeterministic(
  dateInput: string | Date | number | undefined | null,
  locale = "bn",
): string {
  const epoch = parseDhakaEpoch(dateInput);
  if (!epoch) return "";
  // UTC+6:00 in milliseconds
  const d = new Date(epoch + 6 * 3600 * 1000);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = d.getUTCDate();
  const hours = d.getUTCHours();
  const minutes = d.getUTCMinutes();
  const seconds = d.getUTCSeconds();
  if (locale === "en") {
    return `${day} ${ENGLISH_MONTHS[month]} ${year}, ${padZero(hours)}:${padZero(minutes)}:${padZero(seconds)}`;
  }
  return `${toBengaliDigits(day)} ${BENGALI_MONTHS[month]} ${toBengaliDigits(year)}, ${toBengaliDigits(padZero(hours))}:${toBengaliDigits(padZero(minutes))}:${toBengaliDigits(padZero(seconds))}`;
}

/**
 * Deterministic Asia/Dhaka (UTC+6) date formatter.
 */
export function formatDhakaDateDeterministic(
  dateInput: string | Date | number | undefined | null,
  locale = "bn",
): string {
  const epoch = parseDhakaEpoch(dateInput);
  if (!epoch) return "";
  const d = new Date(epoch + 6 * 3600 * 1000);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = d.getUTCDate();
  if (locale === "en") {
    return `${day} ${ENGLISH_MONTHS[month]} ${year}`;
  }
  return `${toBengaliDigits(day)} ${BENGALI_MONTHS[month]} ${toBengaliDigits(year)}`;
}
