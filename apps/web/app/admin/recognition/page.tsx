"use client";

// Module: Admin Recognition Hub
// Purpose: Multi-tab workflow for Social Media Promo Kits, Every-4-Months Awards, and J-11 Annual Reunion Seating
// Key Features: 100% tokenized design system, instant award finalization (< 10 mins), SVG card preview, copy-to-clipboard, accessible modal dialogs

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CheckIcon } from "@/components/admin/AdminIcons";
import { Card } from "@/components/ui/Card";
import { Table, Column } from "@/components/ui/Table";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { getCsrfToken } from "@/lib/csrf";

interface SubmissionItem {
  id: string;
  title: string;
  description?: string;
  pointsAwarded: number;
  profile: {
    id: string;
    name: string;
    mobile: string;
    total_points: number;
    district?: { nameBn: string; name: string };
    upazila?: { nameBn: string; name: string };
  };
}

interface RankedPerformer {
  profileId: string;
  name: string;
  mobile: string;
  district: string;
  upazila: string;
  totalPoints: number;
  rank: number;
  activityCount: number;
  attendanceCount: number;
  isWinner: boolean;
  awardCategory: string;
  certificateNumber?: string | null;
  certificateIssued: boolean;
  congratsSent: boolean;
}

interface AwardCycleItem {
  id: string;
  title: string;
  year: number;
  cycleNumber: number;
  status: "ACTIVE" | "COMPLETED";
}

interface ReunionData {
  reunion: {
    id: string;
    title: string;
    year: number;
    eventDate: string;
    venue: string;
    totalCapacity: number;
    status: string;
  };
  metrics: {
    totalInvited: number;
    attendingCount: number;
    declinedCount: number;
    pendingCount: number;
    checkedInCount: number;
    topPerformerCount: number;
  };
  invitations: {
    id: string;
    seatNumber?: string;
    isTopPerformer: boolean;
    specialHonourNote?: string;
    rsvpStatus: string;
    checkedIn: boolean;
    profile: {
      id: string;
      name: string;
      mobile: string;
      district?: { nameBn: string };
    };
  }[];
}

