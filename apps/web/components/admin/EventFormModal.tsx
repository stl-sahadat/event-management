"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Button, Input, Modal, Select, Textarea, Badge } from "@/components/ui";
import { getCsrfToken } from "@/lib/csrf";

export interface EventFormRecord {
  id?: string;
  title: string;
  type: string;
  objective: string;
  scheduleStart: string;
  scheduleEnd: string;
  venue: string;
  duration: string;
  eligibility: string;
  content: string;
  seats: number;
  applicationWindowStart: string;
  applicationWindowEnd: string;
  instructions: string;
  bannerUrl?: string | null;
  state?: string;
  isOnline?: boolean;
  meetingUrl?: string | null;
  reportText?: string | null;
  recordingNotes?: string | null;
  trainers?: { id: string; name: string }[];
  albums?: { id: string; title: string }[];
  videos?: { id?: string; title?: string | null; url: string }[];
}

interface TrainerOption {
  id: string;
  name: string;
}

interface AlbumOption {
  id: string;
  title: string;
}

interface EventFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialEvent?: EventFormRecord | null;
  onSaved: (saved: EventFormRecord) => void;
}

function toLocalDateTimeInput(val?: string | Date | null): string {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  // Format in Asia/Dhaka (+06:00) for datetime-local input
  const dhakaMs = d.getTime() + 6 * 60 * 60 * 1000;
  return new Date(dhakaMs).toISOString().slice(0, 16);
}

function fromDhakaInputToIso(val: string): string {
  if (!val) return "";
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(val)) return new Date(val).toISOString();
  return new Date(`${val}:00+06:00`).toISOString();
}

