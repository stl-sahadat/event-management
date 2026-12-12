"use client";

import { useEffect, useState } from "react";
import { getCsrfToken } from "@/lib/csrf";

export interface CircularPermissions {
  loading: boolean;
  role: string;
  canView: boolean;
  canManage: boolean;
  canExport: boolean;
}

export interface GeoUnitItem {
  id: string;
  name: string;
  nameBn?: string | null;
  type: string;
  parentId?: string | null;
}

export interface CircularSubjectItem {
  id?: string;
  code: string;
  titleBn: string;
  titleEn?: string | null;
  seats?: number | null;
  sortOrder?: number;
}

export interface CircularDistrictItem {
  id?: string;
  districtId: string;
  district?: {
    id: string;
    name: string;
    nameBn?: string | null;
    parentId?: string | null;
  };
  seats: number;
  waitlistSeats?: number;
  maxApplicationsCap?: number | null;
  venue?: string | null;
  startAt?: string | null;
  endAt?: string | null;
  coordinatorName?: string | null;
  coordinatorMobile?: string | null;
  deadlineOverride?: string | null;
  status?: "OPEN" | "CLOSED";
}

export interface CircularListItem {
  id: string;
  eventId: string;
  slug: string;
  circularNo: string;
  title: string;
  summary: string;
  body: string;
  pdfUrl?: string | null;
  generatedPdfUrl?: string | null;
  status: "DRAFT" | "PUBLISHED" | "CLOSED" | string;
  showInTicker?: boolean;
  tickerText?: string | null;
  tickerPriority?: number;
  allowMultipleSubjects?: boolean;
  requireProfileDistrictMatch?: boolean;
  allowCrossDistrictWithReview?: boolean;
  allowWaitlist?: boolean;
  showCounts?: boolean;
  event?: {
    id: string;
    state: string;
    applicationWindowStart: string;
    applicationWindowEnd: string;
    scheduleStart: string;
    scheduleEnd: string;
    venue?: string;
  };
  subjects?: CircularSubjectItem[];
  districtAllocations?: CircularDistrictItem[];
  _count?: {
    applications?: number;
    districtAllocations?: number;
  };
}

export function toBnDigits(val: number | string): string {
  const digits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(val).replace(/[0-9]/g, (d) => digits[Number(d)]);
}

export function formatDhakaDateTime(iso?: string | null): string {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return String(iso);
  }
}

export function sanitizeHtmlPreview(html: string): string {
  return String(html || "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/javascript:/gi, "");
}

export async function circularFetch(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  const method = (options.method || "GET").toUpperCase();
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
  };

  if (typeof window !== "undefined") {
    try {
      const token = window.localStorage.getItem("admin_token");
      if (token && !headers["Authorization"]) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers["x-csrf-token"] = csrf;
    }
    if (!headers["Content-Type"] && typeof options.body === "string") {
      headers["Content-Type"] = "application/json";
    }
  }

  return fetch(`/api${path}`, {
    ...options,
    credentials: "include",
    headers,
  });
}

export function useAdminCircularPerms(): CircularPermissions {
  const [state, setState] = useState<CircularPermissions>({
    loading: true,
    role: "",
    canView: false,
    canManage: false,
    canExport: false,
  });

  useEffect(() => {
    let active = true;
    circularFetch("/auth/admin/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const user = data?.user;
        if (!user) {
          setState({
            loading: false,
            role: "",
            canView: false,
            canManage: false,
            canExport: false,
          });
          return;
        }
        const role = String(user.role || "").toLowerCase();
        const perms: string[] = Array.isArray(user.permissions)
          ? user.permissions
          : [];
        const isSuper =
          role === "super_admin" ||
          role === "admin" ||
          perms.includes("*") ||
          perms.includes("super_admin") ||
          perms.includes("admin");
        setState({
          loading: false,
          role,
          canView: isSuper || perms.includes("circular.view"),
          canManage: isSuper || perms.includes("circular.manage"),
          canExport: isSuper || perms.includes("circular.export"),
        });
      })
      .catch(() => {
        if (active) {
          setState({
            loading: false,
            role: "",
            canView: false,
            canManage: false,
            canExport: false,
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return state;
}
