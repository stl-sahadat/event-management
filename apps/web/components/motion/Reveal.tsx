"use client";

import React from "react";

export interface RevealProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  delay?: number; // ms (retained for API compatibility)
  direction?: "up" | "down" | "left" | "right" | "none";
  distance?: number; // px
  duration?: number; // ms
  className?: string;
  "data-testid"?: string;
}

export function Reveal({
  children,
  delay: _delay = 0,
  direction: _direction = "up",
  distance: _distance = 28,
  duration: _duration = 750,
  className = "",
  style,
  "data-testid": testId = "motion-reveal",
  ...props
}: RevealProps) {
  return (
    <div
      data-testid={testId}
      className={className}
      style={style}
      {...props}
    >
      {children}
    </div>
  );
}
