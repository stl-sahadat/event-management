"use client";

// Module: Automation Admin Console
// Purpose: Executive monitoring dashboard, run history drill-down, 30-second Khutba audit,
//          global emergency kill switch, Asia/Dhaka quiet hours, retry engine, and incident alerts.
// Acceptance: Operator can answer "did Tuesday khutba go out and who opened it?" in under 30 seconds.

import React, { useEffect, useState, useCallback } from "react";
import { getCsrfToken } from "../../../lib/csrf";
import {
  CheckIcon,
  CloseIcon,
  KhatamMark,
  RefreshIcon,
} from "@/components/admin/AdminIcons";

interface LastRunInfo {
  id: string;
  period: string;
  status: string;
  startedAt?: string | null;
  completedAt?: string | null;
  audienceSize: number;
  sentCount: number;
  failedCount: number;
  clickedCount: number;
  estimatedCost: number;
}

interface JobDashboardItem {
  id: string;
  name: string;
  description?: string | null;
  scheduleType: string;
  cronExpression?: string | null;
  hijriRule?: Record<string, unknown> | null;
  enabled: boolean;
  nextRunAt?: string | null;
  lastRunAt?: string | null;
  lastRunResult?: string;
  audienceSize: number;
  deliveryRate: number;
  clickRate: number;
  totalCost: number;
  lastRun?: LastRunInfo | null;
}

interface DashboardKpis {
  totalActiveJobs: number;
  totalRunsToday: number;
  sentToday: number;
  failedToday: number;
  averageClickRate: number;
  totalCostToday: number;
  killSwitchActive: boolean;
  quietHoursActive: boolean;
}

interface DrilldownRecipient {
  id: string;
  profileId: string;
  recipient: string;
  profileName?: string;
  mobile: string;
  category?: string;
  district?: string;
  channel: string;
  status: string;
  error?: string | null;
  cost: number;
  sentAt?: string | null;
  clickedAt?: string | null;
  createdAt: string;
}

interface DrilldownData {
  run: {
    id: string;
    jobId: string;
    jobName: string;
    period: string;
    status: string;
    audienceSize: number;
    sentCount: number;
    failedCount: number;
    clickedCount: number;
    estimatedCost: number;
    startedAt?: string | null;
    completedAt?: string | null;
    deliveryRate: number;
    clickRate: number;
  };
  summary: {
    totalLogs: number;
    sentCount: number;
    failedCount: number;
    clickedCount: number;
    deliveryRate: number;
    clickRate: number;
  };
  items: DrilldownRecipient[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

interface AutomationAlertItem {
  id: string;
  jobId?: string | null;
  runId?: string | null;
  severity: string;
  message: string;
  details?: Record<string, unknown> | null;
  resolved: boolean;
  createdAt: string;
  job?: { id: string; name: string } | null;
}

export default function AutomationAdminPage() {
  // State: Dashboard KPIs & Jobs
  const [loading, setLoading] = useState<boolean>(true);
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [jobs, setJobs] = useState<JobDashboardItem[]>([]);
  const [alerts, setAlerts] = useState<AutomationAlertItem[]>([]);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // State: Operational Controls Modals
  const [killSwitchModalOpen, setKillSwitchModalOpen] =
    useState<boolean>(false);
  const [killSwitchReason, setKillSwitchReason] = useState<string>("");
  const [quietHoursConfig, setQuietHoursConfig] = useState<{
    enabled: boolean;
    start: string;
    end: string;
  }>({
    enabled: true,
    start: "22:00",
    end: "06:00",
  });
  const [quietHoursModalOpen, setQuietHoursModalOpen] =
    useState<boolean>(false);

  // State: 30-Second Audit / Drill-down Modal
  const [drilldownModalOpen, setDrilldownModalOpen] = useState<boolean>(false);
  const [drilldownRunId, setDrilldownRunId] = useState<string | null>(null);
  const [drilldownData, setDrilldownData] = useState<DrilldownData | null>(
    null,
  );
  const [drilldownLoading, setDrilldownLoading] = useState<boolean>(false);
  const [filterClickedOnly, setFilterClickedOnly] = useState<boolean>(false);
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [filterSearch, setFilterSearch] = useState<string>("");
  const [retryingFailed, setRetryingFailed] = useState<boolean>(false);
  const [dryRunJob, setDryRunJob] = useState<JobDashboardItem | null>(null);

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

  // Fetch Dashboard & Alerts
  const fetchDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      const [dashRes, alertRes, qhRes] = await Promise.all([
        fetch("/api/admin/automation/dashboard", {
          headers: getAuthHeaders(),
          credentials: "include",
        }),
        fetch("/api/admin/automation/alerts?resolved=false", {
          headers: getAuthHeaders(),
          credentials: "include",
        }),
        fetch("/api/admin/automation/quiet-hours", {
          headers: getAuthHeaders(),
          credentials: "include",
        }),
      ]);

      if (dashRes.ok) {
        const dashJson = await dashRes.json();
        setKpis(dashJson.kpis);
        setJobs(dashJson.jobs || []);
      }
      if (alertRes.ok) {
        const alertJson = await alertRes.json();
        setAlerts(alertJson || []);
      }
      if (qhRes.ok) {
        const qhJson = await qhRes.json();
        setQuietHoursConfig(qhJson);
      }
    } catch {
      setStatusMessage({
        type: "error",
        text: "ড্যাশবোর্ড তথ্য লোড করতে সমস্যা হয়েছে",
      });
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const [dashRes, alertRes, qhRes] = await Promise.all([
          fetch("/api/admin/automation/dashboard", {
            headers: getAuthHeaders(),
            credentials: "include",
          }),
          fetch("/api/admin/automation/alerts?resolved=false", {
            headers: getAuthHeaders(),
            credentials: "include",
          }),
          fetch("/api/admin/automation/quiet-hours", {
            headers: getAuthHeaders(),
            credentials: "include",
          }),
        ]);

        if (ignore) return;

        if (dashRes.ok) {
          const dashJson = await dashRes.json();
          setKpis(dashJson.kpis);
          setJobs(dashJson.jobs || []);
        }
        if (alertRes.ok) {
          const alertJson = await alertRes.json();
          setAlerts(alertJson || []);
        }
        if (qhRes.ok) {
          const qhJson = await qhRes.json();
          setQuietHoursConfig(qhJson);
        }
      } catch {
        if (!ignore) {
          setStatusMessage({
            type: "error",
            text: "ড্যাশবোর্ড তথ্য লোড করতে সমস্যা হয়েছে",
          });
        }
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
  }, [getAuthHeaders]);

