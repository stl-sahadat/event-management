"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Button, Input, Modal, Select, Textarea } from "@/components/ui";
import { getCsrfToken } from "@/lib/csrf";

interface ScreeningResultRow {
  id: string;
  formSubmissionId: string;
  outcome: "ELIGIBLE" | "NOT_ELIGIBLE" | "WAITLIST" | string;
  reasonCode?: string | null;
  reasonBn?: string | null;
  reasonEn?: string | null;
  rank?: number | null;
  points?: number | null;
  isOverridden?: boolean;
  overriddenBy?: string | null;
  overrideReason?: string | null;
  overriddenAt?: string | null;
  originalOutcome?: string | null;
  formSubmission?: {
    id: string;
    data?: Record<string, unknown>;
    profile?: {
      id: string;
      name?: string | null;
      mobile: string;
      category?: string | null;
      district?: { name?: string | null; nameBn?: string | null } | null;
    };
    invitation?: { id: string; qrToken?: string | null } | null;
  };
}

interface OverrideLogItem {
  id: string;
  formSubmissionId: string;
  previousOutcome: string;
  newOutcome: string;
  reason: string;
  changedBy?: { email?: string; adminId?: string };
  changedAt: string;
  applicantName?: string;
}

interface CustomRule {
  field: string;
  operator: string;
  value: string;
  points: number;
}

