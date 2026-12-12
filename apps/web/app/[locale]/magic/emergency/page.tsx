"use client";

// Module: Mobile One-Tap Emergency Poll Response Page
// Purpose: Urgent thumb-friendly response page for imams joining disaster relief teams
// Key Features: 48px touch targets, 360px mobile responsive, optional GPS capture, instant local team enrollment, tokenized design

import React, { useState, useEffect, Suspense } from "react";
import { useTranslations } from "next-intl";
import { useMagicToken } from "../../../../lib/magic-token";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

interface EmergencyPollDetails {
  campaignId: string;
  campaignTitle: string;
  disasterType: string;
  affectedAreaName?: string | null;
  recipientName: string;
  status: "PENDING" | "YES_READY" | "NO_UNABLE";
  mosqueName?: string;
  mosqueAddress?: string;
}

function EmergencyPollContent() {
  const token = useMagicToken();
  const t = useTranslations("Magic.emergency");

  const [details, setDetails] = useState<EmergencyPollDetails | null>(null);
  const [currentStatus, setCurrentStatus] = useState<string>("PENDING");
  const [loading, setLoading] = useState(Boolean(token));
  const [submitting, setSubmitting] = useState(false);
  const [showMosqueForm, setShowMosqueForm] = useState(false);

  // Mosque form state
  const [mosqueName, setMosqueName] = useState("");
  const [mosqueAddress, setMosqueAddress] = useState("");
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsCaptured, setGpsCaptured] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(
    token ? null : t("invalidToken"),
  );
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    let ignore = false;
    const fetchDetails = async () => {
      try {
        const res = await fetch(`/api/emergency/respond/${token}`);
        if (!res.ok) {
          throw new Error(t("invalidToken"));
        }
        const data = await res.json();
        if (!ignore) {
          setDetails(data);
          setCurrentStatus(data.status || "PENDING");
          if (data.mosqueName) setMosqueName(data.mosqueName);
          if (data.mosqueAddress) setMosqueAddress(data.mosqueAddress);
          if (data.status === "YES_READY") {
            setFeedbackMessage(t("yesSuccess"));
          } else if (data.status === "NO_UNABLE") {
            setFeedbackMessage(t("noSuccess"));
          }
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setErrorMessage((err as Error).message || t("invalidToken"));
          setLoading(false);
        }
      }
    };

    fetchDetails();
    return () => {
      ignore = true;
    };
  }, [token, t]);

  // Capture GPS coordinates
  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      alert("আপনার ব্রাউজারে জিপিএস সুবিধা সমর্থিত নয়।");
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude);
        setLongitude(pos.coords.longitude);
        setGpsCaptured(true);
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        alert("লোকেশন পাওয়া যায়নি। অনুগ্রহ করে ম্যানুয়ালি মসজিদের ঠিকানা লিখুন।");
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  };

  // Submit response
  const submitResponse = async (
    response: "YES_READY" | "NO_UNABLE",
    mName?: string,
    mAddress?: string,
  ) => {
    if (!token) return;

    try {
      setSubmitting(true);
      setErrorMessage(null);

      const payload: Record<string, unknown> = { response };
      if (response === "YES_READY") {
        if (mName) payload.mosqueName = mName.trim();
        if (mAddress) payload.mosqueAddress = mAddress.trim();
        if (latitude !== undefined) payload.latitude = latitude;
        if (longitude !== undefined) payload.longitude = longitude;
      }

      const res = await fetch(`/api/emergency/respond/${token}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.message || "রেসপন্স সংরক্ষণ করা যায়নি।");
      }

      setCurrentStatus(response);
      setShowMosqueForm(false);
      setFeedbackMessage(
        response === "YES_READY" ? t("yesSuccess") : t("noSuccess"),
      );
    } catch (err: unknown) {
      setErrorMessage((err as Error).message || "ত্রুটি ঘটেছে। পুনরায় চেষ্টা করুন।");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Yes click: if no mosque form yet, show it; or directly submit
  const handleYesClick = () => {
    setShowMosqueForm(true);
  };

  // Confirm Yes with mosque info
  const handleConfirmYesWithInfo = (e: React.FormEvent) => {
    e.preventDefault();
    submitResponse("YES_READY", mosqueName, mosqueAddress);
  };

  // Handle No click
  const handleNoClick = () => {
    submitResponse("NO_UNABLE");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col justify-center items-center px-4 py-8">
        <div className="w-full max-w-md space-y-4">
          <Skeleton className="h-10 w-3/4 mx-auto rounded-lg" />
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (errorMessage && !details) {
    return (
      <div className="min-h-screen bg-background flex flex-col justify-center items-center px-4 py-8">
        <Card className="w-full max-w-md p-6 text-center space-y-4 border-destructive/30 bg-destructive/5">
          <h1 className="text-lg font-bold text-destructive">ত্রুটি</h1>
          <p className="text-sm text-muted-foreground">{errorMessage}</p>
        </Card>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-background flex flex-col justify-center items-center px-4 py-8 text-foreground">
      <div className="w-full max-w-md space-y-6">
        {/* Urgent Header Banner */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-destructive/10 border border-destructive/20 text-destructive text-xs font-bold tracking-wide animate-pulse">
            <span>জরুরি নোটিশ</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
            {t("header")}
          </h1>
          {details?.affectedAreaName && (
            <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
              <span>ক্ষতিগ্রস্ত এলাকা:</span>
              <span className="font-semibold text-foreground">
                {details.affectedAreaName}
              </span>
            </p>
          )}
        </div>

        {/* Dynamic Feedback Banner */}
        {feedbackMessage && (
          <div
            role="status"
            className={`p-4 rounded-xl text-sm font-medium border leading-relaxed ${
              currentStatus === "YES_READY"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                : "bg-muted/60 border-border text-foreground"
            }`}
          >
            <div className="flex items-start gap-2">
              <span className="text-base">
                {currentStatus === "YES_READY" ? "✓" : "i"}
              </span>
              <div>{feedbackMessage}</div>
            </div>
          </div>
        )}

        {/* Error message */}
        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold"
          >
            {errorMessage}
          </div>
        )}

        {/* Main Poll Decision Card */}
        <Card className="p-6 bg-card border-border shadow-md space-y-5 rounded-2xl">
          <div className="border-b border-border pb-4">
            <span className="text-xs text-muted-foreground block">
              {t("assalamuAlaikum")}
            </span>
            <div className="text-lg font-bold text-foreground">
              {details?.recipientName || "সম্মানিত ইমাম / দাঈ"}
            </div>
            <div className="text-xs font-medium text-primary mt-1">
              {details?.campaignTitle}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-bold text-foreground leading-snug">
              {t("pollQuestion")}
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              আপনার সম্মতি পাওয়া মাত্রই আপনাকে আস্-সুন্নাহ ফাউন্ডেশনের লোকাল রিলিফ
              টিমে তালিকাভুক্ত করা হবে এবং জেলা সমন্বয়ক সরাসরি যোগাযোগ করবেন।
            </p>
          </div>

          {/* Decision Buttons (48px Touch Targets) */}
          {!showMosqueForm ? (
            <div className="space-y-3 pt-2">
              <Button
                type="button"
                onClick={handleYesClick}
                disabled={submitting}
                className="w-full min-h-12 h-12 text-base font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md rounded-xl flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
              >
                <span>{t("yesBtn")}</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={handleNoClick}
                disabled={submitting}
                className="w-full min-h-12 h-12 text-sm font-semibold border-destructive/40 text-destructive hover:bg-destructive/10 rounded-xl flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
              >
                <span>{t("noBtn")}</span>
              </Button>
            </div>
          ) : (
            /* Mosque Details Form */
            <form
              onSubmit={handleConfirmYesWithInfo}
              className="space-y-4 pt-2"
            >
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                {t("mosqueInfoTitle")}
              </div>

              <div>
                <label
                  htmlFor="magic-mosque-name"
                  className="block text-xs font-semibold text-foreground mb-1.5"
                >
                  {t("mosqueNameLabel")} *
                </label>
                <input
                  id="magic-mosque-name"
                  type="text"
                  required
                  value={mosqueName}
                  onChange={(e) => setMosqueName(e.target.value)}
                  placeholder={t("mosqueNamePlaceholder")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary min-h-11"
                />
              </div>

              <div>
                <label
                  htmlFor="magic-mosque-address"
                  className="block text-xs font-semibold text-foreground mb-1.5"
                >
                  {t("mosqueAddressLabel")} *
                </label>
                <textarea
                  id="magic-mosque-address"
                  rows={2}
                  required
                  value={mosqueAddress}
                  onChange={(e) => setMosqueAddress(e.target.value)}
                  placeholder={t("mosqueAddressPlaceholder")}
                  className="w-full px-3.5 py-2 rounded-xl border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* GPS Capture Button */}
              <div>
                <button
                  type="button"
                  onClick={handleCaptureGps}
                  disabled={gpsLoading || gpsCaptured}
                  className={`w-full py-2.5 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                    gpsCaptured
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                      : "bg-muted/40 border-border hover:bg-muted text-foreground"
                  }`}
                >
                  <span>
                    {gpsCaptured ? t("gpsCaptured") : t("gpsCapture")}
                  </span>
                </button>
              </div>

              {/* Actions */}
              <div className="space-y-2 pt-2">
                <Button
                  type="submit"
                  disabled={
                    submitting || !mosqueName.trim() || !mosqueAddress.trim()
                  }
                  className="w-full min-h-12 h-12 text-base font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md rounded-xl flex items-center justify-center gap-2"
                >
                  {submitting ? t("submitting") : t("submitReady")}
                </Button>

                <button
                  type="button"
                  onClick={() => setShowMosqueForm(false)}
                  disabled={submitting}
                  className="w-full py-2 text-xs text-muted-foreground hover:text-foreground text-center"
                >
                  বাতিল করুন
                </button>
              </div>
            </form>
          )}

          {/* Already responded indicator */}
          {currentStatus !== "PENDING" && !showMosqueForm && (
            <div className="pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <span>
                বর্তমান অবস্থা:{" "}
                <strong className="text-foreground">
                  {currentStatus === "YES_READY" ? "প্রস্তুত (হ্যাঁ)" : "অসমর্থ (না)"}
                </strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  currentStatus === "YES_READY"
                    ? handleNoClick()
                    : handleYesClick()
                }
                className="text-primary hover:underline font-medium"
              >
                মতামত পরিবর্তন করুন
              </button>
            </div>
          )}
        </Card>

        {/* Footer info */}
        <div className="text-center text-xs text-muted-foreground">
          জরুরি প্রয়োজনে আস্-সুন্নাহ ফাউন্ডেশন হটলাইন: ১৬১২১
        </div>
      </div>
    </main>
  );
}

export default function EmergencyPollPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <div className="animate-spin text-xl font-bold">↻</div>
        </div>
      }
    >
      <EmergencyPollContent />
    </Suspense>
  );
}
