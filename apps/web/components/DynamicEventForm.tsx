"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { FormField } from "@as-sunnah/shared";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { toBengaliDigits } from "@/lib/date-utils";
import TurnstileWidget from "./TurnstileWidget";

interface DistrictOption {
  id: string;
  name: string;
  nameBn?: string | null;
}

interface DynamicEventFormProps {
  eventId: string;
  versionNumber: number;
  fields: FormField[];
}

function isFieldVisible(
  field: FormField,
  answers: Record<string, unknown>,
): boolean {
  if (!field.conditionalVisibility?.fieldId) return true;
  const { fieldId, operator, value } = field.conditionalVisibility;
  const actual = answers[fieldId];
  const actualStr =
    actual === undefined || actual === null ? "" : String(actual);
  const expectedStr =
    value === undefined || value === null ? "" : String(value);
  if (operator === "not-equals") {
    return actualStr !== expectedStr;
  }
  return actualStr === expectedStr;
}

export default function DynamicEventForm({
  eventId,
  versionNumber,
  fields,
}: DynamicEventFormProps) {
  const draftKey = `draft_dynamic_application_${eventId}`;
  const [mobile, setMobile] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      const saved = localStorage.getItem(draftKey);
      return saved ? String(JSON.parse(saved).mobile || "") : "";
    } catch {
      return "";
    }
  });
  const [answers, setAnswers] = useState<Record<string, unknown>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const saved = localStorage.getItem(draftKey);
      const parsed = saved ? JSON.parse(saved).answers : null;
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  });
  const [districts, setDistricts] = useState<DistrictOption[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(draftKey, JSON.stringify({ mobile, answers }));
    } catch {
      // ignore storage quota errors
    }
  }, [draftKey, mobile, answers]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");

  useEffect(() => {
    const hasGeo = fields.some(
      (f) => f.type === "district-selector" || f.type === "geo-selector",
    );
    if (!hasGeo) return;
    fetch("/api/geo/units?type=district")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (Array.isArray(d)) setDistricts(d);
      })
      .catch(() => {});
  }, [fields]);

  const setAnswer = (key: string, val: unknown) => {
    setAnswers((prev) => ({ ...prev, [key]: val }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setIsSuccess(false);

    const errs: Record<string, string> = {};
    if (!/^01[3-9]\d{8}$/.test(mobile.trim())) {
      errs.mobile = "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 01712345678)";
    }

    const payloadAnswers: Record<string, unknown> = {};
    for (const f of fields) {
      if (!isFieldVisible(f, answers)) continue;
      const val = answers[f.id];
      const empty =
        val === undefined ||
        val === null ||
        val === "" ||
        (Array.isArray(val) && val.length === 0);

      if (f.required && empty) {
        errs[f.id] =
          f.type === "consent-checkbox"
            ? "সম্মতি প্রদান করা আবশ্যক"
            : "এই ক্ষেত্রটি পূরণ করা আবশ্যক";
        continue;
      }
      if (f.required && f.type === "consent-checkbox" && val !== true) {
        errs[f.id] = "সম্মতি প্রদান করা আবশ্যক";
        continue;
      }
      if (!empty) {
        payloadAnswers[f.id] = val;
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setStatusMessage("অনুগ্রহ করে লাল চিহ্নিত ক্ষেত্রগুলো সঠিকভাবে পূরণ করুন।");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/forms/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          mobile: mobile.trim(),
          data: payloadAnswers,
          ...(captchaToken ? { captchaToken } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        try {
          localStorage.removeItem(draftKey);
        } catch {
          // ignore
        }
        setIsSuccess(true);
        setTrackingNumber(
          body.confirmationNumber ||
            `ASF-${toBengaliDigits(Math.floor(1000 + Math.random() * 9000))}`,
        );
        setStatusMessage("আবেদন সফলভাবে গৃহীত হয়েছে");
      } else {
        if (body?.errors && typeof body.errors === "object") {
          setFieldErrors(body.errors);
        }
        setStatusMessage(body?.message || "আবেদন জমা দেওয়া যায়নি");
      }
    } catch {
      setStatusMessage("নেটওয়ার্ক সমস্যার কারণে আবেদন ব্যর্থ হয়েছে");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div
        data-testid="dynamic-form-success"
        className="bg-white rounded-2xl border border-[#007A3D]/25 shadow-xs p-6 max-w-2xl mx-auto space-y-3 text-center"
      >
        <h3 className="text-lg font-bold text-[#005C2E]">{statusMessage}</h3>
        <p className="text-xs text-[#3F564C]">
          ট্র্যাকিং নম্বর: <strong className="font-mono break-all">{trackingNumber}</strong>
        </p>
        <div className="pt-2">
          <Link
            href="/events/status"
            className="inline-block text-xs font-bold text-brand-800 hover:underline"
          >
            আবেদনের অবস্থা যাচাই করুন →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="dynamic-apply-form"
      className="bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] p-5 sm:p-8 max-w-2xl mx-auto space-y-5"
    >
      <div className="border-b border-[#0F2920]/10 pb-3 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-[#0F2920]">অনলাইন আবেদন ফরম</h3>
          <p className="text-xs text-[#3F564C]">
            নিচের নির্ধারিত তথ্যগুলো পূরণ করে আবেদন জমা দিন।
          </p>
        </div>
        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#FAF7F1] border border-[#0F2920]/10 text-[#3F564C]">
          v{versionNumber}
        </span>
      </div>

      {statusMessage && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]"
        >
          {statusMessage}
        </div>
      )}

      <Input
        label="মোবাইল নম্বর *"
        value={mobile}
        onChange={(e) => {
          setMobile(e.target.value);
          setFieldErrors((prev) => {
            const next = { ...prev };
            delete next.mobile;
            return next;
          });
        }}
        placeholder="01712345678"
        error={fieldErrors.mobile}
        data-testid="apply-input-mobile"
      />

      {fields.map((field) => {
        if (!isFieldVisible(field, answers)) return null;
        const label = `${field.labelBn || field.label}${field.required ? " *" : ""}`;
        const err = fieldErrors[field.id];
        const val = answers[field.id];

        if (field.type === "short-text" || field.type === "date") {
          return (
            <Input
              key={field.id}
              type={field.type === "date" ? "date" : "text"}
              label={label}
              helperText={field.helperText}
              error={err}
              value={String(val ?? "")}
              onChange={(e) => setAnswer(field.id, e.target.value)}
              data-testid={`apply-field-${field.id}`}
            />
          );
        }

        if (field.type === "number") {
          return (
            <Input
              key={field.id}
              type="number"
              label={label}
              helperText={field.helperText}
              error={err}
              value={val === undefined || val === null ? "" : String(val)}
              onChange={(e) => {
                const raw = e.target.value;
                setAnswer(field.id, raw === "" ? "" : Number(raw));
              }}
              data-testid={`apply-field-${field.id}`}
            />
          );
        }

        if (field.type === "long-text") {
          return (
            <Textarea
              key={field.id}
              label={label}
              helperText={field.helperText}
              error={err}
              rows={3}
              value={String(val ?? "")}
              onChange={(e) => setAnswer(field.id, e.target.value)}
              data-testid={`apply-field-${field.id}`}
            />
          );
        }

        if (field.type === "dropdown") {
          return (
            <Select
              key={field.id}
              label={label}
              helperText={field.helperText}
              error={err}
              value={String(val ?? "")}
              onChange={(e) => setAnswer(field.id, e.target.value)}
              options={[
                { label: "নির্বাচন করুন...", value: "" },
                ...(field.options || []).map((o) => ({ label: o, value: o })),
              ]}
              data-testid={`apply-field-${field.id}`}
            />
          );
        }

        if (field.type === "yes-no") {
          return (
            <Select
              key={field.id}
              label={label}
              helperText={field.helperText}
              error={err}
              value={val === undefined || val === null ? "" : String(val)}
              onChange={(e) => setAnswer(field.id, e.target.value)}
              options={[
                { label: "নির্বাচন করুন...", value: "" },
                { label: "হ্যাঁ", value: "yes" },
                { label: "না", value: "no" },
              ]}
              data-testid={`apply-field-${field.id}`}
            />
          );
        }

        if (field.type === "radio") {
          return (
            <div key={field.id} className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F2920]">
                {label}
              </label>
              {field.helperText && (
                <p className="text-[11px] text-[#3F564C]">{field.helperText}</p>
              )}
              <div className="flex flex-wrap gap-3">
                {(field.options || []).map((opt) => (
                  <label
                    key={opt}
                    className="inline-flex items-center gap-1.5 text-xs text-[#264A3D] cursor-pointer"
                  >
                    <input
                      type="radio"
                      name={`radio-${field.id}`}
                      checked={val === opt}
                      onChange={() => setAnswer(field.id, opt)}
                      data-testid={`apply-field-${field.id}-${opt}`}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
              {err && <p className="text-xs text-[#991B1B]">{err}</p>}
            </div>
          );
        }

        if (field.type === "multi-select" || field.type === "checkbox") {
          const selected = Array.isArray(val) ? (val as string[]) : [];
          return (
            <div key={field.id} className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F2920]">
                {label}
              </label>
              {field.helperText && (
                <p className="text-[11px] text-[#3F564C]">{field.helperText}</p>
              )}
              <div className="flex flex-wrap gap-3">
                {(field.options || ["হ্যাঁ"]).map((opt) => {
                  const checked =
                    field.type === "checkbox" && !field.options?.length
                      ? Boolean(val)
                      : selected.includes(opt);
                  return (
                    <label
                      key={opt}
                      className="inline-flex items-center gap-1.5 text-xs text-[#264A3D] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (
                            field.type === "checkbox" &&
                            !field.options?.length
                          ) {
                            setAnswer(field.id, e.target.checked);
                          } else {
                            const next = e.target.checked
                              ? [...selected, opt]
                              : selected.filter((s) => s !== opt);
                            setAnswer(field.id, next);
                          }
                        }}
                        data-testid={`apply-field-${field.id}-${opt}`}
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
              {err && <p className="text-xs text-[#991B1B]">{err}</p>}
            </div>
          );
        }

        if (
          field.type === "district-selector" ||
          field.type === "geo-selector"
        ) {
          return (
            <Select
              key={field.id}
              label={label}
              helperText={field.helperText}
              error={err}
              value={String(val ?? "")}
              onChange={(e) => setAnswer(field.id, e.target.value)}
              options={[
                { label: "জেলা নির্বাচন করুন...", value: "" },
                ...districts.map((d) => ({
                  label: d.nameBn || d.name,
                  value: d.id,
                })),
              ]}
              data-testid={`apply-field-${field.id}`}
            />
          );
        }

        if (field.type === "file-upload") {
          const maxMb = field.maxFileSizeMb ?? 5;
          return (
            <div key={field.id} className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F2920]">
                {label}
              </label>
              {field.helperText && (
                <p className="text-[11px] text-[#3F564C]">{field.helperText}</p>
              )}
              <input
                type="file"
                accept={(
                  field.allowedFileTypes || [
                    "image/jpeg",
                    "image/png",
                    "application/pdf",
                  ]
                ).join(",")}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > maxMb * 1024 * 1024) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      [field.id]: `ফাইলের আকার সর্বোচ্চ ${maxMb} মেগাবাইট হতে পারবে`,
                    }));
                    return;
                  }
                  setAnswer(field.id, file.name);
                }}
                className="text-xs text-[#3F564C]"
                data-testid={`apply-field-${field.id}`}
              />
              {typeof val === "string" && val && (
                <p className="text-[11px] text-[#005C2E]">
                  নির্বাচিত ফাইল: {val}
                </p>
              )}
              {err && <p className="text-xs text-[#991B1B]">{err}</p>}
            </div>
          );
        }

        if (field.type === "consent-checkbox") {
          return (
            <div key={field.id} className="space-y-1">
              <label className="inline-flex items-start gap-2 text-xs text-[#0F2920] cursor-pointer">
                <input
                  type="checkbox"
                  checked={val === true}
                  onChange={(e) => setAnswer(field.id, e.target.checked)}
                  data-testid={`apply-field-${field.id}`}
                />
                <span>{label}</span>
              </label>
              {err && <p className="text-xs text-[#991B1B]">{err}</p>}
            </div>
          );
        }

        return null;
      })}

      <TurnstileWidget onToken={setCaptchaToken} />

      <div className="pt-2">
        <Button
          type="submit"
          variant="primary"
          disabled={isSubmitting}
          data-testid="dynamic-apply-submit-btn"
        >
          {isSubmitting ? "জমা হচ্ছে..." : "আবেদন জমা দিন"}
        </Button>
      </div>
    </form>
  );
}
