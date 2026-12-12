export interface PublicCircularListItem {
  id: string;
  slug: string;
  circularNo: string;
  title: string;
  summary: string;
  issuedAt: string;
  allowMultipleSubjects: boolean;
  showCounts: boolean;
  event: {
    id: string;
    applicationWindowStart: string;
    applicationWindowEnd: string;
    scheduleStart: string;
    scheduleEnd: string;
    venue?: string;
  };
  _count?: { districtAllocations?: number };
}

export interface DistrictBoardEntry {
  districtId: string;
  districtName: string;
  districtNameBn?: string | null;
  seats: number;
  status: "OPEN" | "CLOSED" | string;
  venue?: string | null;
  startAt?: string | null;
  endAt?: string | null;
  deadline?: string | null;
  applicationCount?: number;
}

export interface PublicCircularDetail {
  id: string;
  eventId: string;
  slug: string;
  circularNo: string;
  title: string;
  summary: string;
  body: string;
  issuedAt: string;
  pdfUrl?: string | null;
  generatedPdfUrl?: string | null;
  allowMultipleSubjects: boolean;
  requireProfileDistrictMatch: boolean;
  allowCrossDistrictWithReview: boolean;
  allowWaitlist: boolean;
  showCounts: boolean;
  event: {
    id: string;
    applicationWindowStart: string;
    applicationWindowEnd: string;
    scheduleStart: string;
    scheduleEnd: string;
    venue?: string;
  };
  subjects: Array<{
    id: string;
    code: string;
    titleBn: string;
    titleEn?: string | null;
  }>;
  districtBoard: DistrictBoardEntry[];
}

export interface GeoUnitOption {
  id: string;
  name: string;
  nameBn?: string | null;
  type: string;
  parentId?: string | null;
}

export function getPublicApiBase(): string {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    `http://localhost:${process.env.API_PORT || process.env.PORT || "3001"}`
  ).replace(/\/$/, "");
}

export async function fetchPublicCircularJson<T>(
  path: string,
  fallback: T,
): Promise<T> {
  try {
    const res = await fetch(`${getPublicApiBase()}${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export function toBnDigits(val: number | string): string {
  const digits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(val).replace(/[0-9]/g, (d) => digits[Number(d)]);
}

export function formatBnDateTime(iso?: string | null): string {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return String(iso);
  }
}

export function sanitizePublicHtml(html: string): string {
  return String(html || "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/javascript:/gi, "");
}

export function computeCircularWindowState(
  startIso: string,
  endIso: string,
  nowMs = Date.now(),
): {
  kind: "COMING_SOON" | "CLOSING_SOON" | "OPEN" | "CLOSED";
  labelBn: string;
  daysLeft: number;
} {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (nowMs < start) {
    return { kind: "COMING_SOON", labelBn: "আসন্ন", daysLeft: 0 };
  }
  if (nowMs > end) {
    return { kind: "CLOSED", labelBn: "সময় শেষ", daysLeft: 0 };
  }
  const daysLeft = Math.max(0, Math.ceil((end - nowMs) / 86400_000));
  if (daysLeft <= 3) {
    return { kind: "CLOSING_SOON", labelBn: "শীঘ্রই শেষ", daysLeft };
  }
  return { kind: "OPEN", labelBn: "আবেদন চলছে", daysLeft };
}
