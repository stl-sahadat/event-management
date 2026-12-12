"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Badge, Button, Input, Select } from "@/components/ui";

interface HijriJobSummary {
  id: string;
  name: string;
  hijriRule?: unknown;
  nextRunAt: string | null;
  enabled: boolean;
}

interface HijriPreviewData {
  offsetDays: number;
  hijriDate: {
    year: number;
    month: number;
    day: number;
    monthNameEn: string;
    monthNameBn: string;
    dayOfWeekBn: string;
    formattedBn?: string;
  };
  jobsCount: number;
  jobs: HijriJobSummary[];
}

interface PointRule {
  code: string;
  nameBn: string;
  points: number;
  monthlyCap: number | null;
}

interface DistrictOverride {
  fajrOffsetMin?: number;
  maghribOffsetMin?: number;
  ishaOffsetMin?: number;
}

interface SettingsHistoryItem {
  id: string;
  action: string;
  actorEmail: string;
  actorRole: string;
  details: Record<string, unknown>;
  createdAt: string;
}

function getAuthHeaders(withJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) headers["Content-Type"] = "application/json";
  if (typeof window !== "undefined") {
    const token =
      localStorage.getItem("token") || localStorage.getItem("admin_token");
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const csrfMatch = document.cookie.match(
      /(?:^|;\s*)admin_csrf_token=([^;]+)/,
    );
    if (csrfMatch) headers["x-csrf-token"] = decodeURIComponent(csrfMatch[1]);
  }
  return headers;
}

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Settings state
  const [hijriOffset, setHijriOffset] = useState<number>(0);
  const [hijriPreview, setHijriPreview] = useState<HijriPreviewData | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [prayerTimeSource, setPrayerTimeSource] = useState(
    "calculated_bangladesh",
  );
  const [districtOverrides, setDistrictOverrides] = useState<
    Record<string, DistrictOverride>
  >({});
  const [newDistrictName, setNewDistrictName] = useState("");
  const [quietHours, setQuietHours] = useState({
    enabled: true,
    startTime: "22:00",
    endTime: "06:00",
    timezone: "Asia/Dhaka",
  });
  const [smsDisplay, setSmsDisplay] = useState({
    mode: "MOCK",
    senderId: "ASSUNNAH",
    provider: "SSL Wireless",
    readOnlyInProduction: false,
  });
  const [pointRules, setPointRules] = useState<PointRule[]>([]);
  const [redFlag, setRedFlag] = useState({
    thresholdDays: 60,
    responseDefinition: "ANY_ACTIVITY_OR_CALL",
  });
  const [kpiTargets, setKpiTargets] = useState({
    monthlyActiveRatePct: 75,
    khutbaSubmissionRatePct: 60,
    annualTrainingTarget: 1500,
  });

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");
  const [siteStatsOverrides, setSiteStatsOverrides] = useState({
    enabled: false,
    totalImams: 0,
    totalDistricts: 64,
    totalTrainings: 0,
    totalCertificates: 0,
  });
  const [history, setHistory] = useState<SettingsHistoryItem[]>([]);

  const applyPayload = (data: {
    hijriOffset?: number;
    hijriPreview?: HijriPreviewData;
    prayerTimeSource?: string;
    prayerTimeDistrictOverrides?: Record<string, DistrictOverride>;
    quietHours?: typeof quietHours;
    smsDisplay?: typeof smsDisplay;
    pointRules?: PointRule[];
    redFlag?: typeof redFlag;
    kpiTargets?: typeof kpiTargets;
    siteStatsOverrides?: typeof siteStatsOverrides;
  }) => {
    setHijriOffset(Number(data.hijriOffset ?? 0));
    if (data.hijriPreview) setHijriPreview(data.hijriPreview);
    setPrayerTimeSource(data.prayerTimeSource || "calculated_bangladesh");
    setDistrictOverrides(data.prayerTimeDistrictOverrides || {});
    if (data.quietHours) setQuietHours(data.quietHours);
    if (data.smsDisplay) setSmsDisplay(data.smsDisplay);
    if (Array.isArray(data.pointRules)) setPointRules(data.pointRules);
    if (data.redFlag) setRedFlag(data.redFlag);
    if (data.kpiTargets) setKpiTargets(data.kpiTargets);
    if (data.siteStatsOverrides) setSiteStatsOverrides(data.siteStatsOverrides);
  };

  const refreshHistory = useCallback(async () => {
    try {
      const histRes = await fetch("/api/admin/settings/history?limit=25", {
        credentials: "include",
        headers: getAuthHeaders(false),
      });
      if (histRes.ok) {
        const histJson = await histRes.json();
        setHistory(Array.isArray(histJson.history) ? histJson.history : []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [setRes, histRes] = await Promise.all([
          fetch("/api/admin/settings", {
            credentials: "include",
            headers: getAuthHeaders(false),
          }),
          fetch("/api/admin/settings/history?limit=25", {
            credentials: "include",
            headers: getAuthHeaders(false),
          }),
        ]);
        if (!setRes.ok) {
          throw new Error(
            setRes.status === 403
              ? "শুধুমাত্র সুপার অ্যাডমিন সিস্টেম সেটিংস দেখতে ও পরিবর্তন করতে পারবেন।"
              : "সেটিংস লোড করতে ব্যর্থ হয়েছে",
          );
        }
        const data = await setRes.json();
        if (active) applyPayload(data);
        if (histRes.ok) {
          const histJson = await histRes.json();
          if (active) {
            setHistory(Array.isArray(histJson.history) ? histJson.history : []);
          }
        }
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "সেটিংস লোড করতে সমস্যা হয়েছে",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const handleOffsetChange = async (nextOffset: number) => {
    setHijriOffset(nextOffset);
    try {
      const res = await fetch(
        `/api/admin/settings/hijri-preview?offset=${nextOffset}`,
        {
          credentials: "include",
          headers: getAuthHeaders(false),
        },
      );
      if (res.ok) {
        const preview = await res.json();
        setHijriPreview(preview);
      }
    } catch {
      // ignore preview error
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setStatusMsg("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        credentials: "include",
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          hijriOffset,
          reason: reason.trim() || undefined,
          prayerTimeSource,
          prayerTimeDistrictOverrides: districtOverrides,
          quietHours,
          pointRules: pointRules.map((p) => ({
            code: p.code,
            points: Number(p.points) || 0,
            monthlyCap:
              p.monthlyCap === null || p.monthlyCap === undefined
                ? null
                : Number(p.monthlyCap),
          })),
          redFlag: {
            thresholdDays: Number(redFlag.thresholdDays) || 60,
            responseDefinition: redFlag.responseDefinition,
          },
          kpiTargets: {
            monthlyActiveRatePct: Number(kpiTargets.monthlyActiveRatePct) || 0,
            khutbaSubmissionRatePct:
              Number(kpiTargets.khutbaSubmissionRatePct) || 0,
            annualTrainingTarget: Number(kpiTargets.annualTrainingTarget) || 0,
          },
          siteStatsOverrides: {
            enabled: Boolean(siteStatsOverrides.enabled),
            totalImams: Number(siteStatsOverrides.totalImams) || 0,
            totalDistricts: Number(siteStatsOverrides.totalDistricts) || 64,
            totalTrainings: Number(siteStatsOverrides.totalTrainings) || 0,
            totalCertificates:
              Number(siteStatsOverrides.totalCertificates) || 0,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "সেটিংস সংরক্ষণ ব্যর্থ হয়েছে");
      }
      applyPayload(json);
      setReason("");
      setStatusMsg(
        `সেটিংস সফলভাবে সংরক্ষিত হয়েছে। পুনঃনির্ধারিত হিজরি জব: ${json.rescheduledHijriJobsCount ?? 0}টি।`,
      );
      await refreshHistory();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "সেটিংস সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setSaving(false);
    }
  };

  const addDistrictOverride = () => {
    const trimmed = newDistrictName.trim();
    if (!trimmed || districtOverrides[trimmed]) return;
    setDistrictOverrides((prev) => ({
      ...prev,
      [trimmed]: { fajrOffsetMin: 0, maghribOffsetMin: 0, ishaOffsetMin: 0 },
    }));
    setNewDistrictName("");
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-8 bg-white rounded-2xl border border-[#0F2920]/12 text-center text-sm text-[#3F564C]">
        সিস্টেম সেটিংস লোড হচ্ছে...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 md:p-6 rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-[#0F2920]">
            সেটিংস ও সিস্টেম কনফিগারেশন
          </h1>
          <p className="text-xs text-[#3F564C] mt-1">
            হিজরি চাঁদ দেখা অফসেট, নামাজের সময়সূচি, নিরব সময়, পয়েন্ট নীতি, রেড
            ফ্ল্যাগ ও KPI লক্ষ্যমাত্রা নিয়ন্ত্রণ করুন।
          </p>
        </div>
        <Badge variant="neutral">শুধুমাত্র সুপার অ্যাডমিন</Badge>
      </div>

      {statusMsg && (
        <div
          className="bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] px-4 py-3 rounded-xl text-sm"
          data-testid="settings-status-msg"
        >
          {statusMsg}
        </div>
      )}

      {error && (
        <div
          className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm"
          data-testid="settings-error-msg"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Moon-sighting Hijri Offset + Preview + Shifting Jobs */}
        <section className="p-6 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F2920]">
              ১. চাঁদ দেখা ও হিজরি তারিখ অফসেট (Moon-Sighting Offset)
            </h2>
            <Badge variant="primary">Asia/Dhaka</Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-[#0F2920]">
                অফসেট নির্বাচন করুন (-1, 0, +1 দিন)
              </label>
              <Select
                value={String(hijriOffset)}
                onChange={(e) => handleOffsetChange(Number(e.target.value))}
                options={[
                  { value: "-1", label: "-১ দিন (এক দিন পিছনে)" },
                  { value: "0", label: "০ দিন (ডিফল্ট)" },
                  { value: "1", label: "+১ দিন (এক দিন সামনে)" },
                ]}
                data-testid="settings-hijri-offset"
              />
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="সমন্বয়ের কারণ (ঐচ্ছিক)"
                data-testid="settings-reason-input"
              />
            </div>

            <div
              className="p-4 rounded-xl bg-[#FAF7F1] border border-[#0F2920]/10 space-y-2"
              data-testid="settings-hijri-preview"
            >
              <div className="text-xs font-semibold text-[#3F564C]">
                আজকের হিজরি তারিখ প্রিভিউ (অফসেট:{" "}
                {hijriOffset >= 0 ? `+${hijriOffset}` : hijriOffset})
              </div>
              {hijriPreview ? (
                <>
                  <div className="text-lg font-bold text-[#007A3D]">
                    {hijriPreview.hijriDate.formattedBn ||
                      `${hijriPreview.hijriDate.day} ${hijriPreview.hijriDate.monthNameBn} ${hijriPreview.hijriDate.year} হিজরি`}
                  </div>
                  <div className="text-xs text-[#3F564C]">
                    প্রভাবিত সক্রিয় হিজরি অটোমেশন জব: {hijriPreview.jobsCount}টি
                  </div>
                  {hijriPreview.jobs.length > 0 && (
                    <ul className="text-xs space-y-1 pt-1 max-h-28 overflow-y-auto">
                      {hijriPreview.jobs.map((job) => (
                        <li
                          key={job.id}
                          className="flex items-center justify-between bg-white px-2.5 py-1 rounded border border-[#0F2920]/8"
                        >
                          <span className="font-medium text-[#0F2920]">
                            {job.name}
                          </span>
                          <span className="text-[11px] text-[#3F564C]">
                            {job.nextRunAt
                              ? new Date(job.nextRunAt).toLocaleString("bn-BD")
                              : "নির্ধারিত নয়"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <div className="text-xs text-[#3F564C]">প্রিভিউ পাওয়া যায়নি</div>
              )}
            </div>
          </div>
        </section>

        {/* 2. Prayer Time Source & Per-District Overrides */}
        <section className="p-6 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-4">
          <h2 className="text-base font-bold text-[#0F2920]">
            ২. নামাজের সময়সূচির উৎস ও জেলাভিত্তিক সমন্বয়
          </h2>
          <div>
            <label className="block text-xs font-semibold text-[#0F2920] mb-1">
              গণনা পদ্ধতি (Prayer-Time Source)
            </label>
            <Select
              value={prayerTimeSource}
              onChange={(e) => setPrayerTimeSource(e.target.value)}
              options={[
                {
                  value: "calculated_bangladesh",
                  label: "বাংলাদেশ ইসলামিক ক্যালকুলেশন (Hanafi)",
                },
                {
                  value: "islamic_foundation",
                  label: "ইসলামিক ফাউন্ডেশন বাংলাদেশ",
                },
                {
                  value: "umm_al_qura",
                  label: "উম্মুল কুরা (Umm al-Qura)",
                },
              ]}
              data-testid="settings-prayer-source"
            />
          </div>

          <div className="space-y-2">
            <div className="flex gap-2">
              <Input
                value={newDistrictName}
                onChange={(e) => setNewDistrictName(e.target.value)}
                placeholder="জেলার নাম লিখুন (যেমন: Dhaka, Sylhet)"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addDistrictOverride}
              >
                জেলা যোগ করুন
              </Button>
            </div>
            {Object.entries(districtOverrides).map(([dist, ov]) => (
              <div
                key={dist}
                className="grid grid-cols-4 gap-2 items-center bg-[#FAF7F1] p-2.5 rounded-lg text-xs"
              >
                <span className="font-semibold text-[#0F2920]">{dist}</span>
                <Input
                  type="number"
                  value={String(ov.fajrOffsetMin ?? 0)}
                  onChange={(e) =>
                    setDistrictOverrides((prev) => ({
                      ...prev,
                      [dist]: {
                        ...prev[dist],
                        fajrOffsetMin: Number(e.target.value),
                      },
                    }))
                  }
                  placeholder="ফজর (মিনিট)"
                />
                <Input
                  type="number"
                  value={String(ov.maghribOffsetMin ?? 0)}
                  onChange={(e) =>
                    setDistrictOverrides((prev) => ({
                      ...prev,
                      [dist]: {
                        ...prev[dist],
                        maghribOffsetMin: Number(e.target.value),
                      },
                    }))
                  }
                  placeholder="মাগরিব (মিনিট)"
                />
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() =>
                    setDistrictOverrides((prev) => {
                      const next = { ...prev };
                      delete next[dist];
                      return next;
                    })
                  }
                >
                  অপসারণ
                </Button>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Quiet Hours & SMS Gateway Display */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-4">
            <h2 className="text-base font-bold text-[#0F2920]">
              ৩. নিরব সময় (Quiet Hours)
            </h2>
            <label className="flex items-center gap-2 text-xs font-medium text-[#0F2920]">
              <input
                type="checkbox"
                checked={quietHours.enabled}
                onChange={(e) =>
                  setQuietHours((p) => ({ ...p, enabled: e.target.checked }))
                }
              />
              নিরব সময়ে এসএমএস/কল পাঠানো স্থগিত রাখুন
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#3F564C] mb-1">
                  শুরুর সময়
                </label>
                <Input
                  type="time"
                  value={quietHours.startTime}
                  onChange={(e) =>
                    setQuietHours((p) => ({ ...p, startTime: e.target.value }))
                  }
                />
              </div>
              <div>
                <label className="block text-xs text-[#3F564C] mb-1">
                  শেষের সময়
                </label>
                <Input
                  type="time"
                  value={quietHours.endTime}
                  onChange={(e) =>
                    setQuietHours((p) => ({ ...p, endTime: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>

          <div className="p-6 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F2920]">
                ৪. এসএমএস গেটওয়ে অবস্থা
              </h2>
              <Badge
                variant={smsDisplay.mode === "MOCK" ? "warning" : "success"}
              >
                {smsDisplay.mode}
              </Badge>
            </div>
            <div className="text-xs space-y-1.5 text-[#3F564C] bg-[#FAF7F1] p-3.5 rounded-xl">
              <div>
                প্রোভাইডার:{" "}
                <strong className="text-[#0F2920]">
                  {smsDisplay.provider}
                </strong>
              </div>
              <div>
                Sender ID:{" "}
                <strong className="text-[#0F2920]">
                  {smsDisplay.senderId}
                </strong>
              </div>
              <div className="text-[11px]">
                নিরাপত্তার জন্য প্রোডাকশনে এসএমএস ক্রেডেনশিয়াল ও মোড শুধুমাত্র পরিবেশ
                ভ্যারিয়েবল থেকে পঠনযোগ্য (Read-only)।
              </div>
            </div>
          </div>
        </section>

        {/* 4. Point Values & Monthly Caps */}
        <section className="p-6 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-4">
          <h2 className="text-base font-bold text-[#0F2920]">
            ৫. পয়েন্ট মূল্য ও মাসিক সর্বোচ্চ সীমা (Monthly Caps)
          </h2>
          {pointRules.length === 0 ? (
            <p className="text-xs text-[#3F564C]">
              কোনো অ্যাক্টিভিটি টাইপ কনফিগার করা নেই।
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0F2920]/10 text-[#3F564C]">
                    <th className="py-2 pr-3">কোড</th>
                    <th className="py-2 pr-3">কার্যক্রম</th>
                    <th className="py-2 pr-3">পয়েন্ট</th>
                    <th className="py-2">মাসিক সীমা (খালি = অসীম)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2920]/8">
                  {pointRules.map((rule, idx) => (
                    <tr key={rule.code}>
                      <td className="py-2 pr-3 font-mono">{rule.code}</td>
                      <td className="py-2 pr-3">{rule.nameBn}</td>
                      <td className="py-2 pr-3 w-28">
                        <Input
                          type="number"
                          value={String(rule.points)}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setPointRules((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, points: val } : r,
                              ),
                            );
                          }}
                        />
                      </td>
                      <td className="py-2 w-36">
                        <Input
                          type="number"
                          value={
                            rule.monthlyCap === null ||
                            rule.monthlyCap === undefined
                              ? ""
                              : String(rule.monthlyCap)
                          }
                          placeholder="অসীম"
                          onChange={(e) => {
                            const raw = e.target.value;
                            setPointRules((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      monthlyCap:
                                        raw === "" ? null : Number(raw),
                                    }
                                  : r,
                              ),
                            );
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 5. Red Flag Threshold, KPI Targets & Site Stats Overrides */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-3">
            <h2 className="text-sm font-bold text-[#0F2920]">
              ৬. রেড ফ্ল্যাগ নীতি (Red Flag)
            </h2>
            <div>
              <label className="block text-xs text-[#3F564C] mb-1">
                নিষ্ক্রিয়তার সীমা (দিন)
              </label>
              <Input
                type="number"
                min={7}
                max={365}
                value={String(redFlag.thresholdDays)}
                onChange={(e) =>
                  setRedFlag((p) => ({
                    ...p,
                    thresholdDays: Number(e.target.value),
                  }))
                }
                data-testid="settings-redflag-days"
              />
            </div>
            <div>
              <label className="block text-xs text-[#3F564C] mb-1">
                &ldquo;রেসপন্স&rdquo;-এর সংজ্ঞা
              </label>
              <Select
                value={redFlag.responseDefinition}
                onChange={(e) =>
                  setRedFlag((p) => ({
                    ...p,
                    responseDefinition: e.target.value,
                  }))
                }
                options={[
                  {
                    value: "ANY_ACTIVITY_OR_CALL",
                    label: "যেকোনো কার্যক্রম বা কল লগ",
                  },
                  {
                    value: "ACTIVITY_SUBMISSION_ONLY",
                    label: "শুধুমাত্র কার্যক্রম জমা",
                  },
                  {
                    value: "VERIFIED_CALL_OR_ACTIVITY",
                    label: "যাচাইকৃত কল বা কার্যক্রম",
                  },
                ]}
              />
            </div>
          </div>

          <div className="p-5 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-3">
            <h2 className="text-sm font-bold text-[#0F2920]">
              ৭. KPI লক্ষ্যমাত্রা
            </h2>
            <div>
              <label className="block text-xs text-[#3F564C] mb-1">
                মাসিক সক্রিয়তা (%)
              </label>
              <Input
                type="number"
                value={String(kpiTargets.monthlyActiveRatePct)}
                onChange={(e) =>
                  setKpiTargets((p) => ({
                    ...p,
                    monthlyActiveRatePct: Number(e.target.value),
                  }))
                }
              />
            </div>
            <div>
              <label className="block text-xs text-[#3F564C] mb-1">
                খুতবা জমার হার (%)
              </label>
              <Input
                type="number"
                value={String(kpiTargets.khutbaSubmissionRatePct)}
                onChange={(e) =>
                  setKpiTargets((p) => ({
                    ...p,
                    khutbaSubmissionRatePct: Number(e.target.value),
                  }))
                }
              />
            </div>
            <div>
              <label className="block text-xs text-[#3F564C] mb-1">
                বার্ষিক প্রশিক্ষণ লক্ষ্য
              </label>
              <Input
                type="number"
                value={String(kpiTargets.annualTrainingTarget)}
                onChange={(e) =>
                  setKpiTargets((p) => ({
                    ...p,
                    annualTrainingTarget: Number(e.target.value),
                  }))
                }
              />
            </div>
          </div>

          <div className="p-5 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-3">
            <h2 className="text-sm font-bold text-[#0F2920]">
              ৮. সাইট পরিসংখ্যান ওভাররাইড
            </h2>
            <label className="flex items-center gap-2 text-xs text-[#0F2920]">
              <input
                type="checkbox"
                checked={siteStatsOverrides.enabled}
                onChange={(e) =>
                  setSiteStatsOverrides((p) => ({
                    ...p,
                    enabled: e.target.checked,
                  }))
                }
              />
              কাস্টম পরিসংখ্যান সক্রিয় করুন
            </label>
            <Input
              type="number"
              value={String(siteStatsOverrides.totalImams)}
              onChange={(e) =>
                setSiteStatsOverrides((p) => ({
                  ...p,
                  totalImams: Number(e.target.value),
                }))
              }
              placeholder="মোট ইমাম সংখ্যা"
            />
            <Input
              type="number"
              value={String(siteStatsOverrides.totalDistricts)}
              onChange={(e) =>
                setSiteStatsOverrides((p) => ({
                  ...p,
                  totalDistricts: Number(e.target.value),
                }))
              }
              placeholder="মোট জেলা"
            />
          </div>
        </section>

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            disabled={saving}
            data-testid="settings-save-btn"
          >
            {saving ? "সংরক্ষণ হচ্ছে..." : "সকল সেটিংস সংরক্ষণ করুন"}
          </Button>
        </div>
      </form>

      {/* Account Password Change */}
      <section className="p-6 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#0F2920]">
            পাসওয়ার্ড পরিবর্তন (Account Security)
          </h2>
          <p className="text-xs text-[#3F564C] mt-1">
            আপনার অ্যাডমিন অ্যাকাউন্টের বর্তমান পাসওয়ার্ড যাচাই করে নতুন পাসওয়ার্ড সেট
            করুন (কমপক্ষে ৮ অক্ষর)।
          </p>
        </div>

        {pwError && (
          <div
            className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xl text-xs"
            data-testid="settings-password-error"
          >
            {pwError}
          </div>
        )}
        {pwSuccess && (
          <div
            className="bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] px-4 py-2.5 rounded-xl text-xs"
            data-testid="settings-password-success"
          >
            {pwSuccess}
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPwError("");
            setPwSuccess("");
            if (newPassword.length < 8) {
              setPwError("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে");
              return;
            }
            if (newPassword !== confirmPassword) {
              setPwError("নতুন পাসওয়ার্ড এবং নিশ্চিতকরণ মিলছে না");
              return;
            }
            setPwSaving(true);
            try {
              const res = await fetch("/api/auth/admin/change-password", {
                method: "POST",
                credentials: "include",
                headers: getAuthHeaders(true),
                body: JSON.stringify({ currentPassword, newPassword }),
              });
              const data = await res.json();
              if (!res.ok) {
                throw new Error(data?.message || "পাসওয়ার্ড পরিবর্তন ব্যর্থ হয়েছে");
              }
              setCurrentPassword("");
              setNewPassword("");
              setConfirmPassword("");
              setPwSuccess("পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।");
            } catch (err: unknown) {
              setPwError(
                err instanceof Error
                  ? err.message
                  : "পাসওয়ার্ড পরিবর্তন ব্যর্থ হয়েছে",
              );
            } finally {
              setPwSaving(false);
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
        >
          <div>
            <label
              htmlFor="settings-current-password"
              className="block text-xs font-medium text-[#3F564C] mb-1"
            >
              বর্তমান পাসওয়ার্ড
            </label>
            <Input
              id="settings-current-password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="বর্তমান পাসওয়ার্ড"
              data-testid="settings-current-password"
            />
          </div>
          <div>
            <label
              htmlFor="settings-new-password"
              className="block text-xs font-medium text-[#3F564C] mb-1"
            >
              নতুন পাসওয়ার্ড
            </label>
            <Input
              id="settings-new-password"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="কমপক্ষে ৮ অক্ষর"
              data-testid="settings-new-password"
            />
          </div>
          <div>
            <label
              htmlFor="settings-confirm-password"
              className="block text-xs font-medium text-[#3F564C] mb-1"
            >
              নতুন পাসওয়ার্ড নিশ্চিত করুন
            </label>
            <Input
              id="settings-confirm-password"
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="পুনরায় লিখুন"
              data-testid="settings-confirm-password"
            />
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <Button
              type="submit"
              variant="outline"
              disabled={pwSaving}
              data-testid="settings-password-submit"
            >
              {pwSaving ? "পরিবর্তন হচ্ছে..." : "পাসওয়ার্ড পরিবর্তন করুন"}
            </Button>
          </div>
        </form>
      </section>

      {/* Change History */}
      <section className="p-6 bg-white rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] border border-slate-200/45 space-y-4">
        <h2 className="text-base font-bold text-[#0F2920]">
          পরিবর্তনের ইতিহাস (Settings Change History)
        </h2>
        {history.length === 0 ? (
          <p className="text-xs text-[#3F564C]">
            এখনও কোনো সেটিংস পরিবর্তনের রেকর্ড নেই।
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table
              className="w-full text-xs text-left border-collapse"
              data-testid="settings-history-table"
            >
              <thead>
                <tr className="border-b border-[#0F2920]/10 text-[#3F564C]">
                  <th className="py-2 pr-3">সময়</th>
                  <th className="py-2 pr-3">অ্যাক্টর</th>
                  <th className="py-2 pr-3">কার্যক্রম</th>
                  <th className="py-2">পরিবর্তিত অংশ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F2920]/8">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {new Date(h.createdAt).toLocaleString("bn-BD")}
                    </td>
                    <td className="py-2 pr-3">{h.actorEmail}</td>
                    <td className="py-2 pr-3">
                      <Badge variant="neutral">{h.action}</Badge>
                    </td>
                    <td className="py-2 font-mono text-[11px]">
                      {JSON.stringify(h.details)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
