"use client";

import { useSyncExternalStore } from "react";

/**
 * As-Sunnah Foundation Event Management Platform
 * Centralized Motion Configuration & Accessibility Safeguards
 *
 * Invariant Rules:
 * 1. Hardware accelerated only (transform, opacity). Zero CLS layout-shifting.
 * 2. UI Motion strictly bounded between 100ms and 600ms.
 * 3. Immediate suppression if user prefers reduced motion or enables data saver.
 */

export const MOTION_TOKENS = {
  duration: {
    micro: 100, // Micro-interactions (toggle, checkbox, button press)
    fast: 200, // Fast transitions (dropdown, tooltip, card lift)
    normal: 300, // Standard animations (modal open, mobile drawer)
    moderate: 450, // Moderate reveals (accordion, staggered cards)
    slow: 600, // Deliberate scene transitions (hero slider, page crossfade)
  },
  easing: {
    standard: "cubic-bezier(0.2, 0, 0, 1)",
    decelerate: "cubic-bezier(0, 0, 0.2, 1)",
    accelerate: "cubic-bezier(0.4, 0, 1, 1)",
    smooth: "cubic-bezier(0.16, 1, 0.3, 1)",
  },
} as const;

/**
 * Global synchronous evaluation rule for animation authorization.
 * Returns false if reduced motion is requested, network saveData is on,
 * or running on a constrained/low-end device.
 */
export function isMotionAllowed(): boolean {
  if (typeof window === "undefined") return true;

  try {
    // 1. Check OS-level accessibility preference (prefers-reduced-motion)
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return false;
    }

    // 2. Explicit runtime flag or query param (?lowEnd=true / ?saveData=true)
    if (
      (window as unknown as { __FORCE_LOW_END__?: boolean })
        .__FORCE_LOW_END__ === true ||
      window.location?.search?.includes("lowEnd=true") ||
      window.location?.search?.includes("saveData=true")
    ) {
      return false;
    }

    // 3. Check Network Information API saveData flag
    const nav = navigator as unknown as {
      connection?: { saveData?: boolean; effectiveType?: string };
      deviceMemory?: number;
      hardwareConcurrency?: number;
    };

    if (nav.connection?.saveData === true) {
      return false;
    }

    // 4. Low-end network profile (slow-2g, 2g)
    if (
      nav.connection?.effectiveType === "slow-2g" ||
      nav.connection?.effectiveType === "2g"
    ) {
      return false;
    }

    // 5. Constrained hardware memory (RAM <= 2GB) -> instant crisp UI with zero lag
    if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) {
      return false;
    }
  } catch {
    // Fallback safe
    return true;
  }

  return true;
}

export const MOTION_ENABLED = isMotionAllowed;

function subscribeToMotionPreference(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  try {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    mediaQuery.addEventListener("change", callback);
    return () => mediaQuery.removeEventListener("change", callback);
  } catch {
    return () => {};
  }
}

function getSnapshot(): boolean {
  return isMotionAllowed();
}

function getServerSnapshot(): boolean {
  return true;
}

/**
 * React hook to reactively track motion permission using useSyncExternalStore.
 * Avoids cascading renders and synchronizes with OS preferences and SSR hydration.
 */
export function useMotionOk(): boolean {
  return useSyncExternalStore(
    subscribeToMotionPreference,
    getSnapshot,
    getServerSnapshot,
  );
}
