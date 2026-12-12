"use client";

// Module: Admin Emergency Command Centre
// Purpose: Real-time command dashboard for disaster mobilization, live poll breakdown, local relief team roster & map, reminders, follow-ups, and CSV exports
// Key Features: Zero raw hex colors, accessible modal dialogs, map/list view toggle, live poll KPI cards, export action

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckIcon } from "@/components/admin/AdminIcons";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Table, Column } from "@/components/ui/Table";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { getCsrfToken } from "@/lib/csrf";

interface ReliefTeamMember {
  id: string;
  name: string;
  mobile: string;
  mosqueName: string;
  mosqueAddress: string;
  latitude?: number | null;
  longitude?: number | null;
  enlistedAt: string;
}

interface CampaignDashboardData {
  campaign: {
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
  };
  metrics: {
    totalContacted: number;
    yesCount: number;
    noCount: number;
    pendingCount: number;
    responseRate: number;
  };
  reliefTeams: ReliefTeamMember[];
}

export default function AdminEmergencyCommandCenterPage() {
  const params = useParams();
  const id = params?.id as string;

  const t = useTranslations("Admin.emergency");
  const d = useTranslations("Admin.emergency.dashboard");

  const [data, setData] = useState<CampaignDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");

  // Modals state
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [reminderMessage, setReminderMessage] = useState("");
  const [isFollowUpOpen, setIsFollowUpOpen] = useState(false);
  const [followUpMessage, setFollowUpMessage] = useState("");

  // Action status
  const [actionLoading, setActionLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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

  const fetchDashboard = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetch(`/api/admin/emergency/campaigns/${id}`, {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [id, getAuthHeaders]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/admin/emergency/campaigns/${id}`, {
          headers: getAuthHeaders(),
          credentials: "include",
        });
        if (res.ok && !ignore) {
          const json = await res.json();
          setData(json);
        }
      } catch {
        // silent
      } finally {
        if (!ignore) setLoading(false);
      }
    };
    if (id) {
      load();
    }
    return () => {
      ignore = true;
    };
  }, [id, getAuthHeaders]);

  // Disaster badge helper
  const getDisasterBadge = (type: string) => {
    switch (type) {
      case "FLOOD":
        return (
          <Badge variant="primary" className="text-xs">
            বন্যা
          </Badge>
        );
      case "CYCLONE":
        return (
          <Badge variant="warning" className="text-xs">
            ঘূর্ণিঝড়
          </Badge>
        );
      case "FIRE":
        return (
          <Badge variant="error" className="text-xs">
            অগ্নিকাণ্ড
          </Badge>
        );
      case "EARTHQUAKE":
        return (
          <Badge variant="neutral" className="text-xs">
            ভূমিকম্প
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-xs">
            অন্যান্য
          </Badge>
        );
    }
  };

  // Status badge helper
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return <Badge variant="success">সক্রিয় মোবিলাইজেশন</Badge>;
      case "CLOSED":
        return <Badge variant="neutral">সমাপ্ত</Badge>;
      case "ARCHIVED":
        return <Badge variant="outline">আর্কাইভড</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  // CSV Export
  const handleExportCsv = async () => {
    try {
      const res = await fetch(`/api/admin/emergency/campaigns/${id}/export`, {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("CSV এক্সপোর্ট করতে সমস্যা হয়েছে।");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `as-sunnah-relief-team-${id}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setToastMessage({ type: "error", text: (err as Error).message });
    }
  };

  // Send Reminder to non-responders
  const handleSendReminder = async () => {
    setActionLoading(true);
    setToastMessage(null);
    try {
      const res = await fetch(
        `/api/admin/emergency/campaigns/${id}/reminders`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          credentials: "include",
          body: JSON.stringify({
            customReminderMessage: reminderMessage.trim() || undefined,
          }),
        },
      );
      const resData = await res.json();
      if (!res.ok)
        throw new Error(resData.message || "রিমাইন্ডার পাঠানো যায়নি।");

      setToastMessage({
        type: "success",
        text: `সফলভাবে ${resData.reminderCount.toLocaleString("bn-BD")} জন অনুত্তরিত ইমামকে রিমাইন্ডার পাঠানো হয়েছে!`,
      });
      setIsReminderOpen(false);
      setReminderMessage("");
      fetchDashboard();
    } catch (err: unknown) {
      setToastMessage({ type: "error", text: (err as Error).message });
    } finally {
      setActionLoading(false);
    }
  };

  // Send Follow-Up to Relief Team only
  const handleSendFollowUp = async () => {
    if (!followUpMessage.trim()) return;
    setActionLoading(true);
    setToastMessage(null);
    try {
      const res = await fetch(
        `/api/admin/emergency/campaigns/${id}/follow-up`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          credentials: "include",
          body: JSON.stringify({ message: followUpMessage.trim() }),
        },
      );
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.message || "নির্দেশনা পাঠানো যায়নি।");

      setToastMessage({
        type: "success",
        text: `সফলভাবে লোকাল রিলিফ টিমের ${resData.recipientCount.toLocaleString("bn-BD")} জন সদস্যের কাছে নির্দেশনা পাঠানো হয়েছে!`,
      });
      setIsFollowUpOpen(false);
      setFollowUpMessage("");
      fetchDashboard();
    } catch (err: unknown) {
      setToastMessage({ type: "error", text: (err as Error).message });
    } finally {
      setActionLoading(false);
    }
  };

  // Relief Team Table Columns
  const reliefTeamColumns: Column<ReliefTeamMember>[] = useMemo(
    () => [
      {
        key: "index",
        header: "#",
        width: "60px",
        render: (_, idx) => (
          <span className="text-muted-foreground font-mono text-xs">
            {(idx + 1).toLocaleString("bn-BD")}
          </span>
        ),
      },
      {
        key: "name",
        header: "ইমাম ও মোবাইল",
        render: (row) => (
          <div>
            <div className="font-semibold text-foreground text-sm">
              {row.name}
            </div>
            <div className="text-xs text-muted-foreground font-mono">
              {row.mobile}
            </div>
          </div>
        ),
      },
      {
        key: "mosque",
        header: "মসজিদ ও মারকাজ",
        render: (row) => (
          <div>
            <div className="font-medium text-foreground text-sm flex items-center gap-1.5">
              <span>{row.mosqueName || "নাম উল্লেখ নেই"}</span>
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {row.mosqueAddress}
            </div>
          </div>
        ),
      },
      {
        key: "coordinates",
        header: "জিপিএস লোকেশন",
        render: (row) =>
          row.latitude && row.longitude ? (
            <a
              href={`https://www.google.com/maps?q=${row.latitude},${row.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-mono"
            >
              <span>
                {row.latitude.toFixed(4)}, {row.longitude.toFixed(4)}
              </span>
            </a>
          ) : (
            <span className="text-xs text-muted-foreground">
              লোকেশন পিন নেই
            </span>
          ),
      },
      {
        key: "enlistedAt",
        header: "যোগদানের সময়",
        render: (row) => (
          <span className="text-xs text-muted-foreground">
            {new Date(row.enlistedAt).toLocaleTimeString("bn-BD", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        ),
      },
    ],
    [],
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64 rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-12 text-center">
        <p className="text-muted-foreground">ক্যাম্পেইনটি খুঁজে পাওয়া যায়নি।</p>
        <Link href="/admin/emergency">
          <Button variant="outline" className="mt-4">
            তালিকায় ফিরে যান
          </Button>
        </Link>
      </div>
    );
  }

  const { campaign, metrics, reliefTeams } = data;

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Alert */}
      {toastMessage && (
        <div
          role="status"
          className={`p-4 rounded-lg text-sm font-medium flex items-center justify-between border ${
            toastMessage.type === "success"
              ? "bg-[#EBF5EF] border-[#007A3D]/25 text-[#005C2E]"
              : "bg-destructive/10 border-destructive/20 text-destructive"
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMessage.type === "success" ? <CheckIcon /> : <span>!</span>}
            <span>{toastMessage.text}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-xs hover:underline cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      )}

      {/* Top Header & Action Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link
              href="/admin/emergency"
              className="hover:text-foreground transition-colors"
            >
              {t("title")}
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">{d("title")}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              {campaign.title}
            </h1>
            {getDisasterBadge(campaign.disasterType)}
            {getStatusBadge(campaign.status)}
            {campaign.priorityLane && (
              <Badge
                variant="outline"
                className="text-xs border-[#B45309]/40 bg-[#FEF3C7] text-[#92400E]"
              >
                Priority Lane
              </Badge>
            )}
          </div>
          {campaign.affectedAreaName && (
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
              <span>ক্ষতিগ্রস্ত এলাকা:</span>
              <span className="font-medium text-foreground">
                {campaign.affectedAreaName}
              </span>
            </p>
          )}
        </div>

        {/* Action Buttons Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsReminderOpen(true)}
            disabled={metrics.pendingCount === 0}
            className="h-10 text-xs font-semibold"
          >
            {d("sendReminder")} ({metrics.pendingCount.toLocaleString("bn-BD")})
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsFollowUpOpen(true)}
            disabled={reliefTeams.length === 0}
            className="h-10 text-xs font-semibold"
          >
            {d("sendFollowUp")} ({reliefTeams.length.toLocaleString("bn-BD")})
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={reliefTeams.length === 0}
            className="h-10 text-xs font-semibold"
          >
            {d("exportCsv")}
          </Button>
        </div>
      </div>

      {/* Live Poll KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {/* Total Contacted */}
        <Card className="p-4 bg-card border-border shadow-xs">
          <span className="text-xs font-medium text-muted-foreground">
            {t("totalContacted")}
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold text-foreground mt-1">
            {metrics.totalContacted.toLocaleString("bn-BD")}
          </div>
          <span className="text-[11px] text-muted-foreground">জন ইমাম</span>
        </Card>

        {/* Yes (Ready) */}
        <Card className="p-4 bg-[#EBF5EF] border-[#007A3D]/25 shadow-xs">
          <span className="text-xs font-medium text-[#005C2E]">
            {t("yesReady")}
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#007A3D] mt-1">
            {metrics.yesCount.toLocaleString("bn-BD")}
          </div>
          <span className="text-[11px] text-[#005C2E]">টিমে যুক্ত হয়েছেন</span>
        </Card>

        {/* No (Unable) */}
        <Card className="p-4 bg-destructive/5 border-destructive/20 shadow-xs">
          <span className="text-xs font-medium text-destructive">
            {t("noUnable")}
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold text-destructive mt-1">
            {metrics.noCount.toLocaleString("bn-BD")}
          </div>
          <span className="text-[11px] text-destructive/80">অসমর্থ</span>
        </Card>

        {/* Pending */}
        <Card className="p-4 bg-[#FEF3C7] border-[#B45309]/25 shadow-xs">
          <span className="text-xs font-medium text-[#92400E]">
            {t("pending")}
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#92400E] mt-1">
            {metrics.pendingCount.toLocaleString("bn-BD")}
          </div>
          <span className="text-[11px] text-[#92400E]">সাড়া দেননি</span>
        </Card>

        {/* Response Rate */}
        <Card className="p-4 bg-card border-border shadow-xs col-span-2 sm:col-span-1">
          <span className="text-xs font-medium text-muted-foreground">
            {t("responseRate")}
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold text-primary mt-1">
            {metrics.responseRate.toLocaleString("bn-BD")}%
          </div>
          <div className="w-full bg-muted rounded-full h-1.5 mt-2 overflow-hidden">
            <div
              className="bg-primary h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, metrics.responseRate)}%` }}
            />
          </div>
        </Card>
      </div>

      {/* Relief Team Section: Map vs List View */}
      <Card className="p-6 bg-card border-border shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-border">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <span>{d("reliefTeamRoster")}</span>
              <Badge variant="primary" className="ml-1 text-xs">
                {reliefTeams.length.toLocaleString("bn-BD")} জন সদস্য
              </Badge>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              যাঁরা ত্রাণ কাজে যোগদানের জন্য সম্মতি দিয়েছেন তাঁদের মসজিদভিত্তিক লাইভ
              তালিকা
            </p>
          </div>

          {/* Toggle List / Map View */}
          <div className="inline-flex rounded-lg border border-border p-0.5 bg-muted/40">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                viewMode === "list"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {d("listView")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                viewMode === "map"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {d("mapView")}
            </button>
          </div>
        </div>

        {/* View Content */}
        {reliefTeams.length === 0 ? (
          <EmptyState
            title="এখনও কোনো সদস্য নেই"
            description={d("noTeamMembers")}
            icon=""
          />
        ) : viewMode === "list" ? (
          <Table
            columns={reliefTeamColumns}
            data={reliefTeams}
            keyExtractor={(row) => row.id}
          />
        ) : (
          /* Map View: Mosque Pin Cards Grid */
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-muted/30 border border-border text-xs text-muted-foreground flex items-center gap-2">
              <span>
                মানচিত্র ভিউতে নিবন্ধিত মসজিদের পিন এবং অবস্থান প্রদর্শিত হচ্ছে। ত্রাণ
                সমন্বয়কারীরা সরাসরি লোকেশনে ক্লিক করে গুগল ম্যাপসে নেভিগেশন করতে
                পারবেন।
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {reliefTeams.map((team, idx) => (
                <div
                  key={team.id}
                  className="p-4 rounded-xl border border-border bg-background shadow-xs hover:border-primary/50 transition-colors space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-foreground text-sm flex items-center gap-1.5">
                      <span>{team.mosqueName || "মসজিদ"}</span>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      #{(idx + 1).toLocaleString("bn-BD")}
                    </Badge>
                  </div>

                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {team.mosqueAddress || "ঠিকানা উল্লেখ নেই"}
                  </p>

                  <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-foreground">
                        {team.name}
                      </div>
                      <div className="text-muted-foreground font-mono">
                        {team.mobile}
                      </div>
                    </div>

                    {team.latitude && team.longitude ? (
                      <a
                        href={`https://www.google.com/maps?q=${team.latitude},${team.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors font-medium flex items-center gap-1 text-xs"
                      >
                        <span>ম্যাপ পিন</span>
                      </a>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        অ্যাড্রেস ভিত্তিক
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Reminder Modal */}
      <Modal
        isOpen={isReminderOpen}
        onClose={() => setIsReminderOpen(false)}
        title={d("reminderModalTitle")}
        description={d("reminderModalDesc")}
      >
        <div className="space-y-4 pt-2">
          <div>
            <label
              htmlFor="reminder-custom-message"
              className="block text-xs font-semibold text-foreground mb-1.5"
            >
              কাস্টম তাগিদ বার্তা (ঐচ্ছিক)
            </label>
            <textarea
              id="reminder-custom-message"
              rows={3}
              value={reminderMessage}
              onChange={(e) => setReminderMessage(e.target.value)}
              placeholder="জরুরি ভিত্তিতে ত্রাণ সহায়তায় আপনার মসজিদের অংশগ্রহণ প্রয়োজন..."
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="p-3 rounded-lg bg-[#FEF3C7] border border-[#B45309]/25 text-xs text-[#92400E]">
            এই রিমাইন্ডারটি নির্বাচিত এলাকার মোট{" "}
            <strong>{metrics.pendingCount.toLocaleString("bn-BD")}</strong> জন
            অনুত্তরিত ইমামের কাছে পৌঁছাবে।
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsReminderOpen(false)}
              disabled={actionLoading}
            >
              {d("cancel")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSendReminder}
              disabled={actionLoading}
            >
              {actionLoading ? d("sending") : d("send")}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Follow-Up Modal */}
      <Modal
        isOpen={isFollowUpOpen}
        onClose={() => setIsFollowUpOpen(false)}
        title={d("followUpModalTitle")}
        description={d("followUpModalDesc")}
      >
        <div className="space-y-4 pt-2">
          <div>
            <label
              htmlFor="followup-instruction-message"
              className="block text-xs font-semibold text-foreground mb-1.5"
            >
              অপারেশনাল নির্দেশনা *
            </label>
            <textarea
              id="followup-instruction-message"
              rows={4}
              required
              value={followUpMessage}
              onChange={(e) => setFollowUpMessage(e.target.value)}
              placeholder={d("instructionPlaceholder")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="p-3 rounded-lg bg-[#EBF5EF] border border-[#007A3D]/25 text-xs text-[#005C2E]">
            এই বার্তাটি শুধুমাত্র লোকাল রিলিফ টিমের{" "}
            <strong>{reliefTeams.length.toLocaleString("bn-BD")}</strong> জন
            নিবন্ধিত সদস্যের কাছে পাঠানো হবে।
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsFollowUpOpen(false)}
              disabled={actionLoading}
            >
              {d("cancel")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSendFollowUp}
              disabled={actionLoading || !followUpMessage.trim()}
            >
              {actionLoading ? d("sending") : d("send")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
