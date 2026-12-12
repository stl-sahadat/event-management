"use client";

import React, { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { getCsrfToken } from "../../../lib/csrf";

interface NoticeItem {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  isPublished: boolean;
  expiresAt: string | null;
  eventId: string | null;
  link: string | null;
  createdAt: string;
}

export default function AdminNoticesPage() {
  const t = useTranslations("Admin.notices");
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingNotice, setEditingNotice] = useState<NoticeItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    title: "",
    content: "",
    isPinned: false,
    isPublished: true,
    expiresAt: "",
    link: "",
  });

  const getAuthHeaders = () => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const localToken =
      typeof window !== "undefined"
        ? localStorage.getItem("token") || localStorage.getItem("admin_token")
        : null;
    if (localToken) {
      headers["Authorization"] = `Bearer ${localToken}`;
    }
    const csrf = getCsrfToken();
    if (csrf) {
      headers["x-csrf-token"] = csrf;
    }
    return headers;
  };

  const loadNotices = async () => {
    try {
      const res = await fetch("/api/admin/notices?limit=50", {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setNotices(json.data || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const fetchNotices = async () => {
      try {
        const res = await fetch("/api/admin/notices?limit=50", {
          headers: getAuthHeaders(),
          credentials: "include",
        });
        if (!ignore && res.ok) {
          const json = await res.json();
          setNotices(json.data || []);
        }
      } catch {
        // ignore
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchNotices();
    return () => {
      ignore = true;
    };
  }, []);

  const openCreateModal = () => {
    setEditingNotice(null);
    setFormData({
      title: "",
      content: "",
      isPinned: false,
      isPublished: true,
      expiresAt: "",
      link: "",
    });
    setError(null);
    setShowModal(true);
  };

  const openEditModal = (notice: NoticeItem) => {
    setEditingNotice(notice);
    setFormData({
      title: notice.title,
      content: notice.content,
      isPinned: notice.isPinned,
      isPublished: notice.isPublished,
      expiresAt: notice.expiresAt ? notice.expiresAt.substring(0, 10) : "",
      link: notice.link || "",
    });
    setError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.title.trim() || !formData.content.trim()) {
      setError("শিরোনাম ও বিবরণ আবশ্যক (Title and content are required)");
      return;
    }

    try {
      const url = editingNotice
        ? `/api/admin/notices/${editingNotice.id}`
        : "/api/admin/notices";
      const method = editingNotice ? "PUT" : "POST";

      const payload = {
        title: formData.title.trim(),
        content: formData.content.trim(),
        isPinned: formData.isPinned,
        isPublished: formData.isPublished,
        expiresAt: formData.expiresAt
          ? new Date(formData.expiresAt).toISOString()
          : null,
        link: formData.link.trim() || null,
      };

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          message?: string;
        };
        throw new Error(errJson.message || "সংরক্ষণ ব্যর্থ হয়েছে");
      }

      setShowModal(false);
      loadNotices();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "একটি ত্রুটি ঘটেছে");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("confirmDelete"))) return;

    try {
      const res = await fetch(`/api/admin/notices/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        loadNotices();
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2920]">{t("title")}</h1>
          <p className="text-xs text-[#3F564C] mt-1">{t("subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2.5 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg text-sm font-semibold shadow-sm transition flex items-center gap-2 cursor-pointer w-fit"
        >
          {t("addNew")}
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 p-8 text-center text-[#3F564C]">
          {t("loading")}
        </div>
      ) : notices.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 p-12 text-center text-[#3F564C]">
          {t("empty")}
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#264A3D]">
              <thead className="bg-[#FAF7F1] border-b border-[#0F2920]/12 text-[#3F564C] font-semibold">
                <tr>
                  <th className="p-4">{t("titleHeader")}</th>
                  <th className="p-4">{t("statusHeader")}</th>
                  <th className="p-4">{t("pinnedHeader")}</th>
                  <th className="p-4">{t("dateHeader")}</th>
                  <th className="p-4 text-right">{t("actionsHeader")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F2920]/8">
                {notices.map((notice) => (
                  <tr key={notice.id} className="hover:bg-[#FAF7F1] transition">
                    <td className="p-4 font-semibold text-[#0F2920] max-w-md">
                      <div className="line-clamp-1">{notice.title}</div>
                      {notice.link && (
                        <span className="text-[11px] text-[#005C2E] font-mono block mt-0.5">
                          লিংক: {notice.link}
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      {notice.isPublished ? (
                        <span className="px-2 py-0.5 bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25 rounded-full font-medium">
                          {t("published")}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-[#FAF7F1] text-[#3F564C] border border-[#0F2920]/12 rounded-full font-medium">
                          {t("draft")}
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      {notice.isPinned ? (
                        <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/25 rounded-full font-medium">
                          {t("isPinned")}
                        </span>
                      ) : (
                        <span className="text-[#3F564C]">-</span>
                      )}
                    </td>
                    <td className="p-4 text-[#3F564C] whitespace-nowrap">
                      {new Date(notice.createdAt).toLocaleDateString("bn-BD")}
                    </td>
                    <td className="p-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(notice)}
                        className="px-2.5 py-1 text-[#005C2E] hover:bg-[#EBF5EF] rounded font-medium mr-1.5 transition cursor-pointer"
                      >
                        {t("edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(notice.id)}
                        className="px-2.5 py-1 text-[#991B1B] hover:bg-[#FEF2F2] rounded font-medium transition cursor-pointer"
                      >
                        {t("delete")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Dialog */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-2xl w-full p-6 sm:p-8">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {editingNotice ? t("editTitle") : t("addNew")}
            </h2>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg mb-4">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("noticeTitle")} *
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  placeholder="নোটিশের শিরোনাম লিখুন"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("content")} *
                </label>
                <textarea
                  rows={6}
                  value={formData.content}
                  onChange={(e) =>
                    setFormData({ ...formData, content: e.target.value })
                  }
                  placeholder="নোটিশের বিস্তারিত বিবরণ"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none font-sans"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("link")}
                  </label>
                  <input
                    type="text"
                    value={formData.link}
                    onChange={(e) =>
                      setFormData({ ...formData, link: e.target.value })
                    }
                    placeholder="/events/xyz"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("expiresAt")}
                  </label>
                  <input
                    type="date"
                    value={formData.expiresAt}
                    onChange={(e) =>
                      setFormData({ ...formData, expiresAt: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formData.isPublished}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        isPublished: e.target.checked,
                      })
                    }
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  {t("isPublished")}
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formData.isPinned}
                    onChange={(e) =>
                      setFormData({ ...formData, isPinned: e.target.checked })
                    }
                    className="w-4 h-4 text-amber-600 rounded"
                  />
                  {t("isPinned")}
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-sm transition cursor-pointer"
                >
                  {t("save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
