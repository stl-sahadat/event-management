// Module: Trainee Auth Client Helper
// Purpose: Manages 30-day sliding token storage, headers, and seamless authenticated fetching
// Key Features: Cookie & localStorage synchronization, auto header injection, 3G offline resilience

import { TraineeProfile } from "@as-sunnah/shared";

const TOKEN_KEY = "trainee_session_token";
const PROFILE_KEY = "trainee_profile_data";

export function getSessionToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY) || getCookie("trainee_session");
}

export function setSessionToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
  // Also set cookie if not set by server
  document.cookie = `trainee_session=${encodeURIComponent(token)}; path=/; max-age=${30 * 24 * 60 * 60}; SameSite=Lax`;
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(PROFILE_KEY);
  document.cookie = "trainee_session=; path=/; max-age=0";
  document.cookie = "trainee_csrf_token=; path=/; max-age=0";
}

export function getCachedProfile<T = TraineeProfile>(): T | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(PROFILE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setCachedProfile<T = TraineeProfile>(profile: T): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? decodeURIComponent(match[2]) : null;
}

/**
 * Enhanced fetch injecting sliding session headers and handling low-bandwidth 3G timeouts
 */
export async function traineeFetch(
  url: string,
  options: RequestInit = {},
): Promise<Response> {
  const token = getSessionToken();
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set("x-trainee-session-token", token);
    headers.set("Authorization", `Bearer ${token}`);
  }

  const csrfToken = getCookie("trainee_csrf_token");
  if (csrfToken) {
    headers.set("x-csrf-token", csrfToken);
  }

  // Optimize for low-end 3G with 15s timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(url, {
      ...options,
      headers,
      credentials: "include",
      signal: options.signal || controller.signal,
    });

    // Check sliding token in response header
    const newToken = res.headers.get("x-trainee-session-token");
    if (newToken) {
      setSessionToken(newToken);
    }

    return res;
  } finally {
    clearTimeout(timeoutId);
  }
}
