"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { getHomeHref, getLocalePrefix } from "@/lib/locale-path";

export default function Footer({
  districtCircularsEnabled = false,
}: {
  districtCircularsEnabled?: boolean;
}) {
  const pathname = usePathname();
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = getLocalePrefix(locale);
  const homeHref = getHomeHref(locale);
  const [contactInput, setContactInput] = useState("");
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState("");

  if (
    pathname?.startsWith("/admin") ||
    /^\/(?:(bn|en|ar)\/)?trainee(?:\/|$)/.test(pathname || "")
  ) {
    return null;
  }

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = contactInput.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    const cleanedPhone = trimmed.replace(/[\s-]/g, "");
    const isMobile = /^(?:\+?88)?01[3-9]\d{8}$/.test(cleanedPhone);

    if (!isEmail && !isMobile) {
      setStatus("error");
      setMessage(
        isEn
          ? "Please enter a valid email or 11-digit mobile number (e.g. 017XXXXXXXX)"
          : "একটি বৈধ ইমেইল অথবা ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)"
      );
      return;
    }

    setStatus("loading");
    setMessage("");
    try {
      const payload = isEmail ? { email: trimmed } : { mobile: cleanedPhone };
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setStatus("success");
        setMessage(
          isEn
            ? "Subscribed to newsletter and notices successfully! Thank you."
            : "নিউজলেটার ও নোটিশ সাবস্ক্রিপশন সফল হয়েছে! ধন্যবাদ।"
        );
        setContactInput("");
      } else {
        setStatus("error");
        setMessage(
          isEn
            ? "Could not complete subscription. Please try again later."
            : "সাবস্ক্রিপশন সম্পন্ন করা সম্ভব হয়নি। পরে চেষ্টা করুন।"
        );
      }
    } catch {
      setStatus("error");
      setMessage(
        isEn
          ? "Unable to connect to the server."
          : "সার্ভারে সংযোগ করা সম্ভব হয়নি।"
      );
    }
  };

  return (
    <footer className="relative overflow-hidden bg-brand-950 text-ivory/85">
      {/* Static Single-Layer Official As-Sunnah Multi-Dome Mosque Skyline (Fixed, Zero Motion) */}
      <div
        className="pointer-events-none select-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <img
          src="/assets/footer-mosque-near.webp"
          alt=""
          className="absolute inset-x-0 bottom-0 w-full h-full object-cover object-bottom opacity-30"
        />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-brand-950 to-transparent" />
      </div>
      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-18">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-md">
            <Link
              href={homeHref}
              aria-label={isEn ? "As-Sunnah Foundation Home" : "আস-সুন্নাহ ফাউন্ডেশন হোম"}
              className="inline-block mb-4"
            >
              <img
                src="/as-sunnah-logo-light.svg"
                alt={isEn ? "As-Sunnah Foundation" : "আস-সুন্নাহ ফাউন্ডেশন"}
                className="h-16 w-auto object-contain drop-shadow-sm select-none"
              />
            </Link>
            <p className="mt-2 text-base leading-relaxed text-ivory/80">
              {isEn
                ? "Official training, workshop, da'wah seminar, and automated follow-up portal hosted at As-Sunnah Auditorium."
                : isAr
                  ? "البوابة الرسمية لبرامج التدريب وورش العمل والندوات الدعوية والمتابعة الآلية في قاعة مؤسسة السنة."
                  : "আস-সুন্নাহ অডিটোরিয়ামে আয়োজিত ইমাম প্রশিক্ষণ, মাদরাসা পরিচালনা কর্মশালা, দাওয়াহ সেমিনার ও স্বয়ংক্রিয় ফলো-আপ প্ল্যাটফর্ম।"}
            </p>
            <div className="mt-5 flex items-center gap-3.5">
              {[
                {
                  href: "https://www.facebook.com/assunnahfoundationbd",
                  label: "As-Sunnah Foundation Facebook",
                  path: "M13.5 9H16V6h-2.5C11.57 6 10 7.57 10 9.5V11H8v3h2v7h3v-7h2.5l.5-3H13v-1.5c0-.28.22-.5.5-.5z",
                },
                {
                  href: "https://www.youtube.com/@As-SunnahFoundationbd",
                  label: "As-Sunnah Foundation YouTube",
                  path: "M21.58 7.19a2.5 2.5 0 0 0-1.76-1.77C18.25 5 12 5 12 5s-6.25 0-7.82.42A2.5 2.5 0 0 0 2.42 7.19 26.2 26.2 0 0 0 2 12a26.2 26.2 0 0 0 .42 4.81 2.5 2.5 0 0 0 1.76 1.77C5.75 19 12 19 12 19s6.25 0 7.82-.42a2.5 2.5 0 0 0 1.76-1.77A26.2 26.2 0 0 0 22 12a26.2 26.2 0 0 0-.42-4.81zM10 15V9l5.2 3-5.2 3z",
                },
                {
                  href: "https://www.linkedin.com/company/assunnahfoundation",
                  label: "As-Sunnah Foundation LinkedIn",
                  path: "M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z",
                },
              ].map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  className="footer-social-3d"
                >
                  <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d={social.path} />
                  </svg>
                </a>
              ))}
            </div>
          </div>

          {/* 3 Link Columns */}
          <div className="flex flex-wrap gap-10 lg:gap-14 text-base">
            {[
              {
                heading: isEn ? "Quick Links" : isAr ? "روابط سريعة" : "প্রধান লিংক",
                items: [
                  { href: homeHref, label: isEn ? "Home" : isAr ? "الرئيسية" : "হোম" },
                  { href: `${prefix}/events`, label: isEn ? "Events" : isAr ? "الفعاليات" : "ইভেন্ট" },
                  { href: `${prefix}/notice`, label: isEn ? "Notices" : isAr ? "الإعلانات" : "নোটিশ" },
                  { href: `${prefix}/about`, label: isEn ? "About Us" : isAr ? "من نحن" : "আমাদের সম্পর্কে" },
                  ...(districtCircularsEnabled
                    ? [
                        {
                          href: `${prefix}/circulars`,
                          label: isEn
                            ? "Training Circulars"
                            : isAr
                              ? "نشرات التدريب"
                              : "নিয়োগ ও প্রশিক্ষণ বিজ্ঞপ্তি",
                        },
                      ]
                    : []),
                ],
              },
              {
                heading: isEn ? "Media & Contact" : isAr ? "الإعلام والتواصل" : "মিডিয়া ও যোগাযোগ",
                items: [
                  { href: `${prefix}/blog`, label: isEn ? "Blog & Articles" : isAr ? "المدونة والمقالات" : "ব্লগ ও প্রবন্ধ" },
                  { href: `${prefix}/gallery`, label: isEn ? "Photo & Video Gallery" : isAr ? "معرض الصور والفيديو" : "ফটো ও ভিডিও গ্যালারি" },
                  { href: `${prefix}/resources`, label: isEn ? "Resources & Khutbah" : isAr ? "المصادر والخطب" : "রিসোর্স ও খুতবা" },
                  { href: `${prefix}/contact`, label: isEn ? "Contact" : isAr ? "اتصل بنا" : "যোগাযোগ" },
                ],
              },
              {
                heading: isEn ? "Venue & Portals" : isAr ? "القاعة والبوابات" : "ভেন্যু ও পোর্টাল",
                items: [
                  { href: `${prefix}/check-in`, label: isEn ? "Auditorium Check-In" : isAr ? "تسجيل الحضور بالقاعة" : "অডিটোরিয়াম চেক-ইন" },
                  { href: `${prefix}/trainee`, label: isEn ? "Trainee Portal" : isAr ? "بوابة المتدرب" : "প্রশিক্ষণার্থী পোর্টাল" },
                  { href: "/admin", label: isEn ? "Admin Portal" : isAr ? "بوابة الإدارة" : "প্রশাসনিক পোর্টাল" },
                  { href: `${prefix}/events/calendar`, label: isEn ? "Event Calendar" : isAr ? "تقويم الفعاليات" : "ইভেন্ট ক্যালেন্ডার" },
                  { href: `${prefix}/events/status`, label: isEn ? "Track Application" : isAr ? "تتبع الطلب" : "আবেদন যাচাই" },
                ],
              },
            ].map((col) => (
              <div key={col.heading}>
                <span className="block font-bold text-lime-300 mb-3.5">
                  {col.heading}
                </span>
                <ul className="space-y-2.5 text-ivory/75">
                  {col.items.map((item) => (
                    <li key={item.href}>
                      <Link href={item.href} className="footer-link-3d">
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Clean Unboxed Newsletter Row directly over Footer Mosque Skyline */}
        <div className="mt-12 border-t border-white/15 pt-10">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h3 className="text-lg sm:text-xl font-bold !text-white">
                {isEn
                  ? "Subscribe for Regular Notices & Newsletter"
                  : isAr
                    ? "اشترك للحصول على الإعلانات والنشرة الإخبارية"
                    : "নিয়মিত নোটিশ ও নিউজলেটার পেতে সাবস্ক্রাইব করুন"}
              </h3>
              <p className="mt-1 text-sm text-white/85">
                {isEn
                  ? "Enter your email or mobile number to receive updates on trainings, workshops, and khutbahs."
                  : isAr
                    ? "أدخل بريدك الإلكتروني أو رقم هاتفك لتلقي تحديثات الدورات وورش العمل والخطب."
                    : "নতুন প্রশিক্ষণ, কর্মশালা ও খুতবার আপডেট সরাসরি পেতে আপনার ইমেইল অথবা মোবাইল নম্বর যুক্ত করুন।"}
              </p>
            </div>
            <form
              onSubmit={handleSubscribe}
              className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto lg:min-w-[450px]"
            >
              <input
                type="text"
                value={contactInput}
                onChange={(e) => setContactInput(e.target.value)}
                placeholder={
                  isEn
                    ? "Email or mobile (01XXXXXXXXX)"
                    : isAr
                      ? "البريد الإلكتروني أو رقم الهاتف..."
                      : "ইমেইল বা মোবাইল নম্বর (01XXXXXXXXX)"
                }
                aria-label={isEn ? "Email or mobile number" : isAr ? "البريد الإلكتروني أو رقم الهاتف" : "ইমেইল অথবা মোবাইল নম্বর"}
                className="flex-1 rounded-xl border border-white/25 bg-white px-4 py-3 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent-500 shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)]"
              />
              <button
                type="submit"
                disabled={status === "loading"}
                className="btn-glint-primary rounded-xl bg-gradient-to-b from-accent-400 to-accent-500 hover:from-accent-300 hover:to-accent-400 px-6 py-3 text-sm font-bold text-brand-950 cursor-pointer disabled:opacity-60 shadow-[0_6px_18px_rgba(240,146,43,0.32),inset_0_1px_0_rgba(255,255,255,0.45)] hover:shadow-[0_10px_24px_rgba(240,146,43,0.45)]"
              >
                {status === "loading"
                  ? isEn
                    ? "Submitting..."
                    : isAr
                      ? "جاري الإرسال..."
                      : "পাঠানো হচ্ছে..."
                  : isEn
                    ? "Subscribe"
                    : isAr
                      ? "اشترك الآن"
                      : "সাবস্ক্রাইব করুন"}
              </button>
            </form>
          </div>
          {message && (
            <p
              className={`mt-3 text-sm font-medium ${
                status === "success" ? "text-lime-100" : "text-amber-200"
              }`}
            >
              {message}
            </p>
          )}
        </div>

        <div className="mt-10 flex flex-col gap-4 border-t border-accent-500/30 pt-8 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-ivory/70">
            {isEn
              ? "© 2026 As-Sunnah Foundation. All rights reserved."
              : isAr
                ? "© ٢٠٢٦ مؤسسة السنة. جميع الحقوق محفوظة."
                : "© ২০২৬ আস-সুন্নাহ ফাউন্ডেশন। সর্বস্বত্ব সংরক্ষিত।"}
          </p>
          <div className="flex flex-wrap gap-6 text-ivory/75">
            {[
              { href: `${prefix}/contact`, label: isEn ? "Help & Contact" : isAr ? "المساعدة والتواصل" : "সাহায্য ও যোগাযোগ" },
              { href: `${prefix}/terms`, label: isEn ? "Terms & Conditions" : isAr ? "الشروط والأحكام" : "শর্তাবলী ও নীতিমালা" },
              { href: `${prefix}/privacy`, label: isEn ? "Privacy Policy" : isAr ? "سياسة الخصوصية" : "গোপনীয়তা নীতি" },
            ].map((legal) => (
              <Link key={legal.href} href={legal.href} className="footer-link-3d">
                <span>{legal.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
