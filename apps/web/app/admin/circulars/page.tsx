"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  SectionHeader,
  Select,
  Skeleton,
  StatTile,
} from "@/components/ui";
import {
  circularFetch,
  CircularListItem,
  formatDhakaDateTime,
  toBnDigits,
  useAdminCircularPerms,
} from "./_lib/circular-api";

function statusVariant(
  status: string,
): "success" | "warning" | "error" | "neutral" {
  switch (status?.toUpperCase()) {
    case "PUBLISHED":
      return "success";
    case "CLOSED":
      return "error";
    case "DRAFT":
    default:
      return "warning";
  }
}

function statusLabelBn(status: string): string {
  switch (status?.toUpperCase()) {
    case "PUBLISHED":
      return "প্রকাশিত";
    case "CLOSED":
      return "বন্ধ";
    case "DRAFT":
    default:
      return "খসড়া";
  }
}

export default function AdminCircularsListPage() {
  const t = useTranslations("Admin.circulars");
  const perms = useAdminCircularPerms();

  const [circulars, setCirculars] = useState<CircularListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [confirmModal, setConfirmModal] = useState<{
    type: "duplicate" | "close";
    item: CircularListItem;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadCirculars = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await circularFetch("/admin/circulars");
      if (!res.ok) {
        setError(
          res.status === 403
            ? "এই পাতাটি দেখার অনুমতি আপনার নেই।"
            : "সার্কুলার তালিকা লোড করতে ব্যর্থ হয়েছে।",
        );
        return;
      }
      const data = await res.json();
      setCirculars(Array.isArray(data?.data) ? data.data : []);
    } catch {
      setError("নেটওয়ার্ক ত্রুটির কারণে সার্কুলার তালিকা লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    circularFetch("/admin/circulars")
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setError(
            res.status === 403
              ? "এই পাতাটি দেখার অনুমতি আপনার নেই।"
              : "সার্কুলার তালিকা লোড করতে ব্যর্থ হয়েছে।",
          );
          return;
        }
        const data = await res.json();
        if (active) setCirculars(Array.isArray(data?.data) ? data.data : []);
      })
      .catch(() => {
        if (active)
          setError("নেটওয়ার্ক ত্রুটির কারণে সার্কুলার তালিকা লোড করা যায়নি।");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return circulars.filter((c) => {
      if (statusFilter !== "ALL" && c.status?.toUpperCase() !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.circularNo.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
      );
    });
  }, [circulars, search, statusFilter]);

  const totals = useMemo(() => {
    let seats = 0;
    let apps = 0;
    let published = 0;
    for (const c of circulars) {
      if (c.status === "PUBLISHED") published++;
      apps += c._count?.applications || 0;
      for (const d of c.districtAllocations || []) {
        seats += d.seats || 0;
      }
    }
    return {
      total: circulars.length,
      published,
      seats,
      apps,
    };
  }, [circulars]);

  const handleConfirmAction = async () => {
    if (!confirmModal) return;
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const path =
        confirmModal.type === "duplicate"
          ? `/admin/circulars/${confirmModal.item.id}/duplicate`
          : `/admin/circulars/${confirmModal.item.id}/close`;
      const res = await circularFetch(path, { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.message || "কার্যক্রম সম্পন্ন করা যায়নি।");
      } else {
        setSuccessMsg(
          confirmModal.type === "duplicate"
            ? "সার্কুলার সফলভাবে ডুপ্লিকেট করা হয়েছে।"
            : "সার্কুলার সফলভাবে বন্ধ করা হয়েছে।",
        );
        setConfirmModal(null);
        await loadCirculars();
      }
    } catch {
      setError("সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।");
    } finally {
      setBusy(false);
    }
  };

  if (!perms.loading && !perms.canView) {
    return (
      <div className="p-6">
        <EmptyState
          title="অনুমতি নেই"
          description="জেলাভিত্তিক সার্কুলার দেখার অনুমতি আপনার অ্যাকাউন্টে নেই।"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SectionHeader
          align="left"
          title={t("pageTitle")}
          subtitle={t("pageSubtitle")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/audit-logs">
            <Button variant="outline" size="sm">
              {t("auditTrail")}
            </Button>
          </Link>
          {perms.canManage && (
            <Link href="/admin/circulars/new">
              <Button variant="primary" size="sm">
                + {t("newCircular")}
              </Button>
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label={t("totalCirculars")}
          value={toBnDigits(totals.total)}
        />
        <StatTile
          label={t("activeCirculars")}
          value={toBnDigits(totals.published)}
        />
        <StatTile label={t("totalSeats")} value={toBnDigits(totals.seats)} />
        <StatTile
          label={t("totalApplications")}
          value={toBnDigits(totals.apps)}
        />
      </div>

      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="w-full md:max-w-sm">
            <Input
              aria-label={t("searchPlaceholder")}
              placeholder={t("searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="w-full md:w-56">
            <Select
              aria-label="অবস্থা অনুযায়ী ফিল্টার"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">{t("allStatuses")}</option>
              <option value="DRAFT">{t("draft")}</option>
              <option value="PUBLISHED">{t("published")}</option>
              <option value="CLOSED">{t("closed")}</option>
            </Select>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t("noCirculars")}
          description="নতুন জেলাভিত্তিক ইমাম প্রশিক্ষণ সার্কুলার তৈরি করতে উপরের বাটনে ক্লিক করুন।"
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const totalSeats = (item.districtAllocations || []).reduce(
              (s, d) => s + (d.seats || 0),
              0,
            );
            const totalApps = item._count?.applications || 0;
            const districtCount =
              item._count?.districtAllocations ??
              (item.districtAllocations?.length || 0);
            const pct =
              totalSeats > 0
                ? Math.min(100, Math.round((totalApps / totalSeats) * 100))
                : 0;

            return (
              <Card key={item.id} className="p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#0F2920]">
                        {item.title}
                      </h3>
                      <Badge variant={statusVariant(item.status)}>
                        {statusLabelBn(item.status)}
                      </Badge>
                      {item.showInTicker && (
                        <Badge variant="primary">নিউজ টিকার</Badge>
                      )}
                    </div>
                    <p className="text-xs text-[#3F564C]">
                      বিজ্ঞপ্তি নং:{" "}
                      <span className="font-semibold">{item.circularNo}</span> |
                      আবেদন:{" "}
                      {formatDhakaDateTime(item.event?.applicationWindowStart)}{" "}
                      – {formatDhakaDateTime(item.event?.applicationWindowEnd)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#0F2920]">
                      <span>জেলা: {toBnDigits(districtCount)}</span>
                      <span>মোট আসন: {toBnDigits(totalSeats)}</span>
                      <span>আবেদন: {toBnDigits(totalApps)}</span>
                    </div>
                    <div className="mt-2 w-full max-w-md">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full bg-[#007A3D] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/circulars/${item.id}`}>
                      <Button variant="primary" size="sm">
                        {t("dashboard")}
                      </Button>
                    </Link>
                    {perms.canManage && (
                      <>
                        <Link href={`/admin/circulars/${item.id}/edit`}>
                          <Button variant="outline" size="sm">
                            {t("edit")}
                          </Button>
                        </Link>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setConfirmModal({ type: "duplicate", item })
                          }
                        >
                          {t("duplicate")}
                        </Button>
                        {item.status !== "CLOSED" && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() =>
                              setConfirmModal({ type: "close", item })
                            }
                          >
                            {t("close")}
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(confirmModal)}
        onClose={() => !busy && setConfirmModal(null)}
        title={
          confirmModal?.type === "duplicate"
            ? "সার্কুলার ডুপ্লিকেট নিশ্চিতকরণ"
            : "সার্কুলার বন্ধ নিশ্চিতকরণ"
        }
      >
        <p className="text-sm text-[#3F564C]">
          {confirmModal?.type === "duplicate"
            ? t("confirmDuplicate")
            : t("confirmClose")}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => setConfirmModal(null)}
          >
            {t("cancel")}
          </Button>
          <Button
            variant={confirmModal?.type === "close" ? "destructive" : "primary"}
            size="sm"
            disabled={busy}
            onClick={handleConfirmAction}
          >
            {busy ? t("processing") : t("confirm")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
