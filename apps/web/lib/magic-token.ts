"use client";

import { useEffect, useState } from "react";

/**
 * Extracts a magic link token from the URL fragment (#token=...) or legacy query (?token= / ?t=),
 * and immediately scrubs the token from the address bar and browser history via history.replaceState.
 */
export function useMagicToken(): string {
  const [token] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    const hashParams = new URLSearchParams(
      window.location.hash.replace(/^#/, ""),
    );
    const searchParams = new URLSearchParams(window.location.search);
    return (
      hashParams.get("token") ||
      hashParams.get("t") ||
      searchParams.get("token") ||
      searchParams.get("t") ||
      ""
    );
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const searchParams = new URLSearchParams(window.location.search);
    if (
      window.location.hash.includes("token=") ||
      searchParams.has("token") ||
      searchParams.has("t")
    ) {
      searchParams.delete("token");
      searchParams.delete("t");
      const cleanQuery = searchParams.toString();
      const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ""}`;
      window.history.replaceState(null, "", cleanUrl);
    }
  }, []);

  return token;
}
