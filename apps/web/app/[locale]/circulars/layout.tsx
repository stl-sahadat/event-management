import React from "react";
import { notFound } from "next/navigation";
import { isDistrictCircularsEnabled } from "@/lib/circular-flag";

export const dynamic = "force-dynamic";

export default function PublicCircularsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isDistrictCircularsEnabled()) {
    notFound();
  }
  return <>{children}</>;
}
