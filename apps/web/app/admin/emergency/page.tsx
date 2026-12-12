"use client";

// Module: Admin Emergency Campaigns Console
// Purpose: Operational overview of disaster response campaigns, response rates, and command center links
// Key Features: 100% tokenized design system, live metric cards, disaster badges, filter toolbar

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Table, Column } from "@/components/ui/Table";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { getCsrfToken } from "@/lib/csrf";

interface EmergencyCampaignItem {
  id: string;
  title: string;
  disasterType: string;
  status: "ACTIVE" | "CLOSED" | "ARCHIVED";
  affectedAreaName?: string | null;
  priorityLane: boolean;
  totalContacted: number;
  yesCount: number;
  noCount: number;
  pendingCount: number;
  createdAt: string;
}

export default function AdminEmergencyPage() {
  const t = useTranslations("Admin.emergency");

  const [campaigns, setCampaigns] = useState<EmergencyCampaignItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDisaster, setSelectedDisaster] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");

  const getAuthHeaders = useCallback(() => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const localToken =
      typeof window !== "undefined"
        ? localStorage.getItem("token") || localStorage.getItem("admin_token")
        : null;
    if (localToken) {
      headers["Authorization"] = `Bearer ${localToken}`;
    }
    const csrf = getCsrfToken();
    if (csrf) {
      headers["x-csrf-token"] = csrf;
    }
    return headers;
  }, []);

  useEffect(() => {
    let ignore = false;
    const fetchCampaigns = async () => {
      try {
        const queryParams = new URLSearchParams();
        if (selectedStatus !== "ALL") queryParams.set("status", selectedStatus);

        const res = await fetch(
          `/api/admin/emergency/campaigns?${queryParams.toString()}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );

        if (res.ok && !ignore) {
          const data = await res.json();
          setCampaigns(data || []);
        }
      } catch {
        // silent
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    fetchCampaigns();
    return () => {
      ignore = true;
    };
  }, [getAuthHeaders, selectedStatus]);

  // Filtered by disaster type
  const filteredCampaigns = useMemo(() => {
    if (selectedDisaster === "ALL") return campaigns;
    return campaigns.filter((c) => c.disasterType === selectedDisaster);
  }, [campaigns, selectedDisaster]);

  // Aggregate KPI Stats
  const kpis = useMemo(() => {
    const activeCount = campaigns.filter((c) => c.status === "ACTIVE").length;
    const totalContacted = campaigns.reduce(
      (acc, c) => acc + c.totalContacted,
      0,
    );
    const readyVolunteers = campaigns.reduce((acc, c) => acc + c.yesCount, 0);
    const totalAnswered = campaigns.reduce(
      (acc, c) => acc + (c.yesCount + c.noCount),
      0,
    );
    const avgRate =
      totalContacted > 0
        ? ((totalAnswered / totalContacted) * 100).toFixed(1)
        : "0.0";

    return { activeCount, totalContacted, readyVolunteers, avgRate };
  }, [campaigns]);

  const disasterBadge = (type: string) => {
    switch (type) {
      case "FLOOD":
        return <Badge variant="primary">বন্যা</Badge>;
      case "CYCLONE":
        return <Badge variant="gold">ঘূর্ণিঝড়</Badge>;
      case "FIRE":
        return <Badge variant="error">অগ্নিকাণ্ড</Badge>;
      case "EARTHQUAKE":
        return <Badge variant="warning">ভূমিকম্প</Badge>;
      default:
        return <Badge variant="neutral">অন্যান্য</Badge>;
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return <Badge variant="error">জরুরি অবস্থা (Active)</Badge>;
      case "CLOSED":
        return <Badge variant="neutral">বন্ধ</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const columns: Column<EmergencyCampaignItem>[] = [
    {
      key: "title",
      header: "ক্যাম্পেইন শিরোনাম ও দুর্যোগ",
      render: (item) => (
        <div className="flex flex-col gap-1">
          <span className="font-semibold text-[var(--color-foreground)] line-clamp-1">
            {item.title}
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {disasterBadge(item.disasterType)}
            {item.affectedAreaName && (
              <span className="text-xs text-[var(--color-foreground-muted)]">
                {item.affectedAreaName}
              </span>
            )}
            {item.priorityLane && (
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--color-error-surface)] text-[var(--color-error)] font-medium">
                প্রায়োরিটি লেন
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "contacted",
      header: "যোগাযোগকৃত",
      align: "center",
      render: (item) => (
        <span className="font-mono text-sm font-semibold text-[var(--color-foreground)]">
          {item.totalContacted.toLocaleString("bn-BD")} জন
        </span>
      ),
    },
    {
      key: "responses",
      header: "পোল রেসপন্স (হ্যাঁ / না / বাকি)",
      align: "center",
      render: (item) => (
        <div className="flex items-center justify-center gap-1.5 text-xs font-mono">
          <span className="px-2 py-0.5 rounded-full bg-[var(--color-success-surface)] text-[var(--color-success)] font-semibold">
            {item.yesCount.toLocaleString("bn-BD")}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[var(--color-error-surface)] text-[var(--color-error)] font-semibold">
            {item.noCount.toLocaleString("bn-BD")}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[var(--color-surface-subtle)] text-[var(--color-foreground-muted)]">
            {item.pendingCount.toLocaleString("bn-BD")}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "অবস্থা",
      align: "center",
      render: (item) => statusBadge(item.status),
    },
    {
      key: "date",
      header: "তারিখ",
      render: (item) => (
        <span className="text-xs text-[var(--color-foreground-muted)] whitespace-nowrap">
          {new Date(item.createdAt).toLocaleDateString("bn-BD", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </span>
      ),
    },
    {
      key: "actions",
      header: "পদক্ষেপ",
      align: "right",
      render: (item) => (
        <Link href={`/admin/emergency/${item.id}`}>
          <Button size="sm" variant="primary" className="text-xs min-h-[36px]">
            {t("commandCenter")}
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border)] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-foreground)] font-serif flex items-center gap-2">
            {t("title")}
          </h1>
          <p className="text-sm text-[var(--color-foreground-muted)] mt-1">
            {t("subtitle")}
          </p>
        </div>
        <Link href="/admin/emergency/new">
          <Button variant="destructive" size="md" className="w-full sm:w-auto">
            {t("newCampaign")}
          </Button>
        </Link>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 bg-[var(--color-background)] border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-foreground-muted)]">
            সক্রিয় জরুরি ক্যাম্পেইন
          </p>
          <p className="text-2xl font-bold text-[var(--color-error)] mt-1 font-mono">
            {kpis.activeCount.toLocaleString("bn-BD")}
          </p>
        </Card>
        <Card className="p-4 bg-[var(--color-background)] border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-foreground-muted)]">
            {t("totalContacted")}
          </p>
          <p className="text-2xl font-bold text-[var(--color-foreground)] mt-1 font-mono">
            {kpis.totalContacted.toLocaleString("bn-BD")}
          </p>
        </Card>
        <Card className="p-4 bg-[var(--color-background)] border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-foreground-muted)]">
            {t("readyVolunteers")}
          </p>
          <p className="text-2xl font-bold text-[var(--color-success)] mt-1 font-mono">
            {kpis.readyVolunteers.toLocaleString("bn-BD")} জন
          </p>
        </Card>
        <Card className="p-4 bg-[var(--color-background)] border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-foreground-muted)]">
            {t("responseRate")}
          </p>
          <p className="text-2xl font-bold text-[var(--color-primary)] mt-1 font-mono">
            {kpis.avgRate}%
          </p>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3 bg-[var(--color-surface-subtle)] p-3 rounded-xl border border-[var(--color-border)]">
        <span className="text-xs font-semibold text-[var(--color-foreground)]">
          ফিল্টার:
        </span>
        <select
          value={selectedDisaster}
          onChange={(e) => setSelectedDisaster(e.target.value)}
          className="text-xs rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
          aria-label="দুর্যোগ ধরন ফিল্টার"
        >
          <option value="ALL">সকল দুর্যোগ</option>
          <option value="FLOOD">বন্যা</option>
          <option value="CYCLONE">ঘূর্ণিঝড়</option>
          <option value="FIRE">অগ্নিকাণ্ড</option>
          <option value="EARTHQUAKE">ভূমিকম্প</option>
          <option value="OTHER">অন্যান্য</option>
        </select>

        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="text-xs rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
          aria-label="অবস্থা ফিল্টার"
        >
          <option value="ALL">সকল অবস্থা</option>
          <option value="ACTIVE">সক্রিয় (Active)</option>
          <option value="CLOSED">বন্ধ</option>
        </select>
      </div>

      {/* Table / Skeletons / Empty */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : filteredCampaigns.length === 0 ? (
        <EmptyState
          title={t("empty")}
          description="নতুন জরুরি ত্রাণ ক্যাম্পেইন শুরু করার জন্য উপরের বোতামটি ব্যবহার করুন।"
          action={
            <Link href="/admin/emergency/new">
              <Button variant="primary" size="md">
                + {t("newCampaign")}
              </Button>
            </Link>
          }
        />
      ) : (
        <Table
          columns={columns}
          data={filteredCampaigns}
          keyExtractor={(row) => row.id}
          className="shadow-sm"
        />
      )}
    </div>
  );
}