export default function ScreeningPanel({ eventId }: { eventId: string }) {
  const [logic, setLogic] = useState<"AND" | "OR">("AND");
  const [minAge, setMinAge] = useState("18");
  const [maxAge, setMaxAge] = useState("60");
  const [educationIn, setEducationIn] = useState("");
  const [categoryEq, setCategoryEq] = useState("");
  const [pastPolicy, setPastPolicy] = useState<"" | "EXCLUDE" | "PREFER">("");
  const [defaultQuota, setDefaultQuota] = useState("50");
  const [customRules, setCustomRules] = useState<CustomRule[]>([]);

  const [results, setResults] = useState<ScreeningResultRow[]>([]);
  const [overrides, setOverrides] = useState<OverrideLogItem[]>([]);
  const [dryRunPreview, setDryRunPreview] = useState<{
    eligibleCount: number;
    waitlistCount: number;
    notEligibleCount: number;
    total: number;
  } | null>(null);
  const [reScreenDiff, setReScreenDiff] = useState<Record<
    string,
    unknown
  > | null>(null);

  const [outcomeFilter, setOutcomeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [detailRow, setDetailRow] = useState<ScreeningResultRow | null>(null);
  const [overrideRow, setOverrideRow] = useState<ScreeningResultRow | null>(
    null,
  );
  const [overrideOutcomeVal, setOverrideOutcomeVal] = useState("ELIGIBLE");
  const [overrideReason, setOverrideReason] = useState("");

  const [promoteRow, setPromoteRow] = useState<ScreeningResultRow | null>(null);

  const [bulkOutcome, setBulkOutcome] = useState<
    "ELIGIBLE" | "WAITLIST" | "NOT_ELIGIBLE"
  >("ELIGIBLE");
  const [bulkTemplate, setBulkTemplate] = useState("");
  const [bulkPreview, setBulkPreview] = useState<{
    audienceSize: number;
    sampleText: string;
    estimatedSegments: number;
    estimatedCostBdt: number;
  } | null>(null);
  const [bulkSentResult, setBulkSentResult] = useState<{
    sentCount: number;
    deliveryStatus: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authHeaders = useCallback((withCsrf = false) => {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("token") || localStorage.getItem("admin_token")
        : null;
    const csrf = withCsrf ? getCsrfToken() : "";
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    };
  }, []);

  const loadScreeningData = useCallback(async () => {
    try {
      const [critRes, resRes, ovRes] = await Promise.all([
        fetch(`/api/screening/${eventId}/criteria`, {
          credentials: "include",
          headers: authHeaders(),
        }),
        fetch(`/api/screening/${eventId}/results`, {
          credentials: "include",
          headers: authHeaders(),
        }),
        fetch(`/api/screening/${eventId}/overrides`, {
          credentials: "include",
          headers: authHeaders(),
        }),
      ]);

      if (critRes.ok) {
        const crit = await critRes.json();
        const r = crit?.rules || {};
        if (r.logic === "OR" || r.logic === "AND") setLogic(r.logic);
        if (r.pastParticipation?.mode) setPastPolicy(r.pastParticipation.mode);
        if (r.districtQuotas?.default !== undefined) {
          setDefaultQuota(String(r.districtQuotas.default));
        }
      }
      if (resRes.ok) {
        const rows = await resRes.json();
        if (Array.isArray(rows)) setResults(rows);
      }
      if (ovRes.ok) {
        const ovs = await ovRes.json();
        if (Array.isArray(ovs)) setOverrides(ovs);
      }
    } catch {
      // ignore
    }
  }, [eventId, authHeaders]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadScreeningData();
    });
    return () => {
      active = false;
    };
  }, [loadScreeningData]);

  const buildRulesPayload = () => {
    const conditionsArr: Record<string, unknown>[] = [];
    if (minAge.trim()) {
      conditionsArr.push({
        type: "CONDITION",
        field: "age",
        operator: ">=",
        value: Number(minAge),
        reasonCode: "FAILED_AGE",
      });
    }
    if (maxAge.trim()) {
      conditionsArr.push({
        type: "CONDITION",
        field: "age",
        operator: "<=",
        value: Number(maxAge),
        reasonCode: "FAILED_AGE",
      });
    }
    if (educationIn.trim()) {
      conditionsArr.push({
        type: "CONDITION",
        field: "education",
        operator: "in",
        value: educationIn
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        reasonCode: "FAILED_EDUCATION",
      });
    }
    if (categoryEq.trim()) {
      conditionsArr.push({
        type: "CONDITION",
        field: "category",
        operator: "==",
        value: categoryEq.trim(),
      });
    }
    for (const cr of customRules) {
      if (!cr.field.trim()) continue;
      const numericOps = [">=", "<=", ">", "<"];
      const parsedVal = numericOps.includes(cr.operator)
        ? Number(cr.value)
        : cr.operator === "in" || cr.operator === "not_in"
          ? cr.value
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : cr.value;
      conditionsArr.push({
        type: "CONDITION",
        field: cr.field.trim(),
        operator: cr.operator,
        value: parsedVal,
        points: cr.points || 0,
      });
    }

    const payload: Record<string, unknown> = {
      type: logic,
      conditions: conditionsArr,
    };
    if (pastPolicy) {
      payload.pastParticipation = {
        mode: pastPolicy,
        bonusPoints: pastPolicy === "PREFER" ? 15 : 0,
      };
    }
    const q = Number(defaultQuota);
    if (Number.isFinite(q) && q > 0) {
      payload.districtQuotas = { default: q };
    }
    return payload;
  };

  const handleSaveCriteria = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/screening/${eventId}/criteria`, {
        method: "PUT",
        credentials: "include",
        headers: authHeaders(true),
        body: JSON.stringify({ rules: buildRulesPayload() }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || "মানদণ্ড সংরক্ষণ ব্যর্থ হয়েছে");
      }
      setStatusMsg("স্ক্রিনিং মানদণ্ড সফলভাবে সংরক্ষিত হয়েছে।");
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "মানদণ্ড সংরক্ষণ ব্যর্থ হয়েছে",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRunScreening = async (dryRun: boolean, isReScreen = false) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const endpoint = isReScreen
        ? `/api/screening/${eventId}/re-screen`
        : `/api/screening/${eventId}/process`;
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: authHeaders(true),
        body: JSON.stringify(
          isReScreen ? { preserveOverrides: true, dryRun } : { dryRun },
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || "স্ক্রিনিং পরিচালনা ব্যর্থ হয়েছে");
      }
      if (dryRun) {
        const summary = data.summary || data;
        setDryRunPreview({
          eligibleCount: summary.eligibleCount ?? summary.eligible ?? 0,
          waitlistCount: summary.waitlistCount ?? summary.waitlist ?? 0,
          notEligibleCount:
            summary.notEligibleCount ?? summary.notEligible ?? 0,
          total: summary.total ?? summary.totalEvaluated ?? 0,
        });
        setStatusMsg("ড্রাই-রান প্রিভিউ সম্পন্ন হয়েছে (ডেটাবেসে পরিবর্তন হয়নি)।");
      } else {
        setDryRunPreview(null);
        if (isReScreen && data.diff) {
          setReScreenDiff(data.diff);
        }
        setStatusMsg(
          isReScreen
            ? "পুনঃস্ক্রিনিং সম্পন্ন হয়েছে এবং পরিবর্তনসমূহ (Diff) আপডেট হয়েছে।"
            : "স্ক্রিনিং প্রক্রিয়া সফলভাবে সম্পন্ন হয়েছে।",
        );
        await loadScreeningData();
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "স্ক্রিনিং পরিচালনা ব্যর্থ হয়েছে",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFinalizeSelection = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/screening/${eventId}/finalize`, {
        method: "POST",
        credentials: "include",
        headers: authHeaders(true),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || "নির্বাচন চূড়ান্ত করা ব্যর্থ হয়েছে");
      }
      setStatusMsg(
        data?.message ||
          "নির্বাচন চূড়ান্ত করা হয়েছে এবং আমন্ত্রণপত্র তৈরি সম্পন্ন হয়েছে।",
      );
      await loadScreeningData();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "নির্বাচন চূড়ান্ত করা ব্যর্থ হয়েছে",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOverrideSubmit = async () => {
    if (!overrideRow) return;
    if (!overrideReason.trim()) {
      setErrorMsg("ওভাররাইড করার জন্য কারণ উল্লেখ করা আবশ্যক");
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/screening/${eventId}/override`, {
        method: "POST",
        credentials: "include",
        headers: authHeaders(true),
        body: JSON.stringify({
          submissionId: overrideRow.formSubmissionId,
          outcome: overrideOutcomeVal,
          reason: overrideReason.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.message || "ফলাফল পরিবর্তন ব্যর্থ হয়েছে");
      }
      setOverrideRow(null);
      setOverrideReason("");
      setStatusMsg("ফলাফল পরিবর্তন (Override) ও অডিট লগ সংরক্ষিত হয়েছে।");
      await loadScreeningData();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "ফলাফল পরিবর্তন ব্যর্থ হয়েছে",
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePromoteConfirm = async () => {
    if (!promoteRow) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/screening/${eventId}/promote-waitlist`, {
        method: "POST",
        credentials: "include",
        headers: authHeaders(true),
        body: JSON.stringify({ submissionId: promoteRow.formSubmissionId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.message || "উত্তীর্ণ করা যায়নি");
      }
      setPromoteRow(null);
      setStatusMsg(
        "অপেক্ষমাণ আবেদনকারীকে নির্বাচিত করা হয়েছে এবং আইডেমপোটেন্ট QR পাস প্রস্তুত হয়েছে।",
      );
      await loadScreeningData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "উত্তীর্ণ করা যায়নি");
    } finally {
      setBusy(false);
    }
  };

  const handleBulkMessage = async (dryRun: boolean) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/screening/${eventId}/bulk-message`, {
        method: "POST",
        credentials: "include",
        headers: authHeaders(true),
        body: JSON.stringify({
          outcome: bulkOutcome,
          messageTemplate: bulkTemplate.trim() || undefined,
          dryRun,
          submissionIds: selectedIds.length > 0 ? selectedIds : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || "বার্তা প্রক্রিয়া ব্যর্থ হয়েছে");
      }
      if (dryRun) {
        setBulkPreview(data);
        setBulkSentResult(null);
      } else {
        setBulkSentResult(data);
        setStatusMsg(
          `সফলভাবে ${data.sentCount} জনকে বার্তা পাঠানো হয়েছে (${data.deliveryStatus})।`,
        );
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "বার্তা প্রক্রিয়া ব্যর্থ হয়েছে",
      );
    } finally {
      setBusy(false);
    }
  };

  const filteredResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    return results.filter((r) => {
      if (outcomeFilter !== "ALL" && r.outcome !== outcomeFilter) return false;
      if (!q) return true;
      const name = (r.formSubmission?.profile?.name || "").toLowerCase();
      const mobile = (r.formSubmission?.profile?.mobile || "").toLowerCase();
      const district = (
        r.formSubmission?.profile?.district?.name || ""
      ).toLowerCase();
      return name.includes(q) || mobile.includes(q) || district.includes(q);
    });
  }, [results, outcomeFilter, search]);

  const counts = useMemo(() => {
    return {
      ELIGIBLE: results.filter((r) => r.outcome === "ELIGIBLE").length,
      WAITLIST: results.filter((r) => r.outcome === "WAITLIST").length,
      NOT_ELIGIBLE: results.filter((r) => r.outcome === "NOT_ELIGIBLE").length,
    };
  }, [results]);

  return (
    <div data-testid="screening-panel" className="space-y-6">
      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div
          role="status"
          className="p-3 rounded-lg bg-[#EBF5EF] border border-[#007A3D]/25 text-xs text-[#005C2E]"
        >
          {statusMsg}
        </div>
      )}

      {/* 1. Criteria Builder */}
      <div className="bg-white rounded-xl border border-[#0F2920]/12 shadow-xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0F2920]/10 pb-3">
          <div>
            <h2 className="text-base font-bold text-[#0F2920]">
              স্ক্রিনিং মানদণ্ড নির্মাতা (Criteria Builder)
            </h2>
            <p className="text-xs text-[#3F564C]">
              বয়স, শিক্ষাগত যোগ্যতা, জেলা কোটা, পূর্ব অংশগ্রহণ ও কাস্টম AND/OR নিয়ম
              সেট করুন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={handleSaveCriteria}
              data-testid="scr-save-criteria-btn"
            >
              মানদণ্ড সংরক্ষণ করুন
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => handleRunScreening(true)}
              data-testid="scr-dry-run-btn"
            >
              ড্রাই-রান প্রিভিউ
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => handleRunScreening(false)}
              data-testid="scr-run-btn"
            >
              স্ক্রিনিং চালান
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => handleRunScreening(false, true)}
              data-testid="scr-rescreen-btn"
            >
              পুনঃস্ক্রিনিং (Diff)
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={handleFinalizeSelection}
              data-testid="scr-finalize-btn"
            >
              চূড়ান্ত নির্বাচন ও আমন্ত্রণ
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-6 gap-3">
          <Select
            label="গ্রুপ লজিক"
            value={logic}
            onChange={(e) => setLogic(e.target.value as "AND" | "OR")}
            options={[
              { label: "AND (সব শর্ত)", value: "AND" },
              { label: "OR (যেকোনো একটি)", value: "OR" },
            ]}
          />
          <Input
            type="number"
            label="সর্বনিম্ন বয়স"
            value={minAge}
            onChange={(e) => setMinAge(e.target.value)}
            data-testid="scr-min-age"
          />
          <Input
            type="number"
            label="সর্বোচ্চ বয়স"
            value={maxAge}
            onChange={(e) => setMaxAge(e.target.value)}
            data-testid="scr-max-age"
          />
          <Input
            label="শিক্ষাগত যোগ্যতা (কমা)"
            value={educationIn}
            onChange={(e) => setEducationIn(e.target.value)}
            placeholder="দাওরা, আলিম"
            data-testid="scr-education"
          />
          <Input
            label="ক্যাটাগরি/ভূমিকা"
            value={categoryEq}
            onChange={(e) => setCategoryEq(e.target.value)}
            placeholder="IMAM"
          />
          <Input
            type="number"
            label="জেলা কোটা (ডিফল্ট)"
            value={defaultQuota}
            onChange={(e) => setDefaultQuota(e.target.value)}
            data-testid="scr-district-quota"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <Select
            label="পূর্ব অংশগ্রহণ নীতি"
            value={pastPolicy}
            onChange={(e) =>
              setPastPolicy(e.target.value as "" | "EXCLUDE" | "PREFER")
            }
            options={[
              { label: "কোনো সীমাবদ্ধতা নেই", value: "" },
              {
                label: "পূর্ব অংশগ্রহণকারীদের বাদ দিন (EXCLUDE)",
                value: "EXCLUDE",
              },
              {
                label: "পূর্ব অংশগ্রহণকারীদের অগ্রাধিকার দিন (PREFER)",
                value: "PREFER",
              },
            ]}
          />
          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setCustomRules((prev) => [
                  ...prev,
                  { field: "", operator: "==", value: "", points: 10 },
                ])
              }
            >
              + কাস্টম নিয়ম যোগ করুন
            </Button>
          </div>
        </div>

        {customRules.map((cr, idx) => (
          <div
            key={idx}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end"
          >
            <Input
              label="ফিল্ড"
              value={cr.field}
              onChange={(e) =>
                setCustomRules((prev) =>
                  prev.map((item, i) =>
                    i === idx ? { ...item, field: e.target.value } : item,
                  ),
                )
              }
              placeholder="experienceYears"
            />
            <Select
              label="অপারেটর"
              value={cr.operator}
              onChange={(e) =>
                setCustomRules((prev) =>
                  prev.map((item, i) =>
                    i === idx ? { ...item, operator: e.target.value } : item,
                  ),
                )
              }
              options={[
                { label: "==", value: "==" },
                { label: "!=", value: "!=" },
                { label: ">=", value: ">=" },
                { label: "<=", value: "<=" },
                { label: "in", value: "in" },
              ]}
            />
            <Input
              label="মান"
              value={cr.value}
              onChange={(e) =>
                setCustomRules((prev) =>
                  prev.map((item, i) =>
                    i === idx ? { ...item, value: e.target.value } : item,
                  ),
                )
              }
            />
            <Input
              type="number"
              label="পয়েন্ট"
              value={String(cr.points)}
              onChange={(e) =>
                setCustomRules((prev) =>
                  prev.map((item, i) =>
                    i === idx
                      ? { ...item, points: Number(e.target.value) || 0 }
                      : item,
                  ),
                )
              }
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setCustomRules((prev) => prev.filter((_, i) => i !== idx))
              }
            >
              মুছুন
            </Button>
          </div>
        ))}

        {dryRunPreview && (
          <div
            data-testid="scr-dry-run-summary"
            className="p-3 rounded-lg bg-[#FAF7F1] border border-[#0F2920]/15 text-xs flex flex-wrap gap-4"
          >
            <span className="font-bold text-[#0F2920]">
              ড্রাই-রান ফলাফল (মোট {dryRunPreview.total}):
            </span>
            <span className="text-[#005C2E] font-semibold">
              যোগ্য (ELIGIBLE): {dryRunPreview.eligibleCount}
            </span>
            <span className="text-[#92400E] font-semibold">
              অপেক্ষমাণ (WAITLIST): {dryRunPreview.waitlistCount}
            </span>
            <span className="text-[#991B1B] font-semibold">
              অযোগ্য (NOT_ELIGIBLE): {dryRunPreview.notEligibleCount}
            </span>
          </div>
        )}

        {reScreenDiff && (
          <div
            data-testid="scr-rescreen-diff"
            className="p-3 rounded-lg bg-[#EBF5EF] border border-[#007A3D]/25 text-xs"
          >
            <strong>পুনঃস্ক্রিনিং পরিবর্তন (Diff):</strong>{" "}
            <span className="font-mono">{JSON.stringify(reScreenDiff)}</span>
          </div>
        )}
      </div>

      {/* 2. Bulk Messaging Panel */}
      <div className="bg-white rounded-xl border border-[#0F2920]/12 shadow-xs p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#0F2920]">
          গ্রুপভিত্তিক বার্তা প্রেরণ (Bulk SMS — Dry-Run ও Mock প্রেরণ)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Select
            label="লক্ষ্য গ্রুপ"
            value={bulkOutcome}
            onChange={(e) => {
              setBulkOutcome(
                e.target.value as "ELIGIBLE" | "WAITLIST" | "NOT_ELIGIBLE",
              );
              setBulkPreview(null);
            }}
            options={[
              {
                label: `নির্বাচিত (ELIGIBLE — ${counts.ELIGIBLE})`,
                value: "ELIGIBLE",
              },
              {
                label: `অপেক্ষমাণ (WAITLIST — ${counts.WAITLIST})`,
                value: "WAITLIST",
              },
              {
                label: `অযোগ্য (NOT_ELIGIBLE — ${counts.NOT_ELIGIBLE})`,
                value: "NOT_ELIGIBLE",
              },
            ]}
            data-testid="scr-bulk-outcome"
          />
          <div className="md:col-span-2">
            <Input
              label="কাস্টম বাংলা বার্তা (ঐচ্ছিক, {{name}} ব্যবহারযোগ্য)"
              value={bulkTemplate}
              onChange={(e) => setBulkTemplate(e.target.value)}
              placeholder="আসসালামু আলাইকুম {{name}}, ..."
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => handleBulkMessage(true)}
            data-testid="scr-bulk-dry-run-btn"
          >
            বার্তা ড্রাই-রান দেখুন
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() => handleBulkMessage(false)}
            data-testid="scr-bulk-send-btn"
          >
            বার্তা পাঠান (Mock Mode)
          </Button>
        </div>

        {bulkPreview && (
          <div
            data-testid="scr-bulk-preview"
            className="p-3 rounded-lg bg-[#FAF7F1] border border-[#0F2920]/15 text-xs space-y-1"
          >
            <div>
              <strong>শ্রোতা সংখ্যা:</strong> {bulkPreview.audienceSize} জন •{" "}
              <strong>আনুমানিক SMS সেগমেন্ট:</strong>{" "}
              {bulkPreview.estimatedSegments} • <strong>আনুমানিক খরচ:</strong> ৳
              {bulkPreview.estimatedCostBdt}
            </div>
            <div>
              <strong>নমুনা বাংলা বার্তা:</strong> {bulkPreview.sampleText}
            </div>
          </div>
        )}

        {bulkSentResult && (
          <div
            data-testid="scr-bulk-sent"
            className="p-3 rounded-lg bg-[#EBF5EF] border border-[#007A3D]/25 text-xs text-[#005C2E]"
          >
            ডেলিভারি স্ট্যাটাস: <strong>{bulkSentResult.deliveryStatus}</strong> —
            প্রেরিত: {bulkSentResult.sentCount} টি বার্তা
          </div>
        )}
      </div>

      {/* 3. Results Table */}
      <div className="bg-white rounded-xl border border-[#0F2920]/12 shadow-xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="success" size="sm">
              ELIGIBLE: {counts.ELIGIBLE}
            </Badge>
            <Badge variant="warning" size="sm">
              WAITLIST: {counts.WAITLIST}
            </Badge>
            <Badge variant="error" size="sm">
              NOT_ELIGIBLE: {counts.NOT_ELIGIBLE}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="নাম, মোবাইল বা জেলা খুঁজুন..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              aria-label="ফলাফল ফিল্টার"
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              options={[
                { label: "সব ফলাফল", value: "ALL" },
                { label: "ELIGIBLE", value: "ELIGIBLE" },
                { label: "WAITLIST", value: "WAITLIST" },
                { label: "NOT_ELIGIBLE", value: "NOT_ELIGIBLE" },
              ]}
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-[#0F2920]/10 rounded-lg">
          <table
            className="w-full text-left text-xs"
            data-testid="scr-results-table"
          >
            <thead className="bg-[#FAF7F1] border-b border-[#0F2920]/10 text-[#264A3D]">
              <tr>
                <th className="py-2.5 px-3">
                  <input
                    type="checkbox"
                    aria-label="সব নির্বাচন"
                    checked={
                      filteredResults.length > 0 &&
                      filteredResults.every((r) =>
                        selectedIds.includes(r.formSubmissionId),
                      )
                    }
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked
                          ? filteredResults.map((r) => r.formSubmissionId)
                          : [],
                      )
                    }
                  />
                </th>
                <th className="py-2.5 px-3">আবেদনকারী</th>
                <th className="py-2.5 px-3">মোবাইল</th>
                <th className="py-2.5 px-3">ফলাফল</th>
                <th className="py-2.5 px-3">কারণ কোড</th>
                <th className="py-2.5 px-3">র‍্যাংক / পয়েন্ট</th>
                <th className="py-2.5 px-3 text-right">পদক্ষেপ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8">
              {filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#3F564C]">
                    কোনো স্ক্রিনিং ফলাফল পাওয়া যায়নি। প্রথমে স্ক্রিনিং চালান।
                  </td>
                </tr>
              ) : (
                filteredResults.slice(0, 100).map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF7F1]/70">
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.formSubmissionId)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked
                              ? [...prev, row.formSubmissionId]
                              : prev.filter(
                                  (id) => id !== row.formSubmissionId,
                                ),
                          )
                        }
                      />
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#0F2920]">
                      {row.formSubmission?.profile?.name || "আবেদনকারী"}
                      {row.isOverridden && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E]">
                          ওভাররাইড
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {row.formSubmission?.profile?.mobile || "-"}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge
                        variant={
                          row.outcome === "ELIGIBLE"
                            ? "success"
                            : row.outcome === "WAITLIST"
                              ? "warning"
                              : "error"
                        }
                        size="sm"
                      >
                        {row.outcome}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#3F564C]">
                      {row.reasonCode || "-"}
                    </td>
                    <td className="py-2.5 px-3">
                      {row.rank ? `#${row.rank}` : "-"} / {row.points ?? 0}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setDetailRow(row)}
                        >
                          বিস্তারিত
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setOverrideRow(row);
                            setOverrideOutcomeVal(
                              row.outcome === "ELIGIBLE"
                                ? "NOT_ELIGIBLE"
                                : "ELIGIBLE",
                            );
                            setOverrideReason("");
                          }}
                          data-testid={`scr-override-btn-${row.formSubmissionId}`}
                        >
                          ওভাররাইড
                        </Button>
                        {row.outcome === "WAITLIST" && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => setPromoteRow(row)}
                            data-testid={`scr-promote-btn-${row.formSubmissionId}`}
                          >
                            উত্তীর্ণ করুন
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Override Audit Trail */}
        {overrides.length > 0 && (
          <div
            className="pt-3 border-t border-[#0F2920]/10 space-y-2"
            data-testid="scr-overrides-audit"
          >
            <h4 className="text-xs font-bold text-[#0F2920]">
              ওভাররাইড অডিট ইতিহাস (কে কী পরিবর্তন করেছেন)
            </h4>
            {overrides.map((ov, i) => (
              <div
                key={ov.id || i}
                className="text-[11px] p-2 rounded bg-[#FAF7F1] border border-[#0F2920]/10"
              >
                <strong>
                  {ov.changedBy?.email || ov.changedBy?.adminId || "Admin"}
                </strong>
                : {ov.previousOutcome} → <strong>{ov.newOutcome}</strong> (কারণ:{" "}
                {ov.reason})
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Per-Applicant Detail Modal */}
      <Modal
        isOpen={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title="আবেদনকারীর বিস্তারিত তথ্য"
        size="md"
      >
        {detailRow && (
          <div className="space-y-2 text-xs">
            <div>
              <strong>নাম:</strong>{" "}
              {detailRow.formSubmission?.profile?.name || "-"}
            </div>
            <div>
              <strong>মোবাইল:</strong>{" "}
              {detailRow.formSubmission?.profile?.mobile || "-"}
            </div>
            <div>
              <strong>ফলাফল:</strong> {detailRow.outcome} (
              {detailRow.reasonBn || detailRow.reasonCode || "-"})
            </div>
            {detailRow.formSubmission?.invitation?.qrToken && (
              <div>
                <strong>QR পাস টোকেন:</strong>{" "}
                <span className="font-mono">
                  {detailRow.formSubmission.invitation.qrToken}
                </span>
              </div>
            )}
            <div className="p-2 rounded bg-[#FAF7F1] font-mono text-[11px] overflow-auto max-h-48">
              {JSON.stringify(detailRow.formSubmission?.data || {}, null, 2)}
            </div>
          </div>
        )}
      </Modal>

      {/* Override Modal */}
      <Modal
        isOpen={Boolean(overrideRow)}
        onClose={() => setOverrideRow(null)}
        title="স্ক্রিনিং ফলাফল পরিবর্তন (Override)"
        size="sm"
        data-testid="scr-override-modal"
      >
        <div className="space-y-3">
          <Select
            label="নতুন ফলাফল"
            value={overrideOutcomeVal}
            onChange={(e) => setOverrideOutcomeVal(e.target.value)}
            options={[
              { label: "ELIGIBLE (নির্বাচিত)", value: "ELIGIBLE" },
              { label: "WAITLIST (অপেক্ষমাণ)", value: "WAITLIST" },
              { label: "NOT_ELIGIBLE (অযোগ্য)", value: "NOT_ELIGIBLE" },
            ]}
            data-testid="scr-override-outcome-select"
          />
          <Textarea
            label="বাধ্যতামূলক কারণ (Audit Log এর জন্য) *"
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            rows={2}
            data-testid="scr-override-reason-input"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setOverrideRow(null)}
            >
              বাতিল
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={handleOverrideSubmit}
              data-testid="scr-override-submit-btn"
            >
              সংরক্ষণ করুন
            </Button>
          </div>
        </div>
      </Modal>

      {/* Waitlist Promotion Confirmation Modal */}
      <Modal
        isOpen={Boolean(promoteRow)}
        onClose={() => setPromoteRow(null)}
        title="অপেক্ষমাণ তালিকা থেকে উত্তীর্ণ নিশ্চিতকরণ"
        size="sm"
        data-testid="scr-promote-modal"
      >
        <div className="space-y-3 text-xs">
          <p>
            আপনি কি নিশ্চিতভাবে{" "}
            <strong>
              {promoteRow?.formSubmission?.profile?.name || "এই আবেদনকারী"}
            </strong>
            -কে নির্বাচিত (ELIGIBLE) করে QR পাসসহ আমন্ত্রণ পাঠাতে চান?
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPromoteRow(null)}
            >
              বাতিল
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={handlePromoteConfirm}
              data-testid="scr-promote-confirm-btn"
            >
              হ্যাঁ, উত্তীর্ণ করুন
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
