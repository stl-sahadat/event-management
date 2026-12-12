"use client";

// Module: Admin Broadcast Composer
// Purpose: Interactive UI for composing geo-fenced broadcasts, calculating SMS segments, dry-running, and dispatching
// Key Features: Cascading geo selectors, live audience counter, real-time Unicode SMS segment calculation, dry-run modal

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CheckIcon } from "@/components/admin/AdminIcons";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { getCsrfToken } from "@/lib/csrf";

interface GeoUnit {
  id: string;
  name: string;
  nameBn?: string;
  type: string;
  parentId?: string | null;
}

export default function NewBroadcastPage() {
  const router = useRouter();
  const t = useTranslations("Admin.broadcasts");
  const c = useTranslations("Admin.broadcasts.composer");

  // Form State
  const [broadcastType, setBroadcastType] = useState<
    "HALAQA_ALERT" | "SHEIKH_VISIT" | "GENERAL_ALERT"
  >("HALAQA_ALERT");
  const [title, setTitle] = useState("");
  const [locationName, setLocationName] = useState("");
  const [eventTime, setEventTime] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [customMessage, setCustomMessage] = useState("");
  const [includeRsvp, setIncludeRsvp] = useState(true);

  // Geographic Cascade State
  const [divisions, setDivisions] = useState<GeoUnit[]>([]);
  const [districts, setDistricts] = useState<GeoUnit[]>([]);
  const [upazilas, setUpazilas] = useState<GeoUnit[]>([]);
  const [unions, setUnions] = useState<GeoUnit[]>([]);

  const [selectedDivision, setSelectedDivision] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [selectedUpazila, setSelectedUpazila] = useState("");
  const [selectedUnion, setSelectedUnion] = useState("");

  // Audience Count & Validation State
  const [audienceCount, setAudienceCount] = useState<number | null>(null);
  const [audienceLoading, setAudienceLoading] = useState(false);

  // Safety, Modals, and Action State
  const [isDryRunModalOpen, setIsDryRunModalOpen] = useState(false);
  const [isConfirmSendModalOpen, setIsConfirmSendModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emergencyOverride, setEmergencyOverride] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<{
    success: boolean;
    recipientCount: number;
    previewText: string;
    sampleRecipients?: { name: string; mobile: string; area: string }[];
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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

  const handleDivisionChange = (divId: string) => {
    setSelectedDivision(divId);
    setSelectedDistrict("");
    setSelectedUpazila("");
    setSelectedUnion("");
    setDistricts([]);
    setUpazilas([]);
    setUnions([]);
    setAudienceCount(null);
  };

  const handleDistrictChange = (distId: string) => {
    setSelectedDistrict(distId);
    setSelectedUpazila("");
    setSelectedUnion("");
    setUpazilas([]);
    setUnions([]);
    setAudienceCount(null);
  };

  const handleUpazilaChange = (upzId: string) => {
    setSelectedUpazila(upzId);
    setSelectedUnion("");
    setUnions([]);
    setAudienceCount(null);
  };

  const handleUnionChange = (unId: string) => {
    setSelectedUnion(unId);
  };

  // 1. Initial Load: Fetch Divisions
  useEffect(() => {
    let ignore = false;
    const fetchDivisions = async () => {
      try {
        const res = await fetch("/api/geo/units?type=division", {
          headers: getAuthHeaders(),
          credentials: "include",
        });
        if (res.ok && !ignore) {
          const data = await res.json();
          setDivisions(data);
        }
      } catch {
        // network error handled silently
      }
    };
    fetchDivisions();
    return () => {
      ignore = true;
    };
  }, [getAuthHeaders]);

  // 2. Cascade: When Division Changes -> Fetch Districts
  useEffect(() => {
    if (!selectedDivision) return;
    let ignore = false;
    const fetchDistricts = async () => {
      try {
        const res = await fetch(
          `/api/geo/units?type=district&parentId=${selectedDivision}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );
        if (res.ok && !ignore) {
          const data = await res.json();
          setDistricts(data);
        }
      } catch {
        // silent
      }
    };
    fetchDistricts();
    return () => {
      ignore = true;
    };
  }, [selectedDivision, getAuthHeaders]);

  // 3. Cascade: When District Changes -> Fetch Upazilas
  useEffect(() => {
    if (!selectedDistrict) return;
    let ignore = false;
    const fetchUpazilas = async () => {
      try {
        const res = await fetch(
          `/api/geo/units?type=upazila&parentId=${selectedDistrict}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );
        if (res.ok && !ignore) {
          const data = await res.json();
          setUpazilas(data);
        }
      } catch {
        // silent
      }
    };
    fetchUpazilas();
    return () => {
      ignore = true;
    };
  }, [selectedDistrict, getAuthHeaders]);

  // 4. Cascade: When Upazila Changes -> Fetch Unions
  useEffect(() => {
    if (!selectedUpazila) return;
    let ignore = false;
    const fetchUnions = async () => {
      try {
        const res = await fetch(
          `/api/geo/units?type=union&parentId=${selectedUpazila}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );
        if (res.ok && !ignore) {
          const data = await res.json();
          setUnions(data);
        }
      } catch {
        // silent
      }
    };
    fetchUnions();
    return () => {
      ignore = true;
    };
  }, [selectedUpazila, getAuthHeaders]);

  // 5. Query Audience Count whenever Geo Selection Changes
  const hasGeoSelected = Boolean(
    selectedDivision || selectedDistrict || selectedUpazila || selectedUnion,
  );

  useEffect(() => {
    if (!hasGeoSelected) return;

    let ignore = false;
    const fetchCount = async () => {
      try {
        setAudienceLoading(true);
        const params = new URLSearchParams();
        if (selectedDivision) params.set("divisionId", selectedDivision);
        if (selectedDistrict) params.set("districtId", selectedDistrict);
        if (selectedUpazila) params.set("upazilaId", selectedUpazila);
        if (selectedUnion) params.set("unionId", selectedUnion);

        const res = await fetch(
          `/api/admin/broadcasts/audience-count?${params.toString()}`,
          {
            headers: getAuthHeaders(),
            credentials: "include",
          },
        );

        if (res.ok && !ignore) {
          const data = await res.json();
          setAudienceCount(data.count);
        }
      } catch {
        // silent
      } finally {
        if (!ignore) setAudienceLoading(false);
      }
    };

    const timer = setTimeout(fetchCount, 300);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [
    hasGeoSelected,
    selectedDivision,
    selectedDistrict,
    selectedUpazila,
    selectedUnion,
    getAuthHeaders,
  ]);

  // 6. Dynamic Real-Time Preview & Unicode SMS Calculations
  const previewData = useMemo(() => {
    let previewText = "";
    const baseUrl =
      typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:3000";

    if (broadcastType === "HALAQA_ALERT") {
      const loc = locationName ? `\nস্থান: ${locationName}` : "";
      const time = eventTime ? `\nসময়: ${eventTime}` : "";
      const custom = customMessage.trim() ? `\n${customMessage.trim()}` : "";
      const rsvp = includeRsvp
        ? `\n\nউপস্থিতি নিশ্চিত করতে ক্লিক করুন:\n${baseUrl}/magic/rsvp?t=SAMPLE_TOKEN`
        : "";
      previewText = `আস-সালামু আলাইকুম। আস্-সুন্নাহ ফাউন্ডেশনের দাওয়াতুস সুন্নাহ হালাকা অনুষ্ঠিত হতে যাচ্ছে।${loc}${time}${custom}\n\nসম্মানিত ইমাম ও দাঈদের অংশগ্রহণের জন্য বিনীত আহ্বান জানানো হচ্ছে।${rsvp}`;
    } else if (broadcastType === "SHEIKH_VISIT") {
      const start = startDate
        ? new Date(startDate).toLocaleDateString("bn-BD")
        : "";
      const end = endDate ? new Date(endDate).toLocaleDateString("bn-BD") : "";
      const dateRange =
        start && end
          ? ` আগামী ${start} হতে ${end}`
          : start
            ? ` আগামী ${start}`
            : "";
      const custom = customMessage.trim() ? `\n${customMessage.trim()}` : "";
      const rsvp = includeRsvp
        ? `\n\nসাক্ষাতে সম্মতি জানাতে ক্লিক করুন:\n${baseUrl}/magic/rsvp?t=SAMPLE_TOKEN`
        : "";
      previewText = `আস-সালামু আলাইকুম। সম্মানিত শায়খ আহমাদুল্লাহ${dateRange} আপনার জেলায় সফর করবেন ইনশাআল্লাহ।\nসাক্ষাত ও পরামর্শ সভায় অংশগ্রহণে আগ্রহী সম্মানিত ইমামদের উপস্থিত থাকার জন্য অনুরোধ করা হচ্ছে।${custom}${rsvp}`;
    } else {
      const rsvp = includeRsvp
        ? `\n\nমতামত জানাতে ক্লিক করুন:\n${baseUrl}/magic/rsvp?t=SAMPLE_TOKEN`
        : "";
      previewText = `${customMessage.trim() || "আঞ্চলিক জরুরি বার্তা।"}${rsvp}`;
    }

    const charCount = previewText.length;
    // Bangla Unicode SMS Calculation: 1 segment <= 70 chars, multi-part 67 chars each
    const segmentCount = charCount <= 70 ? 1 : Math.ceil(charCount / 67);
    const costPerPerson = Number((segmentCount * 0.45).toFixed(2));
    const totalEstimatedCost = audienceCount
      ? Number((costPerPerson * audienceCount).toFixed(2))
      : 0;

    return {
      previewText,
      charCount,
      segmentCount,
      costPerPerson,
      totalEstimatedCost,
    };
  }, [
    broadcastType,
    locationName,
    eventTime,
    startDate,
    endDate,
    customMessage,
    includeRsvp,
    audienceCount,
  ]);

  // Execute Action (Dry-Run or Real Send)
  const handleDispatch = async (isDryRun: boolean) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!hasGeoSelected) {
      setErrorMessage(c("validationError"));
      return;
    }

    if (broadcastType === "SHEIKH_VISIT" && !selectedDistrict) {
      setErrorMessage(
        "শায়খ আহমাদুল্লাহর সফরের জন্য কমপক্ষে একটি নির্দিষ্ট জেলা নির্বাচন করতে হবে।",
      );
      return;
    }

    try {
      setIsSubmitting(true);
      const payload = {
        title: title.trim() || undefined,
        type: broadcastType,
        channel: "SMS",
        divisionId: selectedDivision || undefined,
        districtId: selectedDistrict || undefined,
        upazilaId: selectedUpazila || undefined,
        unionId: selectedUnion || undefined,
        locationName: locationName.trim() || undefined,
        eventTime: eventTime.trim() || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        message: customMessage.trim() || undefined,
        includeRsvp,
        dryRun: isDryRun,
        emergencyOverride: !isDryRun ? emergencyOverride : false,
      };

      const res = await fetch("/api/admin/broadcasts", {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "সম্প্রচার সম্পন্ন করতে সমস্যা হয়েছে।");
      }

      if (isDryRun) {
        setDryRunResult(data);
        setIsDryRunModalOpen(true);
      } else {
        setIsConfirmSendModalOpen(false);
        setSuccessMessage(c("successSent"));
        setTimeout(() => {
          router.push("/admin/broadcasts");
        }, 1200);
      }
    } catch (err: unknown) {
      setErrorMessage((err as Error).message || "অনাকাঙ্ক্ষিত ত্রুটি ঘটেছে।");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-foreground)] font-serif">
            {c("title")}
          </h1>
          <p className="text-sm text-[var(--color-foreground-muted)] mt-1">
            {t("subtitle")}
          </p>
        </div>
        <Link href="/admin/broadcasts">
          <Button variant="secondary" size="md">
            ফিরে যান
          </Button>
        </Link>
      </div>

      {/* Alert Notices */}
      {errorMessage && (
        <div className="p-4 rounded-xl bg-[var(--color-error-surface)] border border-[var(--color-error)] text-[var(--color-error)] text-sm flex items-center gap-2">
          <span>{errorMessage}</span>
        </div>
      )}
      {successMessage && (
        <div className="p-4 rounded-xl bg-[var(--color-success-surface)] border border-[var(--color-success)] text-[var(--color-success)] text-sm flex items-center gap-2">
          <CheckIcon />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Form Controls */}
        <div className="lg:col-span-7 space-y-6">
          {/* Step 1: Type Selection */}
          <Card className="p-5 bg-[var(--color-background)] border-[var(--color-border)] space-y-3">
            <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
              ১. সম্প্রচারের ধরন নির্বাচন করুন
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setBroadcastType("HALAQA_ALERT")}
                className={`p-3 rounded-xl border text-left text-xs font-medium transition-all ${
                  broadcastType === "HALAQA_ALERT"
                    ? "border-[var(--color-primary)] bg-[var(--color-primary-surface)] text-[var(--color-primary-dark)] ring-2 ring-[var(--color-primary)] font-semibold"
                    : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-[var(--color-surface-subtle)]"
                }`}
              >
                {c("typeHalaqa")}
              </button>
              <button
                type="button"
                onClick={() => setBroadcastType("SHEIKH_VISIT")}
                className={`p-3 rounded-xl border text-left text-xs font-medium transition-all ${
                  broadcastType === "SHEIKH_VISIT"
                    ? "border-[var(--color-primary)] bg-[var(--color-primary-surface)] text-[var(--color-primary-dark)] ring-2 ring-[var(--color-primary)] font-semibold"
                    : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-[var(--color-surface-subtle)]"
                }`}
              >
                {c("typeVisit")}
              </button>
              <button
                type="button"
                onClick={() => setBroadcastType("GENERAL_ALERT")}
                className={`p-3 rounded-xl border text-left text-xs font-medium transition-all ${
                  broadcastType === "GENERAL_ALERT"
                    ? "border-[var(--color-primary)] bg-[var(--color-primary-surface)] text-[var(--color-primary-dark)] ring-2 ring-[var(--color-primary)] font-semibold"
                    : "border-[var(--color-border)] bg-white text-[var(--color-foreground)] hover:bg-[var(--color-surface-subtle)]"
                }`}
              >
                {c("typeGeneral")}
              </button>
            </div>
          </Card>

          {/* Step 2: Geographic Confinement Selector */}
          <Card className="p-5 bg-[var(--color-background)] border-[var(--color-border)] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
                ২. {c("geoSelect")}
              </h2>
              <span className="text-xs text-[var(--color-foreground-muted)]">
                *সীমানার বাইরে কেউ বার্তা পাবে না
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Division */}
              <div>
                <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                  {c("division")}
                </label>
                <select
                  value={selectedDivision}
                  onChange={(e) => handleDivisionChange(e.target.value)}
                  className="w-full text-xs rounded-xl border border-[var(--color-border)] bg-white p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
                  aria-label="বিভাগ নির্বাচন"
                >
                  <option value="">{c("selectDivision")}</option>
                  {divisions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nameBn || d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* District */}
              <div>
                <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                  {c("district")}{" "}
                  {broadcastType === "SHEIKH_VISIT" && (
                    <span className="text-red-500">*</span>
                  )}
                </label>
                <select
                  value={selectedDistrict}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  disabled={!selectedDivision}
                  className="w-full text-xs rounded-xl border border-[var(--color-border)] bg-white p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none disabled:opacity-50 min-h-[44px]"
                  aria-label="জেলা নির্বাচন"
                >
                  <option value="">{c("selectDistrict")}</option>
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nameBn || d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Upazila */}
              <div>
                <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                  {c("upazila")}
                </label>
                <select
                  value={selectedUpazila}
                  onChange={(e) => handleUpazilaChange(e.target.value)}
                  disabled={!selectedDistrict}
                  className="w-full text-xs rounded-xl border border-[var(--color-border)] bg-white p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none disabled:opacity-50 min-h-[44px]"
                  aria-label="উপজেলা নির্বাচন"
                >
                  <option value="">{c("selectUpazila")}</option>
                  {upazilas.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nameBn || u.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Union */}
              <div>
                <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                  {c("union")}
                </label>
                <select
                  value={selectedUnion}
                  onChange={(e) => handleUnionChange(e.target.value)}
                  disabled={!selectedUpazila}
                  className="w-full text-xs rounded-xl border border-[var(--color-border)] bg-white p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none disabled:opacity-50 min-h-[44px]"
                  aria-label="ইউনিয়ন নির্বাচন"
                >
                  <option value="">{c("selectUnion")}</option>
                  {unions.map((un) => (
                    <option key={un.id} value={un.id}>
                      {un.nameBn || un.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dynamic Audience Badge */}
            <div className="pt-2 border-t border-[var(--color-border)] flex items-center justify-between">
              <span className="text-xs text-[var(--color-foreground-muted)]">
                {c("audienceBadge")}
              </span>
              {audienceLoading ? (
                <span className="text-xs text-[var(--color-foreground-muted)]">
                  গণনা করা হচ্ছে...
                </span>
              ) : audienceCount !== null ? (
                <Badge
                  variant={audienceCount > 0 ? "success" : "neutral"}
                  className="font-mono text-sm px-3 py-1"
                >
                  {audienceCount.toLocaleString("bn-BD")} জন ইমাম
                </Badge>
              ) : (
                <span className="text-xs text-[var(--color-foreground-muted)]">
                  এলাকা নির্বাচন করুন
                </span>
              )}
            </div>
          </Card>

          {/* Step 3: Content Details */}
          <Card className="p-5 bg-[var(--color-background)] border-[var(--color-border)] space-y-4">
            <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
              ৩. বার্তার বিস্তারিত তথ্য
            </h2>

            {/* Title */}
            <div>
              <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                বিজ্ঞপ্তি বা বার্তার শিরোনাম (ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="উদা: দাওয়াতুস সুন্নাহ হালাকা নোটিশ - মিরপুর"
                className="w-full text-xs rounded-xl border border-[var(--color-border)] p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
              />
            </div>

            {/* Halaqa Alert Fields */}
            {broadcastType === "HALAQA_ALERT" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                    {c("venue")}
                  </label>
                  <input
                    type="text"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder={c("venuePlaceholder")}
                    className="w-full text-xs rounded-xl border border-[var(--color-border)] p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                    {c("time")}
                  </label>
                  <input
                    type="text"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    placeholder={c("timePlaceholder")}
                    className="w-full text-xs rounded-xl border border-[var(--color-border)] p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
                  />
                </div>
              </div>
            )}

            {/* Sheikh Visit Fields */}
            {broadcastType === "SHEIKH_VISIT" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                    {c("startDate")}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full text-xs rounded-xl border border-[var(--color-border)] p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                    {c("endDate")}
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full text-xs rounded-xl border border-[var(--color-border)] p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none min-h-[44px]"
                  />
                </div>
              </div>
            )}

            {/* Custom Message / Description */}
            <div>
              <label className="block text-xs font-medium text-[var(--color-foreground-muted)] mb-1">
                {c("message")}
              </label>
              <textarea
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder={c("messagePlaceholder")}
                rows={3}
                className="w-full text-xs rounded-xl border border-[var(--color-border)] p-2.5 text-[var(--color-foreground)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none resize-none"
              />
            </div>

            {/* RSVP Toggle */}
            <div className="flex items-start gap-3 p-3 bg-[var(--color-surface-subtle)] rounded-xl border border-[var(--color-border)]">
              <input
                type="checkbox"
                id="rsvpToggle"
                checked={includeRsvp}
                onChange={(e) => setIncludeRsvp(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
              />
              <label
                htmlFor="rsvpToggle"
                className="text-xs cursor-pointer select-none"
              >
                <span className="font-semibold text-[var(--color-foreground)] block">
                  {c("rsvpToggle")}
                </span>
                <span className="text-[var(--color-foreground-muted)] text-[11px] block mt-0.5">
                  {c("rsvpDesc")}
                </span>
              </label>
            </div>
          </Card>
        </div>

        {/* Right Column: Live Preview & Dispatch Actions */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="p-5 bg-[var(--color-background)] border-[var(--color-border)] space-y-4 sticky top-6">
            <h2 className="text-sm font-semibold text-[var(--color-foreground)] flex items-center gap-2">
              {c("previewTitle")}
            </h2>

            {/* Simulated Phone Screen */}
            <div className="p-4 bg-[var(--color-surface-subtle)] rounded-2xl border border-[var(--color-border)] shadow-inner">
              <div className="bg-white p-3.5 rounded-xl border border-[var(--color-border-subtle)] shadow-sm text-xs leading-relaxed text-[var(--color-foreground)] whitespace-pre-wrap font-sans">
                {previewData.previewText}
              </div>
            </div>

            {/* Segment Estimator & Cost */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs py-2 bg-[var(--color-primary-surface)] rounded-xl border border-[var(--color-border)]">
              <div>
                <p className="text-[11px] text-[var(--color-foreground-muted)]">
                  {c("charCount")}
                </p>
                <p className="font-mono font-bold text-[var(--color-foreground)] text-sm">
                  {previewData.charCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--color-foreground-muted)]">
                  {c("segmentCount")}
                </p>
                <p className="font-mono font-bold text-[var(--color-primary)] text-sm">
                  {previewData.segmentCount} অংশ
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--color-foreground-muted)]">
                  মোট সম্ভাব্য খরচ
                </p>
                <p className="font-mono font-bold text-[#92400E] text-sm">
                  ৳{previewData.totalEstimatedCost.toLocaleString("bn-BD")}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-3 pt-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => handleDispatch(true)}
                disabled={isSubmitting || !hasGeoSelected}
                className="w-full text-xs min-h-[44px]"
              >
                {c("dryRunBtn")}
              </Button>

              <Button
                variant="primary"
                size="md"
                onClick={() => setIsConfirmSendModalOpen(true)}
                disabled={
                  isSubmitting ||
                  !hasGeoSelected ||
                  (audienceCount !== null && audienceCount === 0)
                }
                className="w-full text-xs min-h-[44px]"
              >
                {c("sendBtn")}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Dry Run Modal */}
      {isDryRunModalOpen && dryRunResult && (
        <Modal
          isOpen={isDryRunModalOpen}
          onClose={() => setIsDryRunModalOpen(false)}
          title={c("dryRunModalTitle")}
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-[var(--color-info-surface)] text-[var(--color-info)] rounded-xl border border-[var(--color-border)]">
              {c("dryRunModalDesc")}
            </div>

            <div>
              <p className="font-semibold text-[var(--color-foreground)] mb-1">
                লক্ষ্যবস্তু প্রাপক সংখ্যা:{" "}
                <span className="font-mono text-sm text-[var(--color-primary)]">
                  {dryRunResult.recipientCount.toLocaleString("bn-BD")} জন
                </span>
              </p>
            </div>

            {dryRunResult.sampleRecipients &&
              dryRunResult.sampleRecipients.length > 0 && (
                <div>
                  <p className="font-semibold text-[var(--color-foreground)] mb-2">
                    {c("sampleRecipients")}
                  </p>
                  <div className="space-y-1.5 border border-[var(--color-border)] rounded-xl p-2 bg-[var(--color-background)]">
                    {dryRunResult.sampleRecipients.map((rec, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-1.5 rounded-lg bg-[var(--color-surface-subtle)] text-[11px]"
                      >
                        <span className="font-medium text-[var(--color-foreground)]">
                          {rec.name}
                        </span>
                        <span className="font-mono text-[var(--color-foreground-muted)]">
                          {rec.mobile}
                        </span>
                        <span className="text-[var(--color-foreground-muted)]">
                          {rec.area}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            <div className="flex justify-end pt-3">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsDryRunModalOpen(false)}
              >
                যাচাই সম্পন্ন হয়েছে
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Final Send Confirmation Modal */}
      {isConfirmSendModalOpen && (
        <Modal
          isOpen={isConfirmSendModalOpen}
          onClose={() => setIsConfirmSendModalOpen(false)}
          title={c("confirmSendTitle")}
        >
          <div className="space-y-4 text-xs">
            <p className="text-[var(--color-foreground)] leading-relaxed">
              {c("confirmSendDesc")}
            </p>

            <div className="p-3 bg-[var(--color-warning-surface)] text-[var(--color-warning)] rounded-xl border border-[var(--color-border)]">
              {c("cooldownWarning")}
            </div>

            <div className="p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] space-y-1">
              <p>
                <strong>প্রাপক ইমাম সংখ্যা:</strong>{" "}
                <span className="font-mono font-bold text-[var(--color-primary)]">
                  {audienceCount?.toLocaleString("bn-BD")} জন
                </span>
              </p>
              <p>
                <strong>সম্ভাব্য মোট খরচ:</strong>{" "}
                <span className="font-mono font-bold text-[#92400E]">
                  ৳{previewData.totalEstimatedCost.toLocaleString("bn-BD")}
                </span>
              </p>
            </div>

            {/* Emergency Override Option */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="emergencyOverride"
                checked={emergencyOverride}
                onChange={(e) => setEmergencyOverride(e.target.checked)}
                className="h-4 w-4 text-[var(--color-primary)] rounded"
              />
              <label
                htmlFor="emergencyOverride"
                className="text-[11px] text-[var(--color-foreground-muted)] cursor-pointer select-none"
              >
                {c("emergencyOverride")}
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setIsConfirmSendModalOpen(false)}
                disabled={isSubmitting}
              >
                {c("cancel")}
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => handleDispatch(false)}
                disabled={isSubmitting}
              >
                {isSubmitting ? c("sending") : c("confirm")}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