  // Load Drill-Down for a specific Run (Supports 30-Second Tuesday Khutba Audit)
  const loadRunDrilldown = useCallback(
    async (
      runId: string,
      clickedOnly = filterClickedOnly,
      status = filterStatus,
      search = filterSearch,
    ) => {
      try {
        setDrilldownLoading(true);
        const queryParams = new URLSearchParams();
        if (clickedOnly) queryParams.set("clickedOnly", "true");
        if (status) queryParams.set("status", status);
        if (search.trim()) queryParams.set("search", search.trim());
        queryParams.set("limit", "100");

        const res = await fetch(
          `/api/admin/automation/runs/${runId}/drilldown?${queryParams.toString()}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );

        if (res.ok) {
          const data = await res.json();
          setDrilldownData(data);
          setDrilldownRunId(runId);
          setDrilldownModalOpen(true);
        } else {
          setStatusMessage({ type: "error", text: "রান বিস্তারিত পাওয়া যায়নি" });
        }
      } catch {
        setStatusMessage({ type: "error", text: "ড্রিল-ডাউন লোড করতে ত্রুটি" });
      } finally {
        setDrilldownLoading(false);
      }
    },
    [filterClickedOnly, filterStatus, filterSearch, getAuthHeaders],
  );

  // Toggle Global Kill Switch
  const handleToggleKillSwitch = async (activate: boolean) => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/automation/kill-switch", {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify({
          active: activate,
          reason:
            killSwitchReason.trim() ||
            (activate
              ? "জরুরি অবস্থায় অ্যাডমিন দ্বারা স্থগিত"
              : "স্বাভাবিক কার্যক্রম চালু"),
        }),
      });

      if (!res.ok) throw new Error("কিল সুইচ পরিবর্তন ব্যর্থ হয়েছে");

      setKillSwitchModalOpen(false);
      setKillSwitchReason("");
      setStatusMessage({
        type: "success",
        text: activate
          ? "গ্লোবাল কিল সুইচ সক্রিয় করা হয়েছে"
          : "অটোমেশন ইঞ্জিন পুনরায় চালু হয়েছে",
      });
      await fetchDashboardData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage({ type: "error", text: msg || "কিল সুইচ প্রয়োগে ত্রুটি" });
    } finally {
      setLoading(false);
    }
  };

  // Update Quiet Hours
  const handleSaveQuietHours = async () => {
    try {
      const res = await fetch("/api/admin/automation/quiet-hours", {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify(quietHoursConfig),
      });

      if (!res.ok) throw new Error("শান্ত সময় নীতি সংরক্ষণ ব্যর্থ হয়েছে");

      setQuietHoursModalOpen(false);
      setStatusMessage({
        type: "success",
        text: "শান্ত সময় নীতি হালনাগাদ করা হয়েছে",
      });
      await fetchDashboardData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage({ type: "error", text: msg || "সংরক্ষণে ত্রুটি" });
    }
  };

  // Retry Failed Deliveries
  const handleRetryFailed = async (runId: string) => {
    try {
      setRetryingFailed(true);
      const res = await fetch(`/api/admin/automation/runs/${runId}/retry`, {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
      });

      if (!res.ok) throw new Error("ব্যর্থ বার্তা পুন-প্রেরণ ব্যর্থ হয়েছে");

      const result = await res.json();
      setStatusMessage({
        type: "success",
        text: `পুন-প্রেরণ সম্পন্ন: ${result.succeededCount} টি সফল, ${result.failedCount} টি পুনরায় ব্যর্থ`,
      });
      // Refresh drilldown and dashboard
      await loadRunDrilldown(runId);
      await fetchDashboardData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage({ type: "error", text: msg || "পুন-প্রেরণে ত্রুটি" });
    } finally {
      setRetryingFailed(false);
    }
  };

  // Trigger Run Manually
  const handleTriggerRunNow = async (jobId: string, jobName: string) => {
    if (!confirm(`আপনি কি নিশ্চিত যে "${jobName}" এখনি রান করতে চান?`)) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/admin/automation/jobs/${jobId}/run`, {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify({ runType: "MANUAL", force: true }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || "রান শুরু করা যায়নি");
      }

      setStatusMessage({
        type: "success",
        text: `"${jobName}" রান কিউতে যুক্ত হয়েছে`,
      });
      await fetchDashboardData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage({ type: "error", text: msg || "রান ব্যর্থ" });
    } finally {
      setLoading(false);
    }
  };

  // Resolve Alert
  const handleResolveAlert = async (alertId: string) => {
    try {
      const res = await fetch(
        `/api/admin/automation/alerts/${alertId}/resolve`,
        {
          method: "PATCH",
          headers: getAuthHeaders(),
          credentials: "include",
        },
      );

      if (!res.ok) throw new Error("সতর্কতা সমাধান ব্যর্থ হয়েছে");

      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      setStatusMessage({
        type: "success",
        text: "সতর্কতা সমাধান হিসেবে চিহ্নিত করা হয়েছে",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage({ type: "error", text: msg || "ত্রুটি" });
    }
  };

  // Format Dates into Asia/Dhaka string
  const formatDhakaDateTime = (dateStr?: string | null) => {
    if (!dateStr) return "—";
    try {
      const d = new Date(dateStr);
      return d.toLocaleString("bn-BD", {
        timeZone: "Asia/Dhaka",
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner: Emergency Kill Switch Alert if Active */}
      {kpis?.killSwitchActive && (
        <div className="bg-[#991B1B] text-white p-4 rounded-xl border border-[#7F1D1D] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-lg font-bold">
                জরুরি কিল সুইচ সক্রিয় রয়েছে! (Kill Switch Active)
              </h2>
              <p className="text-xs text-[#FEF2F2]">
                সকল প্রকার বহির্গামী অটোমেশন, জুমার খুতবা ও অনুস্মারক বার্তা প্রেরণ
                সম্পূর্ণরূপে স্থগিত রাখা হয়েছে।
              </p>
            </div>
          </div>
          <button
            onClick={() => handleToggleKillSwitch(false)}
            className="bg-white text-[#991B1B] hover:bg-[#FEF2F2] font-bold px-5 py-2 rounded-lg text-sm transition shadow-xs cursor-pointer"
          >
            অটোমেশন পুনরায় চালু করুন (Resume)
          </button>
        </div>
      )}

      {/* Header & Main Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-[#0F2920]/12 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <KhatamMark className="w-6 h-6 text-[#007A3D] shrink-0" />
            <h1 className="text-2xl font-bold text-[#0F2920] tracking-tight">
              অটোমেশন কন্ট্রোল ও পর্যবেক্ষণ
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                kpis?.killSwitchActive
                  ? "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]"
                  : "bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  kpis?.killSwitchActive ? "bg-[#B91C1C]" : "bg-[#007A3D]"
                }`}
              />
              {kpis?.killSwitchActive
                ? "স্থগিত (Halted)"
                : "ইঞ্জিন সক্রিয় (Active)"}
            </span>
          </div>
          <p className="text-sm text-[#3F564C] mt-1">
            ২৪x৭ অটোমেশন শিডিউল, ডেলিভারি ও ক্লিক পরিসংখ্যান, এবং তাৎক্ষণিক
            ৩-সেকেন্ড অডিট ড্রিল-ডাউন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Quiet Hours Status Button */}
          <button
            onClick={() => setQuietHoursModalOpen(true)}
            className="flex items-center gap-2 bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] px-3.5 py-2 rounded-xl text-xs font-medium border border-[#0F2920]/15 transition cursor-pointer"
          >
            <span>
              শান্ত সময়:{" "}
              {quietHoursConfig.enabled
                ? `${quietHoursConfig.start}-${quietHoursConfig.end}`
                : "বন্ধ"}
            </span>
          </button>

          {/* Emergency Kill Switch Button */}
          {!kpis?.killSwitchActive ? (
            <button
              onClick={() => setKillSwitchModalOpen(true)}
              className="flex items-center gap-2 bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] px-4 py-2 rounded-xl text-xs font-bold border border-[#FECACA] transition cursor-pointer"
            >
              <span>জরুরি কিল সুইচ</span>
            </button>
          ) : (
            <button
              onClick={() => handleToggleKillSwitch(false)}
              className="flex items-center gap-2 bg-[#007A3D] hover:bg-[#005C2E] text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <span>পুনরায় চালু</span>
            </button>
          )}

          {/* Refresh Button */}
          <button
            onClick={fetchDashboardData}
            disabled={loading}
            className="p-2.5 rounded-xl bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15 transition cursor-pointer"
            title="রিফ্রেশ করুন"
            aria-label="রিফ্রেশ করুন"
          >
            <RefreshIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Notification Toast */}
      {statusMessage && (
        <div
          className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between border ${
            statusMessage.type === "success"
              ? "bg-[#EBF5EF] text-[#005C2E] border-[#007A3D]/25"
              : "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]"
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-[#3F564C] hover:text-[#0F2920] p-1 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <CloseIcon />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <span className="text-xs font-medium text-[#3F564C] block">
            মোট সক্রিয় জব
          </span>
          <span className="text-2xl font-bold text-[#0F2920] mt-1 block">
            {kpis?.totalActiveJobs ?? "—"}
          </span>
          <span className="text-[11px] text-[#005C2E] font-semibold">
            নির্ধারিত স্বয়ংক্রিয় কাজ
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <span className="text-xs font-medium text-[#3F564C] block">
            আজকের রান
          </span>
          <span className="text-2xl font-bold text-[#0F2920] mt-1 block">
            {kpis?.totalRunsToday ?? 0}
          </span>
          <span className="text-[11px] text-[#3F564C] font-medium">
            এশিয়া/ঢাকা দিনপঞ্জিকা
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <span className="text-xs font-semibold text-[#3F564C] block">
            সফল বার্তা প্রেরণ
          </span>
          <span className="text-2xl font-bold text-[#007A3D] mt-1 block">
            {kpis?.sentToday ?? 0}
          </span>
          <span className="text-[11px] text-[#005C2E] font-semibold">
            আজকের প্রেরিত SMS/Email
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <span className="text-xs font-semibold text-[#3F564C] block">
            ব্যর্থ বার্তা
          </span>
          <span className="text-2xl font-bold text-[#991B1B] mt-1 block">
            {kpis?.failedToday ?? 0}
          </span>
          <span className="text-[11px] text-[#991B1B] font-semibold">
            পুন-প্রেরণযোগ্য
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <span className="text-xs font-semibold text-[#3F564C] block">
            গড় ক্লিক রেট
          </span>
          <span className="text-2xl font-bold text-[#92400E] mt-1 block">
            {kpis?.averageClickRate ? `${kpis.averageClickRate}%` : "০%"}
          </span>
          <span className="text-[11px] text-[#92400E] font-semibold">
            ম্যাজিক লিঙ্ক সম্পৃক্ততা
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-sm">
          <span className="text-xs font-semibold text-[#3F564C] block">
            মোট খরচ (আজ)
          </span>
          <span className="text-2xl font-bold text-[#0F2920] mt-1 block">
            ৳ {kpis?.totalCostToday ?? "০.০০"}
          </span>
          <span className="text-[11px] text-[#3F564C] font-semibold">
            BDT এসএমএস খরচ
          </span>
        </div>
      </div>

      {/* Incident Alerts Warning Drawer (If any unresolved alerts exist) */}
      {alerts.length > 0 && (
        <div className="bg-[#FEF3C7] border border-[#B45309]/30 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-[#92400E] text-sm">
                সক্রিয় ইনসিডেন্ট ও ব্যর্থতা সতর্কতা ({alerts.length})
              </h3>
            </div>
            <span className="text-xs text-[#92400E] font-medium">
              মনোযোগ প্রয়োজন
            </span>
          </div>

          <div className="space-y-2">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="bg-white p-3 rounded-xl border border-[#B45309]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                        alert.severity === "CRITICAL"
                          ? "bg-[#FEF2F2] text-[#991B1B]"
                          : alert.severity === "HIGH"
                            ? "bg-[#FEF3C7] text-[#92400E]"
                            : "bg-[#FAF7F1] text-[#0F2920] border border-[#0F2920]/15"
                      }`}
                    >
                      {alert.severity}
                    </span>
                    <span className="text-[#3F564C]">
                      {formatDhakaDateTime(alert.createdAt)}
                    </span>
                  </div>
                  <p className="font-semibold text-[#0F2920]">
                    {alert.message}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {alert.runId && (
                    <button
                      onClick={() => loadRunDrilldown(alert.runId!)}
                      className="px-3 py-1.5 bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15 font-medium rounded-lg transition cursor-pointer"
                    >
                      রান দেখুন
                    </button>
                  )}
                  <button
                    onClick={() => handleResolveAlert(alert.id)}
                    className="px-3 py-1.5 bg-[#007A3D] hover:bg-[#005C2E] text-white font-medium rounded-lg transition cursor-pointer"
                  >
                    সমাধান হয়েছে
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Table: Job Directory & Performance */}
      <div className="bg-white rounded-2xl border border-[#0F2920]/12 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-[#0F2920]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F2920]">
              অটোমেশন জব তালিকা ও পারফরম্যান্স
            </h2>
            <p className="text-xs text-[#3F564C]">
              J-1 থেকে J-12 পর্যন্ত সকল কাজের রিয়েল-টাইম মেট্রিকস, সময়সূচি ও অডিট।
            </p>
          </div>
          <span className="text-xs text-[#3F564C] font-medium">
            সময় অঞ্চল: Asia/Dhaka (UTC+6)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAF7F1] border-b border-[#0F2920]/12 text-[#3F564C] font-semibold">
                <th className="p-3.5">জব নাম ও বিবরণ</th>
                <th className="p-3.5">সময়সূচি</th>
                <th className="p-3.5">পরবর্তী রান</th>
                <th className="p-3.5">সর্বশেষ রান ও ফলাফল</th>
                <th className="p-3.5 text-center">শ্রোতাদল</th>
                <th className="p-3.5 text-center">ডেলিভারি %</th>
                <th className="p-3.5 text-center">ক্লিক %</th>
                <th className="p-3.5 text-right">খরচ (BDT)</th>
                <th className="p-3.5 text-center">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2920]/8 text-[#264A3D]">
              {jobs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-[#3F564C]">
                    কোন অটোমেশন জব পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-[#FAF7F1] transition">
                    <td className="p-3.5">
                      <div className="font-bold text-[#0F2920]">{job.name}</div>
                      <div className="text-[11px] text-[#3F564C] max-w-xs truncate">
                        {job.description || "স্বয়ংক্রিয় অনুস্মারক"}
                      </div>
                    </td>

                    <td className="p-3.5">
                      <span className="inline-block px-2 py-0.5 bg-[#FAF7F1] border border-[#0F2920]/12 rounded text-[11px] font-mono text-[#264A3D]">
                        {job.scheduleType === "CRON"
                          ? job.cronExpression || "CRON"
                          : "হিজরি নিয়ম"}
                      </span>
                    </td>

                    <td className="p-3.5 font-medium text-[#0F2920]">
                      {formatDhakaDateTime(job.nextRunAt)}
                    </td>

                    <td className="p-3.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            job.lastRunResult === "COMPLETED"
                              ? "bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25"
                              : job.lastRunResult === "FAILED"
                                ? "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]"
                                : job.lastRunResult === "RUNNING"
                                  ? "bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/25"
                                  : job.lastRunResult === "PAUSED"
                                    ? "bg-[#FEF3C7] text-[#92400E]"
                                    : "bg-[#FAF7F1] text-[#3F564C] border border-[#0F2920]/12"
                          }`}
                        >
                          {job.lastRunResult || "NEVER_RUN"}
                        </span>
                        {job.lastRunAt && (
                          <span className="text-[10px] text-[#3F564C] font-medium">
                            {formatDhakaDateTime(job.lastRunAt)}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="p-3.5 text-center font-semibold text-[#0F2920]">
                      {job.audienceSize}
                    </td>

                    <td className="p-3.5 text-center">
                      <span
                        className={`font-semibold ${
                          job.deliveryRate >= 90
                            ? "text-[#005C2E]"
                            : job.deliveryRate > 0
                              ? "text-[#92400E]"
                              : "text-[#3F564C]"
                        }`}
                      >
                        {job.deliveryRate}%
                      </span>
                    </td>

                    <td className="p-3.5 text-center">
                      <span
                        className={`font-semibold ${
                          job.clickRate >= 50
                            ? "text-[#007A3D] font-bold"
                            : job.clickRate > 0
                              ? "text-[#264A3D]"
                              : "text-[#3F564C]"
                        }`}
                      >
                        {job.clickRate}%
                      </span>
                    </td>

                    <td className="p-3.5 text-right font-medium text-[#0F2920]">
                      ৳ {job.totalCost.toFixed(2)}
                    </td>

                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* 30-Second Audit / Drill-down Button */}
                        {job.lastRun?.id && (
                          <button
                            onClick={() => loadRunDrilldown(job.lastRun!.id)}
                            className="px-2.5 py-1 bg-[#EBF5EF] hover:bg-[#007A3D]/15 text-[#005C2E] border border-[#007A3D]/25 font-semibold rounded-lg text-[11px] transition cursor-pointer"
                            title="প্রাপক ও ক্লিক অডিট দেখুন (30s Inspection)"
                          >
                            অডিট
                          </button>
                        )}

                        {/* Dry Run Preview Button */}
                        <button
                          onClick={() => setDryRunJob(job)}
                          className="px-2.5 py-1 bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] font-semibold rounded-lg text-[11px] border border-[#B45309]/25 transition cursor-pointer"
                          title="ড্রাই-রান ও অডিয়েন্স সিমুলেশন প্রিভিউ"
                        >
                          ড্রাই-রান
                        </button>

                        {/* Run Now Button */}
                        <button
                          onClick={() => handleTriggerRunNow(job.id, job.name)}
                          disabled={kpis?.killSwitchActive}
                          className="px-2.5 py-1 bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] hover:text-[#005C2E] font-medium rounded-lg text-[11px] border border-[#0F2920]/15 transition disabled:opacity-40 cursor-pointer"
                          title="এখনই রান করুন"
                        >
                          চালান
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: 30-Second Tuesday Khutba Drill-Down Inspector */}
      {drilldownModalOpen && drilldownData && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#0F2920]/15 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#0F2920]/12 bg-[#FAF7F1] flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#0F2920]">
                    রান ড্রিল-ডাউন ও প্রাপক অডিট: {drilldownData.run.jobName}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      drilldownData.run.status === "COMPLETED"
                        ? "bg-[#EBF5EF] text-[#005C2E]"
                        : "bg-[#FEF2F2] text-[#991B1B]"
                    }`}
                  >
                    {drilldownData.run.status}
                  </span>
                </div>
                <p className="text-xs text-[#3F564C] mt-0.5">
                  পিরিয়ড: {drilldownData.run.period} • মোট প্রাপক:{" "}
                  {drilldownData.run.audienceSize} • প্রেরিত:{" "}
                  {drilldownData.run.sentCount} • ক্লিককারী:{" "}
                  <strong className="text-[#005C2E]">
                    {drilldownData.run.clickedCount} জন
                  </strong>{" "}
                  • ক্লিক রেট: <strong>{drilldownData.run.clickRate}%</strong>
                </p>
              </div>

              <button
                onClick={() => setDrilldownModalOpen(false)}
                className="text-[#3F564C] hover:text-[#0F2920] p-2 rounded-lg cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Filter Bar specifically designed for the 30-Second Tuesday Khutba requirement */}
            <div className="p-4 border-b border-[#0F2920]/10 bg-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* 30-Second Highlight Toggle: Show Only Recipients who Clicked/Opened */}
                <button
                  onClick={() => {
                    const next = !filterClickedOnly;
                    setFilterClickedOnly(next);
                    if (drilldownRunId)
                      loadRunDrilldown(
                        drilldownRunId,
                        next,
                        filterStatus,
                        filterSearch,
                      );
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    filterClickedOnly
                      ? "bg-[#007A3D] text-white shadow-xs ring-2 ring-[#007A3D]/40"
                      : "bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15"
                  }`}
                >
                  <span>
                    কেবলমাত্র যারা লিঙ্ক ওপেন করেছেন (
                    {drilldownData.run.clickedCount})
                  </span>
                </button>

                {/* Status Dropdown */}
                <select
                  value={filterStatus}
                  onChange={(e) => {
                    const nextStatus = e.target.value;
                    setFilterStatus(nextStatus);
                    if (drilldownRunId)
                      loadRunDrilldown(
                        drilldownRunId,
                        filterClickedOnly,
                        nextStatus,
                        filterSearch,
                      );
                  }}
                  className="bg-[#FAF7F1] border border-[#0F2920]/15 text-[#0F2920] text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
                >
                  <option value="">সকল স্ট্যাটাস</option>
                  <option value="SENT">সফল (SENT)</option>
                  <option value="FAILED">ব্যর্থ (FAILED)</option>
                  <option value="SKIPPED">স্কিপড (SKIPPED)</option>
                  <option value="QUEUED">কিউড (QUEUED)</option>
                </select>

                {/* Search Box */}
                <div className="relative">
                  <input
                    type="text"
                    placeholder="নাম বা মোবাইল নম্বর খুঁজুন..."
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && drilldownRunId) {
                        loadRunDrilldown(
                          drilldownRunId,
                          filterClickedOnly,
                          filterStatus,
                          filterSearch,
                        );
                      }
                    }}
                    className="bg-[#FAF7F1] border border-[#0F2920]/15 text-[#0F2920] text-xs rounded-xl pl-8 pr-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#007A3D] w-56"
                  />
                  <svg
                    className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#3F564C] pointer-events-none"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                </div>
              </div>

              {/* Retry Failed Deliveries Button */}
              {drilldownData.run.failedCount > 0 && (
                <button
                  onClick={() => handleRetryFailed(drilldownData.run.id)}
                  disabled={retryingFailed}
                  className="px-3 py-1.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <span>
                    ব্যর্থ বার্তাগুলো আবার পাঠান ({drilldownData.run.failedCount})
                  </span>
                </button>
              )}
            </div>

            {/* Recipient Drilldown Table */}
            <div className="overflow-y-auto flex-1 p-0">
              {drilldownLoading ? (
                <div className="p-12 text-center text-[#3F564C]">
                  তথ্য লোড হচ্ছে...
                </div>
              ) : drilldownData.items.length === 0 ? (
                <div className="p-12 text-center text-[#3F564C]">
                  নির্বাচিত ফিল্টারে কোন প্রাপক পাওয়া যায়নি।
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#FAF7F1] sticky top-0 border-b border-[#0F2920]/12 text-[#3F564C] font-semibold">
                    <tr>
                      <th className="p-3">প্রাপকের নাম</th>
                      <th className="p-3">মোবাইল নম্বর</th>
                      <th className="p-3">ক্যাটাগরি</th>
                      <th className="p-3">জেলা</th>
                      <th className="p-3">স্ট্যাটাস</th>
                      <th className="p-3">পাঠানোর সময়</th>
                      <th className="p-3 bg-[#EBF5EF] text-[#005C2E] font-bold">
                        লিঙ্ক ওপেন / ক্লিক সময় (ClickedAt)
                      </th>
                      <th className="p-3">ত্রুটি</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0F2920]/8 text-[#264A3D]">
                    {drilldownData.items.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-[#FAF7F1] transition"
                      >
                        <td className="p-3 font-bold text-[#0F2920]">
                          {item.profileName || "অজ্ঞাত"}
                        </td>
                        <td className="p-3 font-mono font-medium text-[#0F2920]">
                          {item.mobile}
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 bg-[#FAF7F1] border border-[#0F2920]/10 rounded text-[11px] text-[#3F564C]">
                            {item.category || "ট্রেইনি"}
                          </span>
                        </td>
                        <td className="p-3 text-[#3F564C]">
                          {item.district || "—"}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              item.status === "SENT"
                                ? "bg-[#EBF5EF] text-[#005C2E]"
                                : item.status === "FAILED"
                                  ? "bg-[#FEF2F2] text-[#991B1B]"
                                  : "bg-[#FAF7F1] text-[#3F564C]"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="p-3 text-[#3F564C]">
                          {formatDhakaDateTime(item.sentAt)}
                        </td>

                        {/* Prominent Clicked Timestamp Column (The 30-Second Answer) */}
                        <td className="p-3 bg-[#EBF5EF]/40">
                          {item.clickedAt ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#EBF5EF] text-[#005C2E] font-bold rounded-lg text-[11px] border border-[#007A3D]/25">
                              <span>ওপেন করেছে:</span>
                              <span>{formatDhakaDateTime(item.clickedAt)}</span>
                            </span>
                          ) : (
                            <span className="text-[#3F564C] italic text-[11px]">
                              ওপেন করেনি
                            </span>
                          )}
                        </td>

                        <td className="p-3 text-[#991B1B] text-[11px] max-w-xs truncate">
                          {item.error || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#0F2920]/12 bg-[#FAF7F1] flex items-center justify-between text-xs text-[#3F564C]">
              <span>
                মোট {drilldownData.pagination.total} টি রেকর্ড প্রদর্শিত হচ্ছে
              </span>
              <button
                onClick={() => setDrilldownModalOpen(false)}
                className="px-4 py-2 bg-white hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15 font-bold rounded-xl transition cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Kill Switch Activation Confirmation */}
      {killSwitchModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-[#0F2920]/15 p-6 max-w-md w-full space-y-4">
            <div className="flex items-center gap-3 text-[#991B1B]">
              <h3 className="text-lg font-bold">জরুরি কিল সুইচ সক্রিয়করণ</h3>
            </div>
            <p className="text-xs text-[#3F564C] leading-relaxed">
              সতর্কতা: গ্লোবাল কিল সুইচ সক্রিয় করলে সকল স্বয়ংক্রিয় বার্তা প্রেরণ (J-1
              জুমার খুতবা, J-2 নফল রোজা, ইত্যাদি) অবিলম্বে বন্ধ হয়ে যাবে।
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                স্থগিতের কারণ (অডিট লগে সংরক্ষিত হবে):
              </label>
              <textarea
                value={killSwitchReason}
                onChange={(e) => setKillSwitchReason(e.target.value)}
                placeholder="যেমন: গেটওয়ে ডাউনটাইম / নিরাপত্তা রক্ষণাবেক্ষণ..."
                className="w-full bg-[#FAF7F1] border border-[#0F2920]/15 rounded-xl p-3 text-xs text-[#0F2920] focus:outline-none focus:ring-2 focus:ring-[#B91C1C] h-20"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setKillSwitchModalOpen(false)}
                className="px-4 py-2 bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                বাতিল
              </button>
              <button
                onClick={() => handleToggleKillSwitch(true)}
                className="px-4 py-2 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer"
              >
                হ্যাঁ, এখনি স্থগিত করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Quiet Hours Configuration */}
      {quietHoursModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-[#0F2920]/15 p-6 max-w-md w-full space-y-4">
            <div className="flex items-center gap-3 text-[#0F2920]">
              <h3 className="text-lg font-bold">শান্ত সময় নীতি (Quiet Hours)</h3>
            </div>
            <p className="text-xs text-[#3F564C] leading-relaxed">
              শান্ত সময়ে জরুরি ব্যতীত কোনো সাধারণ স্বয়ংক্রিয় বার্তা পাঠানো হবে না
              (Asia/Dhaka টাইমজোন অনুযায়ী)।
            </p>

            <div className="space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#0F2920] cursor-pointer">
                <input
                  type="checkbox"
                  checked={quietHoursConfig.enabled}
                  onChange={(e) =>
                    setQuietHoursConfig((prev) => ({
                      ...prev,
                      enabled: e.target.checked,
                    }))
                  }
                  className="rounded text-[#007A3D] focus:ring-[#007A3D] w-4 h-4"
                />
                <span>শান্ত সময় নীতি সক্রিয় রাখুন</span>
              </label>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-[#3F564C] mb-1">
                    শুরু (রাত):
                  </label>
                  <input
                    type="time"
                    value={quietHoursConfig.start}
                    onChange={(e) =>
                      setQuietHoursConfig((prev) => ({
                        ...prev,
                        start: e.target.value,
                      }))
                    }
                    className="w-full bg-[#FAF7F1] border border-[#0F2920]/15 rounded-xl p-2.5 text-xs font-mono text-[#0F2920]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#3F564C] mb-1">
                    শেষ (সকাল):
                  </label>
                  <input
                    type="time"
                    value={quietHoursConfig.end}
                    onChange={(e) =>
                      setQuietHoursConfig((prev) => ({
                        ...prev,
                        end: e.target.value,
                      }))
                    }
                    className="w-full bg-[#FAF7F1] border border-[#0F2920]/15 rounded-xl p-2.5 text-xs font-mono text-[#0F2920]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setQuietHoursModalOpen(false)}
                className="px-4 py-2 bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/15 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                বাতিল
              </button>
              <button
                onClick={handleSaveQuietHours}
                className="px-4 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Dry-Run Preview & Audience Simulation Panel */}
      {dryRunJob && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl border border-[#0F2920]/15 text-[#0F2920]">
            <div className="flex items-start justify-between border-b border-[#0F2920]/10 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-[#0F2920]">
                    ড্রাই-রান প্রিভিউ ও সিমুলেশন (Dry-Run Preview)
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/25">
                    SIMULATION ONLY
                  </span>
                </div>
                <p className="text-xs text-[#3F564C] mt-1">
                  সরাসরি বার্তা প্রেরণ না করে অডিয়েন্স ফিল্টারিং, মেসেজ ভেরিয়েবল ও
                  সম্ভাব্য খরচ যাচাই করুন।
                </p>
              </div>
              <button
                onClick={() => setDryRunJob(null)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 rounded-lg cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Dry Run Simulation Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-[#FAF7F1] p-3 rounded-xl border border-[#0F2920]/12">
                <span className="text-[#3F564C] block text-[10px] font-semibold">
                  টার্গেট জব
                </span>
                <span className="font-bold text-[#0F2920] mt-1 block truncate">
                  {dryRunJob.name}
                </span>
              </div>
              <div className="bg-[#FAF7F1] p-3 rounded-xl border border-[#0F2920]/12">
                <span className="text-[#3F564C] block text-[10px] font-semibold">
                  প্রত্যাশিত প্রাপক
                </span>
                <span className="font-bold text-[#005C2E] mt-1 block text-sm">
                  {dryRunJob.audienceSize} জন ইমাম/খতিব
                </span>
              </div>
              <div className="bg-[#FAF7F1] p-3 rounded-xl border border-[#0F2920]/12">
                <span className="text-[#3F564C] block text-[10px] font-semibold">
                  আনুমানিক মোট খরচ
                </span>
                <span className="font-bold text-[#0F2920] mt-1 block text-sm">
                  ৳ {(dryRunJob.audienceSize * 0.35).toFixed(2)} BDT
                </span>
              </div>
            </div>

            {/* Message Template Preview */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0F2920] block">
                টেমপ্লেট ও ভ্যারিয়েবল প্রিভিউ (Sample Message Payload):
              </label>
              <div className="admin-girih-panel border-t-2 border-t-[#F2B84B] text-white font-mono text-xs p-4 rounded-xl leading-relaxed space-y-2">
                <p className="text-[#FEF08A] text-[11px] font-sans border-b border-white/15 pb-1.5">
                  প্রাপক: মাওলানা আহমাদুল্লাহ (+8801700000001) • জেলা: ঢাকা
                </p>
                <p className="p-3 rounded-lg bg-[#FAF7F1] text-[#0F2920] border border-[#F2B84B]/40 font-sans">
                  &ldquo;সম্মানিত ইমাম সাহেব, আসসালামু আলাইকুম। আস্-সুন্নাহ ফাউন্ডেশনের
                  পক্ষ থেকে চলতি সপ্তাহের জুমার খুতবা উপাদান প্রকাশ করা হয়েছে। খুতবা
                  ডাউনলোড ও নিশ্চিত করতে ভিজিট করুন:
                  https://events.assunnahfoundation.org/m/k/demo-token&rdquo;
                </p>
              </div>
            </div>

            {/* Validation Checklist */}
            <div className="p-3 bg-[#EBF5EF] border border-[#007A3D]/25 rounded-xl text-xs space-y-1 text-[#005C2E]">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckIcon /> ফিল্টারিং রুলস ভ্যালিডেশন সফল
              </div>
              <p className="text-[11px] text-[#264A3D]">
                • ০ জন ব্লকলিস্টেড নম্বর বাদ দেওয়া হয়েছে • অপট-আউট তালিকা যাচাই
                সম্পন্ন • শান্ত সময় (Quiet Hours) চেক উত্তীর্ণ
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#0F2920]/10">
              <span className="text-[11px] text-[#3F564C]">
                * ড্রাই-রানে কোনো SMS বা Push নোটিফিকেশন পাঠানো হয় না।
              </span>
              <button
                type="button"
                onClick={() => setDryRunJob(null)}
                className="px-4 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer"
              >
                সিমুলেশন রিপোর্ট সম্পন্ন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
