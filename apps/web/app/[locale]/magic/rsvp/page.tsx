"use client";

// Module: Mobile One-Tap RSVP Confirmation Page
// Purpose: Instant, thumb-friendly RSVP confirmation for imams responding to regional broadcasts
// Key Features: 48px touch targets, 360px mobile responsive, instant state feedback, 100% tokenized design

import React, { useState, useEffect, Suspense } from "react";
import { useTranslations } from "next-intl";
import { useMagicToken } from "../../../../lib/magic-token";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";

interface RsvpDetails {
  broadcastId: string;
  title: string;
  type: string;
  locationName?: string | null;
  eventTime?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  message: string;
  recipientName: string;
  rsvpStatus: "PENDING" | "ACCEPTED" | "DECLINED";
}

function RsvpContent() {
  const token = useMagicToken();
  const t = useTranslations("Magic.rsvp");

  const [details, setDetails] = useState<RsvpDetails | null>(null);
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
    const fetchRsvp = async () => {
      try {
        const res = await fetch(`/api/broadcasts/rsvp/${token}`);
        if (!res.ok) {
          throw new Error(t("invalidToken"));
        }
        const data = await res.json();
        if (!ignore) {
          setDetails(data);
          setCurrentStatus(data.rsvpStatus || "PENDING");
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setErrorMessage((err as Error).message || t("invalidToken"));
          setLoading(false);
        }
      }
    };

    fetchRsvp();
    return () => {
      ignore = true;
    };
  }, [token, t]);

  const handleRespond = async (response: "ACCEPTED" | "DECLINED") => {
    if (!token) return;

    try {
      setSubmitting(true);
      setErrorMessage(null);

      const res = await fetch(`/api/broadcasts/rsvp/${token}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ response }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "আরএসভিপি সম্পন্ন করতে ব্যর্থ হয়েছে।");
      }

      setCurrentStatus(response);
      setFeedbackMessage(
        response === "ACCEPTED" ? t("acceptedSuccess") : t("declinedSuccess"),
      );
    } catch (err: unknown) {
      setErrorMessage((err as Error).message || "ত্রুটি ঘটেছে। পুনরায় চেষ্টা করুন।");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-surface-subtle)] flex items-center justify-center p-4">
        <Card className="w-full max-w-md p-6 bg-white border-[var(--color-border)] space-y-4">
          <Skeleton className="h-6 w-3/4 mx-auto rounded-lg" />
          <Skeleton className="h-4 w-1/2 mx-auto rounded-lg" />
          <div className="space-y-2 pt-4">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
          <div className="pt-4 flex gap-3">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        </Card>
      </div>
    );
  }

  if (errorMessage && !details) {
    return (
      <div className="min-h-screen bg-[var(--color-surface-subtle)] flex items-center justify-center p-4">
        <Card className="w-full max-w-md p-6 bg-white border-[var(--color-border)] text-center space-y-4">
          <h1 className="text-lg font-bold text-[var(--color-foreground)] font-serif">
            {t("title")}
          </h1>
          <p className="text-sm text-[var(--color-error)]">{errorMessage}</p>
        </Card>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--color-surface-subtle)] flex items-center justify-center p-4">
      <Card className="w-full max-w-md bg-white border-[var(--color-border)] p-5 sm:p-6 shadow-md rounded-2xl space-y-5">
        {/* Top Header */}
        <div className="text-center space-y-1 border-b border-[var(--color-border-subtle)] pb-4">
          <p className="text-xs text-[var(--color-primary)] font-semibold uppercase tracking-wider">
            আস্-সুন্নাহ ফাউন্ডেশন
          </p>
          <h1 className="text-lg sm:text-xl font-bold text-[var(--color-foreground)] font-serif leading-snug">
            {details?.title}
          </h1>
        </div>

        {/* Personalized Greeting */}
        <div className="text-sm text-[var(--color-foreground)] leading-relaxed bg-[var(--color-primary-surface)] p-3 rounded-xl border border-[var(--color-border-subtle)]">
          <span className="font-semibold block text-[var(--color-primary-dark)]">
            {t("assalamuAlaikum")} {details?.recipientName}
          </span>
          <p className="text-xs text-[var(--color-foreground-muted)] mt-1">
            আস্-সুন্নাহ ফাউন্ডেশনের পক্ষ থেকে আপনাকে সাদর সম্ভাষণ ও আমন্ত্রণ জানানো
            হচ্ছে।
          </p>
        </div>

        {/* Event Meta Card */}
        <div className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-warm)] space-y-2 text-xs">
          <div className="flex items-center justify-between pb-1 border-b border-[var(--color-border-subtle)]">
            <span className="font-semibold text-[var(--color-foreground)]">
              {t("eventDetails")}
            </span>
            <Badge variant="success">আমন্ত্রণ</Badge>
          </div>

          {details?.locationName && (
            <p className="flex items-start gap-1.5">
              <span className="font-semibold text-[var(--color-foreground)] min-w-[40px]">
                {t("venue")}
              </span>
              <span className="text-[var(--color-foreground-muted)]">
                {details.locationName}
              </span>
            </p>
          )}

          {details?.eventTime && (
            <p className="flex items-start gap-1.5">
              <span className="font-semibold text-[var(--color-foreground)] min-w-[40px]">
                {t("time")}
              </span>
              <span className="text-[var(--color-foreground-muted)]">
                {details.eventTime}
              </span>
            </p>
          )}

          {details?.startDate && (
            <p className="flex items-start gap-1.5">
              <span className="font-semibold text-[var(--color-foreground)] min-w-[40px]">
                {t("date")}
              </span>
              <span className="text-[var(--color-foreground-muted)]">
                {new Date(details.startDate).toLocaleDateString("bn-BD")}
                {details.endDate &&
                  ` হতে ${new Date(details.endDate).toLocaleDateString("bn-BD")}`}
              </span>
            </p>
          )}
        </div>

        {/* Live Feedback Banner */}
        {feedbackMessage && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              currentStatus === "ACCEPTED"
                ? "bg-[var(--color-success-surface)] text-[var(--color-success)] border border-[var(--color-success)]"
                : "bg-[var(--color-warning-surface)] text-[var(--color-warning)] border border-[var(--color-warning)]"
            }`}
          >
            <span>{currentStatus === "ACCEPTED" ? "✓" : "i"}</span>
            <span className="font-medium">{feedbackMessage}</span>
          </div>
        )}

        {/* Status Indicator */}
        <div className="text-center">
          <p className="text-xs text-[var(--color-foreground-muted)] mb-3">
            {currentStatus === "ACCEPTED" ? (
              <span className="text-[var(--color-success)] font-semibold">
                ● আপনি উপস্থিত থাকার সম্মতি জানিয়েছেন
              </span>
            ) : currentStatus === "DECLINED" ? (
              <span className="text-[var(--color-foreground-muted)] font-semibold">
                ● আপনি উপস্থিত থাকতে পারছেন না বলে জানিয়েছেন
              </span>
            ) : (
              "অনুগ্রহ করে আপনার উপস্থিতি নিশ্চিত করুন:"
            )}
          </p>

          {/* Action Buttons with 48px touch target for mobile thumb */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Button
              variant={currentStatus === "ACCEPTED" ? "primary" : "secondary"}
              size="lg"
              disabled={submitting}
              onClick={() => handleRespond("ACCEPTED")}
              className={`min-h-[48px] text-xs font-semibold w-full ${
                currentStatus === "ACCEPTED"
                  ? "ring-2 ring-[var(--color-primary)] ring-offset-2"
                  : ""
              }`}
            >
              {t("accept")}
            </Button>

            <Button
              variant={
                currentStatus === "DECLINED" ? "destructive" : "secondary"
              }
              size="lg"
              disabled={submitting}
              onClick={() => handleRespond("DECLINED")}
              className={`min-h-[48px] text-xs font-semibold w-full ${
                currentStatus === "DECLINED"
                  ? "ring-2 ring-[var(--color-error)] ring-offset-2"
                  : ""
              }`}
            >
              {t("decline")}
            </Button>
          </div>
        </div>

        {/* Change Mind Hint */}
        {currentStatus !== "PENDING" && (
          <p className="text-[11px] text-center text-[var(--color-foreground-muted)] pt-1">
            {t("changeMind")}
          </p>
        )}
      </Card>
    </main>
  );
}

export default function RsvpPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--color-surface-subtle)] flex items-center justify-center p-4">
          <div className="text-sm text-[var(--color-foreground-muted)]">
            লোড হচ্ছে...
          </div>
        </div>
      }
    >
      <RsvpContent />
    </Suspense>
  );
}
