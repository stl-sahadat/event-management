"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Drawer,
  EmptyState,
  Input,
  Modal,
  SectionHeader,
  Select,
  Skeleton,
  StatTile,
  Tabs,
  Textarea,
} from "@/components/ui";
import {
  circularFetch,
  CircularListItem,
  formatDhakaDateTime,
  GeoUnitItem,
  toBnDigits,
  useAdminCircularPerms,
} from "../_lib/circular-api";

interface DistrictBoardRow {
  districtId: string;
  districtName: string;
  seats: number;
  applications: number;
  selected: number;
  waitlisted: number;
  notSelected: number;
  seatsLeft: number;
  checkedIn: number;
  status?: string;
}

interface CircularAppRow {
  id: string;
  applicationNo: string;
  districtId: string;
  status: string;
  districtMismatch: boolean;
  submittedAt: string;
  district?: { id: string; name: string; nameBn?: string | null };
  profile?: { id: string; name?: string | null; mobile?: string | null };
  formSubmission?: { id: string; data?: Record<string, unknown> };
}

interface CircularAppDetail extends CircularAppRow {
  edits?: Array<{ id: string; version: number; editedAt: string }>;
  notes?: Array<{ id: string; note: string; createdAt: string }>;
}

interface DryRunPreview {
  audienceSize: number;
  optedOutCount: number;
  sampleText: string;
  estimate?: { totalSegments?: number; totalEstimatedCost?: number };
}

