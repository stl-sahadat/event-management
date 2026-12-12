"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Badge, Button, Card, Input, Modal, PageHeaderBanner } from "@/components/ui";
import { formatBnDateTime } from "../_lib/public-circular-api";

const TIMELINE = [
  { key: "SUBMITTED", label: "আবেদন জমা" },
  { key: "UNDER_REVIEW", label: "যাচাইাধীন" },
  { key: "NEEDS_CORRECTION", label: "সংশোধন প্রয়োজন" },
  { key: "SELECTED", label: "নির্বাচিত" },
  { key: "WAITLISTED", label: "অপেক্ষমাণ" },
  { key: "NOT_SELECTED", label: "অমনোনীত" },
  { key: "WITHDRAWN", label: "প্রত্যাহারকৃত" },
];

export default function CircularTrackPage() {
  const [applicationNo, setApplicationNo] = useState("");
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [statusData, setStatusData] = useState<{
    applicationNo: string;
    status: string;
    correctionMessage?: string | null;
    submittedAt: string;
    district?: { nameBn?: string; name?: string };
    circular?: { title?: string; slug?: string };
    data?: Record<string, unknown>;
    qrToken?: string | null;
  } | null>(null);

  const [editName, setEditName] = useState("");
  const [editMosque, setEditMosque] = useState("");
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const requestOtp = async () => {
    setError(null);
    setMsg(null);
    if (!applicationNo.trim() || !mobile.trim()) {
      setError("আবেদন নম্বর এবং মোবাইল নম্বর দিন।");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/circulars/track/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationNo: applicationNo.trim(),
          mobile: mobile.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "ওটিপি পাঠানো যায়নি।");
      } else {
        setOtpRequested(true);
        setMsg("আপনার মোবাইলে ওটিপি পাঠানো হয়েছে।");
      }
    } finally {
      setBusy(false);
    }
  };

  const checkStatus = async () => {
    setError(null);
    setMsg(null);
    if (!otp.trim()) {
      setError("ওটিপি কোড দিন।");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/circulars/track/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationNo: applicationNo.trim(),
          mobile: mobile.trim(),
          otp: otp.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "তথ্য পাওয়া যায়নি।");
      } else {
        setStatusData(data);
        setEditName(String(data?.data?.name || ""));
        setEditMosque(String(data?.data?.mosqueName || ""));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = async () => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const res = await fetch("/api/circulars/track/edit", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationNo: applicationNo.trim(),
          mobile: mobile.trim(),
          otp: otp.trim(),
          data: {
            ...(statusData?.data || {}),
            name: editName.trim(),
            mosqueName: editMosque.trim(),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "তথ্য হালনাগাদ করা যায়নি।");
      } else {
        setMsg("আবেদনের তথ্য সফলভাবে হালনাগাদ হয়েছে।");
        await checkStatus();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/circulars/track/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationNo: applicationNo.trim(),
          mobile: mobile.trim(),
          otp: otp.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "আবেদন প্রত্যাহার করা যায়নি।");
      } else {
        setWithdrawOpen(false);
        setMsg("আপনার আবেদন প্রত্যাহার করা হয়েছে।");
        await checkStatus();
      }
    } finally {
      setBusy(false);
    }
  };

  const canModify =
    statusData?.status === "SUBMITTED" ||
    statusData?.status === "NEEDS_CORRECTION";

  return (
    <div className="min-h-screen bg-off-white">
      <PageHeaderBanner
        title="আবেদন ট্র্যাকিং ও সংশোধন"
        subtitle="আবেদন নম্বর ও মোবাইল নম্বর দিয়ে আপনার সার্কুলার আবেদনের অবস্থা যাচাই ও সংশোধন করুন।"
        imageSrc="/assets/images/mosque-courtyard.jpg"
        imageAlt="আবেদন ট্র্যাকিং ও সংশোধন"
        actions={
          <Link
            href="/circulars"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-white/20 transition-colors backdrop-blur-xs"
          >
            ← সব সার্কুলার
          </Link>
        }
      />

      <div className="px-3 py-8 sm:px-6">
        <div className="mx-auto max-w-2xl space-y-5">

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}
        {msg && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {msg}
          </div>
        )}

        <Card className="p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              aria-label="আবেদন নম্বর"
              placeholder="আবেদন নম্বর (যেমন CIR-...)"
              value={applicationNo}
              onChange={(e) => setApplicationNo(e.target.value)}
            />
            <Input
              aria-label="মোবাইল নম্বর"
              placeholder="মোবাইল নম্বর (017XXXXXXXX)"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={requestOtp}
            >
              ওটিপি পাঠান
            </Button>
          </div>
          {otpRequested && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                aria-label="ওটিপি কোড"
                placeholder="প্রাপ্ত ওটিপি কোড লিখুন"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
              <Button
                type="button"
                variant="primary"
                disabled={busy}
                onClick={checkStatus}
              >
                অবস্থা দেখুন
              </Button>
            </div>
          )}
        </Card>

        {statusData && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs text-[#3F564C]">
                  {statusData.circular?.title}
                </p>
                <h2 className="text-base font-bold text-[#0F2920]">
                  আবেদন নং: {statusData.applicationNo}
                </h2>
                <p className="text-xs text-[#3F564C]">
                  জেলা:{" "}
                  {statusData.district?.nameBn || statusData.district?.name} |
                  জমা: {formatBnDateTime(statusData.submittedAt)}
                </p>
              </div>
              <Badge variant="primary">{statusData.status}</Badge>
            </div>

            {statusData.correctionMessage && (
              <div className="rounded bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                <strong>সংশোধনের নির্দেশনা:</strong>{" "}
                {statusData.correctionMessage}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {TIMELINE.map((tItem) => (
                <Badge
                  key={tItem.key}
                  variant={
                    statusData.status === tItem.key ? "success" : "neutral"
                  }
                >
                  {tItem.label}
                </Badge>
              ))}
            </div>

            {canModify && (
              <div className="border-t pt-4 space-y-3">
                <h3 className="text-sm font-bold text-[#0F2920]">
                  তথ্য সংশোধন / আবেদন প্রত্যাহার
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    aria-label="নাম সংশোধন"
                    placeholder="পূর্ণ নাম"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                  <Input
                    aria-label="মসজিদ সংশোধন"
                    placeholder="মসজিদের নাম"
                    value={editMosque}
                    onChange={(e) => setEditMosque(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busy}
                    onClick={handleEdit}
                  >
                    তথ্য হালনাগাদ করুন
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => setWithdrawOpen(true)}
                  >
                    আবেদন প্রত্যাহার করুন
                  </Button>
                </div>
              </div>
            )}
          </Card>
        )}

        <Modal
          isOpen={withdrawOpen}
          onClose={() => !busy && setWithdrawOpen(false)}
          title="আবেদন প্রত্যাহার নিশ্চিতকরণ"
        >
          <p className="text-sm text-[#3F564C]">
            প্রত্যাহার করলে আপনার আবেদন বাতিল হিসেবে গণ্য হবে। আপনি কি নিশ্চিত?
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setWithdrawOpen(false)}
            >
              বাতিল
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={handleWithdraw}
            >
              হ্যাঁ, প্রত্যাহার করুন
            </Button>
            </div>
          </Modal>
        </div>
      </div>
    </div>
  );
}
