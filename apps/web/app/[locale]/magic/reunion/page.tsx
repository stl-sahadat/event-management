"use client";

// Module: Mobile One-Tap Reunion RSVP Page
// Purpose: Urgent thumb-friendly RSVP confirmation for imams attending the J-11 Annual National Reunion
// Key Features: 48px touch targets, 360px mobile responsive, VIP top performer honour badge, seat number display, reusable QR gate pass

import React, { useState, useEffect, Suspense } from "react";
import { useTranslations } from "next-intl";
import { useMagicToken } from "../../../../lib/magic-token";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";

interface ReunionRsvpDetails {
  reunionId: string;
  reunionTitle: string;
  eventDate: string;
  venue: string;
  attendeeName: string;
  seatNumber?: string;
  isTopPerformer: boolean;
  specialHonourNote?: string;
  rsvpStatus: "PENDING" | "ATTENDING" | "DECLINED";
  checkedIn: boolean;
  qrToken: string;
}

function ReunionRsvpContent() {
  const token = useMagicToken();
  const t = useTranslations("Magic.reunion");

  const [details, setDetails] = useState<ReunionRsvpDetails | null>(null);
  const [currentStatus, setCurrentStatus] = useState<string>("PENDING");
  const [loading, setLoading] = useState(Boolean(token));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    token ? null : t("invalidToken"),
  );
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    let ignore = false;
    const fetchInvite = async () => {
      try {
        const res = await fetch(`/api/recognition/reunion/rsvp/${token}`);
        if (!res.ok) {
          throw new Error(t("invalidToken"));
        }
        const data = await res.json();
        if (!ignore) {
          setDetails(data);
          setCurrentStatus(data.rsvpStatus || "PENDING");
          if (data.rsvpStatus === "ATTENDING") {
            setFeedbackMessage(t("attendingSuccess"));
          } else if (data.rsvpStatus === "DECLINED") {
            setFeedbackMessage(t("declinedSuccess"));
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

    fetchInvite();
    return () => {
      ignore = true;
    };
  }, [token, t]);

  const handleRespond = async (response: "ATTENDING" | "DECLINED") => {
    if (!token) return;

    try {
      setSubmitting(true);
      setErrorMessage(null);

      const res = await fetch(`/api/recognition/reunion/rsvp/${token}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ response }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "আরএসভিপি সম্পন্ন করতে ব্যর্থ হয়েছে।");
      }

      setCurrentStatus(response);
      setFeedbackMessage(
        response === "ATTENDING" ? t("attendingSuccess") : t("declinedSuccess"),
      );
    } catch (err: unknown) {
      setErrorMessage((err as Error).message || "ত্রুটি ঘটেছে। পুনরায় চেষ্টা করুন।");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col justify-center items-center px-4 py-8">
        <div className="w-full max-w-md space-y-4">
          <Skeleton className="h-10 w-3/4 mx-auto rounded-lg" />
          <Skeleton className="h-48 w-full rounded-2xl" />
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
        {/* Header Banner */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold tracking-wide">
            <span>জাতীয় ইমাম সম্মেলন (J-11)</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
            {details?.reunionTitle || t("header")}
          </h1>
        </div>

        {/* Feedback Message */}
        {feedbackMessage && (
          <div
            role="status"
            className={`p-4 rounded-xl text-sm font-medium border leading-relaxed ${
              currentStatus === "ATTENDING"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                : "bg-muted/60 border-border text-foreground"
            }`}
          >
            <div className="flex items-start gap-2">
              <span className="text-base">
                {currentStatus === "ATTENDING" ? "✓" : "i"}
              </span>
              <div>{feedbackMessage}</div>
            </div>
          </div>
        )}

        {/* Main Invitation Card */}
        <Card className="p-6 bg-card border-border shadow-md space-y-5 rounded-2xl">
          {/* Greeting & Attendee */}
          <div className="border-b border-border pb-4 space-y-1">
            <span className="text-xs text-muted-foreground block">
              {t("assalamuAlaikum")}
            </span>
            <div className="text-lg font-bold text-foreground flex items-center gap-2">
              <span>{details?.attendeeName}</span>
            </div>

            {/* Top Performer VIP Badge */}
            {details?.isTopPerformer && (
              <div className="mt-2 p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-300 text-xs font-bold flex items-center gap-2">
                <span>
                  {details.specialHonourNote || t("topPerformerBadge")}
                </span>
              </div>
            )}
          </div>

          {/* Invitation Details */}
          <div className="space-y-3 text-xs leading-relaxed">
            <div className="flex items-start justify-between py-1.5 border-b border-border/60">
              <span className="text-muted-foreground">{t("venueLabel")}</span>
              <span className="font-semibold text-foreground text-right">
                {details?.venue}
              </span>
            </div>

            <div className="flex items-start justify-between py-1.5 border-b border-border/60">
              <span className="text-muted-foreground">{t("dateLabel")}</span>
              <span className="font-semibold text-foreground">
                {details?.eventDate
                  ? new Date(details.eventDate).toLocaleDateString("bn-BD")
                  : ""}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 rounded-lg bg-muted/40 px-3 border border-border">
              <span className="text-foreground font-semibold">
                {t("seatLabel")}
              </span>
              <Badge
                variant={details?.isTopPerformer ? "primary" : "neutral"}
                className="font-mono text-sm font-bold"
              >
                {details?.seatNumber || "VIP"}
              </Badge>
            </div>
          </div>

          {/* QR Gate Pass Section */}
          <div className="pt-2 text-center space-y-2">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-border inline-block shadow-xs">
              {/* Symbolic Gate QR Pass */}
              <div className="w-36 h-36 mx-auto bg-white p-2 rounded-lg border flex flex-col items-center justify-center font-mono text-[9px] text-slate-800 break-all select-none">
                <span className="font-bold">{t("gatePass")}</span>
                <span className="text-[8px] opacity-75">
                  {details?.qrToken?.slice(0, 16)}
                </span>
                <span className="font-bold text-emerald-700 mt-1">
                  {details?.seatNumber}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">{t("qrNote")}</p>
          </div>

          {/* Decision Buttons (48px Touch Targets) */}
          <div className="space-y-3 pt-2">
            <Button
              type="button"
              onClick={() => handleRespond("ATTENDING")}
              disabled={submitting}
              className={`w-full min-h-12 h-12 text-base font-bold shadow-md rounded-xl flex items-center justify-center gap-2 transition-transform active:scale-[0.98] ${
                currentStatus === "ATTENDING"
                  ? "bg-emerald-700 text-white"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              <span>{t("attendingBtn")}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => handleRespond("DECLINED")}
              disabled={submitting}
              className={`w-full min-h-12 h-12 text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-transform active:scale-[0.98] ${
                currentStatus === "DECLINED"
                  ? "bg-destructive/10 text-destructive border-destructive"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{t("declinedBtn")}</span>
            </Button>
          </div>
        </Card>

        {/* Footer */}
        <div className="text-center text-xs text-muted-foreground">
          আস্-সুন্নাহ ফাউন্ডেশন • জাতীয় ইমাম সম্মেলন সেল: ১৬১২১
        </div>
      </div>
    </main>
  );
}

export default function ReunionRsvpPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <div className="animate-spin text-xl font-bold">↻</div>
        </div>
      }
    >
      <ReunionRsvpContent />
    </Suspense>
  );
}
