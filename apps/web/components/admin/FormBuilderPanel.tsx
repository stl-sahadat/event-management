"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Button, Input, Select, Textarea, Badge } from "@/components/ui";
import { getCsrfToken } from "@/lib/csrf";
import type { FieldType, FormField } from "@as-sunnah/shared";

interface FormVersionItem {
  id: string;
  version: number;
  schema: { fields?: FormField[] };
  isActive: boolean;
  createdAt: string;
  _count?: { submissions: number };
}

interface SubmissionItem {
  id: string;
  createdAt: string;
  data: Record<string, unknown>;
  profile?: { id: string; name?: string | null; mobile: string };
  formVersion?: { id: string; version: number };
}

interface EventOption {
  id: string;
  title: string;
}

const FIELD_TYPE_OPTIONS: { label: string; value: FieldType }[] = [
  { label: "সংক্ষিপ্ত টেক্সট (Short Text)", value: "short-text" },
  { label: "দীর্ঘ টেক্সট (Long Text)", value: "long-text" },
  { label: "সংখ্যা (Number)", value: "number" },
  { label: "ড্রপডাউন (Dropdown)", value: "dropdown" },
  { label: "একাধিক নির্বাচন (Multi-Select)", value: "multi-select" },
  { label: "রেডিও বাটন (Radio)", value: "radio" },
  { label: "চেকবক্স (Checkbox)", value: "checkbox" },
  { label: "তারিখ (Date)", value: "date" },
  { label: "হ্যাঁ / না (Yes/No)", value: "yes-no" },
  { label: "জেলা নির্বাচন (District Geo)", value: "district-selector" },
  { label: "ফাইল আপলোড (File Upload)", value: "file-upload" },
  { label: "সম্মতি চেকবক্স (Consent)", value: "consent-checkbox" },
];

