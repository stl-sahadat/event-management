"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  Input,
  Modal,
  SectionHeader,
  Select,
  Switch,
  Textarea,
} from "@/components/ui";
import {
  CircularDistrictItem,
  circularFetch,
  CircularListItem,
  CircularSubjectItem,
  GeoUnitItem,
  sanitizeHtmlPreview,
  toBnDigits,
  useAdminCircularPerms,
} from "../_lib/circular-api";

const STEPS = [
  "১. মূল তথ্য ও বিষয়",
  "২. যোগ্যতা ও সময়সীমা",
  "৩. জেলাভিত্তিক আসন",
  "৪. আবেদন ফর্ম",
  "৫. পর্যালোচনা ও প্রকাশ",
];

function toInputDateTime(iso?: string | null, fallbackOffsetHours = 0): string {
  const d = iso
    ? new Date(iso)
    : new Date(Date.now() + fallbackOffsetHours * 3600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toSlug(val: string): string {
  const cleaned = val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return cleaned || `imam-circular-${Date.now()}`;
}

export default function CircularWizard({
  mode,
  initialCircular,
}: {
  mode: "create" | "edit";
  initialCircular?: CircularListItem | null;
}) {
  const router = useRouter();
  const perms = useAdminCircularPerms();
  const editorRef = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);

  const [savedId, setSavedId] = useState<string>(initialCircular?.id || "");
  const [savedEventId, setSavedEventId] = useState<string>(
    initialCircular?.eventId || "",
  );
  const [savedSlug, setSavedSlug] = useState<string>(
    initialCircular?.slug || "",
  );

  // Step 1 fields
  const [title, setTitle] = useState(initialCircular?.title || "");
  const [circularNo, setCircularNo] = useState(
    initialCircular?.circularNo || "",
  );
  const [slug, setSlug] = useState(initialCircular?.slug || "");
  const [summary, setSummary] = useState(initialCircular?.summary || "");
  const [body, setBody] = useState(
    initialCircular?.body ||
      "<p>জেলাভিত্তিক ইমাম প্রশিক্ষণের বিস্তারিত নির্দেশনা।</p>",
  );
  const [pdfUrl, setPdfUrl] = useState(initialCircular?.pdfUrl || "");
  const [pdfFileName, setPdfFileName] = useState<string>("");
  const [venue, setVenue] = useState(
    initialCircular?.event?.venue || "আস-সুন্নাহ প্রশিক্ষণ কেন্দ্র",
  );
  const [scheduleStart, setScheduleStart] = useState(
    toInputDateTime(initialCircular?.event?.scheduleStart, 24 * 14),
  );
  const [scheduleEnd, setScheduleEnd] = useState(
    toInputDateTime(initialCircular?.event?.scheduleEnd, 24 * 17),
  );
  const [showInTicker, setShowInTicker] = useState(
    initialCircular?.showInTicker ?? true,
  );
  const [tickerText, setTickerText] = useState(
    initialCircular?.tickerText || "",
  );
  const [tickerPriority, setTickerPriority] = useState(
    String(initialCircular?.tickerPriority ?? 10),
  );
  const [subjects, setSubjects] = useState<CircularSubjectItem[]>(
    initialCircular?.subjects || [],
  );
  const [allowMultipleSubjects, setAllowMultipleSubjects] = useState(
    initialCircular?.allowMultipleSubjects ?? false,
  );

  // Step 2 fields
  const [imamOnly, setImamOnly] = useState(true);
  const [requireProfileDistrictMatch, setRequireProfileDistrictMatch] =
    useState(initialCircular?.requireProfileDistrictMatch ?? true);
  const [allowCrossDistrictWithReview, setAllowCrossDistrictWithReview] =
    useState(initialCircular?.allowCrossDistrictWithReview ?? false);
  const [allowWaitlist, setAllowWaitlist] = useState(
    initialCircular?.allowWaitlist ?? true,
  );
  const [showCounts, setShowCounts] = useState(
    initialCircular?.showCounts ?? false,
  );
  const [applicationWindowStart, setApplicationWindowStart] = useState(
    toInputDateTime(initialCircular?.event?.applicationWindowStart, 0),
  );
  const [applicationWindowEnd, setApplicationWindowEnd] = useState(
    toInputDateTime(initialCircular?.event?.applicationWindowEnd, 24 * 10),
  );

  // Step 3 fields (District allocations & CSV import)
  const [allDistricts, setAllDistricts] = useState<GeoUnitItem[]>([]);
  const [allocations, setAllocations] = useState<CircularDistrictItem[]>(
    initialCircular?.districtAllocations || [],
  );
  const [selectedPickDistrict, setSelectedPickDistrict] = useState("");
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvErrors, setCsvErrors] = useState<string[]>([]);

  useEffect(() => {
    circularFetch("/geo/units?type=district")
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) setAllDistricts(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const markDirty = () => setDirty(true);

  const applyFormat = (cmd: string, val?: string) => {
    if (editorRef.current) {
      editorRef.current.focus();
      document.execCommand(cmd, false, val);
      setBody(editorRef.current.innerHTML);
      markDirty();
    }
  };

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf") {
      setError("শুধুমাত্র PDF ফাইল (.pdf) আপলোড করা যাবে।");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("অফিশিয়াল PDF ফাইলের আকার ৫ মেগাবাইটের বেশি হতে পারবে না।");
      return;
    }
    setPdfFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPdfUrl(reader.result);
        markDirty();
      }
    };
    reader.readAsDataURL(file);
  };

  const addSubject = () => {
    setSubjects((prev) => [
      ...prev,
      {
        code: `SUB-${prev.length + 1}`,
        titleBn: "",
        titleEn: "",
        seats: null,
      },
    ]);
    markDirty();
  };

  const addPickedDistrict = () => {
    if (!selectedPickDistrict) return;
    if (allocations.some((a) => a.districtId === selectedPickDistrict)) {
      setError("এই জেলাটি ইতোমধ্যেই তালিকায় যোগ করা হয়েছে।");
      return;
    }
    const geo = allDistricts.find((d) => d.id === selectedPickDistrict);
    if (!geo) return;
    setAllocations((prev) => [
      ...prev,
      {
        districtId: geo.id,
        district: geo,
        seats: 20,
        waitlistSeats: 5,
        venue: "",
        coordinatorName: "",
        coordinatorMobile: "",
        status: "OPEN",
      },
    ]);
    setSelectedPickDistrict("");
    markDirty();
  };

  const addAllDistricts = () => {
    const existing = new Set(allocations.map((a) => a.districtId));
    const additions: CircularDistrictItem[] = allDistricts
      .filter((d) => !existing.has(d.id))
      .map((d) => ({
        districtId: d.id,
        district: d,
        seats: 20,
        waitlistSeats: 5,
        venue: "",
        coordinatorName: "",
        coordinatorMobile: "",
        status: "OPEN",
      }));
    setAllocations((prev) => [...prev, ...additions]);
    markDirty();
  };

  const handleImportCsv = () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const errs: string[] = [];
    const imported: CircularDistrictItem[] = [];

    lines.forEach((line, idx) => {
      const cols = line.split(",").map((c) => c.trim());
      if (idx === 0 && /district|জেলা/i.test(cols[0])) return;
      const [distKey, seatsRaw, dVenue, dDate, coord] = cols;
      const seatsNum = Number(seatsRaw);
      const geo = allDistricts.find(
        (d) =>
          d.id === distKey ||
          d.name.toLowerCase() === (distKey || "").toLowerCase() ||
          d.nameBn === distKey,
      );
      if (!geo) {
        errs.push(
          `সারি ${toBnDigits(idx + 1)}: "${distKey || ""}" জেলাটি পাওয়া যায়নি।`,
        );
        return;
      }
      if (!Number.isFinite(seatsNum) || seatsNum < 0) {
        errs.push(
          `সারি ${toBnDigits(idx + 1)}: আসন সংখ্যা সঠিক নয় ("${seatsRaw || ""}")।`,
        );
        return;
      }
      imported.push({
        districtId: geo.id,
        district: geo,
        seats: seatsNum,
        waitlistSeats: 5,
        venue: dVenue || "",
        startAt: dDate ? new Date(dDate).toISOString() : null,
        coordinatorName: coord || "",
        status: "OPEN",
      });
    });

    if (errs.length > 0) {
      setCsvErrors(errs);
      return;
    }

    const merged = new Map(allocations.map((a) => [a.districtId, a]));
    for (const item of imported) {
      merged.set(item.districtId, item);
    }
    setAllocations(Array.from(merged.values()));
    setCsvErrors([]);
    setCsvModalOpen(false);
    markDirty();
  };

  const totals = useMemo(() => {
    let seats = 0;
    let waitlist = 0;
    for (const a of allocations) {
      seats += Number(a.seats || 0);
      waitlist += Number(a.waitlistSeats || 0);
    }
    return { count: allocations.length, seats, waitlist };
  }, [allocations]);

  const checklist = [
    {
      label: "সার্কুলার শিরোনাম ও নম্বর দেওয়া হয়েছে",
      ok: Boolean(title.trim() && circularNo.trim()),
    },
    {
      label: "আবেদনের সময়সীমা নির্ধারিত হয়েছে",
      ok: Boolean(applicationWindowStart && applicationWindowEnd),
    },
    {
      label: "কমপক্ষে ১টি জেলা ও আসন বরাদ্দ রয়েছে",
      ok: allocations.length > 0 && totals.seats > 0,
    },
  ];

  const saveDraft = async (): Promise<string | null> => {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const effectiveSlug = (slug || toSlug(title || circularNo)).trim();
      const payload = {
        circularNo: circularNo.trim(),
        slug: effectiveSlug,
        title: title.trim(),
        summary: summary.trim() || title.trim(),
        body: sanitizeHtmlPreview(body),
        pdfUrl:
          pdfUrl && !pdfUrl.startsWith("data:") ? pdfUrl.trim() : undefined,
        venue: venue.trim() || "আস-সুন্নাহ প্রশিক্ষণ কেন্দ্র",
        applicationWindowStart: new Date(applicationWindowStart).toISOString(),
        applicationWindowEnd: new Date(applicationWindowEnd).toISOString(),
        scheduleStart: new Date(scheduleStart).toISOString(),
        scheduleEnd: new Date(scheduleEnd).toISOString(),
        showInTicker,
        tickerText: tickerText.trim() || undefined,
        tickerPriority: Number(tickerPriority || 10),
        allowMultipleSubjects,
        requireProfileDistrictMatch,
        allowCrossDistrictWithReview,
        allowWaitlist,
        showCounts,
      };

      const targetId = savedId || initialCircular?.id;
      const res = await circularFetch(
        targetId ? `/admin/circulars/${targetId}` : "/admin/circulars",
        {
          method: targetId ? "PUT" : "POST",
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "সার্কুলার সংরক্ষণ করা যায়নি।");
        return null;
      }

      const cid = data.id || targetId;
      setSavedId(cid);
      if (data.eventId) setSavedEventId(data.eventId);
      if (data.slug) setSavedSlug(data.slug);

      if (subjects.length > 0) {
        const subRes = await circularFetch(`/admin/circulars/${cid}/subjects`, {
          method: "PUT",
          body: JSON.stringify({
            subjects: subjects
              .filter((s) => s.titleBn.trim())
              .map((s, idx) => ({
                code: s.code.trim() || `SUB-${idx + 1}`,
                titleBn: s.titleBn.trim(),
                titleEn: s.titleEn?.trim() || undefined,
                seats: s.seats ? Number(s.seats) : undefined,
                sortOrder: idx,
              })),
          }),
        });
        if (!subRes.ok) {
          const sErr = await subRes.json().catch(() => ({}));
          setError(sErr?.message || "প্রশিক্ষণ বিষয় সংরক্ষণে সমস্যা হয়েছে।");
          return null;
        }
      }

      if (allocations.length > 0) {
        const distRes = await circularFetch(
          `/admin/circulars/${cid}/districts`,
          {
            method: "PUT",
            body: JSON.stringify({
              allocations: allocations.map((a) => ({
                districtId: a.districtId,
                seats: Number(a.seats || 0),
                waitlistSeats: Number(a.waitlistSeats || 0),
                venue: a.venue?.trim() || undefined,
                coordinatorName: a.coordinatorName?.trim() || undefined,
                coordinatorMobile: a.coordinatorMobile?.trim() || undefined,
                status: a.status || "OPEN",
              })),
            }),
          },
        );
        if (!distRes.ok) {
          const dErr = await distRes.json().catch(() => ({}));
          setError(dErr?.message || "জেলা আসন সংরক্ষণে সমস্যা হয়েছে।");
          return null;
        }
      }

      setDirty(false);
      setSuccessMsg("খসড়া সফলভাবে সংরক্ষিত হয়েছে।");
      return cid;
    } catch {
      setError("সংরক্ষণের সময় সার্ভার ত্রুটি ঘটেছে।");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    const cid = await saveDraft();
    if (!cid) return;
    setBusy(true);
    setError(null);
    try {
      const res = await circularFetch(`/admin/circulars/${cid}/publish`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "সার্কুলার প্রকাশ করা যায়নি।");
      } else {
        setPublishConfirmOpen(false);
        setSuccessMsg("সার্কুলার সফলভাবে প্রকাশিত হয়েছে এবং নোটিশ তৈরি হয়েছে!");
        router.push(`/admin/circulars/${cid}`);
      }
    } catch {
      setError("প্রকাশের সময় নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setBusy(false);
    }
  };

  if (!perms.loading && !perms.canManage) {
    return (
      <div className="p-6">
        <EmptyState
          title="অনুমতি নেই"
          description="সার্কুলার তৈরি বা সম্পাদনা করার অনুমতি আপনার নেই।"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SectionHeader
          align="left"
          title={mode === "create" ? "নতুন সার্কুলার উইজার্ড" : "সার্কুলার সম্পাদনা"}
          subtitle="ধাপে ধাপে তথ্য পূরণ করে জেলাভিত্তিক ইমাম প্রশিক্ষণ সার্কুলার প্রকাশ করুন"
        />
        <Link href="/admin/circulars">
          <Button variant="outline" size="sm">
            তালিকায় ফিরুন
          </Button>
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {successMsg}
        </div>
      )}

      {/* Stepper */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
              step === idx
                ? "border-[#007A3D] bg-[#EBF5EF] text-[#005C2E]"
                : "border-slate-200 bg-white text-[#3F564C] hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Step 1: Basic Info + Rich Text + PDF + Ticker + Subjects */}
      {step === 0 && (
        <Card className="p-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                সার্কুলারের শিরোনাম *
              </label>
              <Input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (mode === "create" && !savedId) {
                    setSlug(toSlug(e.target.value));
                  }
                  markDirty();
                }}
                placeholder="যেমন: জাতীয় ইমাম প্রশিক্ষণ সার্কুলার ২০২৬"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                বিজ্ঞপ্তি নম্বর *
              </label>
              <Input
                value={circularNo}
                onChange={(e) => {
                  setCircularNo(e.target.value);
                  markDirty();
                }}
                placeholder="যেমন: আস-সুন্নাহ/ইমাম/২০২৬/০১"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                URL স্লাগ (Slug) *
              </label>
              <Input
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  markDirty();
                }}
                placeholder="imam-training-2026"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                প্রশিক্ষণ ভেন্যু
              </label>
              <Input
                aria-label="প্রশিক্ষণ ভেন্যু"
                value={venue}
                onChange={(e) => {
                  setVenue(e.target.value);
                  markDirty();
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                প্রশিক্ষণ শুরু
              </label>
              <Input
                type="datetime-local"
                aria-label="প্রশিক্ষণ শুরু"
                value={scheduleStart}
                onChange={(e) => {
                  setScheduleStart(e.target.value);
                  markDirty();
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                প্রশিক্ষণ শেষ
              </label>
              <Input
                type="datetime-local"
                aria-label="প্রশিক্ষণ শেষ"
                value={scheduleEnd}
                onChange={(e) => {
                  setScheduleEnd(e.target.value);
                  markDirty();
                }}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
              সংক্ষিপ্ত বিবরণ (Summary) *
            </label>
            <Textarea
              rows={2}
              value={summary}
              onChange={(e) => {
                setSummary(e.target.value);
                markDirty();
              }}
              placeholder="সার্কুলারের মূল সারসংক্ষেপ লিখুন..."
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
              বিস্তারিত বিবরণ (Sanitized Rich-Text Editor)
            </label>
            <div className="mb-2 flex flex-wrap gap-1 rounded-t-lg border border-b-0 border-slate-200 bg-slate-50 p-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyFormat("bold")}
              >
                B
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyFormat("italic")}
              >
                I
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyFormat("insertUnorderedList")}
              >
                তালিকা
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyFormat("formatBlock", "H3")}
              >
                শিরোনাম
              </Button>
            </div>
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              aria-label="বিস্তারিত বিবরণ এডিটর"
              onInput={(e) => {
                setBody(e.currentTarget.innerHTML);
                markDirty();
              }}
              dangerouslySetInnerHTML={{ __html: sanitizeHtmlPreview(body) }}
              className="min-h-[140px] rounded-b-lg border border-slate-200 bg-white p-3 text-sm text-[#0F2920] focus:outline-none focus:ring-2 focus:ring-[#007A3D]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                অফিশিয়াল PDF আপলোড (সর্বোচ্চ ৫ মেগাবাইট, .pdf)
              </label>
              <input
                type="file"
                aria-label="অফিশিয়াল PDF আপলোড"
                accept="application/pdf"
                onChange={handlePdfUpload}
                className="block w-full text-xs text-[#3F564C]"
              />
              {pdfFileName && (
                <p className="mt-1 text-xs text-emerald-700">
                  নির্বাচিত ফাইল: {pdfFileName}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                অথবা অফিশিয়াল PDF URL (ঐচ্ছিক)
              </label>
              <Input
                value={pdfUrl.startsWith("data:") ? "" : pdfUrl}
                onChange={(e) => {
                  setPdfUrl(e.target.value);
                  markDirty();
                }}
                placeholder="https://..."
              />
            </div>
          </div>

          {/* Ticker Settings */}
          <div className="rounded-lg border border-slate-200 bg-[#FAF7F1] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-[#0F2920]">
                  ব্রেকিং নিউজ টিকারে দেখান (R2)
                </p>
                <p className="text-xs text-[#3F564C]">
                  হোম পেজ ও সার্কুলার পাতার শীর্ষে স্ক্রলিং টিকার হিসেবে দেখাবে
                </p>
              </div>
              <Switch
                label="টিকার সক্রিয়"
                checked={showInTicker}
                onChange={(checked) => {
                  setShowInTicker(checked);
                  markDirty();
                }}
              />
            </div>
            {showInTicker && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="md:col-span-2">
                  <Input
                    placeholder="কাস্টম টিকার টেক্সট (খালি রাখলে শিরোনাম ব্যবহার হবে)"
                    value={tickerText}
                    onChange={(e) => {
                      setTickerText(e.target.value);
                      markDirty();
                    }}
                  />
                </div>
                <Input
                  type="number"
                  placeholder="অগ্রাধিকার (Priority)"
                  value={tickerPriority}
                  onChange={(e) => {
                    setTickerPriority(e.target.value);
                    markDirty();
                  }}
                />
              </div>
            )}
          </div>

          {/* Training Subjects (R4) */}
          <div className="rounded-lg border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#0F2920]">
                  প্রশিক্ষণ বিষয়সমূহ (ঐচ্ছিক — R4)
                </p>
                <p className="text-xs text-[#3F564C]">
                  আবেদনকারী যেসব বিষয়ে আবেদন করতে পারবে
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Checkbox
                  label="একাধিক বিষয় নির্বাচনের অনুমতি"
                  checked={allowMultipleSubjects}
                  onChange={(e) => {
                    setAllowMultipleSubjects(e.target.checked);
                    markDirty();
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addSubject}
                >
                  + বিষয় যোগ করুন
                </Button>
              </div>
            </div>
            {subjects.map((sub, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 md:grid-cols-4">
                <Input
                  placeholder="কোড (যেমন KHUTBA)"
                  value={sub.code}
                  onChange={(e) => {
                    const next = [...subjects];
                    next[idx] = { ...sub, code: e.target.value };
                    setSubjects(next);
                    markDirty();
                  }}
                />
                <Input
                  placeholder="বাংলা নাম (যেমন খুতবা প্রদান)"
                  value={sub.titleBn}
                  onChange={(e) => {
                    const next = [...subjects];
                    next[idx] = { ...sub, titleBn: e.target.value };
                    setSubjects(next);
                    markDirty();
                  }}
                />
                <Input
                  type="number"
                  placeholder="আসন (ঐচ্ছিক)"
                  value={sub.seats ?? ""}
                  onChange={(e) => {
                    const next = [...subjects];
                    next[idx] = {
                      ...sub,
                      seats: e.target.value ? Number(e.target.value) : null,
                    };
                    setSubjects(next);
                    markDirty();
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    setSubjects(subjects.filter((_, i) => i !== idx));
                    markDirty();
                  }}
                >
                  মুছুন
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Step 2: Eligibility & Rules */}
      {step === 1 && (
        <Card className="p-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                আবেদন শুরু (Asia/Dhaka) *
              </label>
              <Input
                type="datetime-local"
                aria-label="আবেদন শুরু"
                value={applicationWindowStart}
                onChange={(e) => {
                  setApplicationWindowStart(e.target.value);
                  markDirty();
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F2920]">
                আবেদন শেষ (Asia/Dhaka) *
              </label>
              <Input
                type="datetime-local"
                aria-label="আবেদন শেষ"
                value={applicationWindowEnd}
                onChange={(e) => {
                  setApplicationWindowEnd(e.target.value);
                  markDirty();
                }}
              />
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 p-4">
            <Checkbox
              label="যোগ্যতা: শুধুমাত্র ইমাম ক্যাটাগরি (Category: IMAM)"
              checked={imamOnly}
              onChange={(e) => {
                setImamOnly(e.target.checked);
                markDirty();
              }}
            />
            <Checkbox
              label="আবেদনকারীর প্রোফাইল জেলা এবং নির্বাচিত জেলা মিলতে হবে"
              checked={requireProfileDistrictMatch}
              onChange={(e) => {
                setRequireProfileDistrictMatch(e.target.checked);
                markDirty();
              }}
            />
            <Checkbox
              label="ভিন্ন জেলার আবেদন অ্যাডমিন রিভিউ কিউতে অনুমতি দিন"
              checked={allowCrossDistrictWithReview}
              onChange={(e) => {
                setAllowCrossDistrictWithReview(e.target.checked);
                markDirty();
              }}
            />
            <Checkbox
              label="আসন পূর্ণ হলে অপেক্ষমাণ তালিকা (Waitlist) চালু রাখুন"
              checked={allowWaitlist}
              onChange={(e) => {
                setAllowWaitlist(e.target.checked);
                markDirty();
              }}
            />
            <Checkbox
              label="পাবলিক বোর্ডে জেলার আবেদন সংখ্যা প্রদর্শন করুন"
              checked={showCounts}
              onChange={(e) => {
                setShowCounts(e.target.checked);
                markDirty();
              }}
            />
          </div>
        </Card>
      )}

      {/* Step 3: District Allocation Table */}
      {step === 2 && (
        <Card className="p-6 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 items-center gap-2">
              <Select
                aria-label="জেলা নির্বাচন করুন"
                value={selectedPickDistrict}
                onChange={(e) => setSelectedPickDistrict(e.target.value)}
              >
                <option value="">জেলা নির্বাচন করুন...</option>
                {allDistricts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nameBn || d.name} ({d.name})
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={addPickedDistrict}
              >
                যোগ করুন
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addAllDistricts}
              >
                সব জেলা যোগ করুন
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setCsvErrors([]);
                  setCsvModalOpen(true);
                }}
              >
                CSV পেস্ট / ইমপোর্ট
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b bg-[#FAF7F1] text-left text-[#0F2920]">
                  <th className="p-2">জেলা</th>
                  <th className="p-2">আসন</th>
                  <th className="p-2">অপেক্ষমাণ</th>
                  <th className="p-2">ভেন্যু</th>
                  <th className="p-2">সমন্বয়কারী</th>
                  <th className="p-2">অবস্থা</th>
                  <th className="p-2">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody>
                {allocations.map((alloc, idx) => (
                  <tr key={alloc.districtId} className="border-b">
                    <td className="p-2 font-medium">
                      {alloc.district?.nameBn ||
                        alloc.district?.name ||
                        alloc.districtId}
                    </td>
                    <td className="p-2 w-24">
                      <Input
                        type="number"
                        value={alloc.seats}
                        onChange={(e) => {
                          const next = [...allocations];
                          next[idx] = {
                            ...alloc,
                            seats: Number(e.target.value || 0),
                          };
                          setAllocations(next);
                          markDirty();
                        }}
                      />
                    </td>
                    <td className="p-2 w-24">
                      <Input
                        type="number"
                        value={alloc.waitlistSeats ?? 0}
                        onChange={(e) => {
                          const next = [...allocations];
                          next[idx] = {
                            ...alloc,
                            waitlistSeats: Number(e.target.value || 0),
                          };
                          setAllocations(next);
                          markDirty();
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        placeholder="ভেন্যু"
                        value={alloc.venue || ""}
                        onChange={(e) => {
                          const next = [...allocations];
                          next[idx] = { ...alloc, venue: e.target.value };
                          setAllocations(next);
                          markDirty();
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        placeholder="নাম"
                        value={alloc.coordinatorName || ""}
                        onChange={(e) => {
                          const next = [...allocations];
                          next[idx] = {
                            ...alloc,
                            coordinatorName: e.target.value,
                          };
                          setAllocations(next);
                          markDirty();
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <Select
                        value={alloc.status || "OPEN"}
                        onChange={(e) => {
                          const next = [...allocations];
                          next[idx] = {
                            ...alloc,
                            status: e.target.value as "OPEN" | "CLOSED",
                          };
                          setAllocations(next);
                          markDirty();
                        }}
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="CLOSED">CLOSED</option>
                      </Select>
                    </td>
                    <td className="p-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          setAllocations(
                            allocations.filter((_, i) => i !== idx),
                          );
                          markDirty();
                        }}
                      >
                        বাদ দিন
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#EBF5EF] font-bold text-[#005C2E]">
                  <td className="p-2">
                    সর্বমোট ({toBnDigits(totals.count)} জেলা)
                  </td>
                  <td className="p-2">{toBnDigits(totals.seats)}</td>
                  <td className="p-2">{toBnDigits(totals.waitlist)}</td>
                  <td colSpan={4} className="p-2" />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}

      {/* Step 4: Application Form */}
      {step === 3 && (
        <Card className="p-6 space-y-4">
          <h3 className="text-base font-bold text-[#0F2920]">
            আবেদন ফর্ম সংযুক্তি (Imam Training Application)
          </h3>
          <p className="text-sm text-[#3F564C]">
            সার্কুলার তৈরি হলে স্বয়ংক্রিয়ভাবে ডিফল্ট &ldquo;Imam Training
            Application&rdquo; ফর্ম টেমপ্লেট যুক্ত হয়। অতিরিক্ত প্রশ্ন যোগ করতে বিদ্যমান
            ফর্ম বিল্ডার ব্যবহার করুন।
          </p>
          {savedEventId ? (
            <Link href={`/admin/events/${savedEventId}`}>
              <Button variant="primary" size="sm">
                ফর্ম বিল্ডারে খুলুন
              </Button>
            </Link>
          ) : (
            <p className="text-xs text-amber-700">
              প্রথমে খসড়া সংরক্ষণ করলে এই সার্কুলারের ফর্ম বিল্ডার লিংক সক্রিয় হবে।
            </p>
          )}
        </Card>
      )}

      {/* Step 5: Review & Publish */}
      {step === 4 && (
        <Card className="p-6 space-y-5">
          <div className="space-y-2">
            <h3 className="text-base font-bold text-[#0F2920]">
              প্রকাশ-পূর্ব চেকলিস্ট
            </h3>
            {checklist.map((c) => (
              <div key={c.label} className="flex items-center gap-2 text-sm">
                <Badge variant={c.ok ? "success" : "error"}>
                  {c.ok ? "সম্পন্ন" : "বাকি"}
                </Badge>
                <span>{c.label}</span>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-slate-200 bg-[#FAF7F1] p-4 space-y-2">
            <p className="text-xs font-semibold text-[#005C2E]">
              পাবলিক পাতার প্রিভিউ
            </p>
            <h4 className="text-lg font-bold text-[#0F2920]">
              {title || "(শিরোনাম নেই)"}
            </h4>
            <p className="text-xs text-[#3F564C]">
              বিজ্ঞপ্তি নং: {circularNo || "-"}
            </p>
            <p className="text-sm text-[#0F2920]">{summary}</p>
            <div
              className="prose prose-sm max-w-none text-xs text-[#3F564C]"
              dangerouslySetInnerHTML={{ __html: sanitizeHtmlPreview(body) }}
            />
            {savedSlug && (
              <p className="text-xs text-[#005C2E]">
                PDF লিংক: <code>/api/circulars/{savedSlug}/pdf</code>
              </p>
            )}
          </div>
        </Card>
      )}

      {/* Footer Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={step === 0 || busy}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            পূর্ববর্তী ধাপ
          </Button>
          {step < STEPS.length - 1 && (
            <Button
              type="button"
              variant="primary"
              disabled={busy}
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            >
              পরবর্তী ধাপ
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={saveDraft}
          >
            {busy ? "সংরক্ষণ হচ্ছে..." : "খসড়া সংরক্ষণ করুন"}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={busy || checklist.some((c) => !c.ok)}
            onClick={() => setPublishConfirmOpen(true)}
          >
            প্রকাশ করুন
          </Button>
        </div>
      </div>

      {/* CSV Import Modal */}
      <Modal
        isOpen={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="CSV থেকে জেলা আসন ইমপোর্ট"
      >
        <p className="mb-2 text-xs text-[#3F564C]">
          প্রতি সারিতে লিখুন:{" "}
          <code>district, seats, venue, date, coordinator</code>
        </p>
        <Textarea
          rows={6}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={
            "Dhaka, 50, আস-সুন্নাহ কেন্দ্র, 2026-12-20, মাওলানা করিম\nCumilla, 30, কুমিল্লা কেন্দ্র, 2026-12-22, মাওলানা রহিম"
          }
        />
        {csvErrors.length > 0 && (
          <div className="mt-2 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-800 space-y-1">
            {csvErrors.map((err, i) => (
              <div key={i}>{err}</div>
            ))}
          </div>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCsvModalOpen(false)}
          >
            বাতিল
          </Button>
          <Button variant="primary" size="sm" onClick={handleImportCsv}>
            ইমপোর্ট করুন
          </Button>
        </div>
      </Modal>

      {/* Publish Confirmation Modal */}
      <Modal
        isOpen={publishConfirmOpen}
        onClose={() => !busy && setPublishConfirmOpen(false)}
        title="সার্কুলার প্রকাশ নিশ্চিতকরণ"
      >
        <p className="text-sm text-[#3F564C]">
          প্রকাশ করলে ওয়েবসাইটে সার্কুলারটি দৃশ্যমান হবে এবং স্বয়ংক্রিয়ভাবে একটি নোটিশ
          তৈরি হবে। আপনি কি নিশ্চিত?
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => setPublishConfirmOpen(false)}
          >
            বাতিল
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={handlePublish}
          >
            {busy ? "প্রকাশ হচ্ছে..." : "হ্যাঁ, প্রকাশ করুন"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
