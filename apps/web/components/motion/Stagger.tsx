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
  delayStep = 60,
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
          delay={initialDelay + index * delayStep}
          direction="up"
          distance={16}
          duration={350}
          className="h-full"
        >
          {child}
        </Reveal>
      ))}
    </div>
  );
}
