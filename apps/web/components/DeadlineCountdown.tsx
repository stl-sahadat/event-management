"use client";

import React, { useSyncExternalStore, useRef, useEffect } from "react";
import { useLocale } from "next-intl";
import {
  parseDhakaEpoch,
  padZero,
  formatDhakaDateTimeDeterministic,
  toBengaliDigits,
} from "../lib/date-utils";

interface DeadlineCountdownProps {
  deadline: string | Date | number | undefined | null;
  onExpire?: () => void;
  className?: string;
  "data-testid"?: string;
}

const emptySubscribe = () => () => {};

let currentNow = 0;
const listeners = new Set<() => void>();
let timer: NodeJS.Timeout | null = null;

function subscribeSeconds(callback: () => void) {
  listeners.add(callback);
  if (!timer) {
    currentNow = Date.now();
    timer = setInterval(() => {
      currentNow = Date.now();
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(callback);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getNowSnapshot() {
  if (currentNow === 0 && typeof window !== "undefined") {
    currentNow = Date.now();
  }
  return currentNow;
}

function getServerSnapshot() {
  return 0;
}

export default function DeadlineCountdown({
  deadline,
  onExpire,
  className = "",
  "data-testid": testId = "deadline-countdown",
}: DeadlineCountdownProps) {
  const locale = useLocale();
  const isEn = locale === "en";
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const now = useSyncExternalStore(
    subscribeSeconds,
    getNowSnapshot,
    getServerSnapshot,
  );

  const hasExpiredRef = useRef(false);

  // If not yet hydrated or now is 0 (server & initial client render),
  // show deterministic Asia/Dhaka formatted date/time.
  if (!isHydrated || now === 0) {
    const formattedDeadline = formatDhakaDateTimeDeterministic(
      deadline,
      locale,
    );
    return (
      <div
        data-testid={testId}
        data-past="false"
        suppressHydrationWarning
        className={`inline-flex items-center gap-2 bg-amber-50 text-amber-900 border border-amber-200 px-3 py-1.5 rounded-xl font-mono text-xs sm:text-sm font-bold ${className}`}
      >
        <span suppressHydrationWarning>
          {formattedDeadline || (isEn ? "Not scheduled" : "নির্ধারিত নয়")}
        </span>
        <span className="text-[11px] font-sans text-amber-700">
          {isEn ? "Deadline" : "শেষ সময়"}
        </span>
      </div>
    );
  }

  const targetMs = parseDhakaEpoch(deadline);
  const diff = targetMs > 0 ? targetMs - now : 0;
  const isPast = targetMs === 0 || diff <= 0;

  if (isPast) {
    return (
      <DeadlineExpired
        onExpire={onExpire}
        hasExpiredRef={hasExpiredRef}
        testId={testId}
        className={className}
        isEn={isEn}
      />
    );
  }

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const fmt = (n: number | string) =>
    isEn ? String(n) : toBengaliDigits(n);

  return (
    <div
      data-testid={testId}
      data-past="false"
      data-days={days}
      data-hours={hours}
      data-minutes={minutes}
      data-seconds={seconds}
      suppressHydrationWarning
      className={`inline-flex items-center gap-2 bg-amber-50 text-amber-900 border border-amber-200 px-3 py-1.5 rounded-xl font-mono text-xs sm:text-sm font-bold ${className}`}
    >
      <span suppressHydrationWarning>
        {days > 0 ? `${fmt(days)} ${isEn ? "d " : "দিন "}` : ""}
        {fmt(padZero(hours))}:{fmt(padZero(minutes))}:{fmt(padZero(seconds))}
      </span>
      <span className="text-[11px] font-sans text-amber-700">
        {isEn ? "left" : "বাকি"}
      </span>
    </div>
  );
}

function DeadlineExpired({
  onExpire,
  hasExpiredRef,
  testId,
  className,
  isEn,
}: {
  onExpire?: () => void;
  hasExpiredRef: React.MutableRefObject<boolean>;
  testId: string;
  className: string;
  isEn: boolean;
}) {
  useEffect(() => {
    if (onExpire && !hasExpiredRef.current) {
      hasExpiredRef.current = true;
      onExpire();
    }
  }, [onExpire, hasExpiredRef]);

  return (
    <div
      data-testid={testId}
      data-past="true"
      suppressHydrationWarning
      className={`inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold ${className}`}
    >
      <span suppressHydrationWarning>
        {isEn
          ? "Applications Closed (00:00:00)"
          : "আবেদনের সময় শেষ (00:00:00)"}
      </span>
    </div>
  );
}
