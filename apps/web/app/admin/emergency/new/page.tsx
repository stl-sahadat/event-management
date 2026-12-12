"use client";

// Module: Admin Emergency Campaign Launcher
// Purpose: Create and dispatch high-priority geo-fenced emergency mobilization campaigns
// Key Features: Cascading geo selectors, real-time audience counter, priority lane toggle, preview box, tokenized UI

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckIcon, RefreshIcon } from "@/components/admin/AdminIcons";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { getCsrfToken } from "@/lib/csrf";

interface GeoUnit {
  id: string;
  name: string;
  nameBn?: string;
  type: string;
  parentId?: string | null;
}

export default function NewEmergencyCampaignPage() {
  const router = useRouter();
  const t = useTranslations("Admin.emergency");
  const n = useTranslations("Admin.emergency.new");

  // Form State
  const [title, setTitle] = useState("");
  const [disasterType, setDisasterType] = useState<string>("FLOOD");
  const [affectedAreaName, setAffectedAreaName] = useState("");
  const [priorityLane, setPriorityLane] = useState(true);

  // Geographic Cascade State
  const [divisions, setDivisions] = useState<GeoUnit[]>([]);
  const [districts, setDistricts] = useState<GeoUnit[]>([]);
  const [upazilas, setUpazilas] = useState<GeoUnit[]>([]);
  const [unions, setUnions] = useState<GeoUnit[]>([]);

  const [selectedDivision, setSelectedDivision] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [selectedUpazila, setSelectedUpazila] = useState("");
  const [selectedUnion, setSelectedUnion] = useState("");

  // Audience State
  const [audienceCount, setAudienceCount] = useState<number | null>(null);
  const [audienceLoading, setAudienceLoading] = useState(false);

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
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
        // silent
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

  // Priority Preview text
  const previewText = useMemo(() => {
    const area = affectedAreaName.trim() ? ` (${affectedAreaName.trim()})` : "";
    const campaignName = title.trim() || "জরুরি ত্রাণ কার্যক্রম";
    return `জরুরি ত্রাণ সহায়তা আহ্বান\nআস-সালামু আলাইকুম। ${campaignName}${area} এলাকায় আস্-সুন্নাহ ফাউন্ডেশনের জরুরি ত্রাণ সহায়তা ও উদ্ধার কার্যক্রম শুরু হতে যাচ্ছে।\n\nআপনার মসজিদ/মারকাজ কি আস্-সুন্নাহ ত্রাণ কার্যক্রমে যুক্ত হতে প্রস্তুত?\n[হ্যাঁ, প্রস্তুত] / [না]\n\nসরাসরি উত্তর জানাতে নিচের লিংকে ট্যাপ করুন:\nhttps://portal.assunnah.org/bn/magic/emergency?t=SAMPLE_TOKEN`;
  }, [title, affectedAreaName]);

  // Form Submit Handler
  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMessage("অনুগ্রহ করে ক্যাম্পেইনের শিরোনাম লিখুন।");
      return;
    }
    if (!hasGeoSelected) {
      setErrorMessage("কমপক্ষে একটি ভৌগোলিক এলাকা নির্বাচন করুন।");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const payload = {
        title: title.trim(),
        disasterType,
        affectedAreaName: affectedAreaName.trim() || undefined,
        divisionId: selectedDivision || undefined,
        districtId: selectedDistrict || undefined,
        upazilaId: selectedUpazila || undefined,
        unionId: selectedUnion || undefined,
        priorityLane,
      };

      const res = await fetch("/api/admin/emergency/campaigns", {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "ক্যাম্পেইন চালু করতে ব্যর্থ হয়েছে।");
      }

      setSuccessMessage(n("success"));
      setTimeout(() => {
        router.push(`/admin/emergency/${data.campaign.id}`);
      }, 1000);
    } catch (err: unknown) {
      setErrorMessage((err as Error).message || "সার্ভার এরর ঘটেছে।");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header and Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link
              href="/admin/emergency"
              className="hover:text-foreground transition-colors"
            >
              {t("title")}
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">{n("title")}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            {n("title")}
          </h1>
        </div>
        <Link href="/admin/emergency">
          <Button variant="outline" size="sm" className="h-10">
            ফিরে যান
          </Button>
        </Link>
      </div>

      {/* Alert Banners */}
      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm font-medium flex items-center gap-2"
        >
          <span>{errorMessage}</span>
        </div>
      )}
      {successMessage && (
        <div
          role="status"
          className="p-4 rounded-lg bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] text-sm font-medium flex items-center gap-2"
        >
          <CheckIcon />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleLaunch}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Configuration Card */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="p-6 space-y-6 bg-card border-border shadow-xs">
              {/* Campaign Title */}
              <div>
                <label
                  htmlFor="campaign-title"
                  className="block text-sm font-semibold text-foreground mb-2"
                >
                  {n("campaignTitle")} *
                </label>
                <input
                  id="campaign-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={n("campaignTitlePlaceholder")}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-11"
                />
              </div>

              {/* Disaster Type & Affected Area */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="disaster-type"
                    className="block text-sm font-semibold text-foreground mb-2"
                  >
                    {n("disasterTypeLabel")} *
                  </label>
                  <select
                    id="disaster-type"
                    value={disasterType}
                    onChange={(e) => setDisasterType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-11"
                  >
                    <option value="FLOOD">{n("flood")}</option>
                    <option value="CYCLONE">{n("cyclone")}</option>
                    <option value="FIRE">{n("fire")}</option>
                    <option value="EARTHQUAKE">{n("earthquake")}</option>
                    <option value="OTHER">{n("other")}</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="affected-area-name"
                    className="block text-sm font-semibold text-foreground mb-2"
                  >
                    {n("affectedArea")}
                  </label>
                  <input
                    id="affected-area-name"
                    type="text"
                    value={affectedAreaName}
                    onChange={(e) => setAffectedAreaName(e.target.value)}
                    placeholder={n("affectedAreaPlaceholder")}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-11"
                  />
                </div>
              </div>

              {/* Geographic Cascading Dropdowns */}
              <div className="pt-4 border-t border-border">
                <h2 className="text-sm font-semibold text-foreground mb-3 flex items-center justify-between">
                  <span>ক্ষতিগ্রস্ত ভৌগোলিক এলাকা নির্বাচন করুন *</span>
                  {hasGeoSelected && (
                    <span className="text-xs font-normal text-muted-foreground">
                      (বিভাগ / জেলা / উপজেলা / ইউনিয়ন)
                    </span>
                  )}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Division */}
                  <div>
                    <label
                      htmlFor="geo-division"
                      className="block text-xs font-medium text-muted-foreground mb-1.5"
                    >
                      বিভাগ
                    </label>
                    <select
                      id="geo-division"
                      value={selectedDivision}
                      onChange={(e) => handleDivisionChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-11"
                    >
                      <option value="">-- বিভাগ নির্বাচন করুন --</option>
                      {divisions.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nameBn || d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* District */}
                  <div>
                    <label
                      htmlFor="geo-district"
                      className="block text-xs font-medium text-muted-foreground mb-1.5"
                    >
                      জেলা
                    </label>
                    <select
                      id="geo-district"
                      disabled={!selectedDivision}
                      value={selectedDistrict}
                      onChange={(e) => handleDistrictChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-11 disabled:opacity-50"
                    >
                      <option value="">-- জেলা নির্বাচন করুন --</option>
                      {districts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nameBn || d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Upazila */}
                  <div>
                    <label
                      htmlFor="geo-upazila"
                      className="block text-xs font-medium text-muted-foreground mb-1.5"
                    >
                      উপজেলা
                    </label>
                    <select
                      id="geo-upazila"
                      disabled={!selectedDistrict}
                      value={selectedUpazila}
                      onChange={(e) => handleUpazilaChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-11 disabled:opacity-50"
                    >
                      <option value="">-- উপজেলা নির্বাচন করুন --</option>
                      {upazilas.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nameBn || u.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Union */}
                  <div>
                    <label
                      htmlFor="geo-union"
                      className="block text-xs font-medium text-muted-foreground mb-1.5"
                    >
                      ইউনিয়ন
                    </label>
                    <select
                      id="geo-union"
                      disabled={!selectedUpazila}
                      value={selectedUnion}
                      onChange={(e) => handleUnionChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary h-11 disabled:opacity-50"
                    >
                      <option value="">-- ইউনিয়ন নির্বাচন করুন --</option>
                      {unions.map((un) => (
                        <option key={un.id} value={un.id}>
                          {un.nameBn || un.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Priority Lane Toggle */}
              <div className="pt-4 border-t border-border">
                <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
                  <input
                    id="priority-lane"
                    type="checkbox"
                    checked={priorityLane}
                    onChange={(e) => setPriorityLane(e.target.checked)}
                    className="mt-1 h-5 w-5 rounded border-border text-primary focus:ring-primary accent-primary"
                  />
                  <div>
                    <label
                      htmlFor="priority-lane"
                      className="text-sm font-semibold text-foreground cursor-pointer"
                    >
                      {n("priorityLane")}
                    </label>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      {n("priorityLaneDesc")}
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* Right Sidebar: Audience Counter & Message Preview */}
          <div className="space-y-6">
            {/* Audience Count Card */}
            <Card className="p-5 bg-card border-border shadow-xs space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                {n("audienceCount")}
              </h2>
              <div className="p-4 rounded-lg bg-muted/40 border border-border flex items-center justify-between">
                <div>
                  <div className="text-3xl font-extrabold text-foreground">
                    {audienceLoading ? (
                      <span className="text-sm text-muted-foreground">
                        গণনা করা হচ্ছে...
                      </span>
                    ) : audienceCount !== null ? (
                      audienceCount.toLocaleString("bn-BD")
                    ) : (
                      "০"
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    জন সক্রিয় ইমাম/প্রশিক্ষণার্থী
                  </span>
                </div>
                <Badge
                  variant={
                    audienceCount && audienceCount > 0 ? "success" : "neutral"
                  }
                  className="text-xs"
                >
                  {audienceCount && audienceCount > 0 ? "রেডি" : "নির্বাচন করুন"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                নির্বাচিত সীমানার বাইরে অন্য কোনো ইমামের কাছে এই জরুরি নোটিফিকেশন
                পাঠানো হবে না।
              </p>
            </Card>

            {/* Live Message Preview */}
            <Card className="p-5 bg-card border-border shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">
                  প্রেরিতব্য বার্তার প্রিভিউ
                </h2>
                <Badge variant="outline" className="text-xs">
                  Priority SMS
                </Badge>
              </div>
              <div className="p-3.5 rounded-lg bg-background border border-border font-mono text-xs text-foreground whitespace-pre-wrap leading-relaxed">
                {previewText}
              </div>
            </Card>

            {/* Launch Button */}
            <Button
              type="submit"
              disabled={isSubmitting || audienceLoading || !hasGeoSelected}
              className="w-full h-12 text-base font-semibold bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-md transition-all flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <RefreshIcon className="w-4 h-4 inline-block animate-spin mr-1" />
                  <span>{n("launching")}</span>
                </>
              ) : (
                <>
                  <span>{n("launchBtn")}</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
