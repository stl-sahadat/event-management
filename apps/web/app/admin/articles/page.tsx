"use client";

import React, { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { getCsrfToken } from "../../../lib/csrf";

interface ArticleItem {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  status: "DRAFT" | "SCHEDULED" | "PUBLISHED";
  publishedAt: string | null;
  createdAt: string;
}

export default function AdminArticlesPage() {
  const t = useTranslations("Admin.blog");
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingArticle, setEditingArticle] = useState<ArticleItem | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    title: "",
    content: "",
    category: "সাধারণ",
    tags: "",
    status: "PUBLISHED" as "DRAFT" | "SCHEDULED" | "PUBLISHED",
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

  const loadArticles = async () => {
    try {
      const res = await fetch("/api/admin/articles?limit=50", {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setArticles(json.data || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const fetchArticles = async () => {
      try {
        const res = await fetch("/api/admin/articles?limit=50", {
          headers: getAuthHeaders(),
          credentials: "include",
        });
        if (!ignore && res.ok) {
          const json = await res.json();
          setArticles(json.data || []);
        }
      } catch {
        // ignore
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchArticles();
    return () => {
      ignore = true;
    };
  }, []);

  const openCreateModal = () => {
    setEditingArticle(null);
    setFormData({
      title: "",
      content: "",
      category: "সাধারণ",
      tags: "",
      status: "PUBLISHED",
    });
    setError(null);
    setShowModal(true);
  };

  const openEditModal = (art: ArticleItem) => {
    setEditingArticle(art);
    setFormData({
      title: art.title,
      content: art.content,
      category: art.category,
      tags: art.tags ? art.tags.join(", ") : "",
      status: art.status,
    });
    setError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.title.trim() || !formData.content.trim()) {
      setError("শিরোনাম ও মূল বিষয়বস্তু আবশ্যক (Title and content are required)");
      return;
    }

    try {
      const url = editingArticle
        ? `/api/admin/articles/${editingArticle.id}`
        : "/api/admin/articles";
      const method = editingArticle ? "PUT" : "POST";

      const tagArray = formData.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        title: formData.title.trim(),
        content: formData.content.trim(),
        category: formData.category.trim() || "সাধারণ",
        tags: tagArray,
        status: formData.status,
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
      loadArticles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "একটি ত্রুটি ঘটেছে");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("confirmDelete"))) return;

    try {
      const res = await fetch(`/api/admin/articles/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        loadArticles();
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
      ) : articles.length === 0 ? (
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
                  <th className="p-4">{t("categoryHeader")}</th>
                  <th className="p-4">{t("tags")}</th>
                  <th className="p-4">{t("statusHeader")}</th>
                  <th className="p-4">{t("dateHeader")}</th>
                  <th className="p-4 text-right">{t("actionsHeader")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F2920]/8">
                {articles.map((art) => (
                  <tr key={art.id} className="hover:bg-[#FAF7F1] transition">
                    <td className="p-4 font-semibold text-[#0F2920] max-w-sm">
                      <div className="line-clamp-1">{art.title}</div>
                    </td>
                    <td className="p-4">
                      <span className="px-2 py-0.5 bg-[#FAF7F1] border border-[#0F2920]/12 text-[#0F2920] rounded-md font-medium">
                        {art.category}
                      </span>
                    </td>
                    <td className="p-4 max-w-xs">
                      <div className="flex flex-wrap gap-1">
                        {art.tags && art.tags.length > 0 ? (
                          art.tags.map((tTag, idx) => (
                            <span
                              key={idx}
                              className="text-[11px] bg-[#EBF5EF] text-[#005C2E] px-1.5 py-0.5 rounded"
                            >
                              #{tTag}
                            </span>
                          ))
                        ) : (
                          <span className="text-[#3F564C]">-</span>
                        )}
                      </div>
                    </td>
                    <td className="p-4">
                      {art.status === "PUBLISHED" ? (
                        <span className="px-2 py-0.5 bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25 rounded-full font-medium">
                          {t("published")}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] border border-[#B45309]/25 rounded-full font-medium">
                          {t("draft")}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-[#3F564C] whitespace-nowrap">
                      {new Date(
                        art.publishedAt || art.createdAt,
                      ).toLocaleDateString("bn-BD")}
                    </td>
                    <td className="p-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(art)}
                        className="px-2.5 py-1 text-[#005C2E] hover:bg-[#EBF5EF] rounded font-medium mr-1.5 transition cursor-pointer"
                      >
                        {t("edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(art.id)}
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
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-3xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {editingArticle ? t("editTitle") : t("addNew")}
            </h2>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg mb-4">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("postTitle")} *
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  placeholder="ব্লগ নিবন্ধের শিরোনাম লিখুন"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("category")} *
                  </label>
                  <input
                    type="text"
                    value={formData.category}
                    onChange={(e) =>
                      setFormData({ ...formData, category: e.target.value })
                    }
                    placeholder="উদাঃ দ্বীন ও জীবন, সমাজসেবা, শিক্ষা"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t("tags")}
                  </label>
                  <input
                    type="text"
                    value={formData.tags}
                    onChange={(e) =>
                      setFormData({ ...formData, tags: e.target.value })
                    }
                    placeholder="হাদিস, যাকাত, রমাদান"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("status")} *
                </label>
                <select
                  value={formData.status}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      status: e.target.value as "DRAFT" | "PUBLISHED",
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                >
                  <option value="PUBLISHED">{t("published")}</option>
                  <option value="DRAFT">{t("draft")}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t("content")} *
                </label>
                <textarea
                  rows={8}
                  value={formData.content}
                  onChange={(e) =>
                    setFormData({ ...formData, content: e.target.value })
                  }
                  placeholder="নিবন্ধের বিস্তারিত আলোচনা লিখুন"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none font-sans"
                  required
                />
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
