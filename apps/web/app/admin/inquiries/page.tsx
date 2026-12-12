"use client";

import React, { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { getCsrfToken } from "../../../lib/csrf";
import { CloseIcon } from "@/components/admin/AdminIcons";

interface ContactMessageItem {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  subject: string;
  message: string;
  status: "UNREAD" | "READ" | "REPLIED" | "ARCHIVED";
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export default function AdminInquiriesPage() {
  const t = useTranslations("Admin.inbox");
  const [messages, setMessages] = useState<ContactMessageItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "ALL" | "UNREAD" | "READ" | "REPLIED" | "ARCHIVED"
  >("ALL");
  const [selectedMessage, setSelectedMessage] =
    useState<ContactMessageItem | null>(null);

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

  const loadInbox = async (status = activeTab) => {
    try {
      const url =
        status === "ALL"
          ? "/api/admin/contact-messages?limit=50"
          : `/api/admin/contact-messages?limit=50&status=${status}`;

      const res = await fetch(url, {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setMessages(json.data || []);
        setUnreadCount(json.unreadCount || 0);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const fetchInbox = async () => {
      try {
        const url =
          activeTab === "ALL"
            ? "/api/admin/contact-messages?limit=50"
            : `/api/admin/contact-messages?limit=50&status=${activeTab}`;

        const res = await fetch(url, {
          headers: getAuthHeaders(),
          credentials: "include",
        });
        if (!ignore && res.ok) {
          const json = await res.json();
          setMessages(json.data || []);
          setUnreadCount(json.unreadCount || 0);
        }
      } catch {
        // ignore
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchInbox();
    return () => {
      ignore = true;
    };
  }, [activeTab]);

  const handleTabChange = (
    tab: "ALL" | "UNREAD" | "READ" | "REPLIED" | "ARCHIVED",
  ) => {
    setLoading(true);
    setActiveTab(tab);
  };

  const openMessage = async (msg: ContactMessageItem) => {
    setSelectedMessage(msg);
    if (msg.status === "UNREAD") {
      try {
        await fetch(`/api/admin/contact-messages/${msg.id}`, {
          headers: getAuthHeaders(),
          credentials: "include",
        });
        loadInbox(activeTab);
      } catch {
        // ignore
      }
    }
  };

  const handleUpdateStatus = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/admin/contact-messages/${id}/status`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        if (selectedMessage && selectedMessage.id === id) {
          setSelectedMessage((prev) =>
            prev
              ? {
                  ...prev,
                  status: status as "UNREAD" | "READ" | "REPLIED" | "ARCHIVED",
                }
              : null,
          );
        }
        loadInbox(activeTab);
      }
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("confirmDelete"))) return;

    try {
      const res = await fetch(`/api/admin/contact-messages/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        if (selectedMessage?.id === id) {
          setSelectedMessage(null);
        }
        loadInbox();
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#0F2920]">{t("title")}</h1>
            {unreadCount > 0 && (
              <span className="px-2.5 py-0.5 bg-[#B91C1C] text-white font-bold text-xs rounded-full">
                {unreadCount} {t("unread")}
              </span>
            )}
          </div>
          <p className="text-xs text-[#3F564C] mt-1">{t("subtitle")}</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex border-b border-[#0F2920]/12 mb-6 gap-2 text-xs font-semibold">
        {[
          { key: "ALL", label: t("all") },
          { key: "UNREAD", label: `${t("unread")} (${unreadCount})` },
          { key: "READ", label: t("read") },
          { key: "REPLIED", label: t("replied") },
          { key: "ARCHIVED", label: t("archived") },
        ].map((tab) => (
          <button
            type="button"
            key={tab.key}
            onClick={() =>
              handleTabChange(
                tab.key as "ALL" | "UNREAD" | "READ" | "REPLIED" | "ARCHIVED",
              )
            }
            className={`pb-3 px-3 transition-colors cursor-pointer border-b-2 ${
              activeTab === tab.key
                ? "border-[#007A3D] text-[#005C2E]"
                : "border-transparent text-[#3F564C] hover:text-[#0F2920]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 p-8 text-center text-[#3F564C]">
          {t("loading")}
        </div>
      ) : messages.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 p-12 text-center text-[#3F564C]">
          {t("noMessages")}
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#264A3D]">
              <thead className="bg-[#FAF7F1] border-b border-[#0F2920]/12 text-[#3F564C] font-semibold">
                <tr>
                  <th className="p-4">{t("senderHeader")}</th>
                  <th className="p-4">{t("subjectHeader")}</th>
                  <th className="p-4">{t("dateHeader")}</th>
                  <th className="p-4">{t("statusHeader")}</th>
                  <th className="p-4 text-right">{t("actionsHeader")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F2920]/8">
                {messages.map((msg) => (
                  <tr
                    key={msg.id}
                    className={`hover:bg-[#FAF7F1] transition cursor-pointer ${
                      msg.status === "UNREAD"
                        ? "bg-[#EBF5EF]/60 font-semibold text-[#0F2920]"
                        : ""
                    }`}
                    onClick={() => openMessage(msg)}
                  >
                    <td className="p-4">
                      <div className="font-semibold text-[#0F2920]">
                        {msg.name}
                      </div>
                      <div className="text-[11px] text-[#3F564C]">
                        {msg.email}
                      </div>
                      {msg.mobile && (
                        <div className="text-[11px] text-[#3F564C]">
                          {msg.mobile}
                        </div>
                      )}
                    </td>
                    <td className="p-4 max-w-md">
                      <div className="line-clamp-1 font-medium text-[#0F2920]">
                        {msg.subject}
                      </div>
                      <div className="line-clamp-1 text-[#3F564C] text-[11px] mt-0.5">
                        {msg.message}
                      </div>
                    </td>
                    <td className="p-4 text-[#3F564C] whitespace-nowrap">
                      {new Date(msg.createdAt).toLocaleDateString("bn-BD", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="p-4">
                      {msg.status === "UNREAD" && (
                        <span className="px-2 py-0.5 bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] rounded-full font-bold text-[10px]">
                          {t("unread")}
                        </span>
                      )}
                      {msg.status === "READ" && (
                        <span className="px-2 py-0.5 bg-[#FAF7F1] text-[#3F564C] border border-[#0F2920]/15 rounded-full font-medium text-[10px]">
                          {t("read")}
                        </span>
                      )}
                      {msg.status === "REPLIED" && (
                        <span className="px-2 py-0.5 bg-[#EBF5EF] text-[#005C2E] border border-[#007A3D]/25 rounded-full font-medium text-[10px]">
                          {t("replied")}
                        </span>
                      )}
                      {msg.status === "ARCHIVED" && (
                        <span className="px-2 py-0.5 bg-[#FAF7F1] text-[#3F564C] rounded-full font-medium text-[10px]">
                          {t("archived")}
                        </span>
                      )}
                    </td>
                    <td
                      className="p-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openMessage(msg)}
                        className="px-2.5 py-1 text-[#005C2E] hover:bg-[#EBF5EF] rounded-lg font-medium mr-1.5 transition cursor-pointer"
                      >
                        {t("view")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(msg.id)}
                        className="px-2.5 py-1 text-[#991B1B] hover:bg-[#FEF2F2] rounded-lg font-medium transition cursor-pointer"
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

      {/* Message Detail Modal */}
      {selectedMessage && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-[#0F2920]/15 max-w-2xl w-full p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-[#0F2920]/10 pb-4 mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F2920]">
                  {selectedMessage.subject}
                </h2>
                <p className="text-xs text-[#3F564C] mt-0.5">
                  {t("dateHeader")}:{" "}
                  {new Date(selectedMessage.createdAt).toLocaleString("bn-BD")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMessage(null)}
                className="text-[#3F564C] hover:text-[#0F2920] p-1 rounded-full cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4 bg-[#FAF7F1] p-4 rounded-xl border border-[#0F2920]/12">
                <div>
                  <span className="text-[#3F564C] block mb-0.5">
                    {t("senderHeader")}:
                  </span>
                  <span className="font-semibold text-[#0F2920] text-sm">
                    {selectedMessage.name}
                  </span>
                </div>
                <div>
                  <span className="text-[#3F564C] block mb-0.5">
                    {t("email")}
                  </span>
                  <a
                    href={`mailto:${selectedMessage.email}`}
                    className="text-[#005C2E] hover:underline font-mono"
                  >
                    {selectedMessage.email}
                  </a>
                </div>
                {selectedMessage.mobile && (
                  <div>
                    <span className="text-[#3F564C] block mb-0.5">
                      {t("mobile")}
                    </span>
                    <span className="text-[#0F2920] font-mono">
                      {selectedMessage.mobile}
                    </span>
                  </div>
                )}
                {selectedMessage.ipAddress && (
                  <div>
                    <span className="text-[#3F564C] block mb-0.5">
                      {t("ip")}
                    </span>
                    <span className="text-[#3F564C] font-mono">
                      {selectedMessage.ipAddress}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <span className="text-[#3F564C] font-semibold block mb-2">
                  {t("detailsTitle")}:
                </span>
                <div className="bg-white border border-[#0F2920]/12 rounded-xl p-4 text-[#0F2920] text-sm leading-relaxed whitespace-pre-wrap min-h-32">
                  {selectedMessage.message}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-[#0F2920]/10 mt-6">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateStatus(selectedMessage.id, "REPLIED")
                  }
                  className="px-3 py-1.5 bg-[#EBF5EF] hover:bg-[#007A3D]/15 text-[#005C2E] rounded-lg text-xs font-semibold transition cursor-pointer"
                >
                  {t("markReplied")}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateStatus(selectedMessage.id, "ARCHIVED")
                  }
                  className="px-3 py-1.5 bg-[#FAF7F1] hover:bg-[#EBF5EF] text-[#0F2920] border border-[#0F2920]/12 rounded-lg text-xs font-semibold transition cursor-pointer"
                >
                  {t("archive")}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDelete(selectedMessage.id)}
                  className="px-3 py-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded-lg text-xs font-semibold transition cursor-pointer"
                >
                  {t("delete")}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMessage(null)}
                  className="px-4 py-1.5 border border-[#0F2920]/15 rounded-lg text-xs font-medium text-[#0F2920] hover:bg-[#FAF7F1] transition cursor-pointer"
                >
                  {t("close")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