export default function AdminRecognitionPage() {
  const t = useTranslations("Admin.recognition");
  const s = useTranslations("Admin.recognition.social");
  const a = useTranslations("Admin.recognition.awards");
  const r = useTranslations("Admin.recognition.reunion");

  const [activeTab, setActiveTab] = useState<"awards" | "social" | "reunion">(
    "awards",
  );
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Tab 1: Awards state
  const [cycles, setCycles] = useState<AwardCycleItem[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<string>("");
  const [performers, setPerformers] = useState<RankedPerformer[]>([]);
  const [isFinalizeModalOpen, setIsFinalizeModalOpen] = useState(false);
  const [isNewCycleModalOpen, setIsNewCycleModalOpen] = useState(false);
  const [newCycleTitle, setNewCycleTitle] = useState("");
  const [newCycleYear, setNewCycleYear] = useState(2026);
  const [newCycleNumber, setNewCycleNumber] = useState(1);
  const [isFinalizing, setIsFinalizing] = useState(false);

  // Tab 2: Social Promo state
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [selectedSubId, setSelectedSubId] = useState<string>("");
  const [socialTheme, setSocialTheme] = useState("EMERALD_GOLD");
  const [generatedCard, setGeneratedCard] = useState<{
    cardImageUrl?: string;
    captionBangla?: string;
    svgCard?: string;
  } | null>(null);
  const [isGeneratingSocial, setIsGeneratingSocial] = useState(false);
  const [captionCopied, setCaptionCopied] = useState(false);

  // Tab 3: Reunion state
  const [reunions, setReunions] = useState<
    { id: string; title: string; year: number }[]
  >([]);
  const [selectedReunionId, setSelectedReunionId] = useState<string>("");
  const [reunionData, setReunionData] = useState<ReunionData | null>(null);
  const [isDispatchingInvites, setIsDispatchingInvites] = useState(false);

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

  // Fetch Initial Data
  useEffect(() => {
    let ignore = false;
    const loadInitialData = async () => {
      try {
        const [cyclesRes, subsRes, reunionsRes] = await Promise.all([
          fetch("/api/admin/recognition/award-cycles", {
            headers: getAuthHeaders(),
            credentials: "include",
          }),
          fetch("/api/admin/recognition/outstanding-submissions", {
            headers: getAuthHeaders(),
            credentials: "include",
          }),
          fetch("/api/admin/recognition/reunions", {
            headers: getAuthHeaders(),
            credentials: "include",
          }),
        ]);

        if (cyclesRes.ok && !ignore) {
          const cyclesData = await cyclesRes.json();
          setCycles(cyclesData || []);
          if (cyclesData && cyclesData.length > 0) {
            setSelectedCycleId(cyclesData[0].id);
          }
        }

        if (subsRes.ok && !ignore) {
          const subsData = await subsRes.json();
          setSubmissions(subsData || []);
          if (subsData && subsData.length > 0) {
            setSelectedSubId(subsData[0].id);
          }
        }

        if (reunionsRes.ok && !ignore) {
          const reunionsList = await reunionsRes.json();
          setReunions(reunionsList || []);
          if (reunionsList && reunionsList.length > 0) {
            setSelectedReunionId(reunionsList[0].id);
          }
        }
      } catch {
        // silent
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    loadInitialData();
    return () => {
      ignore = true;
    };
  }, [getAuthHeaders]);

  // Load Leaderboard when selectedCycleId changes
  useEffect(() => {
    if (!selectedCycleId) return;
    let ignore = false;
    const fetchLeaderboard = async () => {
      try {
        const res = await fetch(
          `/api/admin/recognition/award-cycles/${selectedCycleId}/leaderboard`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );
        if (res.ok && !ignore) {
          const data = await res.json();
          setPerformers(data.rankedPerformers || []);
        }
      } catch {
        // silent
      }
    };
    fetchLeaderboard();
    return () => {
      ignore = true;
    };
  }, [selectedCycleId, getAuthHeaders]);

  // Load Reunion Dashboard when selectedReunionId changes
  useEffect(() => {
    if (!selectedReunionId) return;
    let ignore = false;
    const fetchReunion = async () => {
      try {
        const res = await fetch(
          `/api/admin/recognition/reunions/${selectedReunionId}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );
        if (res.ok && !ignore) {
          const data = await res.json();
          setReunionData(data);
        }
      } catch {
        // silent
      }
    };
    fetchReunion();
    return () => {
      ignore = true;
    };
  }, [selectedReunionId, getAuthHeaders]);

  // Action: Create New Award Cycle
  const handleCreateCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/recognition/award-cycles", {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify({
          title: newCycleTitle.trim(),
          year: Number(newCycleYear),
          cycleNumber: Number(newCycleNumber),
          startDate: `${newCycleYear}-01-01`,
          endDate: `${newCycleYear}-04-30`,
          topPerformerCount: 10,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "সাইকেল তৈরি করা যায়নি।");

      setCycles((prev) => [data, ...prev]);
      setSelectedCycleId(data.id);
      setIsNewCycleModalOpen(false);
      setNewCycleTitle("");
      setToastMessage({
        type: "success",
        text: "নতুন সম্মাননা সাইকেল সফলভাবে তৈরি হয়েছে!",
      });
    } catch (err: unknown) {
      setToastMessage({ type: "error", text: (err as Error).message });
    }
  };

  // Action: Finalize Awards (Done When: under 10 minutes)
  const handleFinalizeAwards = async () => {
    if (!selectedCycleId || performers.length === 0) return;
    setIsFinalizing(true);
    try {
      const winnerProfileIds = performers.map((p) => p.profileId);
      const res = await fetch(
        `/api/admin/recognition/award-cycles/${selectedCycleId}/finalize`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          credentials: "include",
          body: JSON.stringify({
            winnerProfileIds,
            issueCertificates: true,
            sendCongratsMessage: true,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "পুরস্কার চূড়ান্ত করতে ব্যর্থ হয়েছে।");

      setToastMessage({ type: "success", text: a("success") });
      setIsFinalizeModalOpen(false);

      // Refresh leaderboard
      const lbRes = await fetch(
        `/api/admin/recognition/award-cycles/${selectedCycleId}/leaderboard`,
        {
          headers: getAuthHeaders(),
          credentials: "include",
        },
      );
      if (lbRes.ok) {
        const lbData = await lbRes.json();
        setPerformers(lbData.rankedPerformers || []);
      }
    } catch (err: unknown) {
      setToastMessage({ type: "error", text: (err as Error).message });
    } finally {
      setIsFinalizing(false);
    }
  };

  // Action: Generate Social Media Promo Card
  const handleGenerateSocialCard = async () => {
    const selectedSub = submissions.find((s) => s.id === selectedSubId);
    if (!selectedSub) return;

    setIsGeneratingSocial(true);
    try {
      const res = await fetch("/api/admin/recognition/social-cards", {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify({
          submissionId: selectedSub.id,
          profileId: selectedSub.profile.id,
          templateTheme: socialTheme,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "কার্ড তৈরি করতে সমস্যা হয়েছে।");

      setGeneratedCard({
        cardImageUrl: data.card.cardImageUrl,
        captionBangla: data.captionBangla,
        svgCard: data.svgCard,
      });
      setToastMessage({
        type: "success",
        text: "সোশ্যাল মিডিয়া প্রমোশন কার্ড প্রস্তুত হয়েছে!",
      });
    } catch (err: unknown) {
      setToastMessage({ type: "error", text: (err as Error).message });
    } finally {
      setIsGeneratingSocial(false);
    }
  };

  // Action: Copy Social Media Caption
  const handleCopyCaption = () => {
    if (!generatedCard?.captionBangla) return;
    navigator.clipboard.writeText(generatedCard.captionBangla);
    setCaptionCopied(true);
    setTimeout(() => setCaptionCopied(false), 2000);
  };

  // Action: Download Visual Card
  const handleDownloadCard = () => {
    if (!generatedCard?.cardImageUrl) return;
    const a = document.createElement("a");
    a.href = generatedCard.cardImageUrl;
    a.download = `as-sunnah-imam-card-${Date.now()}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  // Action: Dispatch Reunion Invitations
  const handleDispatchReunionInvites = async () => {
    if (!selectedReunionId) return;
    setIsDispatchingInvites(true);
    try {
      const res = await fetch(
        `/api/admin/recognition/reunions/${selectedReunionId}/invitations`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          credentials: "include",
          body: JSON.stringify({ includeTopPerformersOnly: false }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "আমন্ত্রণ পাঠাতে ব্যর্থ হয়েছে।");

      setToastMessage({ type: "success", text: r("successDispatch") });

      // Refresh reunion dashboard
      const refRes = await fetch(
        `/api/admin/recognition/reunions/${selectedReunionId}`,
        {
          headers: getAuthHeaders(),
          credentials: "include",
        },
      );
      if (refRes.ok) {
        setReunionData(await refRes.json());
      }
    } catch (err: unknown) {
      setToastMessage({ type: "error", text: (err as Error).message });
    } finally {
      setIsDispatchingInvites(false);
    }
  };

  // Leaderboard Columns
  const leaderboardColumns: Column<RankedPerformer>[] = useMemo(
    () => [
      {
        key: "rank",
        header: a("rank"),
        width: "60px",
        render: (row) => (
          <span
            className={`font-mono font-bold text-sm px-2 py-0.5 rounded-md ${
              row.rank === 1
                ? "bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/25 font-extrabold"
                : row.rank === 2
                  ? "bg-slate-200 text-slate-700 font-bold"
                  : row.rank === 3
                    ? "bg-amber-700/10 text-amber-800 font-bold"
                    : "text-muted-foreground"
            }`}
          >
            #{row.rank.toLocaleString("bn-BD")}
          </span>
        ),
      },
      {
        key: "name",
        header: a("imam"),
        render: (row) => (
          <div>
            <div className="font-semibold text-foreground text-sm flex items-center gap-1.5">
              {row.rank <= 3 && (
                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {row.rank === 1 ? "১ম" : row.rank === 2 ? "২য়" : "৩য়"}
                </span>
              )}
              <span>{row.name}</span>
            </div>
            <div className="text-xs text-muted-foreground font-mono">
              {row.mobile}
            </div>
          </div>
        ),
      },
      {
        key: "district",
        header: a("district"),
        render: (row) => (
          <span className="text-xs text-foreground font-medium">
            {row.district}
          </span>
        ),
      },
      {
        key: "totalPoints",
        header: a("points"),
        render: (row) => (
          <span className="font-extrabold text-primary text-sm font-mono">
            {row.totalPoints.toLocaleString("bn-BD")}
          </span>
        ),
      },
      {
        key: "category",
        header: a("awardCategory"),
        render: (row) => (
          <Badge
            variant={row.rank <= 3 ? "primary" : "neutral"}
            className="text-xs font-medium"
          >
            {row.awardCategory}
          </Badge>
        ),
      },
      {
        key: "status",
        header: a("status"),
        render: (row) => (
          <div className="space-y-0.5">
            {row.certificateIssued ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005C2E]">
                <span>সনদ:</span>
                <span className="font-mono">{row.certificateNumber}</span>
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">
                সনদ অপ্রকাশিত
              </span>
            )}
            {row.congratsSent && (
              <span className="block text-[10px] text-primary">
                মোবারকবাদ প্রেরিত
              </span>
            )}
          </div>
        ),
      },
    ],
    [a],
  );

  // Seating Roster Columns
  const reunionColumns: Column<ReunionData["invitations"][0]>[] = useMemo(
    () => [
      {
        key: "seatNumber",
        header: r("seatNumber"),
        width: "90px",
        render: (row) => (
          <Badge
            variant={row.isTopPerformer ? "primary" : "outline"}
            className="font-mono text-xs font-bold"
          >
            {row.seatNumber || "অনির্ধারিত"}
          </Badge>
        ),
      },
      {
        key: "name",
        header: r("imamNameMobile"),
        render: (row) => (
          <div>
            <div className="font-semibold text-foreground text-sm flex items-center gap-1.5">
              {row.isTopPerformer && (
                <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  শীর্ষ
                </span>
              )}
              <span>{row.profile.name}</span>
            </div>
            <div className="text-xs text-muted-foreground font-mono">
              {row.profile.mobile}
            </div>
          </div>
        ),
      },
      {
        key: "honour",
        header: r("specialHonour"),
        render: (row) =>
          row.isTopPerformer ? (
            <Badge variant="warning" className="text-xs">
              {row.specialHonourNote || r("topPerformerVIP")}
            </Badge>
          ) : (
            <span className="text-xs text-muted-foreground">
              {r("generalAttendance")}
            </span>
          ),
      },
      {
        key: "rsvp",
        header: r("rsvpStatus"),
        render: (row) => (
          <Badge
            variant={
              row.rsvpStatus === "ATTENDING"
                ? "success"
                : row.rsvpStatus === "DECLINED"
                  ? "error"
                  : "neutral"
            }
            className="text-xs"
          >
            {row.rsvpStatus === "ATTENDING"
              ? r("attending")
              : row.rsvpStatus === "DECLINED"
                ? r("declined")
                : r("pending")}
          </Badge>
        ),
      },
      {
        key: "gate",
        header: r("gateEntry"),
        render: (row) =>
          row.checkedIn ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#005C2E]">
              <CheckIcon className="w-3.5 h-3.5" />{" "}
              <span>{r("entryDone")}</span>
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              {r("gateWaiting")}
            </span>
          ),
      },
    ],
    [r],
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72 rounded-lg" />
        <Skeleton className="h-12 w-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            {t("title")}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">{t("subtitle")}</p>
        </div>
      </div>

      {/* Primary Tab Switcher */}
      <div className="flex flex-wrap sm:inline-flex rounded-xl border border-border p-1 bg-muted/30 max-w-full overflow-x-auto gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("awards")}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === "awards"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {t("tabAwards")}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("social")}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === "social"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {t("tabSocial")}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("reunion")}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === "reunion"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {t("tabReunion")}
        </button>
      </div>

      {/* ========================================== */}
      {/* TAB 1: EVERY-4-MONTHS AWARDS */}
      {/* ========================================== */}
      {activeTab === "awards" && (
        <div className="space-y-6">
          <Card className="p-6 bg-card border-border shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
              <div>
                <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                  {a("title")}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {a("desc")}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Cycle Selector */}
                {cycles.length > 0 && (
                  <select
                    value={selectedCycleId}
                    onChange={(e) => setSelectedCycleId(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-input bg-background text-foreground text-xs font-medium h-10 focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {cycles.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} (
                        {c.status === "COMPLETED" ? "সম্পন্ন" : "চলমান"})
                      </option>
                    ))}
                  </select>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsNewCycleModalOpen(true)}
                  className="h-10 text-xs font-semibold"
                >
                  {a("newCycle")}
                </Button>

                {/* Finalize Awards Button (Under 10 mins flow) */}
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsFinalizeModalOpen(true)}
                  disabled={performers.length === 0}
                  className="h-10 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {a("markWinnersBtn")}
                </Button>
              </div>
            </div>

            {/* Performers Table */}
            {performers.length === 0 ? (
              <EmptyState
                title="কোনো ইমামের পয়েন্ট পাওয়া যায়নি"
                description="চলতি সাইকেলের জন্য এখনও কোনো কার্যক্রম জমা পড়েনি।"
                icon=""
              />
            ) : (
              <Table
                columns={leaderboardColumns}
                data={performers}
                keyExtractor={(row) => row.profileId}
              />
            )}
          </Card>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 2: SOCIAL MEDIA PROMOTION KIT */}
      {/* ========================================== */}
      {activeTab === "social" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Configuration Card */}
          <Card className="p-6 bg-card border-border shadow-xs space-y-4">
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                {s("title")}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {s("desc")}
              </p>
            </div>

            {/* Pick Submission */}
            <div>
              <label
                htmlFor="select-submission"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                {s("selectSubmission")} *
              </label>
              <select
                id="select-submission"
                value={selectedSubId}
                onChange={(e) => setSelectedSubId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-primary h-11"
              >
                {submissions.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.profile.name} — {sub.title.slice(0, 45)}... (
                    {sub.pointsAwarded.toLocaleString("bn-BD")} পয়েন্ট)
                  </option>
                ))}
              </select>
            </div>

            {/* Template Theme */}
            <div>
              <label
                htmlFor="social-theme"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                {s("themeLabel")}
              </label>
              <select
                id="social-theme"
                value={socialTheme}
                onChange={(e) => setSocialTheme(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-primary h-11"
              >
                <option value="EMERALD_GOLD">{s("themeEmerald")}</option>
                <option value="CRESCENT_BLUE">{s("themeCrescent")}</option>
              </select>
            </div>

            {/* Generate Button */}
            <Button
              type="button"
              onClick={handleGenerateSocialCard}
              disabled={isGeneratingSocial || submissions.length === 0}
              className="w-full h-11 text-xs font-semibold"
            >
              {isGeneratingSocial ? s("generating") : s("generateBtn")}
            </Button>

            {/* Ready-to-Share Caption Box */}
            {generatedCard?.captionBangla && (
              <div className="pt-4 border-t border-border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">
                    {s("captionTitle")}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    className="text-xs text-primary hover:underline font-medium"
                  >
                    {captionCopied ? s("copied") : s("copyCaption")}
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={8}
                  value={generatedCard.captionBangla}
                  className="w-full p-3 rounded-lg border border-border bg-background text-foreground text-xs font-mono leading-relaxed focus:outline-none"
                />
              </div>
            )}
          </Card>

          {/* Visual Card Preview */}
          <Card className="p-6 bg-card border-border shadow-xs flex flex-col items-center justify-center space-y-4">
            <div className="w-full flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                {s("previewTitle")}
              </span>
              {generatedCard && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadCard}
                  className="h-8 text-xs font-semibold"
                >
                  {s("downloadCard")}
                </Button>
              )}
            </div>

            {generatedCard?.cardImageUrl ? (
              <div className="w-full max-w-sm aspect-square rounded-2xl overflow-hidden border border-border shadow-md">
                {/* Visual SVG Card */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={generatedCard.cardImageUrl}
                  alt="Social Card Preview"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-full max-w-sm aspect-square rounded-2xl border-2 border-dashed border-border bg-muted/20 flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
                <span className="text-xs font-medium">
                  বাম পাশের প্যানেল থেকে কার্যক্রম নির্বাচন করে প্রমোশন কার্ড জেনারেট
                  করুন।
                </span>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 3: J-11 ANNUAL REUNION */}
      {/* ========================================== */}
      {activeTab === "reunion" && (
        <div className="space-y-6">
          {reunions.length === 0 ? (
            <Card className="p-8 text-center bg-card border-border shadow-xs">
              <EmptyState
                title="কোনো বাৎসরিক সম্মেলন তৈরি করা হয়নি"
                description="জে-১১ বার্ষিক জাতীয় ইমাম সম্মেলনের নতুন ইভেন্ট তৈরি করুন।"
                icon=""
              />
            </Card>
          ) : (
            <Card className="p-6 bg-card border-border shadow-xs space-y-6">
              {/* Header and Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
                <div>
                  <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                    {" "}
                    {reunionData?.reunion.title || "জে-১১ বাৎসরিক জাতীয় সম্মেলন"}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {reunionData?.reunion.venue} •{" "}
                    {reunionData?.reunion.eventDate
                      ? new Date(
                          reunionData.reunion.eventDate,
                        ).toLocaleDateString("bn-BD")
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleDispatchReunionInvites}
                    disabled={isDispatchingInvites}
                    className="h-10 text-xs font-semibold"
                  >
                    {isDispatchingInvites
                      ? r("dispatching")
                      : r("dispatchInvites")}
                  </Button>
                </div>
              </div>

              {/* KPI Cards */}
              {reunionData?.metrics && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <Card className="p-3 bg-muted/30 border-border shadow-xs">
                    <span className="text-[11px] text-muted-foreground">
                      {r("totalInvited")}
                    </span>
                    <div className="text-xl font-extrabold text-foreground mt-0.5">
                      {reunionData.metrics.totalInvited.toLocaleString("bn-BD")}
                    </div>
                  </Card>

                  <Card className="p-3 bg-[#EBF5EF] border-[#007A3D]/25 shadow-xs">
                    <span className="text-[11px] text-[#005C2E]">
                      {r("attending")}
                    </span>
                    <div className="text-xl font-extrabold text-[#007A3D] mt-0.5">
                      {reunionData.metrics.attendingCount.toLocaleString(
                        "bn-BD",
                      )}
                    </div>
                  </Card>

                  <Card className="p-3 bg-destructive/10 border-destructive/20 shadow-xs">
                    <span className="text-[11px] text-destructive">
                      {r("declined")}
                    </span>
                    <div className="text-xl font-extrabold text-destructive mt-0.5">
                      {reunionData.metrics.declinedCount.toLocaleString(
                        "bn-BD",
                      )}
                    </div>
                  </Card>

                  <Card className="p-3 bg-[#FEF3C7] border-[#B45309]/25 shadow-xs">
                    <span className="text-[11px] text-[#92400E]">
                      {r("pending")}
                    </span>
                    <div className="text-xl font-extrabold text-[#92400E] mt-0.5">
                      {reunionData.metrics.pendingCount.toLocaleString("bn-BD")}
                    </div>
                  </Card>

                  <Card className="p-3 bg-primary/10 border-primary/20 shadow-xs">
                    <span className="text-[11px] text-primary">
                      {r("checkedIn")}
                    </span>
                    <div className="text-xl font-extrabold text-primary mt-0.5">
                      {reunionData.metrics.checkedInCount.toLocaleString(
                        "bn-BD",
                      )}
                    </div>
                  </Card>

                  <Card className="p-3 bg-[#FEF3C7] border-[#B45309]/25 shadow-xs">
                    <span className="text-[11px] text-[#92400E]">
                      {r("topPerformerVIP")}
                    </span>
                    <div className="text-xl font-extrabold text-[#92400E] mt-0.5">
                      {reunionData.metrics.topPerformerCount.toLocaleString(
                        "bn-BD",
                      )}
                    </div>
                  </Card>
                </div>
              )}

              {/* Seating Roster Table */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-foreground">
                  {r("seatingRoster")}
                </h3>
                {reunionData?.invitations &&
                reunionData.invitations.length > 0 ? (
                  <Table
                    columns={reunionColumns}
                    data={reunionData.invitations}
                    keyExtractor={(row) => row.id}
                  />
                ) : (
                  <EmptyState
                    title="এখনও কোনো আমন্ত্রণ ইস্যু করা হয়নি"
                    description="'আমন্ত্রণ ও আসন নির্ধারণ' বাটনে চাপ দিয়ে স্বয়ংক্রিয়ভাবে ভিআইপি ও জোন আসন বরাদ্দ করুন।"
                    icon=""
                  />
                )}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Modal: Create New Award Cycle */}
      <Modal
        isOpen={isNewCycleModalOpen}
        onClose={() => setIsNewCycleModalOpen(false)}
        title={a("newCycle")}
      >
        <form onSubmit={handleCreateCycle} className="space-y-4 pt-2">
          <div>
            <label
              htmlFor="new-cycle-title"
              className="block text-xs font-semibold text-foreground mb-1.5"
            >
              {a("cycleTitle")} *
            </label>
            <input
              id="new-cycle-title"
              type="text"
              required
              value={newCycleTitle}
              onChange={(e) => setNewCycleTitle(e.target.value)}
              placeholder={a("cycleTitlePlaceholder")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-10"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-cycle-year"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                {a("year")}
              </label>
              <input
                id="new-cycle-year"
                type="number"
                value={newCycleYear}
                onChange={(e) => setNewCycleYear(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-10"
              />
            </div>
            <div>
              <label
                htmlFor="new-cycle-number"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                {a("cycleNumber")}
              </label>
              <select
                id="new-cycle-number"
                value={newCycleNumber}
                onChange={(e) => setNewCycleNumber(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-10"
              >
                <option value={1}>১ম পর্ব (জানু-এপ্রিল)</option>
                <option value={2}>২য় পর্ব (মে-আগস্ট)</option>
                <option value={3}>৩য় পর্ব (সেপ্টে-ডিসেম্বর)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsNewCycleModalOpen(false)}
            >
              {a("cancel")}
            </Button>
            <Button type="submit" variant="primary" size="sm">
              {a("createCycleBtn")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Finalize Awards (Completes under 10 minutes) */}
      <Modal
        isOpen={isFinalizeModalOpen}
        onClose={() => setIsFinalizeModalOpen(false)}
        title={a("modalTitle")}
        description={a("modalDesc")}
      >
        <div className="space-y-4 pt-2">
          <div className="p-3.5 rounded-lg bg-[#EBF5EF] border border-[#007A3D]/25 text-xs text-[#005C2E] space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <span>
                মোট {performers.length.toLocaleString("bn-BD")} জন শীর্ষ ইমামের
                সম্মাননা চূড়ান্ত করা হবে।
              </span>
            </div>
            <p className="text-[11px] leading-relaxed opacity-90">
              প্রত্যেক বিজয়ীর জন্য স্বতন্ত্র ডিজিটাল সম্মাননা সনদপত্র (`HONOUR-...`)
              তৈরি হবে এবং এসএমএস মোবারকবাদ পাঠানো হবে।
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsFinalizeModalOpen(false)}
              disabled={isFinalizing}
            >
              {a("cancel")}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleFinalizeAwards}
              disabled={isFinalizing}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isFinalizing ? a("finalizing") : a("confirm")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
