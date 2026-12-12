"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toBengaliDigits, formatDhakaDateDeterministic } from "@/lib/date-utils";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import EventSubNav from "@/components/events/EventSubNav";
import { localizeText } from "@/lib/localize-content";

interface StatusResult {
  found: boolean;
  message?: string;
  trackingNumber?: string;
  applicantName?: string;
  submittedAt?: string;
  status?: string;
  statusBn?: string;
  paymentStatus?: string;
  event?: {
    id: string;
    title: string;
    scheduleStart?: string;
    venue?: string;
    state?: string;
  } | null;
}

export default function ApplicationStatusPage() {
  const params = useParams();
  const locale = (params?.locale as string) || "bn";
  const isEn = locale === "en";

  const [trackingNumber, setTrackingNumber] = useState("");
  const [mobile, setMobile] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StatusResult | null>(null);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    const trimmedTracking = trackingNumber.trim();
    const trimmedMobile = mobile.trim();
    if (!trimmedTracking || !trimmedMobile) {
      setError(
        isEn
          ? "Please provide both your application tracking number and mobile number."
          : "আবেদন ট্র্যাকিং নম্বর এবং মোবাইল নম্বর উভয়ই প্রদান করুন।",
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/forms/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trackingNumber: trimmedTracking,
          mobile: trimmedMobile,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.message ||
            (isEn
              ? "Could not verify application details."
              : "আবেদনের তথ্য যাচাই করা সম্ভব হয়নি।"),
        );
      }
      setResult(data as StatusResult);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Unable to connect to the server."
            : "সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।",
      );
    } finally {
      setLoading(false);
    }
  };

  const getBadgeTone = (status?: string) => {
    const s = (status || "").toUpperCase();
    if (s === "SELECTED" || s === "APPROVED") {
      return "bg-lime-100 text-brand-900 border-brand-600/30";
    }
    if (s === "REJECTED" || s === "INELIGIBLE") {
      return "bg-red-50 text-red-800 border-red-200";
    }
    if (s === "WAITLISTED" || s === "WAITLIST") {
      return "bg-amber-50 text-amber-900 border-amber-200";
    }
    return "bg-sand text-brand-800 border-brand-600/20";
  };

  return (
    <div className="min-h-[calc(100vh-140px)] bg-off-white">
      <PageHeaderBanner
        title={isEn ? "Track Application Status" : "আবেদন যাচাই করুন"}
        subtitle={
          isEn
            ? "Check your latest application status using the tracking number and registered mobile number."
            : "ইভেন্টে আবেদন করার পর প্রাপ্ত ট্র্যাকিং নম্বর ও নিবন্ধিত মোবাইল নম্বর দিয়ে আপনার আবেদনের সর্বশেষ অবস্থা যাচাই করুন।"
        }
        imageSrc="/assets/images/hero-auditorium.jpg"
        imageAlt={isEn ? "Track Application Status" : "আবেদন যাচাই করুন"}
      />

      <EventSubNav locale={locale} />

      <div className="container-site py-12">
        <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200/45 p-6 sm:p-8 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
          <form onSubmit={handleCheck} className="space-y-5">
            <div>
              <label
                htmlFor="trackingNumber"
                className="block text-sm font-bold text-ink mb-1.5"
              >
                {isEn ? "Application Tracking Number" : "আবেদন ট্র্যাকিং নম্বর"}{" "}
                <span className="text-red-600">*</span>
              </label>
              <input
                id="trackingNumber"
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder={
                  isEn
                    ? "e.g., 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"
                    : "যেমন: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"
                }
                className="w-full rounded-xl border border-gray-300 bg-off-white px-4 py-3 text-sm font-mono text-ink focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 outline-none min-h-[44px]"
              />
            </div>

            <div>
              <label
                htmlFor="mobile"
                className="block text-sm font-bold text-ink mb-1.5"
              >
                {isEn ? "Registered Mobile Number" : "আবেদনকৃত মোবাইল নম্বর"}{" "}
                <span className="text-red-600">*</span>
              </label>
              <input
                id="mobile"
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full rounded-xl border border-gray-300 bg-off-white px-4 py-3 text-sm text-ink focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 outline-none min-h-[44px]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-brand-600 hover:bg-brand-800 text-white font-bold py-3.5 px-6 text-sm sm:text-base transition-colors cursor-pointer disabled:opacity-60 min-h-[48px]"
            >
              {loading
                ? isEn
                  ? "Checking..."
                  : "যাচাই করা হচ্ছে..."
                : isEn
                  ? "Check Application Status"
                  : "আবেদনের অবস্থা দেখুন"}
            </button>
          </form>

          {result && (
            <div className="mt-8 pt-6 border-t border-sand">
              {!result.found ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center text-sm font-medium text-amber-900">
                  {localizeText(result.message, locale) ||
                    (isEn
                      ? "No application record found."
                      : "কোনো আবেদন পাওয়া যায়নি।")}
                </div>
              ) : (
                <div className="rounded-2xl border border-brand-600/20 bg-off-white p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted">
                      {isEn ? "Application Status" : "আবেদনের অবস্থা"}
                    </span>
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${getBadgeTone(
                        result.status,
                      )}`}
                    >
                      {isEn
                        ? result.status || "Pending"
                        : result.statusBn || result.status}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-lg font-bold text-ink">
                      {result.event?.title
                        ? localizeText(result.event.title, locale)
                        : isEn
                          ? "Training Application"
                          : "প্রশিক্ষণ আবেদন"}
                    </h2>
                    <p className="text-sm text-muted mt-1">
                      {isEn ? "Applicant:" : "আবেদনকারী:"}{" "}
                      <strong className="text-ink">{result.applicantName}</strong>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-muted bg-white p-4 rounded-xl border border-sand">
                    <div>
                      <span className="block font-semibold text-ink">
                        {isEn ? "Submitted Date" : "জমাদানের তারিখ"}
                      </span>
                      <span>
                        {result.submittedAt
                          ? formatDhakaDateDeterministic(
                              result.submittedAt,
                              locale,
                            )
                          : "-"}
                      </span>
                    </div>
                    {result.event?.venue && (
                      <div>
                        <span className="block font-semibold text-ink">
                          {isEn ? "Venue" : "স্থান"}
                        </span>
                        <span>
                          {localizeText(result.event.venue, locale)}
                        </span>
                      </div>
                    )}
                    {result.trackingNumber && (
                      <div className="sm:col-span-2">
                        <span className="block font-semibold text-ink">
                          {isEn ? "Tracking Number" : "ট্র্যাকিং নম্বর"}
                        </span>
                        <span className="font-mono text-brand-800 break-all">
                          {isEn
                            ? result.trackingNumber
                            : toBengaliDigits(result.trackingNumber)}
                        </span>
                      </div>
                    )}
                  </div>

                  {result.event?.id && (
                    <div className="pt-2">
                      <Link
                        href={`${locale === "bn" ? "" : `/${locale}`}/events/${result.event.id}`}
                        className="inline-flex items-center justify-center rounded-xl border border-brand-600/30 bg-white px-4 py-2.5 text-xs font-bold text-brand-800 hover:bg-lime-100/60 transition-colors"
                      >
                        {isEn
                          ? "View Event Details →"
                          : "ইভেন্টের বিস্তারিত দেখুন →"}
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="mt-8 pt-6 border-t border-sand flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
            <Link
              href={`${locale === "bn" ? "" : `/${locale}`}/events`}
              className="font-semibold text-brand-800 hover:underline"
            >
              {isEn ? "← View All Upcoming Events" : "← সকল চলমান ইভেন্ট দেখুন"}
            </Link>
            <Link
              href={`${locale === "bn" ? "" : `/${locale}`}/trainee/login`}
              className="font-semibold text-brand-800 hover:underline"
            >
              {isEn
                ? "Sign in to Trainee Portal via OTP →"
                : "ওটিপি দিয়ে ট্রেইনি পোর্টালে প্রবেশ করুন →"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
