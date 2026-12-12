"use client";

// Module: Admin Dashboard Landing Page
// Purpose: Master-class operational control center for As-Sunnah Foundation event managers and administrators
// Key Features: Live overview counts, Mosque-Forest & Warm Parchment hierarchy, zero-slop staggered motion, direct module portals

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AdminNavIcon, KhatamMark } from "@/components/admin/AdminIcons";

interface AdminStats {
  eventsCount: number | null;
  activeEventsCount: number | null;
  certificatesCount: number | null;
  adminUsersCount: number | null;
  verifiedImamsCount: number | null;
}

function toBnDigits(num: number | string): string {
  const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(num).replace(/[0-9]/g, (d) => bnDigits[Number(d)]);
}

const QUICK_ACTIONS = [
  {
    title: "ভেরিফাইড ইমাম তালিকা",
    desc: "পোর্টালে অনুমোদিত ইমামদের নম্বর, রোল ও অ্যাক্সেস পরিচালনা",
    href: "/admin/imams",
    section: "অ্যাক্সেস",
  },
  {
    title: "মাঠকর্ম ও অ্যাক্টিভিটি রিভিউ",
    desc: "ইমামদের জমা দেওয়া খুতবা, তালিম ও মাঠকর্ম রিপোর্ট যাচাই",
    href: "/admin/moderation",
    section: "মূল্যায়ন",
  },
  {
    title: "ইভেন্ট ম্যানেজমেন্ট",
    desc: "ইভেন্ট তৈরি, সংশোধন, সূচি ও উপস্থিতি ট্র্যাকিং",
    href: "/admin/events",
    section: "কার্যক্রম",
  },
  {
    title: "লেয়ার ৩ কমান্ড সেন্টার",
    desc: "লাইভ কাজের স্ট্রিম ও তৃণমূল কার্যক্রম ফিড",
    href: "/admin/layer3",
    section: "তদারকি",
  },
  {
    title: "সনদপত্র ব্যবস্থাপনা",
    desc: "সনদপত্র টেমপ্লেট, বাল্ক ইস্যু ও রিভোক পরিচালনা",
    href: "/admin/certificates",
    section: "সনদ",
  },
  {
    title: "রিপোর্ট ও কার্যবিবরণী",
    desc: "মাসিক ও বার্ষিক বাংলা PDF এবং তথ্য রপ্তানি",
    href: "/admin/reports",
    section: "প্রতিবেদন",
  },
  {
    title: "অটোমেশন কন্ট্রোল",
    desc: "খুতবা নোটিফিকেশন, শিডিউলার ও ক্রোন জব মনিটরিং",
    href: "/admin/automation",
    section: "স্বয়ংক্রিয়",
  },
  {
    title: "রেড ফ্ল্যাগ ও রিটেনশন",
    desc: "নিষ্ক্রিয় ইমামদের তালিকা ও ফলো-আপ কল লগ",
    href: "/admin/retention",
    section: "ফলো-আপ",
  },
];

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats>({
    eventsCount: null,
    activeEventsCount: null,
    certificatesCount: null,
    adminUsersCount: null,
    verifiedImamsCount: null,
  });
  const [loading, setLoading] = useState(true);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    let active = true;
    const raf = requestAnimationFrame(() => setEntered(true));

    async function fetchStats() {
      try {
        const [usersRes, eventsRes, certsRes, imamsRes] =
          await Promise.allSettled([
            fetch("/api/admin/users", { credentials: "include" }),
            fetch("/api/events", { credentials: "include" }),
            fetch("/api/certificates", { credentials: "include" }),
            fetch("/api/admin/imams?filter=verified", {
              credentials: "include",
            }),
          ]);

        let adminUsersCount: number | null = null;
        if (usersRes.status === "fulfilled" && usersRes.value.ok) {
          const data = await usersRes.value.json();
          if (Array.isArray(data.users)) {
            adminUsersCount = data.users.length;
          }
        }

        let eventsCount: number | null = null;
        let activeEventsCount: number | null = null;
        if (eventsRes.status === "fulfilled" && eventsRes.value.ok) {
          const events = await eventsRes.value.json();
          if (Array.isArray(events)) {
            eventsCount = events.length;
            activeEventsCount = events.filter(
              (ev: { state?: string; status?: string }) => {
                const s = (ev.state || ev.status || "").toUpperCase();
                return (
                  s === "PUBLISHED" ||
                  s === "OPEN" ||
                  s === "ACTIVE" ||
                  s === "APPLICATIONS_OPEN"
                );
              },
            ).length;
          }
        }

        let certificatesCount: number | null = null;
        if (certsRes.status === "fulfilled" && certsRes.value.ok) {
          const certData = await certsRes.value.json();
          if (Array.isArray(certData)) {
            certificatesCount = certData.length;
          } else if (Array.isArray(certData?.certificates)) {
            certificatesCount = certData.certificates.length;
          } else if (typeof certData?.total === "number") {
            certificatesCount = certData.total;
          }
        }

        let verifiedImamsCount: number | null = null;
        if (imamsRes.status === "fulfilled" && imamsRes.value.ok) {
          const imamData = await imamsRes.value.json();
          if (typeof imamData?.stats?.verified === "number") {
            verifiedImamsCount = imamData.stats.verified;
          }
        }

        if (active) {
          setStats({
            eventsCount,
            activeEventsCount,
            certificatesCount,
            adminUsersCount,
            verifiedImamsCount,
          });
        }
      } catch {
        // Keep null placeholders cleanly when offline
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchStats();
    return () => {
      active = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  const kpiCards = [
    {
      label: "মোট ইভেন্ট",
      sub: "নিবন্ধিত ও পরিচালিত কার্যক্রম",
      value: stats.eventsCount,
      footer:
        stats.activeEventsCount !== null
          ? `${toBnDigits(stats.activeEventsCount)}টি বর্তমানে চলমান`
          : "ইভেন্ট তালিকা দেখুন",
      href: "/admin/events",
      iconRoute: "/admin/events",
      accent: "brass",
    },
    {
      label: "ভেরিফাইড ইমাম",
      sub: "পোর্টালে অনুমোদিত প্রশিক্ষণার্থী",
      value: stats.verifiedImamsCount,
      footer: "ইমাম তালিকা পরিচালনা",
      href: "/admin/imams",
      iconRoute: "/admin/users",
      accent: "emerald",
    },
    {
      label: "ইস্যুকৃত সনদপত্র",
      sub: "ডিজিটাল ও যাচাইযোগ্য সনদ",
      value: stats.certificatesCount,
      footer: "সনদপত্র ও যাচাই প্যানেল",
      href: "/admin/certificates",
      iconRoute: "/admin/certificates",
      accent: "emerald",
    },
    {
      label: "সিস্টেম অ্যাডমিনিস্ট্রেটর",
      sub: "২-ধাপ যাচাইসমেত অনুমোদিত",
      value: stats.adminUsersCount,
      footer: "ব্যবহারকারী ও ভূমিকা",
      href: "/admin/users",
      iconRoute: "/admin/users",
      accent: "emerald",
    },
  ];

  const motionClass = `transition-[transform,opacity,background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
    entered ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
  }`;

  return (
    <div className="space-y-7 max-w-7xl mx-auto">
      {/* 1. Institutional Mosque-Forest Command Header */}
      <section
        className={`relative overflow-hidden rounded-2xl bg-[#0E5A38] border border-[#0B462C] border-b-2 border-b-[#F2B84B] p-6 md:p-8 text-white shadow-[0_14px_32px_-16px_rgba(10,48,34,0.45)] ${motionClass}`}
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#0B462C]/85 border border-[#FEF08A]/25 text-[#FEF08A] text-xs font-medium mb-3">
              <KhatamMark className="w-3.5 h-3.5 text-[#FEF08A]" />
              <span>আস্-সুন্নাহ ফাউন্ডেশন পরিচালনা কেন্দ্র</span>
            </div>

            <h1 className="!text-white text-2xl md:text-3xl font-bold font-serif tracking-tight">
              অ্যাডমিন কন্ট্রোল সেন্টার
            </h1>
            <p className="mt-2 text-[#D5E6DC] text-sm leading-relaxed">
              ইভেন্ট ব্যবস্থাপনা, ভেরিফাইড ইমাম অ্যাক্সেস, মাঠকর্ম রিভিউ, ডিজিটাল
              সনদপত্র ও নিরাপত্তা অডিট এক জায়গা থেকে পরিচালনা করুন।
            </p>
          </div>

          {/* Direct Executive Shortcuts */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/admin/events"
              className="bg-[#FAF7F1] hover:bg-white text-[#0E5A38] font-semibold text-xs px-4 py-2.5 rounded-xl min-h-[40px] inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
            >
              <span>ইভেন্ট পরিচালনা</span>
            </Link>
            <Link
              href="/admin/imams"
              className="bg-[#0B462C]/90 hover:bg-[#0B462C] text-[#FEF08A] border border-[#F2B84B]/40 font-semibold text-xs px-4 py-2.5 rounded-xl min-h-[40px] inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
            >
              <span>ভেরিফাইড ইমাম</span>
            </Link>
            <Link
              href="/admin/layer3"
              className="bg-[#005C2E] hover:bg-[#007A3D] text-white border border-white/15 font-semibold text-xs px-4 py-2.5 rounded-xl min-h-[40px] inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
            >
              <span>লেয়ার ৩ লাইভ</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Primary KPI Strip (Warm Parchment & White Contrast) */}
      <section aria-label="সারসংক্ষেপ পরিসংখ্যান">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((kpi, idx) => (
            <Link
              key={kpi.label}
              href={kpi.href}
              style={{ transitionDelay: `${(idx + 1) * 55}ms` }}
              className={`group relative overflow-hidden p-5 rounded-2xl border transition-all duration-300 flex flex-col justify-between hover:-translate-y-0.5 active:scale-[0.99] hover:shadow-[0_12px_26px_-14px_rgba(15,41,32,0.16)] ${
                kpi.accent === "brass"
                  ? "bg-[#FAF7F1] border-[#F2B84B]/35 hover:border-[#92400E]/60"
                  : "bg-white border-[#0F2920]/12 hover:border-[#005C2E]/40"
              } ${motionClass}`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#92400E] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              />

              <div className="flex justify-between items-start gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold font-serif text-[#0F2920]">
                    {kpi.label}
                  </p>
                  <p className="text-xs text-[#4B6358] mt-0.5 line-clamp-1">
                    {kpi.sub}
                  </p>
                  <p className="text-3xl font-bold font-serif mt-3 text-[#0F2920]">
                    {loading
                      ? "..."
                      : kpi.value !== null
                        ? toBnDigits(kpi.value)
                        : "—"}
                  </p>
                </div>
                <span
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                    kpi.accent === "brass"
                      ? "bg-white border-[#F2B84B]/35 text-[#92400E]"
                      : "bg-[#FAF7F1] border-[#0F2920]/10 text-[#005C2E] group-hover:bg-[#0E5A38] group-hover:text-white"
                  }`}
                >
                  <AdminNavIcon route={kpi.iconRoute} className="w-5 h-5" />
                </span>
              </div>

              <div className="mt-4 pt-3 border-t border-[#0F2920]/10 flex items-center justify-between text-xs">
                <span className="font-medium text-[#005C2E] group-hover:text-[#0E5A38]">
                  {kpi.footer}
                </span>
                <span
                  className="text-[#92400E] font-semibold group-hover:translate-x-0.5 transition-transform"
                  aria-hidden="true"
                >
                  প্রবেশ →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Asymmetric Operational Workspace (Unboxed Editorial Grid + Deep Forest Security Card) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Cols: Quick Actions */}
        <section className="lg:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#0F2920]/10">
            <div>
              <h2 className="text-lg font-bold font-serif text-[#0F2920]">
                দ্রুত পরিচালনা প্যানেল
              </h2>
              <p className="text-xs text-[#4B6358]">
                গুরুত্বপূর্ণ মডিউল ও নিয়ন্ত্রণ কেন্দ্রে সরাসরি প্রবেশ করুন
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#005C2E] bg-white border border-[#0F2920]/12 px-3 py-1 rounded-md shrink-0 w-fit">
              <KhatamMark className="w-3.5 h-3.5 text-[#92400E]" />
              <span>সকল সেবা সচল</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {QUICK_ACTIONS.map((action, idx) => (
              <Link
                key={action.href}
                href={action.href}
                style={{ transitionDelay: `${120 + idx * 35}ms` }}
                className={`group relative overflow-hidden p-4 bg-white hover:bg-[#FAF7F1] border border-[#0F2920]/12 hover:border-[#005C2E]/40 rounded-2xl hover:-translate-y-0.5 active:scale-[0.99] hover:shadow-[0_10px_24px_-14px_rgba(15,41,32,0.14)] flex items-start gap-3.5 ${motionClass}`}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#92400E] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                />

                <span className="w-10 h-10 rounded-xl bg-[#FAF7F1] border border-[#0F2920]/10 text-[#005C2E] flex items-center justify-center shrink-0 group-hover:bg-[#0E5A38] group-hover:text-[#FEF08A] group-hover:border-[#0E5A38] transition-colors">
                  <AdminNavIcon route={action.href} className="w-5 h-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold font-serif text-[#0F2920] text-sm group-hover:text-[#005C2E] transition-colors truncate">
                      {action.title}
                    </h3>
                    <span className="text-[11px] font-medium text-[#92400E] shrink-0">
                      {action.section}
                    </span>
                  </div>
                  <p className="text-xs text-[#4B6358] mt-1 leading-relaxed line-clamp-2">
                    {action.desc}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Right 4 Cols: Mosque-Forest Security Posture + Warm Parchment Audit Card */}
        <aside className="lg:col-span-4 space-y-5">
          <div
            style={{ transitionDelay: "180ms" }}
            className={`relative overflow-hidden bg-[#0E5A38] border border-[#0B462C] border-b-2 border-b-[#F2B84B] rounded-2xl p-5 text-white shadow-xs ${motionClass}`}
          >
            <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-white/15">
              <h2 className="font-bold font-serif text-white text-sm flex items-center gap-2">
                <KhatamMark className="w-4 h-4 text-[#FEF08A]" />
                <span>নিরাপত্তা ও এনক্রিপশন</span>
              </h2>
              <span className="text-[11px] font-semibold text-[#FEF08A] bg-[#0B462C] border border-[#F2B84B]/40 px-2.5 py-0.5 rounded-md">
                সুরক্ষিত
              </span>
            </div>

            <ul className="divide-y divide-white/10 text-xs">
              {[
                { label: "পাসওয়ার্ড হ্যাশিং", val: "Argon2id Active" },
                { label: "২-ধাপ যাচাই (TOTP)", val: "AES-256-GCM" },
                { label: "লগইন সুরক্ষা", val: "৫ বার / ১৫ মি. লক" },
                { label: "সেশন কুকি", val: "httpOnly + CSRF" },
              ].map((item) => (
                <li
                  key={item.label}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-[#D5E6DC]">{item.label}</span>
                  <span className="font-mono text-[11px] font-semibold text-[#FEF08A]">
                    {item.val}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div
            style={{ transitionDelay: "240ms" }}
            className={`bg-[#FAF7F1] border border-[#0F2920]/12 rounded-2xl p-5 ${motionClass}`}
          >
            <h2 className="font-bold font-serif text-[#0F2920] text-base mb-1.5">
              অডিট ও জরুরি নিয়ন্ত্রণ
            </h2>
            <p className="text-xs text-[#4B6358] leading-relaxed mb-4">
              সকল অ্যাডমিন অ্যাকশন, হিজরি সমন্বয় এবং সিস্টেম অডিট লগ নিরীক্ষণ করুন।
            </p>
            <div className="space-y-2">
              <Link
                href="/admin/audit-logs"
                className="group flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#0E5A38] border border-[#0F2920]/12 text-xs font-semibold text-[#0F2920] hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <AdminNavIcon
                    route="/admin/audit-logs"
                    className="w-4 h-4 text-[#005C2E] group-hover:text-[#FEF08A]"
                  />
                  <span>অডিট লগ পর্যালোচনা</span>
                </span>
                <span className="text-[#92400E] group-hover:text-[#FEF08A]">
                  দেখুন →
                </span>
              </Link>
              <Link
                href="/admin/settings"
                className="group flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#0E5A38] border border-[#0F2920]/12 text-xs font-semibold text-[#0F2920] hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  <AdminNavIcon
                    route="/admin/settings"
                    className="w-4 h-4 text-[#005C2E] group-hover:text-[#FEF08A]"
                  />
                  <span>কিল সুইচ ও হিজরি সেটিংস</span>
                </span>
                <span className="text-[#92400E] group-hover:text-[#FEF08A]">
                  সমন্বয় →
                </span>
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
