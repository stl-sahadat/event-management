"use client";

// Module: Trainee Notifications Inbox
// Purpose: Interactive notification feed with actionable links, unread filters, and mark as read
// Key Features: 48px touch targets, direct routing to classes/resources/fieldwork, persistence

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { traineeFetch } from "../../../../lib/trainee-auth";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: "INFO" | "CLASS" | "RESOURCE" | "REPORT" | "POINTS";
  linkUrl: string;
  isRead: boolean;
  createdAt: string;
}

const initialNotifications: NotificationItem[] = [];

export default function TraineeNotificationsPage() {
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications);
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");

  useEffect(() => {
    let ignore = false;
    traineeFetch("/api/trainee/notifications")
      .then((res) => {
        if (res.ok) return res.json();
        return null;
      })
      .then((data) => {
        if (!ignore && data?.notifications) {
          setNotifications(data.notifications);
        }
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, []);

  const handleMarkAsRead = async (id: string) => {
    try {
      await traineeFetch(`/api/trainee/notifications/${id}/read`, {
        method: "PATCH",
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
      );
    } catch {}
  };

  const handleMarkAllRead = async () => {
    try {
      await traineeFetch("/api/trainee/notifications/read-all", {
        method: "POST",
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {}
  };

  const filteredList = notifications.filter((n) => {
    if (filter === "UNREAD") return !n.isRead;
    return true;
  });

  const getIcon = (type: string) => {
    switch (type) {
      case "CLASS":
        return "ভিডিও";
      case "RESOURCE":
        return "রিসোর্স";
      case "POINTS":
        return "পয়েন্ট";
      case "REPORT":
        return "রিপোর্ট";
      default:
        return "নোটিশ";
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">
            নোটিফিকেশন ইনবক্স
          </h1>
          <p className="text-sm text-gray-600">
            ক্লাস রিমাইন্ডার, খুতবা প্রকাশ ও পয়েন্ট প্রাপ্তির বার্তা
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            className="text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 border border-primary/20 px-4 py-2.5 rounded-xl min-h-[44px] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            সবগুলো পঠিত হিসেবে চিহ্নিত করুন
          </button>
        )}
      </div>

      {/* Filter Tabs (Soft 4-Corner Segmented Rail) */}
      <div className="flex gap-1.5 bg-[#F4F8F6] p-1.5 rounded-2xl border border-slate-200/55 shadow-[0_0_20px_rgba(0,122,61,0.05)] max-w-xs">
        <button
          onClick={() => setFilter("ALL")}
          className={`flex-1 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all min-h-[44px] cursor-pointer focus-visible:ring-2 focus-visible:ring-[#008E48] focus-visible:outline-none ${
            filter === "ALL"
              ? "bg-gradient-to-r from-[#008E48] to-[#006648] text-white shadow-[0_4px_14px_rgba(0,122,61,0.25)]"
              : "text-[#0F2920]/80 hover:bg-white hover:text-[#006648]"
          }`}
        >
          সকল ({notifications.length})
        </button>
        <button
          onClick={() => setFilter("UNREAD")}
          className={`flex-1 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all min-h-[44px] cursor-pointer focus-visible:ring-2 focus-visible:ring-[#008E48] focus-visible:outline-none ${
            filter === "UNREAD"
              ? "bg-gradient-to-r from-[#008E48] to-[#006648] text-white shadow-[0_4px_14px_rgba(0,122,61,0.25)]"
              : "text-[#0F2920]/80 hover:bg-white hover:text-[#006648]"
          }`}
        >
          অপঠিত ({unreadCount})
        </button>
      </div>

      {/* Notifications List */}
      <div className="space-y-3">
        {filteredList.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] p-6">
            <span className="text-2xl font-bold block mb-2 text-foreground-muted">
              --
            </span>
            <h3 className="text-base font-bold text-gray-800 mb-1">
              কোনো নোটিফিকেশন নেই
            </h3>
            <p className="text-xs text-foreground-muted">
              {filter === "UNREAD"
                ? "আপনার সকল নোটিফিকেশন ইতিমধ্যে পড়া হয়েছে।"
                : "নতুন কোনো আপডেট নেই।"}
            </p>
          </div>
        ) : (
          filteredList.map((notif) => (
            <div
              key={notif.id}
              onClick={() => {
                if (!notif.isRead) handleMarkAsRead(notif.id);
              }}
              className={`p-4 sm:p-5 rounded-3xl border transition-all flex items-start gap-4 cursor-pointer ${
                notif.isRead
                  ? "bg-white border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] text-gray-700"
                  : "bg-emerald-50/45 border-emerald-300/60 shadow-[0_0_26px_rgba(0,122,61,0.12)]"
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-[#F7FAF8] border border-slate-200/60 text-xs font-bold text-primary flex items-center justify-center shrink-0">
                {getIcon(notif.type)}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-gray-900 text-sm sm:text-base truncate">
                      {notif.title}
                    </h3>
                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"></span>
                    )}
                  </div>
                  <span className="text-[11px] text-foreground-muted shrink-0">
                    {new Date(notif.createdAt).toLocaleDateString("bn-BD", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-gray-600 mb-3 leading-relaxed">
                  {notif.message}
                </p>

                <div className="flex items-center gap-3">
                  <Link
                    href={notif.linkUrl}
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary bg-white border border-emerald-200 px-3 py-1.5 rounded-lg hover:bg-emerald-50 min-h-[40px] focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    <span>এখনই দেখুন</span>
                    <span>→</span>
                  </Link>

                  {!notif.isRead && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMarkAsRead(notif.id);
                      }}
                      className="text-xs text-foreground-muted hover:text-foreground min-h-[40px] px-2 cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none rounded"
                    >
                      পঠিত চিহ্নিত করুন
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