export default function AdminCircularDashboardPage() {
  const params = useParams<{ id: string }>();
  const perms = useAdminCircularPerms();

  const [circular, setCircular] = useState<CircularListItem | null>(null);
  const [summary, setSummary] = useState<{
    districts: DistrictBoardRow[];
    totals: {
      seats: number;
      applications: number;
      selected: number;
      waitlisted: number;
      notSelected: number;
      seatsLeft: number;
      checkedIn: number;
    };
  } | null>(null);
  const [applications, setApplications] = useState<CircularAppRow[]>([]);
  const [divisions, setDivisions] = useState<GeoUnitItem[]>([]);
  const [allDistricts, setAllDistricts] = useState<GeoUnitItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [divisionFilter, setDivisionFilter] = useState("ALL");
  const [districtFilter, setDistrictFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [mismatchOnly, setMismatchOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [exportDistrict, setExportDistrict] = useState("");

  // Selection & Bulk Actions
  const [selectedAppIds, setSelectedAppIds] = useState<string[]>([]);
  const [bulkModal, setBulkModal] = useState<{
    action: "UNDER_REVIEW" | "SELECTED" | "WAITLISTED" | "NOT_SELECTED";
  } | null>(null);
  const [bulkReason, setBulkReason] = useState("");

  // Detail Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [appDetail, setAppDetail] = useState<CircularAppDetail | null>(null);
  const [detailStatus, setDetailStatus] = useState("UNDER_REVIEW");
  const [detailReason, setDetailReason] = useState("");
  const [correctionMsg, setCorrectionMsg] = useState("");
  const [overrideOutcome, setOverrideOutcome] = useState<
    "ELIGIBLE" | "WAITLIST" | "NOT_ELIGIBLE"
  >("ELIGIBLE");
  const [overrideReason, setOverrideReason] = useState("");
  const [newNote, setNewNote] = useState("");

  // District Action Modals
  const [extendModal, setExtendModal] = useState<{
    districtId: string;
    districtName: string;
  } | null>(null);
  const [extendDate, setExtendDate] = useState("");
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Dry-run & Selection Messaging
  const [msgStatus, setMsgStatus] = useState<
    "SELECTED" | "WAITLISTED" | "NOT_SELECTED"
  >("SELECTED");
  const [msgDistrict, setMsgDistrict] = useState("");
  const [dryRunResult, setDryRunResult] = useState<DryRunPreview | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, sRes, aRes] = await Promise.all([
        circularFetch(`/admin/circulars/${params.id}`),
        circularFetch(`/admin/circulars/${params.id}/reports/summary`),
        circularFetch(`/admin/circulars/${params.id}/applications`),
      ]);
      if (cRes.ok) setCircular(await cRes.json());
      if (sRes.ok) setSummary(await sRes.json());
      if (aRes.ok) {
        const aJson = await aRes.json();
        setApplications(Array.isArray(aJson?.data) ? aJson.data : []);
      }
    } catch {
      setError("ড্যাশবোর্ডের তথ্য লোড করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    let active = true;
    Promise.all([
      circularFetch(`/admin/circulars/${params.id}`),
      circularFetch(`/admin/circulars/${params.id}/reports/summary`),
      circularFetch(`/admin/circulars/${params.id}/applications`),
    ])
      .then(async ([cRes, sRes, aRes]) => {
        if (!active) return;
        if (cRes.ok) setCircular(await cRes.json());
        if (sRes.ok) setSummary(await sRes.json());
        if (aRes.ok) {
          const aJson = await aRes.json();
          if (active)
            setApplications(Array.isArray(aJson?.data) ? aJson.data : []);
        }
      })
      .catch(() => {
        if (active) setError("ড্যাশবোর্ডের তথ্য লোড করতে সমস্যা হয়েছে।");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    circularFetch("/geo/units?type=division")
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => Array.isArray(list) && setDivisions(list))
      .catch(() => {});
    circularFetch("/geo/units?type=district")
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => Array.isArray(list) && setAllDistricts(list))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [params.id]);

  const districtStatusMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of circular?.districtAllocations || []) {
      map.set(d.districtId, d.status || "OPEN");
    }
    return map;
  }, [circular]);

  const districtParentMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const d of allDistricts) {
      map.set(d.id, d.parentId || null);
    }
    return map;
  }, [allDistricts]);

  const filteredDistricts = useMemo(() => {
    return (summary?.districts || []).filter((d) => {
      if (divisionFilter !== "ALL") {
        const pId = districtParentMap.get(d.districtId);
        if (pId !== divisionFilter) return false;
      }
      if (districtFilter !== "ALL" && d.districtId !== districtFilter) {
        return false;
      }
      return true;
    });
  }, [summary, divisionFilter, districtFilter, districtParentMap]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (districtFilter !== "ALL" && a.districtId !== districtFilter)
        return false;
      if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
      if (mismatchOnly && !a.districtMismatch) return false;
      if (!q) return true;
      const name = String(
        a.formSubmission?.data?.name || a.profile?.name || "",
      ).toLowerCase();
      return (
        a.applicationNo.toLowerCase().includes(q) ||
        name.includes(q) ||
        String(a.profile?.mobile || "")
          .toLowerCase()
          .includes(q)
      );
    });
  }, [applications, districtFilter, statusFilter, mismatchOnly, search]);

  const unreadSubmittedCount = useMemo(
    () => applications.filter((a) => a.status === "SUBMITTED").length,
    [applications],
  );
  const mismatchCount = useMemo(
    () => applications.filter((a) => a.districtMismatch).length,
    [applications],
  );

  const openApplicationDetail = async (appId: string) => {
    setBusy(true);
    try {
      const res = await circularFetch(
        `/admin/circulars/${params.id}/applications/${appId}`,
      );
      if (res.ok) {
        const detail = await res.json();
        setAppDetail(detail);
        setDetailStatus(detail.status || "UNDER_REVIEW");
        setDetailReason("");
        setCorrectionMsg("");
        setOverrideReason("");
        setNewNote("");
        setDrawerOpen(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (
    path: string,
    options: RequestInit,
    okText: string,
  ) => {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await circularFetch(path, options);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "কার্যক্রম ব্যর্থ হয়েছে।");
        return null;
      }
      setSuccessMsg(okText);
      await loadAll();
      return data;
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleBulkSubmit = async () => {
    if (!bulkModal || selectedAppIds.length === 0) return;
    const res = await runAction(
      `/admin/circulars/${params.id}/applications/bulk`,
      {
        method: "POST",
        body: JSON.stringify({
          applicationIds: selectedAppIds,
          action: bulkModal.action,
          reason: bulkReason,
        }),
      },
      "বাল্ক স্ট্যাটাস সফলভাবে হালনাগাদ হয়েছে।",
    );
    if (res) {
      setBulkModal(null);
      setBulkReason("");
      setSelectedAppIds([]);
    }
  };

  const handleDryRunMessages = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await circularFetch(
        `/admin/circulars/${params.id}/messages/selection`,
        {
          method: "POST",
          body: JSON.stringify({
            status: msgStatus,
            districtId: msgDistrict || undefined,
            dryRun: true,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "ড্রাই-রান প্রিভিউ ব্যর্থ হয়েছে।");
      } else {
        setDryRunResult(data);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExportDownload = async (
    kind: "csv" | "pdf" | "summary-pdf",
    type = "applicants",
  ) => {
    setBusy(true);
    setError(null);
    try {
      const url =
        kind === "summary-pdf"
          ? `/admin/circulars/${params.id}/reports/district-summary/pdf`
          : `/admin/circulars/${params.id}/export/${kind}?type=${type}${
              exportDistrict
                ? `&districtId=${encodeURIComponent(exportDistrict)}`
                : ""
            }`;
      const res = await circularFetch(url);
      if (!res.ok) {
        setError("ফাইল ডাউনলোড করা যায়নি।");
        return;
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download =
        kind === "summary-pdf"
          ? `circular-${params.id}-district-summary.pdf`
          : `circular-${params.id}-${type}.${kind}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      setSuccessMsg("রিপোর্ট সফলভাবে ডাউনলোড হয়েছে।");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !circular) {
    return <Skeleton className="h-72 w-full" />;
  }

  if (!circular) {
    return (
      <EmptyState
        title="সার্কুলার পাওয়া যায়নি"
        description={error || "অনুরোধকৃত সার্কুলারটি খুঁজে পাওয়া যায়নি।"}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SectionHeader
          align="left"
          title={circular.title}
          subtitle={`বিজ্ঞপ্তি নং: ${circular.circularNo} | অবস্থা: ${circular.status}`}
        />
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/circulars">
            <Button variant="outline" size="sm">
              তালিকা
            </Button>
          </Link>
          <Link href="/admin/audit-logs">
            <Button variant="outline" size="sm">
              অডিট ট্রেইল
            </Button>
          </Link>
          {perms.canManage && (
            <Link href={`/admin/circulars/${circular.id}/edit`}>
              <Button variant="outline" size="sm">
                সম্পাদনা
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

      {/* Top KPIs */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <StatTile label="মোট আসন" value={toBnDigits(summary.totals.seats)} />
          <StatTile
            label="মোট আবেদন"
            value={toBnDigits(summary.totals.applications)}
          />
          <StatTile
            label="নির্বাচিত"
            value={toBnDigits(summary.totals.selected)}
          />
          <StatTile
            label="অপেক্ষমাণ"
            value={toBnDigits(summary.totals.waitlisted)}
          />
          <StatTile
            label="খালি আসন"
            value={toBnDigits(summary.totals.seatsLeft)}
          />
        </div>
      )}

      <Tabs
        items={[
          {
            id: "board",
            label: "জেলা বোর্ড",
            content: (
              <div className="space-y-4">
                <Card className="p-4">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <Select
                      aria-label="বিভাগ ফিল্টার"
                      value={divisionFilter}
                      onChange={(e) => setDivisionFilter(e.target.value)}
                    >
                      <option value="ALL">সকল বিভাগ</option>
                      {divisions.map((div) => (
                        <option key={div.id} value={div.id}>
                          {div.nameBn || div.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      aria-label="জেলা ফিল্টার"
                      value={districtFilter}
                      onChange={(e) => setDistrictFilter(e.target.value)}
                    >
                      <option value="ALL">সকল জেলা</option>
                      {(summary?.districts || []).map((d) => (
                        <option key={d.districtId} value={d.districtId}>
                          {d.districtName}
                        </option>
                      ))}
                    </Select>
                    <div className="flex items-center justify-end gap-2">
                      {perms.canManage && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            setConfirmModal({
                              title: "জেলাভিত্তিক স্ক্রিনিং চালান",
                              message:
                                "সব জেলার আসন কোটা অনুযায়ী আবেদনকারীদের স্ক্রিনিং, ওয়েটলিস্ট ও QR পাস তৈরি করা হবে। এগোতে চান?",
                              onConfirm: async () => {
                                await runAction(
                                  `/admin/circulars/${circular.id}/screen`,
                                  {
                                    method: "POST",
                                    body: JSON.stringify({ finalize: true }),
                                  },
                                  "জেলাভিত্তিক স্ক্রিনিং এবং QR পাস তৈরি সম্পন্ন হয়েছে।",
                                );
                                setConfirmModal(null);
                              },
                            })
                          }
                        >
                          স্ক্রিনিং ও সিলেকশন চালান
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {filteredDistricts.map((d) => {
                    const st = districtStatusMap.get(d.districtId) || "OPEN";
                    const pct =
                      d.seats > 0
                        ? Math.min(
                            100,
                            Math.round((d.selected / d.seats) * 100),
                          )
                        : 0;
                    return (
                      <Card key={d.districtId} className="p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-[#0F2920]">
                            {d.districtName}
                          </h4>
                          <Badge variant={st === "OPEN" ? "success" : "error"}>
                            {st === "OPEN" ? "খোলা" : "বন্ধ"}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs text-[#3F564C]">
                          <span>আসন: {toBnDigits(d.seats)}</span>
                          <span>আবেদন: {toBnDigits(d.applications)}</span>
                          <span>নির্বাচিত: {toBnDigits(d.selected)}</span>
                          <span>অপেক্ষমাণ: {toBnDigits(d.waitlisted)}</span>
                          <span>খালি: {toBnDigits(d.seatsLeft)}</span>
                          <span>উপস্থিতি: {toBnDigits(d.checkedIn)}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full bg-[#007A3D]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {perms.canManage && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setExtendModal({
                                  districtId: d.districtId,
                                  districtName: d.districtName,
                                })
                              }
                            >
                              সময় বাড়ান
                            </Button>
                            {st === "OPEN" ? (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() =>
                                  setConfirmModal({
                                    title: "জেলা বন্ধ নিশ্চিতকরণ",
                                    message: `${d.districtName} জেলার আবেদন গ্রহণ বন্ধ করতে চান?`,
                                    onConfirm: async () => {
                                      await runAction(
                                        `/admin/circulars/${circular.id}/districts/${d.districtId}/close`,
                                        { method: "POST" },
                                        `${d.districtName} জেলা বন্ধ করা হয়েছে।`,
                                      );
                                      setConfirmModal(null);
                                    },
                                  })
                                }
                              >
                                বন্ধ করুন
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  runAction(
                                    `/admin/circulars/${circular.id}/districts/${d.districtId}/reopen`,
                                    { method: "POST" },
                                    `${d.districtName} জেলা পুনরায় খোলা হয়েছে।`,
                                  )
                                }
                              >
                                খুলুন
                              </Button>
                            )}
                            {d.waitlisted > 0 && (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() =>
                                  setConfirmModal({
                                    title: "ওয়েটলিস্ট প্রমোশন",
                                    message: `${d.districtName} জেলার পরবর্তী অপেক্ষমাণ প্রার্থীকে নির্বাচিত ও QR পাস/SMS দিতে চান?`,
                                    onConfirm: async () => {
                                      await runAction(
                                        `/admin/circulars/${circular.id}/districts/${d.districtId}/promote`,
                                        {
                                          method: "POST",
                                          body: JSON.stringify({}),
                                        },
                                        `${d.districtName} জেলার ওয়েটলিস্ট থেকে ১ জন উন্নীত হয়েছেন।`,
                                      );
                                      setConfirmModal(null);
                                    },
                                  })
                                }
                              >
                                ওয়েটলিস্ট প্রমোশন
                              </Button>
                            )}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              </div>
            ),
          },
          {
            id: "inbox",
            label: `আবেদন ইনবক্স (${toBnDigits(unreadSubmittedCount)} নতুন)`,
            content: (
              <div className="space-y-4">
                <Card className="p-4 space-y-3">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                    <Input
                      placeholder="আবেদন নং, নাম বা মোবাইল..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <Select
                      aria-label="ইনবক্স জেলা ফিল্টার"
                      value={districtFilter}
                      onChange={(e) => setDistrictFilter(e.target.value)}
                    >
                      <option value="ALL">সকল জেলা</option>
                      {(summary?.districts || []).map((d) => (
                        <option key={d.districtId} value={d.districtId}>
                          {d.districtName}
                        </option>
                      ))}
                    </Select>
                    <Select
                      aria-label="আবেদনের অবস্থা"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <option value="ALL">সকল অবস্থা</option>
                      <option value="SUBMITTED">SUBMITTED</option>
                      <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                      <option value="NEEDS_CORRECTION">NEEDS_CORRECTION</option>
                      <option value="SELECTED">SELECTED</option>
                      <option value="WAITLISTED">WAITLISTED</option>
                      <option value="NOT_SELECTED">NOT_SELECTED</option>
                      <option value="WITHDRAWN">WITHDRAWN</option>
                    </Select>
                    <div className="flex items-center">
                      <Checkbox
                        label={`জেলা অমিল কিউ (${toBnDigits(mismatchCount)})`}
                        checked={mismatchOnly}
                        onChange={(e) => setMismatchOnly(e.target.checked)}
                      />
                    </div>
                  </div>

                  {perms.canManage && selectedAppIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#EBF5EF] p-2 text-xs">
                      <span className="font-semibold text-[#005C2E]">
                        নির্বাচিত: {toBnDigits(selectedAppIds.length)} জন
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setBulkModal({ action: "UNDER_REVIEW" })}
                      >
                        যাচাইাধীন
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setBulkModal({ action: "SELECTED" })}
                      >
                        নির্বাচন করুন
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setBulkModal({ action: "WAITLISTED" })}
                      >
                        অপেক্ষমাণ
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setBulkModal({ action: "NOT_SELECTED" })}
                      >
                        অমনোনীত
                      </Button>
                    </div>
                  )}
                </Card>

                <Card className="overflow-x-auto p-4">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b bg-[#FAF7F1] text-left text-[#0F2920]">
                        {perms.canManage && <th className="p-2">বাছাই</th>}
                        <th className="p-2">আবেদন নং</th>
                        <th className="p-2">আবেদনকারী</th>
                        <th className="p-2">মোবাইল</th>
                        <th className="p-2">জেলা</th>
                        <th className="p-2">সময়</th>
                        <th className="p-2">অবস্থা</th>
                        <th className="p-2">বিস্তারিত</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredApps.map((app) => (
                        <tr key={app.id} className="border-b">
                          {perms.canManage && (
                            <td className="p-2">
                              <input
                                type="checkbox"
                                aria-label={`Select ${app.applicationNo}`}
                                checked={selectedAppIds.includes(app.id)}
                                onChange={(e) =>
                                  setSelectedAppIds((prev) =>
                                    e.target.checked
                                      ? [...prev, app.id]
                                      : prev.filter((x) => x !== app.id),
                                  )
                                }
                              />
                            </td>
                          )}
                          <td className="p-2 font-mono">{app.applicationNo}</td>
                          <td className="p-2">
                            {String(
                              app.formSubmission?.data?.name ||
                                app.profile?.name ||
                                "-",
                            )}
                            {app.districtMismatch && (
                              <span className="ml-2">
                                <Badge variant="warning">জেলা অমিল</Badge>
                              </span>
                            )}
                          </td>
                          <td className="p-2">{app.profile?.mobile || "-"}</td>
                          <td className="p-2">
                            {app.district?.nameBn || app.district?.name || "-"}
                          </td>
                          <td className="p-2">
                            {formatDhakaDateTime(app.submittedAt)}
                          </td>
                          <td className="p-2">
                            <Badge variant="neutral">{app.status}</Badge>
                          </td>
                          <td className="p-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openApplicationDetail(app.id)}
                            >
                              দেখুন
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            ),
          },
          {
            id: "messaging",
            label: "সিলেকশন মেসেজিং",
            content: (
              <Card className="p-6 space-y-4">
                <h3 className="text-base font-bold text-[#0F2920]">
                  জেলাভিত্তিক সিলেকশন / ওয়েটলিস্ট এসএমএস (Dry-Run ও Mock Send)
                </h3>
                {!perms.canManage ? (
                  <p className="text-sm text-[#3F564C]">
                    মেসেজ পাঠানোর অনুমতি আপনার নেই।
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <Select
                        aria-label="টার্গেট অবস্থা"
                        value={msgStatus}
                        onChange={(e) =>
                          setMsgStatus(
                            e.target.value as
                              "SELECTED" | "WAITLISTED" | "NOT_SELECTED",
                          )
                        }
                      >
                        <option value="SELECTED">নির্বাচিত (SELECTED)</option>
                        <option value="WAITLISTED">
                          অপেক্ষমাণ (WAITLISTED)
                        </option>
                        <option value="NOT_SELECTED">
                          অমনোনীত (NOT_SELECTED)
                        </option>
                      </Select>
                      <Select
                        aria-label="মেসেজিং জেলা"
                        value={msgDistrict}
                        onChange={(e) => setMsgDistrict(e.target.value)}
                      >
                        <option value="">সকল জেলা</option>
                        {(summary?.districts || []).map((d) => (
                          <option key={d.districtId} value={d.districtId}>
                            {d.districtName}
                          </option>
                        ))}
                      </Select>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={handleDryRunMessages}
                        >
                          ড্রাই-রান প্রিভিউ
                        </Button>
                        <Button
                          variant="primary"
                          disabled={busy || !dryRunResult}
                          onClick={() =>
                            setConfirmModal({
                              title: "এসএমএস প্রেরণ নিশ্চিতকরণ",
                              message: `${toBnDigits(dryRunResult?.audienceSize || 0)} জন প্রাপককে (মক/কিউ মোডে) এসএমএস পাঠাতে চান?`,
                              onConfirm: async () => {
                                await runAction(
                                  `/admin/circulars/${circular.id}/messages/selection`,
                                  {
                                    method: "POST",
                                    body: JSON.stringify({
                                      status: msgStatus,
                                      districtId: msgDistrict || undefined,
                                      dryRun: false,
                                      respectQuietHours: false,
                                    }),
                                  },
                                  "সিলেকশন এসএমএস প্রেরণ সম্পন্ন হয়েছে।",
                                );
                                setConfirmModal(null);
                              },
                            })
                          }
                        >
                          পাঠান (Mock Mode)
                        </Button>
                      </div>
                    </div>

                    {dryRunResult && (
                      <div className="rounded-lg border border-slate-200 bg-[#FAF7F1] p-4 text-xs space-y-2">
                        <p>
                          <strong>মোট প্রাপক:</strong>{" "}
                          {toBnDigits(dryRunResult.audienceSize)} জন |{" "}
                          <strong>Opt-out বাদ:</strong>{" "}
                          {toBnDigits(dryRunResult.optedOutCount)} জন |{" "}
                          <strong>আনুমানিক সেগমেন্ট:</strong>{" "}
                          {toBnDigits(
                            dryRunResult.estimate?.totalSegments || 0,
                          )}{" "}
                          | <strong>আনুমানিক খরচ:</strong>{" "}
                          {toBnDigits(
                            dryRunResult.estimate?.totalEstimatedCost || 0,
                          )}{" "}
                          টাকা
                        </p>
                        <p>
                          <strong>নমুনা বাংলা বার্তা:</strong>{" "}
                          {dryRunResult.sampleText}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </Card>
            ),
          },
          {
            id: "exports",
            label: "রিপোর্ট ও এক্সপোর্ট",
            content: (
              <Card className="p-6 space-y-4">
                {!perms.canExport ? (
                  <p className="text-sm text-[#3F564C]">
                    রিপোর্ট এক্সপোর্ট করার অনুমতি আপনার নেই।
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="w-64">
                        <Select
                          aria-label="এক্সপোর্ট জেলা"
                          value={exportDistrict}
                          onChange={(e) => setExportDistrict(e.target.value)}
                        >
                          <option value="">সকল জেলা (পূর্ণ সার্কুলার)</option>
                          {(summary?.districts || []).map((d) => (
                            <option key={d.districtId} value={d.districtId}>
                              {d.districtName}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleExportDownload("summary-pdf")}
                      >
                        এক-ক্লিক জেলা সারসংক্ষেপ PDF
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {(
                        [
                          "applicants",
                          "selected",
                          "waitlist",
                          "attendance",
                        ] as const
                      ).map((kind) => (
                        <div
                          key={kind}
                          className="rounded-lg border border-slate-200 p-3 space-y-2"
                        >
                          <p className="text-xs font-bold text-[#0F2920] uppercase">
                            {kind}
                          </p>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => handleExportDownload("csv", kind)}
                            >
                              CSV
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => handleExportDownload("pdf", kind)}
                            >
                              বাংলা PDF
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </Card>
            ),
          },
        ]}
      />

      {/* Application Detail Drawer */}
      <Drawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={`আবেদন বিবরণ — ${appDetail?.applicationNo || ""}`}
      >
        {appDetail && (
          <div className="space-y-4 text-xs">
            <div className="rounded bg-[#FAF7F1] p-3 space-y-1">
              <p>
                <strong>নাম:</strong>{" "}
                {String(
                  appDetail.formSubmission?.data?.name ||
                    appDetail.profile?.name ||
                    "-",
                )}
              </p>
              <p>
                <strong>মোবাইল:</strong> {appDetail.profile?.mobile || "-"}
              </p>
              <p>
                <strong>জেলা:</strong>{" "}
                {appDetail.district?.nameBn || appDetail.district?.name}
              </p>
              <p>
                <strong>অবস্থা:</strong> {appDetail.status}
              </p>
            </div>

            {perms.canManage && (
              <>
                <div className="space-y-2 border-t pt-3">
                  <p className="font-bold text-[#0F2920]">
                    অবস্থা পরিবর্তন (বাধ্যতামূলক কারণ)
                  </p>
                  <Select
                    value={detailStatus}
                    onChange={(e) => setDetailStatus(e.target.value)}
                  >
                    <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                    <option value="NEEDS_CORRECTION">NEEDS_CORRECTION</option>
                    <option value="SELECTED">SELECTED</option>
                    <option value="WAITLISTED">WAITLISTED</option>
                    <option value="NOT_SELECTED">NOT_SELECTED</option>
                  </Select>
                  <Input
                    placeholder="কারণ লিখুন *"
                    value={detailReason}
                    onChange={(e) => setDetailReason(e.target.value)}
                  />
                  {detailStatus === "NEEDS_CORRECTION" && (
                    <Input
                      placeholder="আবেদনকারীর জন্য সংশোধনের বার্তা"
                      value={correctionMsg}
                      onChange={(e) => setCorrectionMsg(e.target.value)}
                    />
                  )}
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy || detailReason.trim().length < 2}
                    onClick={async () => {
                      await runAction(
                        `/admin/circulars/${circular.id}/applications/${appDetail.id}/status`,
                        {
                          method: "PATCH",
                          body: JSON.stringify({
                            status: detailStatus,
                            reason: detailReason,
                            correctionMessage: correctionMsg || undefined,
                          }),
                        },
                        "আবেদনের অবস্থা হালনাগাদ হয়েছে।",
                      );
                      await openApplicationDetail(appDetail.id);
                    }}
                  >
                    অবস্থা সংরক্ষণ
                  </Button>
                </div>

                <div className="space-y-2 border-t pt-3">
                  <p className="font-bold text-[#0F2920]">স্ক্রিনিং ওভাররাইড</p>
                  <Select
                    value={overrideOutcome}
                    onChange={(e) =>
                      setOverrideOutcome(
                        e.target.value as
                          "ELIGIBLE" | "WAITLIST" | "NOT_ELIGIBLE",
                      )
                    }
                  >
                    <option value="ELIGIBLE">ELIGIBLE (SELECTED)</option>
                    <option value="WAITLIST">WAITLIST</option>
                    <option value="NOT_ELIGIBLE">NOT_ELIGIBLE</option>
                  </Select>
                  <Input
                    placeholder="ওভাররাইড কারণ *"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || overrideReason.trim().length < 2}
                    onClick={async () => {
                      await runAction(
                        `/admin/circulars/${circular.id}/applications/${appDetail.id}/override`,
                        {
                          method: "POST",
                          body: JSON.stringify({
                            outcome: overrideOutcome,
                            reason: overrideReason,
                          }),
                        },
                        "অ্যাডমিন ওভাররাইড সংরক্ষিত হয়েছে।",
                      );
                      await openApplicationDetail(appDetail.id);
                    }}
                  >
                    ওভাররাইড করুন
                  </Button>
                </div>

                <div className="space-y-2 border-t pt-3">
                  <p className="font-bold text-[#0F2920]">অভ্যন্তরীণ নোট</p>
                  <Textarea
                    rows={2}
                    placeholder="নোট লিখুন..."
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || !newNote.trim()}
                    onClick={async () => {
                      await runAction(
                        `/admin/circulars/${circular.id}/applications/${appDetail.id}/notes`,
                        {
                          method: "POST",
                          body: JSON.stringify({ note: newNote }),
                        },
                        "নোট যোগ করা হয়েছে।",
                      );
                      await openApplicationDetail(appDetail.id);
                    }}
                  >
                    নোট যোগ করুন
                  </Button>
                </div>
              </>
            )}

            <div className="space-y-1 border-t pt-3">
              <p className="font-bold text-[#0F2920]">
                সম্পাদনার ইতিহাস (Edit Diffs)
              </p>
              {(appDetail.edits || []).length === 0 ? (
                <p className="text-[#3F564C]">কোনো সম্পাদনা নেই</p>
              ) : (
                (appDetail.edits || []).map((ed) => (
                  <div key={ed.id} className="rounded border p-2">
                    সংস্করণ #{ed.version} — {formatDhakaDateTime(ed.editedAt)}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Bulk Action Modal */}
      <Modal
        isOpen={Boolean(bulkModal)}
        onClose={() => !busy && setBulkModal(null)}
        title="বাল্ক স্ট্যাটাস পরিবর্তন"
      >
        <p className="mb-2 text-xs text-[#3F564C]">
          নির্বাচিত {toBnDigits(selectedAppIds.length)} জন আবেদনকারীর জন্য
          বাধ্যতামূলক কারণ লিখুন:
        </p>
        <Input
          placeholder="কারণ লিখুন *"
          value={bulkReason}
          onChange={(e) => setBulkReason(e.target.value)}
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setBulkModal(null)}
          >
            বাতিল
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={busy || bulkReason.trim().length < 2}
            onClick={handleBulkSubmit}
          >
            নিশ্চিত করুন
          </Button>
        </div>
      </Modal>

      {/* Extend Deadline Modal */}
      <Modal
        isOpen={Boolean(extendModal)}
        onClose={() => !busy && setExtendModal(null)}
        title={`সময়সীমা বাড়ান — ${extendModal?.districtName || ""}`}
      >
        <Input
          type="datetime-local"
          value={extendDate}
          onChange={(e) => setExtendDate(e.target.value)}
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setExtendModal(null)}
          >
            বাতিল
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={busy || !extendDate}
            onClick={async () => {
              if (!extendModal) return;
              await runAction(
                `/admin/circulars/${circular.id}/districts/${extendModal.districtId}/extend`,
                {
                  method: "PATCH",
                  body: JSON.stringify({
                    deadlineOverride: new Date(extendDate).toISOString(),
                  }),
                },
                `${extendModal.districtName} জেলার সময়সীমা বাড়ানো হয়েছে।`,
              );
              setExtendModal(null);
            }}
          >
            সংরক্ষণ করুন
          </Button>
        </div>
      </Modal>

      {/* Generic Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmModal)}
        onClose={() => !busy && setConfirmModal(null)}
        title={confirmModal?.title || "নিশ্চিতকরণ"}
      >
        <p className="text-sm text-[#3F564C]">{confirmModal?.message}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => setConfirmModal(null)}
          >
            বাতিল
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() => confirmModal?.onConfirm()}
          >
            {busy ? "প্রক্রিয়াকরণ চলছে..." : "নিশ্চিত করুন"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