export default function FormBuilderPanel({
  eventId,
  eventTitle,
}: {
  eventId: string;
  eventTitle?: string;
}) {
  const [formDefId, setFormDefId] = useState<string | null>(null);
  const [fields, setFields] = useState<FormField[]>([]);
  const [versions, setVersions] = useState<FormVersionItem[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [otherEvents, setOtherEvents] = useState<EventOption[]>([]);
  const [sourceEventId, setSourceEventId] = useState("");

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<
    "builder" | "versions" | "applicants"
  >("builder");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authHeaders = useCallback((withCsrf = false) => {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("token") || localStorage.getItem("admin_token")
        : null;
    const csrf = withCsrf ? getCsrfToken() : "";
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    };
  }, []);

  const loadFormData = useCallback(async () => {
    try {
      const [verRes, subRes, evRes] = await Promise.all([
        fetch(`/api/forms/event/${eventId}/versions`, {
          credentials: "include",
          headers: authHeaders(),
        }),
        fetch(`/api/forms/event/${eventId}/submissions`, {
          credentials: "include",
          headers: authHeaders(),
        }),
        fetch("/api/events", { credentials: "include" }),
      ]);

      if (verRes.ok) {
        const def = await verRes.json();
        if (def && def.id) {
          setFormDefId(def.id);
          const vers: FormVersionItem[] = Array.isArray(def.versions)
            ? def.versions
            : [];
          setVersions(vers);
          if (vers.length > 0 && Array.isArray(vers[0].schema?.fields)) {
            setFields(vers[0].schema.fields);
          }
        }
      }
      if (subRes.ok) {
        const subs = await subRes.json();
        if (Array.isArray(subs)) setSubmissions(subs);
      }
      if (evRes.ok) {
        const evs = await evRes.json();
        if (Array.isArray(evs)) {
          setOtherEvents(evs.filter((e: EventOption) => e.id !== eventId));
        }
      }
    } catch {
      // ignore
    }
  }, [eventId, authHeaders]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadFormData();
    });
    return () => {
      active = false;
    };
  }, [loadFormData]);

  const addField = (type: FieldType = "short-text") => {
    const idx = fields.length + 1;
    const id = `field_${type.replace(/-/g, "_")}_${idx}`;
    const newField: FormField = {
      id,
      type,
      label: `নতুন ক্ষেত্র ${idx}`,
      labelBn: `নতুন ক্ষেত্র ${idx}`,
      helperText: "",
      required: false,
      ...(type === "dropdown" ||
      type === "multi-select" ||
      type === "radio" ||
      type === "checkbox"
        ? { options: ["বিকল্প ১", "বিকল্প ২"] }
        : {}),
      ...(type === "district-selector"
        ? { geoLevel: "district" as const }
        : {}),
      ...(type === "file-upload"
        ? {
            maxFileSizeMb: 5,
            allowedFileTypes: ["image/jpeg", "image/png", "application/pdf"],
          }
        : {}),
    };
    setFields((prev) => [...prev, newField]);
  };

  const updateField = (index: number, patch: Partial<FormField>) => {
    setFields((prev) =>
      prev.map((f, i) => (i === index ? { ...f, ...patch } : f)),
    );
  };

  const removeField = (index: number) => {
    setFields((prev) => prev.filter((_, i) => i !== index));
  };

  const moveField = (from: number, to: number) => {
    if (to < 0 || to >= fields.length || from === to) return;
    setFields((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const handlePublishVersion = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (fields.length === 0) {
      setErrorMsg("কমপক্ষে একটি ফর্ম ক্ষেত্র যোগ করুন");
      return;
    }

    setSaving(true);
    try {
      let defId = formDefId;
      if (!defId) {
        const defRes = await fetch("/api/forms", {
          method: "POST",
          credentials: "include",
          headers: authHeaders(true),
          body: JSON.stringify({
            title: `${eventTitle || "ইভেন্ট"} আবেদন ফর্ম`,
            eventId,
          }),
        });
        if (!defRes.ok) {
          const err = await defRes.json().catch(() => ({}));
          throw new Error(err?.message || "ফর্ম তৈরি ব্যর্থ হয়েছে");
        }
        const defBody = await defRes.json();
        defId = defBody.id;
        setFormDefId(defId);
      }

      const verRes = await fetch(`/api/forms/${defId}/versions`, {
        method: "POST",
        credentials: "include",
        headers: authHeaders(true),
        body: JSON.stringify({ schema: { fields } }),
      });
      if (!verRes.ok) {
        const err = await verRes.json().catch(() => ({}));
        throw new Error(err?.message || "নতুন সংস্করণ প্রকাশ ব্যর্থ হয়েছে");
      }
      const createdVer = await verRes.json();
      setStatusMsg(
        `ফর্মের নতুন সংস্করণ (v${createdVer.version}) সফলভাবে প্রকাশিত হয়েছে।`,
      );
      await loadFormData();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "ফর্ম সংরক্ষণে ত্রুটি ঘটেছে",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!sourceEventId) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/forms/duplicate", {
        method: "POST",
        credentials: "include",
        headers: authHeaders(true),
        body: JSON.stringify({ sourceEventId, targetEventId: eventId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || "ফর্ম কপি করা যায়নি");
      }
      setStatusMsg("অন্য ইভেন্ট থেকে ফর্ম সফলভাবে কপি হয়েছে।");
      await loadFormData();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "ফর্ম কপি করতে ত্রুটি হয়েছে",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="form-builder-panel"
      className="bg-white rounded-xl border border-[#0F2920]/12 shadow-xs p-5 md:p-6 space-y-5"
    >
      {/* Header & Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#0F2920]/10 pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F2920]">
            কাস্টম ফর্ম বিল্ডার (Form Builder)
          </h2>
          <p className="text-xs text-[#3F564C]">
            আবেদন ফর্মের ক্ষেত্র, শর্তসাপেক্ষ দৃশ্যমানতা এবং সংস্করণ পরিচালনা করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={activeSubTab === "builder" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setActiveSubTab("builder")}
          >
            বিল্ডার ({fields.length})
          </Button>
          <Button
            type="button"
            variant={activeSubTab === "versions" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setActiveSubTab("versions")}
            data-testid="fb-tab-versions"
          >
            সংস্করণ ইতিহাস ({versions.length})
          </Button>
          <Button
            type="button"
            variant={activeSubTab === "applicants" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setActiveSubTab("applicants")}
            data-testid="fb-tab-applicants"
          >
            আবেদনকারী ({submissions.length})
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div
          role="status"
          className="p-3 rounded-lg bg-[#EBF5EF] border border-[#007A3D]/25 text-xs text-[#005C2E]"
        >
          {statusMsg}
        </div>
      )}

      {activeSubTab === "builder" && (
        <div className="space-y-4">
          {/* Toolbar: Add field, Duplicate, Preview, Publish */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF7F1] border border-[#0F2920]/10">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => addField("short-text")}
                data-testid="fb-add-field-btn"
              >
                + নতুন ক্ষেত্র যোগ করুন
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setPreviewMode((p) => !p)}
                data-testid="fb-preview-toggle"
              >
                {previewMode ? "সম্পাদনায় ফিরুন" : "লাইভ প্রিভিউ"}
              </Button>
            </div>

            {otherEvents.length > 0 && (
              <div className="flex items-center gap-2">
                <Select
                  aria-label="অন্য ইভেন্ট নির্বাচন"
                  value={sourceEventId}
                  onChange={(e) => setSourceEventId(e.target.value)}
                  options={[
                    { label: "অন্য ইভেন্ট থেকে কপি...", value: "" },
                    ...otherEvents.map((e) => ({
                      label: e.title,
                      value: e.id,
                    })),
                  ]}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!sourceEventId || saving}
                  onClick={handleDuplicate}
                  data-testid="fb-duplicate-btn"
                >
                  কপি করুন
                </Button>
              </div>
            )}

            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={saving}
              onClick={handlePublishVersion}
              data-testid="fb-publish-version-btn"
            >
              {saving ? "প্রকাশ হচ্ছে..." : "নতুন সংস্করণ প্রকাশ করুন"}
            </Button>
          </div>

          {previewMode ? (
            <div
              data-testid="fb-live-preview"
              className="p-5 rounded-xl border border-[#0F2920]/15 bg-[#FAF7F1] space-y-3"
            >
              <h3 className="text-sm font-bold text-[#0F2920]">
                ফর্ম প্রিভিউ ({fields.length}টি ক্ষেত্র)
              </h3>
              {fields.map((f) => (
                <div
                  key={f.id}
                  className="p-3 bg-white rounded-lg border border-[#0F2920]/10 space-y-1"
                >
                  <div className="text-xs font-semibold text-[#0F2920]">
                    {f.labelBn || f.label}{" "}
                    {f.required && <span className="text-[#991B1B]">*</span>}
                    <span className="ml-2 text-[10px] font-mono text-[#3F564C]">
                      ({f.type})
                    </span>
                  </div>
                  {f.helperText && (
                    <p className="text-[11px] text-[#3F564C]">{f.helperText}</p>
                  )}
                  {f.conditionalVisibility?.fieldId && (
                    <p className="text-[10px] text-[#92400E]">
                      শর্ত: {f.conditionalVisibility.fieldId}{" "}
                      {f.conditionalVisibility.operator}{" "}
                      {String(f.conditionalVisibility.value)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {fields.length === 0 ? (
                <div className="text-center py-10 text-xs text-[#3F564C] border border-dashed border-[#0F2920]/20 rounded-xl">
                  এখনো কোনো ক্ষেত্র যোগ করা হয়নি। &ldquo;+ নতুন ক্ষেত্র যোগ
                  করুন&rdquo; বাটনে ক্লিক করুন।
                </div>
              ) : (
                fields.map((field, index) => {
                  const hasOptions = [
                    "dropdown",
                    "multi-select",
                    "radio",
                    "checkbox",
                  ].includes(field.type);

                  return (
                    <div
                      key={`${field.id}-${index}`}
                      draggable
                      onDragStart={() => setDragIndex(index)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null) {
                          moveField(dragIndex, index);
                          setDragIndex(null);
                        }
                      }}
                      data-testid={`fb-field-card-${index}`}
                      className="p-4 rounded-xl border border-[#0F2920]/15 bg-[#FAF7F1]/50 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="cursor-grab text-xs font-mono px-2 py-0.5 rounded bg-white border border-[#0F2920]/15 text-[#3F564C]">
                            #{index + 1}
                          </span>
                          <Badge variant="neutral" size="sm">
                            {field.type}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={index === 0}
                            onClick={() => moveField(index, index - 1)}
                          >
                            ↑
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={index === fields.length - 1}
                            onClick={() => moveField(index, index + 1)}
                          >
                            ↓
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => removeField(index)}
                          >
                            মুছুন
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <Input
                          label="ক্ষেত্র আইডি (Key)"
                          value={field.id}
                          onChange={(e) =>
                            updateField(index, {
                              id: e.target.value.replace(/\s+/g, "_"),
                            })
                          }
                          data-testid={`fb-field-id-${index}`}
                        />
                        <Input
                          label="লেবেল (বাংলা/শিরোনাম)"
                          value={field.labelBn || field.label}
                          onChange={(e) =>
                            updateField(index, {
                              label: e.target.value,
                              labelBn: e.target.value,
                            })
                          }
                          data-testid={`fb-field-label-${index}`}
                        />
                        <Select
                          label="ক্ষেত্রের ধরন"
                          value={field.type}
                          onChange={(e) => {
                            const nextType = e.target.value as FieldType;
                            updateField(index, {
                              type: nextType,
                              options: [
                                "dropdown",
                                "multi-select",
                                "radio",
                                "checkbox",
                              ].includes(nextType)
                                ? field.options?.length
                                  ? field.options
                                  : ["বিকল্প ১", "বিকল্প ২"]
                                : undefined,
                            });
                          }}
                          options={FIELD_TYPE_OPTIONS}
                          data-testid={`fb-field-type-${index}`}
                        />
                        <div className="flex items-end pb-2">
                          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2920] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(field.required)}
                              onChange={(e) =>
                                updateField(index, {
                                  required: e.target.checked,
                                })
                              }
                              data-testid={`fb-field-required-${index}`}
                            />
                            <span>আবশ্যক (Required)</span>
                          </label>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          label="সহায়ক টেক্সট (Helper Text)"
                          value={field.helperText || ""}
                          onChange={(e) =>
                            updateField(index, { helperText: e.target.value })
                          }
                          data-testid={`fb-field-helper-${index}`}
                        />
                        {hasOptions && (
                          <Input
                            label="অপশনসমূহ (কমা দিয়ে আলাদা করুন)"
                            value={(field.options || []).join(", ")}
                            onChange={(e) =>
                              updateField(index, {
                                options: e.target.value
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                            data-testid={`fb-field-options-${index}`}
                          />
                        )}
                        {field.type === "file-upload" && (
                          <Input
                            type="number"
                            min={1}
                            max={10}
                            label="সর্বোচ্চ ফাইল সাইজ (MB)"
                            value={String(field.maxFileSizeMb ?? 5)}
                            onChange={(e) =>
                              updateField(index, {
                                maxFileSizeMb: Number(e.target.value) || 5,
                              })
                            }
                          />
                        )}
                      </div>

                      {/* Conditional Visibility */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#0F2920]/10">
                        <Select
                          label="শর্তসাপেক্ষ ক্ষেত্র (Optional)"
                          value={field.conditionalVisibility?.fieldId || ""}
                          onChange={(e) => {
                            const targetId = e.target.value;
                            if (!targetId) {
                              updateField(index, {
                                conditionalVisibility: undefined,
                              });
                            } else {
                              updateField(index, {
                                conditionalVisibility: {
                                  fieldId: targetId,
                                  operator:
                                    field.conditionalVisibility?.operator ||
                                    "equals",
                                  value:
                                    field.conditionalVisibility?.value ?? "",
                                },
                              });
                            }
                          }}
                          options={[
                            { label: "সবসময় দৃশ্যমান", value: "" },
                            ...fields
                              .filter((_, i) => i !== index)
                              .map((other) => ({
                                label: `${other.labelBn || other.label} (${other.id})`,
                                value: other.id,
                              })),
                          ]}
                          data-testid={`fb-cond-field-${index}`}
                        />
                        {field.conditionalVisibility?.fieldId && (
                          <>
                            <Select
                              label="শর্ত (Operator)"
                              value={field.conditionalVisibility.operator}
                              onChange={(e) =>
                                updateField(index, {
                                  conditionalVisibility: {
                                    ...field.conditionalVisibility!,
                                    operator: e.target.value as
                                      "equals" | "not-equals",
                                  },
                                })
                              }
                              options={[
                                { label: "সমান (equals)", value: "equals" },
                                {
                                  label: "সমান নয় (not-equals)",
                                  value: "not-equals",
                                },
                              ]}
                              data-testid={`fb-cond-op-${index}`}
                            />
                            <Input
                              label="শর্তের মান (Value)"
                              value={String(
                                field.conditionalVisibility.value ?? "",
                              )}
                              onChange={(e) =>
                                updateField(index, {
                                  conditionalVisibility: {
                                    ...field.conditionalVisibility!,
                                    value: e.target.value,
                                  },
                                })
                              }
                              data-testid={`fb-cond-val-${index}`}
                            />
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {activeSubTab === "versions" && (
        <div className="space-y-2" data-testid="fb-versions-list">
          {versions.length === 0 ? (
            <p className="text-xs text-[#3F564C]">কোনো সংস্করণ প্রকাশিত হয়নি।</p>
          ) : (
            versions.map((v) => (
              <div
                key={v.id}
                className="p-3 rounded-lg border border-[#0F2920]/10 bg-[#FAF7F1] flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-[#0F2920]">
                    সংস্করণ v{v.version}
                  </span>
                  <span className="ml-3 text-[#3F564C]">
                    ক্ষেত্র: {v.schema?.fields?.length || 0}টি • আবেদন:{" "}
                    {v._count?.submissions ?? 0}টি
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    if (Array.isArray(v.schema?.fields)) {
                      setFields(v.schema.fields);
                      setActiveSubTab("builder");
                    }
                  }}
                >
                  সম্পাদকের লোড করুন
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {activeSubTab === "applicants" && (
        <div className="space-y-3" data-testid="fb-applicants-list">
          {submissions.length === 0 ? (
            <p className="text-xs text-[#3F564C]">এখনো কোনো আবেদন জমা পড়েনি।</p>
          ) : (
            <div className="overflow-x-auto border border-[#0F2920]/10 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F1] border-b border-[#0F2920]/10 text-[#264A3D]">
                  <tr>
                    <th className="py-2.5 px-3">আবেদনকারী</th>
                    <th className="py-2.5 px-3">মোবাইল</th>
                    <th className="py-2.5 px-3">সংস্করণ</th>
                    <th className="py-2.5 px-3">উত্তরসমূহ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2920]/8">
                  {submissions.map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-2.5 px-3 font-semibold text-[#0F2920]">
                        {sub.profile?.name || "নামহীন"}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#264A3D]">
                        {sub.profile?.mobile || "-"}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant="neutral" size="sm">
                          v{sub.formVersion?.version ?? 1}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#3F564C] max-w-md truncate">
                        {JSON.stringify(sub.data)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
