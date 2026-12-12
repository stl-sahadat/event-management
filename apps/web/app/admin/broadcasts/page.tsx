"use client";

// Module: Admin Regional Broadcasts Console
// Purpose: Manage and audit regional broadcasts, view delivery rates and RSVP responses by geographic area
// Key Features: 100% tokenized design system, live status indicators, RSVP metrics, detail inspection modal

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Table, Column } from "@/components/ui/Table";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { getCsrfToken } from "@/lib/csrf";

interface RegionalBroadcastItem {
  id: string;
  title: string;
  type: "HALAQA_ALERT" | "SHEIKH_VISIT" | "GENERAL_ALERT";
  channel: string;
  divisionId?: string | null;
  districtId?: string | null;
  upazilaId?: string | null;
  unionId?: string | null;
  locationName?: string | null;
  eventTime?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  message: string;
  recipientCount: number;
  deliveredCount: number;
  failedCount: number;
  rsvpYesCount: number;
  rsvpNoCount: number;
  includeRsvp: boolean;
  dryRun: boolean;
  status: "DRAFT" | "PROCESSING" | "COMPLETED" | "CANCELLED";
  sentAt?: string | null;
  createdAt: string;
}

export default function AdminBroadcastsPage() {
  const t = useTranslations("Admin.broadcasts");

  const [broadcasts, setBroadcasts] = useState<RegionalBroadcastItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [activeModalItem, setActiveModalItem] =
    useState<RegionalBroadcastItem | null>(null);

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
    const load = async () => {
      try {
        const queryParams = new URLSearchParams();
        if (selectedType !== "ALL") queryParams.set("type", selectedType);
        if (selectedStatus !== "ALL") queryParams.set("status", selectedStatus);

        const res = await fetch(
          `/api/admin/broadcasts?${queryParams.toString()}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );

        if (res.ok && !ignore) {
          const json = await res.json();
          setBroadcasts(json.data || []);
        }
      } catch {
        // network failure handled silently
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    load();
    return () => {
      ignore = true;
    };
  }, [selectedType, selectedStatus, getAuthHeaders]);

  // Aggregate stats
  const stats = useMemo(() => {
    const total = broadcasts.length;
    const totalRecipients = broadcasts.reduce(
      (acc, b) => acc + (b.dryRun ? 0 : b.recipientCount),
      0,
    );
    const halaqaCount = broadcasts.filter(
      (b) => b.type === "HALAQA_ALERT",
    ).length;
    const sheikhVisitCount = broadcasts.filter(
      (b) => b.type === "SHEIKH_VISIT",
    ).length;
    return { total, totalRecipients, halaqaCount, sheikhVisitCount };
  }, [broadcasts]);

  const typeBadge = (type: string) => {
    switch (type) {
      case "HALAQA_ALERT":
        return <Badge variant="success">হালাকা নোটিশ</Badge>;
      case "SHEIKH_VISIT":
        return <Badge variant="gold">শায়খ সফর</Badge>;
      default:
        return <Badge variant="neutral">সাধারণ বার্তা</Badge>;
    }
  };

  const statusBadge = (status: string, dryRun: boolean) => {
    if (dryRun) {
      return <Badge variant="neutral">ড্রাই রান</Badge>;
    }
    switch (status) {
      case "COMPLETED":
        return <Badge variant="success">সফল</Badge>;
      case "PROCESSING":
        return <Badge variant="warning">চলমান</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const columns: Column<RegionalBroadcastItem>[] = [
    {
      key: "title",
      header: "শিরোনাম ও ধরন",
      render: (item) => (
        <div className="flex flex-col gap-1">
          <span className="font-semibold text-[var(--color-foreground)] line-clamp-1">
            {item.title}
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {typeBadge(item.type)}
            {item.dryRun && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--color-surface-subtle)] text-[var(--color-foreground-muted)] border border-[var(--color-border)]">
                সিমুলেশন
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "recipients",
      header: "প্রাপক ও বিতরণ",
      align: "center",
      render: (item) => (
        <div className="flex flex-col items-center">
          <span className="font-mono text-sm font-semibold text-[var(--color-foreground)]">
            {item.recipientCount.toLocaleString("bn-BD")} জন
          </span>
          {!item.dryRun && (
            <span className="text-xs text-[var(--color-success)] font-medium">
              বিতরণ: {item.deliveredCount.toLocaleString("bn-BD")}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "rsvp",
      header: "আরএসভিপি (RSVP)",
      align: "center",
      render: (item) => {
        if (!item.includeRsvp) {
          return (
            <span className="text-xs text-[var(--color-foreground-muted)]">
              —
            </span>
          );
        }
        return (
          <div className="flex items-center justify-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded-full bg-[var(--color-success-surface)] text-[var(--color-success)] font-medium">
              হ্যাঁ: {item.rsvpYesCount.toLocaleString("bn-BD")}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--color-error-surface)] text-[var(--color-error)] font-medium">
              না: {item.rsvpNoCount.toLocaleString("bn-BD")}
            </span>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "অবস্থা",
      align: "center",
      render: (item) => statusBadge(item.status, item.dryRun),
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
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setActiveModalItem(item)}
          className="text-xs min-h-[36px]"
        >
          বিস্তারিত
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border)] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-foreground)] font-serif">
            {t("title")}
          </h1>
          <p className="text-sm text-[var(--color-foreground-muted)] mt-1">
            {t("subtitle")}
          </p>
        </div>
        <Link href="/admin/broadcasts/new">
          <Button variant="primary" size="md" className="w-full sm:w-auto">
            {t("newBroadcast")}
          </Button>
        </Link>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 bg-[var(--color-background)] border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-foreground-muted)]">
            মোট সম্প্রচার
          </p>
          <p className="text-2xl font-bold text-[var(--color-foreground)] mt-1 font-mono">
            {stats.total.toLocaleString("bn-BD")}
          </p>
        </Card>
        <Card className="p-4 bg-[var(--color-background)] border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-foreground-muted)]">
            মোট প্রাপক ইমাম
          </p>
          <p className="text-2xl font-bold text-[var(--color-primary)] mt-1 font-mono">
            {stats.totalRecipients.toLocaleString("bn-BD")}
          </p>
        </Card>
        <Card className="p-4 bg-[var(--color-background)] border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-foreground-muted)]">
            হালাকা নোটিশ
          </p>
          <p className="text-2xl font-bold text-[var(--color-foreground)] mt-1 font-mono">
            {stats.halaqaCount.toLocaleString("bn-BD")}
          </p>
        </Card>
        <Card className="p-4 bg-[var(--color-background)] border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-foreground-muted)]">
            শায়খ সফর নোটিশ
          </p>
          <p className="text-2xl font-bold text-[var(--color-foreground)] mt-1 font-mono">
            {stats.sheikhVisitCount.toLocaleString("bn-BD")}
          </p>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3 bg-[var(--color-surface-subtle)] p-3 rounded-xl border border-[var(--color-border)]">
        <span className="text-xs font-semibold text-[var(--color-foreground)]">
          ফিল্টার:
        </span>
        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          className="text-xs rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
          aria-label="বার্তা ধরন অনুযায়ী ফিল্টার"
        >
          <option value="ALL">সকল ধরন</option>
          <option value="HALAQA_ALERT">দাওয়াতুস সুন্নাহ হালাকা</option>
          <option value="SHEIKH_VISIT">শায়খ আহমাদুল্লাহর সফর</option>
          <option value="GENERAL_ALERT">সাধারণ বার্তা</option>
        </select>

        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="text-xs rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
          aria-label="অবস্থা অনুযায়ী ফিল্টার"
        >
          <option value="ALL">সকল অবস্থা</option>
          <option value="COMPLETED">সফল</option>
          <option value="PROCESSING">চলমান</option>
          <option value="DRAFT">খসড়া</option>
        </select>
      </div>

      {/* Main Broadcast Table / Skeletons / Empty State */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : broadcasts.length === 0 ? (
        <EmptyState
          title={t("empty")}
          description="নতুন ভৌগোলিক বার্তা প্রেরণের জন্য উপরের বোতামটি ব্যবহার করুন।"
          action={
            <Link href="/admin/broadcasts/new">
              <Button variant="primary" size="md">
                + {t("newBroadcast")}
              </Button>
            </Link>
          }
        />
      ) : (
        <Table
          columns={columns}
          data={broadcasts}
          keyExtractor={(row) => row.id}
          className="shadow-sm"
        />
      )}

      {/* Broadcast Details Modal */}
      {activeModalItem && (
        <Modal
          isOpen={!!activeModalItem}
          onClose={() => setActiveModalItem(null)}
          title={activeModalItem.title}
        >
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-2">
              {typeBadge(activeModalItem.type)}
              {statusBadge(activeModalItem.status, activeModalItem.dryRun)}
              <span className="text-xs text-[var(--color-foreground-muted)] ml-auto font-mono">
                আইডি: {activeModalItem.id.slice(0, 8)}...
              </span>
            </div>

            {/* Event Meta Details if present */}
            {(activeModalItem.locationName ||
              activeModalItem.eventTime ||
              activeModalItem.startDate) && (
              <div className="p-3 bg-[var(--color-surface-subtle)] rounded-xl border border-[var(--color-border)] space-y-1.5">
                {activeModalItem.locationName && (
                  <p className="text-xs">
                    <strong className="text-[var(--color-foreground)]">
                      স্থান:
                    </strong>{" "}
                    <span className="text-[var(--color-foreground-muted)]">
                      {activeModalItem.locationName}
                    </span>
                  </p>
                )}
                {activeModalItem.eventTime && (
                  <p className="text-xs">
                    <strong className="text-[var(--color-foreground)]">
                      সময়:
                    </strong>{" "}
                    <span className="text-[var(--color-foreground-muted)]">
                      {activeModalItem.eventTime}
                    </span>
                  </p>
                )}
                {activeModalItem.startDate && (
                  <p className="text-xs">
                    <strong className="text-[var(--color-foreground)]">
                      সফরকাল:
                    </strong>{" "}
                    <span className="text-[var(--color-foreground-muted)]">
                      {new Date(activeModalItem.startDate).toLocaleDateString(
                        "bn-BD",
                      )}
                      {activeModalItem.endDate &&
                        ` হতে ${new Date(activeModalItem.endDate).toLocaleDateString("bn-BD")}`}
                    </span>
                  </p>
                )}
              </div>
            )}

            {/* Full Message Preview */}
            <div>
              <p className="text-xs font-semibold text-[var(--color-foreground)] mb-1">
                প্রেরিত বার্তা:
              </p>
              <div className="p-3 bg-[var(--color-primary-surface)] text-[var(--color-foreground)] rounded-xl border border-[var(--color-border)] whitespace-pre-wrap font-sans text-xs leading-relaxed">
                {activeModalItem.message}
              </div>
            </div>

            {/* RSVP summary */}
            {activeModalItem.includeRsvp && (
              <div className="p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]">
                <p className="text-xs font-semibold text-[var(--color-foreground)] mb-2">
                  আরএসভিপি (RSVP) পরিসংখ্যান:
                </p>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="p-2 rounded-lg bg-[var(--color-success-surface)]">
                    <p className="text-xs text-[var(--color-success)] font-medium">
                      উপস্থিত থাকবেন
                    </p>
                    <p className="text-lg font-bold text-[var(--color-success)] font-mono">
                      {activeModalItem.rsvpYesCount.toLocaleString("bn-BD")}
                    </p>
                  </div>
                  <div className="p-2 rounded-lg bg-[var(--color-error-surface)]">
                    <p className="text-xs text-[var(--color-error)] font-medium">
                      উপস্থিত থাকতে পারবেন না
                    </p>
                    <p className="text-lg font-bold text-[var(--color-error)] font-mono">
                      {activeModalItem.rsvpNoCount.toLocaleString("bn-BD")}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setActiveModalItem(null)}
              >
                বন্ধ করুন
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
