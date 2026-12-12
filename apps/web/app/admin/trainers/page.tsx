"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Badge, Button, Input, Modal, Textarea } from "@/components/ui";

interface LinkedEvent {
  id: string;
  title: string;
  state: string;
}

interface TrainerItem {
  id: string;
  name: string;
  bio?: string | null;
  photoUrl?: string | null;
  events?: LinkedEvent[];
}

function getAuthHeaders(withJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) headers["Content-Type"] = "application/json";
  if (typeof window !== "undefined") {
    const token =
      localStorage.getItem("token") || localStorage.getItem("admin_token");
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const csrfMatch = document.cookie.match(
      /(?:^|;\s*)admin_csrf_token=([^;]+)/,
    );
    if (csrfMatch) headers["x-csrf-token"] = decodeURIComponent(csrfMatch[1]);
  }
  return headers;
}

export default function AdminTrainersPage() {
  const [trainers, setTrainers] = useState<TrainerItem[]>([]);
  const [events, setEvents] = useState<LinkedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Create / Edit Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState<TrainerItem | null>(
    null,
  );
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Soft-delete modal state
  const [deleteTarget, setDeleteTarget] = useState<TrainerItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [trRes, evRes] = await Promise.all([
        fetch("/api/admin/trainers?limit=100", {
          credentials: "include",
          headers: getAuthHeaders(false),
        }),
        fetch("/api/events?all=true", {
          credentials: "include",
          headers: getAuthHeaders(false),
        }),
      ]);

      if (!trRes.ok) {
        throw new Error("প্রশিক্ষকদের তালিকা লোড করতে ব্যর্থ হয়েছে");
      }
      const trJson = await trRes.json();
      setTrainers(Array.isArray(trJson.data) ? trJson.data : []);

      if (evRes.ok) {
        const evJson = await evRes.json();
        const evList = Array.isArray(evJson) ? evJson : evJson.data || [];
        setEvents(evList);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "তথ্য লোড করতে সমস্যা হয়েছে");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [trRes, evRes] = await Promise.all([
          fetch("/api/admin/trainers?limit=100", {
            credentials: "include",
            headers: getAuthHeaders(false),
          }),
          fetch("/api/events?all=true", {
            credentials: "include",
            headers: getAuthHeaders(false),
          }),
        ]);
        if (!trRes.ok) {
          throw new Error("প্রশিক্ষকদের তালিকা লোড করতে ব্যর্থ হয়েছে");
        }
        const trJson = await trRes.json();
        if (active) setTrainers(Array.isArray(trJson.data) ? trJson.data : []);
        if (evRes.ok) {
          const evJson = await evRes.json();
          const evList = Array.isArray(evJson) ? evJson : evJson.data || [];
          if (active) setEvents(evList);
        }
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "তথ্য লোড করতে সমস্যা হয়েছে",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const openCreateModal = () => {
    setEditingTrainer(null);
    setName("");
    setBio("");
    setPhotoUrl("");
    setSelectedEventIds([]);
    setFormError("");
    setFormOpen(true);
  };

  const openEditModal = (tr: TrainerItem) => {
    setEditingTrainer(tr);
    setName(tr.name);
    setBio(tr.bio || "");
    setPhotoUrl(tr.photoUrl || "");
    setSelectedEventIds((tr.events || []).map((e) => e.id));
    setFormError("");
    setFormOpen(true);
  };

  const handlePhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError("");

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFormError("শুধুমাত্র JPEG, PNG বা WebP ছবি আপলোড করা যাবে");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError("ছবির আকার সর্বোচ্চ ২ মেগাবাইট হতে পারবে");
      return;
    }

    setUploadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("ফাইল পড়া যায়নি"));
        reader.readAsDataURL(file);
      });

      const res = await fetch("/api/admin/trainers/photo-upload", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(true),
        body: JSON.stringify({ data: dataUrl }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "ছবি আপলোড ব্যর্থ হয়েছে");
      }
      setPhotoUrl(json.url);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "ছবি আপলোড করতে ব্যর্থ");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const toggleEventLink = (eventId: string) => {
    setSelectedEventIds((prev) =>
      prev.includes(eventId)
        ? prev.filter((id) => id !== eventId)
        : [...prev, eventId],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("প্রশিক্ষকের নাম আবশ্যক");
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      const endpoint = editingTrainer
        ? `/api/admin/trainers/${editingTrainer.id}`
        : "/api/admin/trainers";
      const method = editingTrainer ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        credentials: "include",
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          name: name.trim(),
          bio: bio.trim() || undefined,
          photoUrl: photoUrl.trim() || undefined,
          eventIds: selectedEventIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "প্রশিক্ষক সংরক্ষণ ব্যর্থ হয়েছে");
      }

      setFormOpen(false);
      setStatusMsg(
        editingTrainer
          ? "প্রশিক্ষকের তথ্য সফলভাবে হালনাগাদ হয়েছে।"
          : "নতুন প্রশিক্ষক সফলভাবে যোগ করা হয়েছে।",
      );
      await loadData();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "সংরক্ষণ করতে সমস্যা হয়েছে",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/trainers/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include",
        headers: getAuthHeaders(false),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.message || "প্রশিক্ষক মুছে ফেলা ব্যর্থ হয়েছে");
      }
      setDeleteTarget(null);
      setStatusMsg("প্রশিক্ষককে তালিকা থেকে সফলভাবে অপসারণ করা হয়েছে।");
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "অপসারণ ব্যর্থ হয়েছে");
    } finally {
      setDeleting(false);
    }
  };

  const filtered = trainers.filter(
    (tr) =>
      tr.name.toLowerCase().includes(search.toLowerCase()) ||
      (tr.bio || "").toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 md:p-6 rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold text-[#0F2920] tracking-tight">
            প্রশিক্ষক ও আলোচক ব্যবস্থাপনা (Trainers)
          </h1>
          <p className="text-xs text-[#3F564C] mt-1">
            প্রশিক্ষকদের প্রোফাইল, ছবি, পরিচিতি এবং ইভেন্ট সংযুক্তি পরিচালনা করুন।
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            data-testid="trainer-create-btn"
          >
            নতুন প্রশিক্ষক যোগ করুন
          </Button>
          <Button variant="secondary" size="sm" onClick={loadData}>
            রিফ্রেশ
          </Button>
        </div>
      </div>

      {statusMsg && (
        <div
          className="bg-[#EBF5EF] border border-[#007A3D]/25 text-[#005C2E] px-4 py-3 rounded-xl text-sm flex items-center justify-between"
          data-testid="trainer-status-msg"
        >
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg("")}
            className="text-xs underline"
          >
            বন্ধ করুন
          </button>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-[#0F2920]/12 shadow-xs">
        <Input
          type="text"
          placeholder="নাম বা পরিচিতি দিয়ে প্রশিক্ষক খুঁজুন..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          data-testid="trainer-search-input"
        />
      </div>

      {/* Trainers Grid / List */}
      {loading ? (
        <div className="bg-white p-10 rounded-2xl border border-[#0F2920]/12 text-center text-sm text-[#3F564C]">
          প্রশিক্ষকদের তথ্য লোড হচ্ছে...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-[#0F2920]/12 text-center text-sm text-[#3F564C]">
          কোনো প্রশিক্ষক পাওয়া যায়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((tr) => (
            <div
              key={tr.id}
              data-testid={`trainer-card-${tr.id}`}
              className="bg-white rounded-2xl border border-[#0F2920]/12 p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-xl bg-[#EBF5EF] text-[#007A3D] flex items-center justify-center font-bold text-xl overflow-hidden shrink-0 border border-[#007A3D]/20">
                    {tr.photoUrl ? (
                      <img
                        src={tr.photoUrl}
                        alt={tr.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{tr.name.charAt(0)}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#0F2920] truncate">
                      {tr.name}
                    </h2>
                    <p className="text-xs text-[#3F564C]">
                      সংযুক্ত ইভেন্ট: {tr.events?.length || 0}টি
                    </p>
                  </div>
                </div>

                {tr.bio && (
                  <p className="text-xs text-[#3F564C] line-clamp-3 leading-relaxed">
                    {tr.bio}
                  </p>
                )}

                {tr.events && tr.events.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {tr.events.map((ev) => (
                      <Badge key={ev.id} variant="neutral">
                        {ev.title}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#0F2920]/10">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openEditModal(tr)}
                  data-testid={`trainer-edit-${tr.id}`}
                >
                  সম্পাদনা
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setDeleteTarget(tr)}
                  data-testid={`trainer-delete-${tr.id}`}
                >
                  মুছে ফেলুন
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingTrainer ? "প্রশিক্ষকের তথ্য সম্পাদনা" : "নতুন প্রশিক্ষক যোগ করুন"}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-xs">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#0F2920] mb-1">
              প্রশিক্ষকের নাম *
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="যেমন: মাওলানা আহমাদুল্লাহ"
              required
              data-testid="trainer-name-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2920] mb-1">
              পরিচিতি ও অভিজ্ঞতা (Bio)
            </label>
            <Textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              placeholder="সংক্ষিপ্ত পরিচিতি লিখুন..."
              data-testid="trainer-bio-input"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#0F2920]">
              প্রোফাইল ছবি (JPEG, PNG বা WebP, সর্বোচ্চ ২ মেগাবাইট)
            </label>
            <div className="flex items-center gap-4">
              {photoUrl && (
                <img
                  src={photoUrl}
                  alt="Preview"
                  className="w-14 h-14 rounded-xl object-cover border border-[#0F2920]/15"
                />
              )}
              <div className="flex-1 space-y-2">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoFileChange}
                  disabled={uploadingPhoto}
                  className="block w-full text-xs text-[#3F564C] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#0F2920]/15 file:text-xs file:font-semibold file:bg-[#FAF7F1] file:text-[#0F2920]"
                  data-testid="trainer-photo-file"
                />
                <Input
                  type="text"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="অথবা ছবির URL দিন (/api/trainers/photo/...)"
                  data-testid="trainer-photo-url"
                />
              </div>
            </div>
            {uploadingPhoto && (
              <p className="text-xs text-[#007A3D]">ছবি আপলোড হচ্ছে...</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2920] mb-2">
              ইভেন্টের সাথে সংযুক্ত করুন
            </label>
            <div className="max-h-44 overflow-y-auto border border-[#0F2920]/15 rounded-xl p-3 space-y-2 bg-[#FAF7F1]">
              {events.length === 0 ? (
                <p className="text-xs text-[#3F564C]">কোনো ইভেন্ট পাওয়া যায়নি</p>
              ) : (
                events.map((ev) => (
                  <label
                    key={ev.id}
                    className="flex items-center gap-2.5 text-xs text-[#0F2920] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedEventIds.includes(ev.id)}
                      onChange={() => toggleEventLink(ev.id)}
                      data-testid={`trainer-event-checkbox-${ev.id}`}
                    />
                    <span className="font-medium">{ev.title}</span>
                    <span className="text-[10px] text-[#3F564C]">
                      ({ev.state})
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setFormOpen(false)}
            >
              বাতিল
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={saving || uploadingPhoto}
              data-testid="trainer-save-btn"
            >
              {saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Soft Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="প্রশিক্ষক অপসারণ নিশ্চিতকরণ"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#0F2920]">
            আপনি কি নিশ্চিত যে <strong>{deleteTarget?.name}</strong>-কে প্রশিক্ষক
            তালিকা থেকে অপসারণ (Soft Delete) করতে চান?
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeleteTarget(null)}
            >
              বাতিল
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleting}
              onClick={handleDelete}
              data-testid="trainer-confirm-delete-btn"
            >
              {deleting ? "অপসারণ হচ্ছে..." : "নিশ্চিত অপসারণ"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