export default function EventFormModal({
  isOpen,
  onClose,
  initialEvent,
  onSaved,
}: EventFormModalProps) {
  const isEditing = Boolean(initialEvent?.id);
  const isCompletedOrArchived =
    initialEvent?.state === "COMPLETED" || initialEvent?.state === "ARCHIVED";

  const [title, setTitle] = useState("");
  const [type, setType] = useState("OFFLINE");
  const [objective, setObjective] = useState("");
  const [scheduleStart, setScheduleStart] = useState("");
  const [scheduleEnd, setScheduleEnd] = useState("");
  const [venue, setVenue] = useState("");
  const [duration, setDuration] = useState("");
  const [eligibility, setEligibility] = useState("");
  const [content, setContent] = useState("");
  const [seats, setSeats] = useState("100");
  const [applicationWindowStart, setApplicationWindowStart] = useState("");
  const [applicationWindowEnd, setApplicationWindowEnd] = useState("");
  const [instructions, setInstructions] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [reportText, setReportText] = useState("");
  const [recordingNotes, setRecordingNotes] = useState("");
  const [trainerIds, setTrainerIds] = useState<string[]>([]);
  const [albumIds, setAlbumIds] = useState<string[]>([]);
  const [videoUrls, setVideoUrls] = useState<{ title: string; url: string }[]>(
    [],
  );

  const [trainersList, setTrainersList] = useState<TrainerOption[]>([]);
  const [albumsList, setAlbumsList] = useState<AlbumOption[]>([]);

  const [previewMode, setPreviewMode] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetch("/api/trainers?limit=100")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        const arr = Array.isArray(d) ? d : d?.data || d?.items || [];
        setTrainersList(arr);
      })
      .catch(() => {});

    fetch("/api/gallery/albums?limit=100")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        const arr = Array.isArray(d) ? d : d?.data || d?.items || [];
        setAlbumsList(arr);
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setPreviewMode(false);
    setConfirmPublishOpen(false);
    setErrors({});
    setServerError(null);
    setIsDirty(false);

    if (initialEvent) {
      setTitle(initialEvent.title || "");
      setType(initialEvent.type || "OFFLINE");
      setObjective(initialEvent.objective || "");
      setScheduleStart(toLocalDateTimeInput(initialEvent.scheduleStart));
      setScheduleEnd(toLocalDateTimeInput(initialEvent.scheduleEnd));
      setVenue(initialEvent.venue || "");
      setDuration(initialEvent.duration || "");
      setEligibility(initialEvent.eligibility || "");
      setContent(initialEvent.content || "");
      setSeats(String(initialEvent.seats ?? 100));
      setApplicationWindowStart(
        toLocalDateTimeInput(initialEvent.applicationWindowStart),
      );
      setApplicationWindowEnd(
        toLocalDateTimeInput(initialEvent.applicationWindowEnd),
      );
      setInstructions(initialEvent.instructions || "");
      setBannerUrl(initialEvent.bannerUrl || "");
      setMeetingUrl(initialEvent.meetingUrl || "");
      setReportText(initialEvent.reportText || "");
      setRecordingNotes(initialEvent.recordingNotes || "");
      setTrainerIds((initialEvent.trainers || []).map((t) => t.id));
      setAlbumIds((initialEvent.albums || []).map((a) => a.id));
      setVideoUrls(
        (initialEvent.videos || []).map((v) => ({
          title: v.title || "",
          url: v.url,
        })),
      );
    } else {
      setTitle("");
      setType("OFFLINE");
      setObjective("");
      setScheduleStart("");
      setScheduleEnd("");
      setVenue("");
      setDuration("");
      setEligibility("");
      setContent("");
      setSeats("100");
      setApplicationWindowStart("");
      setApplicationWindowEnd("");
      setInstructions("");
      setBannerUrl("");
      setMeetingUrl("");
      setReportText("");
      setRecordingNotes("");
      setTrainerIds([]);
      setAlbumIds([]);
      setVideoUrls([]);
    }
  }, [isOpen, initialEvent]);

  // Warn on browser tab close / reload when there are unsaved changes
  useEffect(() => {
    if (!isOpen || !isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isOpen, isDirty]);

  const handleRequestClose = () => {
    if (
      isDirty &&
      typeof window !== "undefined" &&
      !window.confirm(
        "আপনার অসংরক্ষিত পরিবর্তন রয়েছে। আপনি কি নিশ্চিত যে ফর্মটি বন্ধ করতে চান?",
      )
    ) {
      return;
    }
    setIsDirty(false);
    onClose();
  };

  const markDirty = <T,>(setter: React.Dispatch<React.SetStateAction<T>>) => {
    return (val: T) => {
      setIsDirty(true);
      setter(val);
    };
  };

  const validate = (): boolean => {
    if (isCompletedOrArchived) return true;
    const nextErrors: Record<string, string> = {};
    if (!title.trim()) nextErrors.title = "ইভেন্টের শিরোনাম আবশ্যক";
    if (!objective.trim()) nextErrors.objective = "ইভেন্টের উদ্দেশ্য আবশ্যক";
    if (!scheduleStart) nextErrors.scheduleStart = "শুরুর সময় আবশ্যক";
    if (!scheduleEnd) nextErrors.scheduleEnd = "সমাপ্তির সময় আবশ্যক";
    if (scheduleStart && scheduleEnd) {
      const s = new Date(fromDhakaInputToIso(scheduleStart)).getTime();
      const e = new Date(fromDhakaInputToIso(scheduleEnd)).getTime();
      if (e <= s) {
        nextErrors.scheduleEnd = "সমাপ্তির সময় শুরুর সময়ের পরে হতে হবে";
      }
    }
    if (!venue.trim()) nextErrors.venue = "ভেন্যু/স্থান আবশ্যক";
    if (!duration.trim()) nextErrors.duration = "সময়কাল আবশ্যক";
    if (!eligibility.trim()) nextErrors.eligibility = "যোগ্যতা ও শর্তাবলি আবশ্যক";
    if (!content.trim()) nextErrors.content = "বিস্তারিত বিবরণ আবশ্যক";
    const parsedSeats = Number(seats);
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      nextErrors.seats = "আসন সংখ্যা কমপক্ষে ১ হতে হবে";
    }
    if (!applicationWindowStart)
      nextErrors.applicationWindowStart = "আবেদন শুরুর সময় আবশ্যক";
    if (!applicationWindowEnd)
      nextErrors.applicationWindowEnd = "আবেদনের শেষ সময় আবশ্যক";
    if (applicationWindowStart && applicationWindowEnd) {
      const ws = new Date(
        fromDhakaInputToIso(applicationWindowStart),
      ).getTime();
      const we = new Date(fromDhakaInputToIso(applicationWindowEnd)).getTime();
      if (we <= ws) {
        nextErrors.applicationWindowEnd =
          "আবেদনের শেষ সময় শুরুর সময়ের পরে হতে হবে";
      }
    }
    if (!instructions.trim()) nextErrors.instructions = "নির্দেশনা আবশ্যক";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleBannerFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setServerError(null);

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrors((prev) => ({
        ...prev,
        bannerUrl: "শুধুমাত্র JPEG, PNG বা WebP ছবি আপলোড করা যাবে",
      }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        bannerUrl: "ব্যানার ছবির আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে",
      }));
      return;
    }

    setUploadingBanner(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("ফাইল পড়া যায়নি"));
        reader.readAsDataURL(file);
      });

      const csrf = getCsrfToken();
      const res = await fetch("/api/events/banner-upload", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "x-csrf-token": csrf } : {}),
        },
        body: JSON.stringify({ data: dataUrl }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || "ব্যানার আপলোড ব্যর্থ হয়েছে");
      }
      const uploaded = await res.json();
      setBannerUrl(uploaded.url);
      setIsDirty(true);
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy.bannerUrl;
        return copy;
      });
    } catch (err: unknown) {
      setErrors((prev) => ({
        ...prev,
        bannerUrl:
          err instanceof Error ? err.message : "ব্যানার আপলোড ব্যর্থ হয়েছে",
      }));
    } finally {
      setUploadingBanner(false);
    }
  };

  const buildPayload = () => {
    if (isCompletedOrArchived) {
      return {
        reportText: reportText || null,
        recordingNotes: recordingNotes || null,
      };
    }

    const cleanVideos = videoUrls.filter((v) => v.url.trim());
    return {
      title: title.trim(),
      type,
      isOnline: type === "ONLINE",
      objective: objective.trim(),
      scheduleStart: fromDhakaInputToIso(scheduleStart),
      scheduleEnd: fromDhakaInputToIso(scheduleEnd),
      venue: venue.trim(),
      duration: duration.trim(),
      eligibility: eligibility.trim(),
      content: content.trim(),
      seats: Number(seats),
      applicationWindowStart: fromDhakaInputToIso(applicationWindowStart),
      applicationWindowEnd: fromDhakaInputToIso(applicationWindowEnd),
      instructions: instructions.trim(),
      bannerUrl: bannerUrl.trim() || null,
      meetingUrl: meetingUrl.trim() || null,
      reportText: reportText.trim() || null,
      recordingNotes: recordingNotes.trim() || null,
      trainerIds,
      albumIds,
      videoUrls: cleanVideos,
    };
  };

  const saveEvent = async (andPublish: boolean) => {
    setServerError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      const csrf = getCsrfToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(csrf ? { "x-csrf-token": csrf } : {}),
      };

      const url = isEditing ? `/api/events/${initialEvent!.id}` : "/api/events";
      const method = isEditing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        credentials: "include",
        headers,
        body: JSON.stringify(buildPayload()),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = Array.isArray(body?.message)
          ? body.message.join(", ")
          : body?.message || "ইভেন্ট সংরক্ষণ ব্যর্থ হয়েছে";
        throw new Error(msg);
      }

      let finalEvent = body;
      if (andPublish && body?.id) {
        const pubRes = await fetch(`/api/events/${body.id}/publish`, {
          method: "POST",
          credentials: "include",
          headers,
        });
        if (!pubRes.ok) {
          const pubErr = await pubRes.json().catch(() => ({}));
          throw new Error(pubErr?.message || "ইভেন্ট প্রকাশ ব্যর্থ হয়েছে");
        }
        finalEvent = await pubRes.json();
      }

      setIsDirty(false);
      setConfirmPublishOpen(false);
      onSaved(finalEvent);
      onClose();
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : "সংরক্ষণে ত্রুটি ঘটেছে");
    } finally {
      setSaving(false);
    }
  };

  const selectedTrainerNames = useMemo(
    () =>
      trainersList.filter((t) => trainerIds.includes(t.id)).map((t) => t.name),
    [trainersList, trainerIds],
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleRequestClose}
      size="xl"
      data-testid="event-form-modal"
      title={
        <div className="flex items-center justify-between gap-3 pr-6">
          <span>
            {isEditing ? "ইভেন্ট সম্পাদনা করুন" : "নতুন ইভেন্ট তৈরি করুন (খসড়া)"}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setPreviewMode((p) => !p)}
            data-testid="toggle-event-preview"
          >
            {previewMode ? "সম্পাদনায় ফিরুন" : "প্রিভিউ দেখুন"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        {isCompletedOrArchived && (
          <div className="p-3 rounded-lg bg-[#FEF3C7] border border-[#B45309]/25 text-xs text-[#92400E]">
            এই ইভেন্টটি সম্পন্ন বা বাতিলকৃত। শুধুমাত্র প্রতিবেদন ও নোট সম্পাদনা করা যাবে।
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]"
          >
            {serverError}
          </div>
        )}

        {previewMode ? (
          <div
            data-testid="event-preview-panel"
            className="space-y-4 p-5 rounded-xl border border-[#0F2920]/15 bg-[#FAF7F1]"
          >
            <div className="flex items-center justify-between gap-2">
              <Badge variant="success" size="sm">
                {type}
              </Badge>
              <span className="text-xs text-[#3F564C]">
                আসন: {seats || "0"}
              </span>
            </div>
            {bannerUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={bannerUrl}
                alt={title || "ব্যানার প্রিভিউ"}
                className="w-full h-44 object-cover rounded-lg border border-[#0F2920]/10"
              />
            )}
            <h3 className="text-lg font-bold text-[#0F2920]">
              {title || "শিরোনামহীন ইভেন্ট"}
            </h3>
            <p className="text-xs text-[#264A3D]">{objective}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#3F564C]">
              <div>স্থান: {venue || "-"}</div>
              <div>সময়কাল: {duration || "-"}</div>
              <div>শুরু (ঢাকা): {scheduleStart || "-"}</div>
              <div>শেষ (ঢাকা): {scheduleEnd || "-"}</div>
            </div>
            <div className="text-xs text-[#0F2920] whitespace-pre-line">
              {content}
            </div>
            {selectedTrainerNames.length > 0 && (
              <div className="text-xs text-[#264A3D]">
                প্রশিক্ষকবৃন্দ: {selectedTrainerNames.join(", ")}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <Input
                  label="ইভেন্টের শিরোনাম *"
                  value={title}
                  onChange={(e) => markDirty(setTitle)(e.target.value)}
                  disabled={isCompletedOrArchived}
                  error={errors.title}
                  data-testid="event-input-title"
                />
              </div>
              <Select
                label="ইভেন্টের ধরন *"
                value={type}
                onChange={(e) => markDirty(setType)(e.target.value)}
                disabled={isCompletedOrArchived}
                options={[
                  { label: "অফলাইন (OFFLINE)", value: "OFFLINE" },
                  { label: "অনলাইন (ONLINE)", value: "ONLINE" },
                  { label: "হাইব্রিড (HYBRID)", value: "HYBRID" },
                ]}
                data-testid="event-input-type"
              />
            </div>

            <Textarea
              label="উদ্দেশ্য (Objective) *"
              value={objective}
              onChange={(e) => markDirty(setObjective)(e.target.value)}
              disabled={isCompletedOrArchived}
              error={errors.objective}
              rows={2}
              data-testid="event-input-objective"
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                type="datetime-local"
                label="শুরুর সময় (Asia/Dhaka) *"
                value={scheduleStart}
                onChange={(e) => markDirty(setScheduleStart)(e.target.value)}
                disabled={isCompletedOrArchived}
                error={errors.scheduleStart}
                data-testid="event-input-start"
              />
              <Input
                type="datetime-local"
                label="সমাপ্তির সময় (Asia/Dhaka) *"
                value={scheduleEnd}
                onChange={(e) => markDirty(setScheduleEnd)(e.target.value)}
                disabled={isCompletedOrArchived}
                error={errors.scheduleEnd}
                data-testid="event-input-end"
              />
              <Input
                type="datetime-local"
                label="আবেদন শুরু (Asia/Dhaka) *"
                value={applicationWindowStart}
                onChange={(e) =>
                  markDirty(setApplicationWindowStart)(e.target.value)
                }
                disabled={isCompletedOrArchived}
                error={errors.applicationWindowStart}
                data-testid="event-input-win-start"
              />
              <Input
                type="datetime-local"
                label="আবেদনের শেষ সময় (Asia/Dhaka) *"
                value={applicationWindowEnd}
                onChange={(e) =>
                  markDirty(setApplicationWindowEnd)(e.target.value)
                }
                disabled={isCompletedOrArchived}
                error={errors.applicationWindowEnd}
                data-testid="event-input-win-end"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Input
                label="ভেন্যু / স্থান *"
                value={venue}
                onChange={(e) => markDirty(setVenue)(e.target.value)}
                disabled={isCompletedOrArchived}
                error={errors.venue}
                data-testid="event-input-venue"
              />
              <Input
                label="সময়কাল (Duration) *"
                value={duration}
                onChange={(e) => markDirty(setDuration)(e.target.value)}
                disabled={isCompletedOrArchived}
                error={errors.duration}
                placeholder="যেমন: ৩ ঘণ্টা / ২ দিন"
                data-testid="event-input-duration"
              />
              <Input
                type="number"
                min={1}
                label="আসন সংখ্যা (Seats) *"
                value={seats}
                onChange={(e) => markDirty(setSeats)(e.target.value)}
                disabled={isCompletedOrArchived}
                error={errors.seats}
                data-testid="event-input-seats"
              />
            </div>

            {type === "ONLINE" && (
              <Input
                label="অনলাইন মিটিং লিংক (ঐচ্ছিক, HTTPS)"
                value={meetingUrl}
                onChange={(e) => markDirty(setMeetingUrl)(e.target.value)}
                disabled={isCompletedOrArchived}
                placeholder="https://zoom.us/j/..."
                data-testid="event-input-meeting-url"
              />
            )}

            <Textarea
              label="যোগ্যতা ও শর্তাবলি *"
              value={eligibility}
              onChange={(e) => markDirty(setEligibility)(e.target.value)}
              disabled={isCompletedOrArchived}
              error={errors.eligibility}
              rows={2}
              data-testid="event-input-eligibility"
            />

            <Textarea
              label="বিস্তারিত বিবরণ (Content) *"
              value={content}
              onChange={(e) => markDirty(setContent)(e.target.value)}
              disabled={isCompletedOrArchived}
              error={errors.content}
              rows={3}
              data-testid="event-input-content"
            />

            <Textarea
              label="অংশগ্রহণকারীদের নির্দেশনা *"
              value={instructions}
              onChange={(e) => markDirty(setInstructions)(e.target.value)}
              disabled={isCompletedOrArchived}
              error={errors.instructions}
              rows={2}
              data-testid="event-input-instructions"
            />

            {/* Banner Image Upload */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F2920]">
                ব্যানার ছবি আপলোড (JPEG/PNG/WebP, সর্বোচ্চ ৫MB)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleBannerFileChange}
                  disabled={isCompletedOrArchived || uploadingBanner}
                  className="text-xs text-[#3F564C]"
                  data-testid="event-input-banner-file"
                />
                {uploadingBanner && (
                  <span className="text-xs text-[#007A3D]">আপলোড হচ্ছে...</span>
                )}
              </div>
              {errors.bannerUrl && (
                <p className="text-xs text-[#991B1B]">{errors.bannerUrl}</p>
              )}
              {bannerUrl && (
                <p className="text-[11px] text-[#005C2E] truncate">
                  আপলোডকৃত ব্যানার: {bannerUrl}
                </p>
              )}
            </div>

            {/* Trainers Picker */}
            {trainersList.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F2920]">
                  প্রশিক্ষক নির্বাচন
                </label>
                <div className="flex flex-wrap gap-2">
                  {trainersList.map((tr) => {
                    const checked = trainerIds.includes(tr.id);
                    return (
                      <label
                        key={tr.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? "bg-[#EBF5EF] border-[#007A3D] text-[#005C2E]"
                            : "bg-[#FAF7F1] border-[#0F2920]/15 text-[#264A3D]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isCompletedOrArchived}
                          onChange={() => {
                            setIsDirty(true);
                            setTrainerIds((prev) =>
                              prev.includes(tr.id)
                                ? prev.filter((id) => id !== tr.id)
                                : [...prev, tr.id],
                            );
                          }}
                        />
                        <span>{tr.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Albums Picker */}
            {albumsList.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F2920]">
                  গ্যালারি অ্যালবাম লিংক
                </label>
                <div className="flex flex-wrap gap-2">
                  {albumsList.map((alb) => {
                    const checked = albumIds.includes(alb.id);
                    return (
                      <label
                        key={alb.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? "bg-[#EBF5EF] border-[#007A3D] text-[#005C2E]"
                            : "bg-[#FAF7F1] border-[#0F2920]/15 text-[#264A3D]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isCompletedOrArchived}
                          onChange={() => {
                            setIsDirty(true);
                            setAlbumIds((prev) =>
                              prev.includes(alb.id)
                                ? prev.filter((id) => id !== alb.id)
                                : [...prev, alb.id],
                            );
                          }}
                        />
                        <span>{alb.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Video Links */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#0F2920]">
                  ভিডিও লিংকসমূহ
                </label>
                {!isCompletedOrArchived && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setIsDirty(true);
                      setVideoUrls((prev) => [...prev, { title: "", url: "" }]);
                    }}
                  >
                    + ভিডিও যোগ করুন
                  </Button>
                )}
              </div>
              {videoUrls.map((v, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-5 gap-2"
                >
                  <div className="sm:col-span-2">
                    <Input
                      placeholder="ভিডিও শিরোনাম"
                      value={v.title}
                      disabled={isCompletedOrArchived}
                      onChange={(e) => {
                        setIsDirty(true);
                        setVideoUrls((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, title: e.target.value }
                              : item,
                          ),
                        );
                      }}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      placeholder="https://youtube.com/..."
                      value={v.url}
                      disabled={isCompletedOrArchived}
                      onChange={(e) => {
                        setIsDirty(true);
                        setVideoUrls((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, url: e.target.value } : item,
                          ),
                        );
                      }}
                    />
                  </div>
                  {!isCompletedOrArchived && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setIsDirty(true);
                        setVideoUrls((prev) =>
                          prev.filter((_, i) => i !== idx),
                        );
                      }}
                    >
                      মুছুন
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {/* Report & Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Textarea
                label="ইভেন্ট প্রতিবেদন (Report)"
                value={reportText}
                onChange={(e) => markDirty(setReportText)(e.target.value)}
                rows={2}
                data-testid="event-input-report"
              />
              <Textarea
                label="রেকর্ডিং / অভ্যন্তরীণ নোট"
                value={recordingNotes}
                onChange={(e) => markDirty(setRecordingNotes)(e.target.value)}
                rows={2}
                data-testid="event-input-notes"
              />
            </div>
          </div>
        )}

        {/* Confirmation bar when publishing */}
        {confirmPublishOpen && (
          <div className="p-3 rounded-xl bg-[#EBF5EF] border border-[#007A3D]/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="text-xs font-medium text-[#005C2E]">
              আপনি কি নিশ্চিতভাবে ইভেন্টটি প্রকাশ করতে চান? প্রকাশ করলে স্বয়ংক্রিয়ভাবে
              একটি নোটিশ তৈরি হবে।
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setConfirmPublishOpen(false)}
              >
                বাতিল
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={saving}
                onClick={() => saveEvent(true)}
                data-testid="confirm-publish-event-btn"
              >
                {saving ? "প্রকাশ হচ্ছে..." : "হ্যাঁ, প্রকাশ করুন"}
              </Button>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#0F2920]/10">
          <Button
            type="button"
            variant="secondary"
            onClick={handleRequestClose}
            disabled={saving}
          >
            বন্ধ করুন
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => saveEvent(false)}
            disabled={saving}
            data-testid="save-draft-event-btn"
          >
            {saving
              ? "সংরক্ষণ হচ্ছে..."
              : isEditing
                ? "পরিবর্তন সংরক্ষণ করুন"
                : "খসড়া সংরক্ষণ করুন"}
          </Button>
          {!isCompletedOrArchived && (
            <Button
              type="button"
              variant="primary"
              disabled={saving}
              onClick={() => {
                if (validate()) setConfirmPublishOpen(true);
              }}
              data-testid="publish-event-btn"
            >
              সংরক্ষণ ও প্রকাশ করুন
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
