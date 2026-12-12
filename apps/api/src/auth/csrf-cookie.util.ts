// Module: CSRF Cookie Helper
// Purpose: Issue and clear trainee session + double-submit CSRF cookies consistently

import * as crypto from "crypto";
import type { Response } from "express";

export function setTraineeSessionCookies(
  res: Partial<Response> | undefined,
  sessionToken: string,
  existingCsrfToken?: string,
): void {
  if (!res || !sessionToken) return;
  const maxAge = 30 * 24 * 60 * 60 * 1000; // 30-day sliding session
  const isProd = process.env.NODE_ENV === "production";

  if (typeof res.cookie === "function") {
    res.cookie("trainee_session", sessionToken, {
      httpOnly: true,
      maxAge,
      path: "/",
      sameSite: "lax",
      secure: isProd,
    });
    const csrfToken =
      existingCsrfToken || crypto.randomBytes(24).toString("hex");
    res.cookie("trainee_csrf_token", csrfToken, {
      httpOnly: false,
      maxAge,
      path: "/",
      sameSite: "lax",
      secure: isProd,
    });
  }
}

export function clearTraineeSessionCookies(
  res: Partial<Response> | undefined,
): void {
  if (!res || typeof res.clearCookie !== "function") return;
  res.clearCookie("trainee_session", { path: "/" });
  res.clearCookie("trainee_csrf_token", { path: "/" });
}
