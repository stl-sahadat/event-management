"use client";

import React from "react";
import { useMotionOk } from "@/lib/motion.config";

export interface PageFadeProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  duration?: number; // ms
  className?: string;
  "data-testid"?: string;
}

export function PageFade({
  children,
  duration = 200,
  className = "",
  "data-testid": testId = "page-fade",
  ...props
}: PageFadeProps) {
  const motionOk = useMotionOk();

  if (!motionOk) {
    return (
      <div data-testid={testId} className={className} {...props}>
        {children}
      </div>
    );
  }

  return (
    <div
      data-testid={testId}
      className={`animate-in fade-in transition-opacity ${className}`}
      style={{
        animationDuration: `${duration}ms`,
        animationTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
      }}
      {...props}
    >
      {children}
    </div>
  );
}
