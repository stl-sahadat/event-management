"use client";

import React from "react";
import { useMotionOk } from "@/lib/motion.config";
import { Reveal } from "./Reveal";

export interface StaggerProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  delayStep?: number; // default 60ms
  initialDelay?: number;
  className?: string;
  "data-testid"?: string;
}

export function Stagger({
  children,
  delayStep = 40,
  initialDelay = 0,
  className = "",
  "data-testid": testId = "motion-stagger",
  ...props
}: StaggerProps) {
  const motionOk = useMotionOk();
  const childArray = React.Children.toArray(children);

  if (!motionOk) {
    return (
      <div data-testid={testId} className={className} {...props}>
        {children}
      </div>
    );
  }

  return (
    <div data-testid={testId} className={className} {...props}>
      {childArray.map((child, index) => (
        <Reveal
          key={index}
          delay={initialDelay + Math.min(index, 4) * Math.min(delayStep, 35)}
          direction="up"
          distance={10}
          duration={240}
          className="h-full"
        >
          {child}
        </Reveal>
      ))}
    </div>
  );
}
