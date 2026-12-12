import React from "react";
import { headers } from "next/headers";
import AdminLayoutClient from "./AdminLayoutClient";
import { isDistrictCircularsEnabled } from "@/lib/circular-flag";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await headers();
  return (
    <AdminLayoutClient districtCircularsEnabled={isDistrictCircularsEnabled()}>
      {children}
    </AdminLayoutClient>
  );
}
