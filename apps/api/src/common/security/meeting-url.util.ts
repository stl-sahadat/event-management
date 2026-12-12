// Module: Meeting URL Security Validator
// Purpose: Enforce https-only, credential-free, allow-listed meeting URLs to prevent open redirects and XSS schemes

import { BadRequestException, Logger } from "@nestjs/common";

const logger = new Logger("MeetingUrlValidator");

const DEFAULT_ALLOWED_MEETING_HOSTS = [
  "zoom.us",
  "meet.google.com",
  "teams.microsoft.com",
];

export function getAllowedMeetingHosts(): string[] {
  const raw = process.env.ALLOWED_MEETING_HOSTS;
  if (!raw || !raw.trim()) {
    return DEFAULT_ALLOWED_MEETING_HOSTS;
  }
  const parsed = raw
    .split(",")
    .map((h) => h.trim().toLowerCase().replace(/^\.+/, ""))
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_ALLOWED_MEETING_HOSTS;
}

export function isAllowedMeetingUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//")) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") {
    return false;
  }

  if (parsed.username || parsed.password) {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) return false;

  const allowedHosts = getAllowedMeetingHosts();
  return allowedHosts.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
}

export function validateMeetingUrl(rawUrl: unknown, context: string): string {
  if (!isAllowedMeetingUrl(rawUrl)) {
    logger.warn(
      `Refused unsafe meetingUrl (${context}): ${typeof rawUrl === "string" ? rawUrl.slice(0, 120) : String(rawUrl)}`,
    );
    throw new BadRequestException(
      "অনিরাপদ বা অনুমোদিত নয় এমন মিটিং লিংক (শুধুমাত্র অনুমোদিত HTTPS Zoom/Meet/Teams লিংক অনুমোদিত)",
    );
  }
  return (rawUrl as string).trim();
}
