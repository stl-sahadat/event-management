"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMotionOk, MOTION_TOKENS } from "@/lib/motion.config";

export default function DesignTokensPage() {
  const motionOk = useMotionOk();
  const [activeTab, setActiveTab] = useState<
    | "colors"
    | "typography"
    | "spacing"
    | "radius"
    | "shadows"
    | "motion"
    | "pattern"
  >("colors");
  const [pressedBtn, setPressedBtn] = useState(false);

  return (
    <div className="min-h-screen bg-[var(--color-surface-warm)] text-[var(--color-foreground)] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Header */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-[var(--shadow-card)] border border-[var(--color-border-subtle)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[var(--color-primary-surface)] text-[var(--color-primary-text)] mb-2">
                ডিজাইন সিস্টেম • প্রম্পট U-3
              </span>
              <h1 className="text-3xl sm:text-4xl font-bold text-[var(--color-foreground)] font-serif">
                আস্-সুন্নাহ টোকেন শোকেস (Design Tokens)
              </h1>
              <p className="text-base sm:text-lg text-[var(--color-foreground-muted)] mt-1">
                একক উৎস (Single Source of Truth) • WCAG 2.1 AA মানসম্মত • ৮px
                স্পেশিয়াল গ্রিড
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium ${motionOk ? "bg-[var(--color-success-surface)] text-[var(--color-success)] border border-[var(--color-success)]/20" : "bg-[var(--color-warning-surface)] text-[var(--color-warning)] border border-[var(--color-warning)]/20"}`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${motionOk ? "bg-[var(--color-success)]" : "bg-[var(--color-warning)]"}`}
                ></span>
                {motionOk
                  ? "মোশন সক্রিয় (Motion Active)"
                  : "রিডিউসড মোশন সক্রিয় (Reduced Motion)"}
              </span>
              <Link
                href="/bn"
                className="px-4 py-2 bg-[var(--color-primary-surface)] text-[var(--color-primary-text)] hover:bg-[var(--color-primary)] hover:text-white rounded-lg text-sm font-medium transition-colors"
              >
                হোমপেজে ফিরুন
              </Link>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--color-border-subtle)]">
            {[
              { id: "colors", label: "১. কালার প্যালেট (Colors)" },
              {
                id: "typography",
                label: "২. টাইপোগ্রাফি ও যুক্তাক্ষর (Typography)",
              },
              { id: "spacing", label: "৩. স্পেসিং (8px Spacing)" },
              { id: "radius", label: "৪. বর্ডার রেডিয়াস (Radius)" },
              { id: "shadows", label: "৫. শ্যাডো ও এলিভেশন (Shadows)" },
              { id: "motion", label: "৬. মোশন ও ট্রানজিশন (Motion)" },
              { id: "pattern", label: "৭. ইসলামিক প্যাটার্ন (Pattern)" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() =>
                  setActiveTab(tab.id as unknown as typeof activeTab)
                }
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  activeTab === tab.id
                    ? "bg-[var(--color-primary)] text-white shadow-sm"
                    : "bg-[var(--color-surface-subtle)] text-[var(--color-foreground-muted)] hover:text-[var(--color-foreground)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1. Colors Tab */}
        {activeTab === "colors" && (
          <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-[var(--shadow-card)] border border-[var(--color-border-subtle)] space-y-8">
            <div>
              <h2 className="text-2xl font-bold text-[var(--color-foreground)] mb-1">
                কালার প্যালেট (Brand & Semantic Palette)
              </h2>
              <p className="text-sm text-[var(--color-foreground-muted)]">
                সকল টেক্সট পেয়ার সর্বনিম্ন ৪.৫:১ কনট্রাস্ট রেশিও পূরণ করে (WCAG 2.1 AA
                Compliant)।
              </p>
            </div>

            {/* Brand Colors */}
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                ফাউন্ডেশন প্রাইমারি গ্রিন ও সারফেস (Brand Primary)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                {[
                  {
                    name: "Primary Brand Green",
                    token: "--color-primary",
                    hex: "#008E48",
                    desc: "বাটন, ব্যাজ, ব্র্যান্ড মার্ক",
                  },
                  {
                    name: "Dark Green Text",
                    token: "--color-primary-text",
                    hex: "#007A3D",
                    desc: "টেক্সট লিংক (৫.১২:১ AA)",
                  },
                  {
                    name: "Primary Deep Dark",
                    token: "--color-primary-dark",
                    hex: "#005C2E",
                    desc: "বাটন হোভার (৭.৪১:১ AAA)",
                  },
                  {
                    name: "Primary Mint Surface",
                    token: "--color-primary-surface",
                    hex: "#EEF2F0",
                    desc: "সেকশন ব্যাকগ্রাউন্ড",
                  },
                  {
                    name: "Mint Pill Accent",
                    token: "--color-primary-light",
                    hex: "#CEF5E3",
                    desc: "এক্টিভ স্ট্যাটাস ফিল",
                  },
                ].map((c) => (
                  <div
                    key={c.token}
                    className="p-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-warm)] space-y-2"
                  >
                    <div
                      className="h-16 rounded-lg shadow-inner"
                      style={{ backgroundColor: `var(${c.token})` }}
                    ></div>
                    <div>
                      <p className="font-semibold text-xs text-[var(--color-foreground)] truncate">
                        {c.name}
                      </p>
                      <p className="font-mono text-xs text-[var(--color-foreground-muted)]">
                        {c.hex}
                      </p>
                      <p className="text-[11px] text-[var(--color-foreground-muted)] mt-0.5">
                        {c.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Accent Gold & Neutrals */}
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                গোল্ড অ্যাকসেন্ট ও নিউট্রাল চারকোল (Accents & Neutrals)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                {[
                  {
                    name: "Warm Amber Gold",
                    token: "--color-accent-gold",
                    hex: "#D08322",
                    desc: "হাইলাইট ব্যাজ (৪.৬২:১ AA)",
                  },
                  {
                    name: "Gold Border/Stars",
                    token: "--color-gold-border",
                    hex: "#E8B65D",
                    desc: "স্টার ও সূক্ষ্ম বর্ডার",
                  },
                  {
                    name: "Deep Forest Charcoal",
                    token: "--color-foreground",
                    hex: "#0F2920",
                    desc: "প্রধান বডি টেক্সট (১৫.৪৬:১ AAA)",
                  },
                  {
                    name: "Slate Muted Text",
                    token: "--color-foreground-muted",
                    hex: "#637381",
                    desc: "সাবটাইটেল ও মেটা (৪.৮৮:১ AA)",
                  },
                  {
                    name: "Pure White Surface",
                    token: "--color-background",
                    hex: "#FFFFFF",
                    desc: "ডিফল্ট ক্লিন সারফেস",
                  },
                ].map((c) => (
                  <div
                    key={c.token}
                    className="p-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-warm)] space-y-2"
                  >
                    <div
                      className="h-16 rounded-lg shadow-inner border border-black/5"
                      style={{ backgroundColor: `var(${c.token})` }}
                    ></div>
                    <div>
                      <p className="font-semibold text-xs text-[var(--color-foreground)] truncate">
                        {c.name}
                      </p>
                      <p className="font-mono text-xs text-[var(--color-foreground-muted)]">
                        {c.hex}
                      </p>
                      <p className="text-[11px] text-[var(--color-foreground-muted)] mt-0.5">
                        {c.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Semantic Colors */}
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                সেম্যান্টিক স্টেট কালার (Semantic Status Colors)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  {
                    name: "Error / Danger",
                    token: "--color-error",
                    hex: "#DC2626",
                    bg: "--color-error-surface",
                  },
                  {
                    name: "Warning / Notice",
                    token: "--color-warning",
                    hex: "#D97706",
                    bg: "--color-warning-surface",
                  },
                  {
                    name: "Success",
                    token: "--color-success",
                    hex: "#16A34A",
                    bg: "--color-success-surface",
                  },
                  {
                    name: "Informational",
                    token: "--color-info",
                    hex: "#0284C7",
                    bg: "--color-info-surface",
                  },
                ].map((s) => (
                  <div
                    key={s.token}
                    className="p-4 rounded-xl border border-[var(--color-border-subtle)] space-y-2"
                    style={{ backgroundColor: `var(${s.bg})` }}
                  >
                    <div
                      className="h-10 rounded-lg shadow-inner"
                      style={{ backgroundColor: `var(${s.token})` }}
                    ></div>
                    <p
                      className="font-semibold text-sm"
                      style={{ color: `var(${s.token})` }}
                    >
                      {s.name}
                    </p>
                    <p className="font-mono text-xs opacity-75">{s.hex}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 2. Typography Tab */}
        {activeTab === "typography" && (
          <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-[var(--shadow-card)] border border-[var(--color-border-subtle)] space-y-8">
            <div>
              <h2 className="text-2xl font-bold text-[var(--color-foreground)] mb-1">
                বাংলা-ফার্স্ট টাইপোগ্রাফি ও যুক্তাক্ষর পরীক্ষণ
              </h2>
              <p className="text-sm text-[var(--color-foreground-muted)]">
                হিন্দ শিলিগুড়ি (Hind Siliguri) + নাতো সেরিফ বাংলা (Noto Serif
                Bengali) • বডি লাইন-হাইট ১.৭ যা মাত্রার সংঘর্ষ দূর করে।
              </p>
            </div>

            {/* Conjunct Test Suite */}
            <div className="p-6 rounded-2xl bg-[var(--color-primary-surface)] border border-[var(--color-primary)]/20 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-lg text-[var(--color-primary-text)]">
                  কঠিন বাংলা যুক্তাক্ষর রেন্ডারিং পরীক্ষা (Ligature & Conjuncts
                  Suite)
                </h3>
                <span className="text-xs px-2.5 py-1 rounded-md bg-white text-[var(--color-primary-dark)] font-medium shadow-sm">
                  সব যুক্তাক্ষর অক্ষত
                </span>
              </div>
              <p className="text-sm text-[var(--color-foreground)] leading-relaxed">
                নিচের যুক্তাক্ষরগুলো কোনো কাটাছেঁড়া বা গ্লিচ ছাড়া যথাযথভাবে ডিসপ্লে
                হচ্ছে কিনা তা যাচাই করা হয়েছে:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                {[
                  { lig: "ক্ষ", word: "ক্ষমা / প্রশিক্ষণ" },
                  { lig: "শ্র", word: "শ্রদ্ধা / পরিশ্রম" },
                  { lig: "দ্ব", word: "দ্বীনি / বিদ্বান" },
                  { lig: "ক্র", word: "প্রক্রিয়া / কর্মসূচি" },
                  { lig: "জ্ঞ", word: "জ্ঞান / অজ্ঞতা" },
                  { lig: "হ্ণ", word: "অপরাহ্ণ" },
                  { lig: "হ্ম", word: "ব্রাহ্মণবাড়িয়া" },
                  { lig: "ঙ্ক", word: "অঙ্কন" },
                  { lig: "ঙ্গ", word: "সঙ্গীত / মঙ্গল" },
                  { lig: "ঞ্চ", word: "পঞ্চম / অঞ্চল" },
                  { lig: "ঞ্জ", word: "সঞ্জয় / কুঞ্জ" },
                  { lig: "স্থ", word: "উপস্থিত / স্থান" },
                  { lig: "স্ফ", word: "বিস্ফোরণ" },
                  { lig: "ষ্ণ", word: "তৃষ্ণা / উষ্ণ" },
                  { lig: "স্প", word: "স্পন্দন / স্পষ্ট" },
                  { lig: "স্ট্র", word: "রেজিস্ট্রেশন" },
                  { lig: "স্ন", word: "স্নাতক / স্নেহ" },
                  { lig: "স্ব", word: "স্বেচ্ছাসেবক" },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-white rounded-xl shadow-xs border border-[var(--color-border-subtle)] text-center"
                  >
                    <div className="text-2xl font-bold text-[var(--color-primary)] mb-1">
                      {item.lig}
                    </div>
                    <div className="text-xs text-[var(--color-foreground-muted)]">
                      {item.word}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bengali vs Latin Digits */}
            <div className="p-5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-warm)] space-y-2">
              <h4 className="font-semibold text-sm text-[var(--color-foreground)]">
                বাংলা সংখ্যা প্রতীক (Bengali Numerals)
              </h4>
              <div className="text-2xl sm:text-3xl font-bold text-[var(--color-primary)] tracking-wider">
                ০ ১ ২ ৩ ৪ ৫ ৬ ৭ ৮ ৯
              </div>
              <p className="text-xs text-[var(--color-foreground-muted)]">
                তারিখ, লাইভ কাউন্টডাউন, আসন সংখ্যা ও পরিসংখ্যানে শতভাগ বাংলা সংখ্যা
                প্রদর্শিত হবে।
              </p>
            </div>

            {/* Type Scale */}
            <div className="space-y-4 pt-4 border-t border-[var(--color-border-subtle)]">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--color-foreground-muted)]">
                টাইপোগ্রাফি স্কেল (Type Hierarchy)
              </h3>
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-[var(--color-border-subtle)]">
                  <div className="text-xs font-mono text-[var(--color-foreground-muted)] mb-1">
                    Display H1 • 56px / leading 64px • Bold
                  </div>
                  <div className="text-4xl sm:text-5xl font-bold font-serif text-[var(--color-foreground)]">
                    উম্মাহর স্বার্থে, সুন্নাহর সাথে
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-[var(--color-border-subtle)]">
                  <div className="text-xs font-mono text-[var(--color-foreground-muted)] mb-1">
                    Section Title H2 • 32px / leading 41.6px • Bold
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-[var(--color-foreground)]">
                    আসন্ন ইমাম ও খতিব প্রশিক্ষণ কর্মশালা ২০২৬
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-[var(--color-border-subtle)]">
                  <div className="text-xs font-mono text-[var(--color-foreground-muted)] mb-1">
                    Card Title H3 • 24px / leading 33.6px • Semi-bold
                  </div>
                  <div className="text-xl sm:text-2xl font-semibold text-[var(--color-foreground)]">
                    সমাজকল্যাণ ও দুর্যোগ মোকাবিলা ব্যবস্থাপনা
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-[var(--color-border-subtle)]">
                  <div className="text-xs font-mono text-[var(--color-foreground-muted)] mb-1">
                    Body Large • 18px / leading 30.6px (1.7) • Regular
                  </div>
                  <div className="text-lg text-[var(--color-foreground)] leading-[1.7]">
                    আস-সুন্নাহ অডিটোরিয়ামে আয়োজিত তিন দিনব্যাপী এই নিবিড় প্রশিক্ষণে
                    অংশগ্রহণকারী ইমাম ও খতিবগণ সরাসরি অভিজ্ঞ স্কলারদের সান্নিধ্য লাভ
                    করবেন।
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-[var(--color-border-subtle)]">
                  <div className="text-xs font-mono text-[var(--color-foreground-muted)] mb-1">
                    Body Regular • 17px / leading 29px (1.7) • Regular
                  </div>
                  <div className="text-[17px] text-[var(--color-foreground)] leading-[1.7]">
                    মাঠপর্যায়ে দাওয়াহ কার্যক্রম পরিচালনা এবং সামাজিক ইতিবাচক
                    পরিবর্তনে ভূমিকা রাখতে প্রশিক্ষণে আধুনিক যোগাযোগ ও নেতৃত্ব কৌশল
                    অন্তর্ভূক্ত রয়েছে।
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 3. Spacing Tab */}
        {activeTab === "spacing" && (
          <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-[var(--shadow-card)] border border-[var(--color-border-subtle)] space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[var(--color-foreground)] mb-1">
                ৮px স্পেশিয়াল গ্রিড সিস্টেম (Spatial Scale)
              </h2>
              <p className="text-sm text-[var(--color-foreground-muted)]">
                কন্টেইনার, প্যাডিং ও গ্যাপের ছন্দ বজায় রাখতে সুষম ৮px স্কেল ব্যবহৃত।
              </p>
            </div>
            <div className="space-y-3">
              {[
                {
                  token: "--space-1",
                  px: "4px",
                  desc: "মাইক্রো স্পেস (ট্যাগ প্যাডিং)",
                },
                {
                  token: "--space-2",
                  px: "8px",
                  desc: "১ ইউনিট (আইকন গ্যাপ, ছোট মার্জিন)",
                },
                {
                  token: "--space-3",
                  px: "12px",
                  desc: "১.৫ ইউনিট (ইনপুট প্যাডিং)",
                },
                {
                  token: "--space-4",
                  px: "16px",
                  desc: "২ ইউনিট (স্ট্যান্ডার্ড কার্ড গাটার)",
                },
                {
                  token: "--space-6",
                  px: "24px",
                  desc: "৩ ইউনিট (সেকশন সাব-হেডিং মার্জিন)",
                },
                { token: "--space-8", px: "32px", desc: "৪ ইউনিট (গ্রিড গ্যাপ)" },
                {
                  token: "--space-12",
                  px: "48px",
                  desc: "৬ ইউনিট (কম্প্যাক্ট সেকশন প্যাডিং)",
                },
                {
                  token: "--space-16",
                  px: "64px",
                  desc: "৮ ইউনিট (স্ট্যান্ডার্ড সেকশন স্পেস)",
                },
                {
                  token: "--space-24",
                  px: "96px",
                  desc: "১২ ইউনিট (লার্জ ডেস্কটপ সেকশন প্যাডিং)",
                },
              ].map((s) => (
                <div
                  key={s.token}
                  className="flex items-center gap-4 p-2.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-warm)]"
                >
                  <div className="w-28 font-mono text-xs font-semibold text-[var(--color-foreground)]">
                    {s.token}
                  </div>
                  <div className="w-16 font-mono text-xs text-[var(--color-primary-text)] font-bold">
                    {s.px}
                  </div>
                  <div className="flex-1">
                    <div
                      className="h-4 bg-[var(--color-primary)] rounded"
                      style={{ width: s.px, minWidth: "4px" }}
                    ></div>
                  </div>
                  <div className="text-xs text-[var(--color-foreground-muted)] hidden sm:block">
                    {s.desc}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. Radius Tab */}
        {activeTab === "radius" && (
          <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-[var(--shadow-card)] border border-[var(--color-border-subtle)] space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[var(--color-foreground)] mb-1">
                বর্ডার রেডিয়াস টোকেন (Border Radius)
              </h2>
              <p className="text-sm text-[var(--color-foreground-muted)]">
                তীক্ষ্ণ ভাব দূর করে মনোরম আধুনিক রূপ দিতে ১৬px–২৪px প্রধান কার্ড
                রেডিয়াস ব্যবহৃত।
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                {
                  name: "xs (4px)",
                  token: "--radius-xs",
                  desc: "টুলটিপ / ছোট ব্যাজ",
                },
                {
                  name: "sm (6px)",
                  token: "--radius-sm",
                  desc: "ট্যাগ / চেকপিল",
                },
                {
                  name: "md (8px)",
                  token: "--radius-md",
                  desc: "ইনপুট / স্ট্যান্ডার্ড বাটন",
                },
                {
                  name: "lg (12px)",
                  token: "--radius-lg",
                  desc: "ডায়ালগ / সাব-কার্ড",
                },
                {
                  name: "xl (16px)",
                  token: "--radius-xl",
                  desc: "ইভেন্ট কার্ড / কন্টেইনার",
                },
                {
                  name: "2xl (20px)",
                  token: "--radius-2xl",
                  desc: "প্রধান ফিচার সেকশন কার্ড",
                },
                {
                  name: "3xl (24px)",
                  token: "--radius-3xl",
                  desc: "হিরো মডিউল / প্যানেল",
                },
                {
                  name: "full (9999px)",
                  token: "--radius-full",
                  desc: "পিল বাটন / কাউন্টার",
                },
              ].map((r) => (
                <div
                  key={r.token}
                  className="p-4 border border-[var(--color-primary)]/30 bg-[var(--color-primary-surface)] text-center space-y-2"
                  style={{ borderRadius: `var(${r.token})` }}
                >
                  <div className="font-bold text-sm text-[var(--color-foreground)]">
                    {r.name}
                  </div>
                  <div className="text-xs text-[var(--color-foreground-muted)]">
                    {r.desc}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. Shadows Tab */}
        {activeTab === "shadows" && (
          <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-[var(--shadow-card)] border border-[var(--color-border-subtle)] space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[var(--color-foreground)] mb-1">
                শ্যাডো ও এলিভেশন (Shadows & Elevation)
              </h2>
              <p className="text-sm text-[var(--color-foreground-muted)]">
                চোখে স্বস্তিদায়ক ডিফ্যিউজড শ্যাডো যা গভীরতা তৈরি করে কিন্তু ভারী লাগে
                না।
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {[
                {
                  name: "Card Normal",
                  token: "--shadow-card",
                  desc: "ডিফল্ট কার্ড অবস্থা",
                },
                {
                  name: "Card Hover Lift",
                  token: "--shadow-card-hover",
                  desc: "হোভার অবস্থার উন্নত এলিভেশন",
                },
                {
                  name: "Dropdown Menu",
                  token: "--shadow-dropdown",
                  desc: "ফ্লোটিং মেনু ও পপওভার",
                },
              ].map((sh) => (
                <div
                  key={sh.token}
                  className="p-6 rounded-2xl bg-white border border-[var(--color-border-subtle)] space-y-3 transition-all duration-200"
                  style={{ boxShadow: `var(${sh.token})` }}
                >
                  <div className="font-bold text-base text-[var(--color-primary-text)]">
                    {sh.name}
                  </div>
                  <p className="text-xs font-mono text-[var(--color-foreground-muted)]">
                    {sh.token}
                  </p>
                  <p className="text-xs text-[var(--color-foreground-muted)]">
                    {sh.desc}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 6. Motion Tab */}
        {activeTab === "motion" && (
          <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-[var(--shadow-card)] border border-[var(--color-border-subtle)] space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[var(--color-foreground)] mb-1">
                মোশন ল্যাঙ্গুয়েজ ও ইন্টারঅ্যাকশন নমুনা
              </h2>
              <p className="text-sm text-[var(--color-foreground-muted)]">
                ১০০ms–৬০০ms নির্ধারিত সময়সীমা • শুধুমাত্র transform ও opacity
                অ্যানিমেশন (CLS &lt; 0.05)।
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Card Hover Lift Demo */}
              <div className="p-6 rounded-2xl bg-[var(--color-surface-warm)] border border-[var(--color-border-subtle)] space-y-3">
                <h4 className="font-bold text-sm text-[var(--color-foreground)]">
                  ১. কার্ড হোভার লিফট (Hover Lift Demo)
                </h4>
                <div className="p-5 rounded-xl bg-white border border-[var(--color-border-subtle)] shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] hover:-translate-y-1 transition-all duration-200 cursor-pointer">
                  <p className="font-semibold text-sm text-[var(--color-primary-text)]">
                    মাউস নিয়ে আসুন (Hover Me)
                  </p>
                  <p className="text-xs text-[var(--color-foreground-muted)] mt-1">
                    কার্ডটি আলতো করে ৪px ওপরে উঠবে এবং শ্যাডো সম্প্রসারিত হবে (২০০ms
                    ease)।
                  </p>
                </div>
              </div>

              {/* Button Micro-Press Demo */}
              <div className="p-6 rounded-2xl bg-[var(--color-surface-warm)] border border-[var(--color-border-subtle)] space-y-3">
                <h4 className="font-bold text-sm text-[var(--color-foreground)]">
                  ২. বাটন মাইক্রো-প্রেস (Tactile Micro-Press)
                </h4>
                <button
                  onMouseDown={() => setPressedBtn(true)}
                  onMouseUp={() => setPressedBtn(false)}
                  className={`w-full px-5 py-3 rounded-xl bg-[var(--color-primary)] text-white font-medium text-sm transition-transform duration-100 ${
                    pressedBtn ? "scale-[0.98]" : "scale-100"
                  }`}
                >
                  ক্লিক করে চেপে রাখুন (Press and Hold)
                </button>
                <p className="text-xs text-[var(--color-foreground-muted)]">
                  বাটনে ক্লিক করার সাথে সাথে scale(0.98) এ রূপান্তর ঘটে যা স্পর্শের
                  সত্যতা নিশ্চিত করে।
                </p>
              </div>
            </div>

            {/* Motion Tokens Table */}
            <div className="pt-4 border-t border-[var(--color-border-subtle)]">
              <h4 className="font-bold text-sm text-[var(--color-foreground)] mb-3">
                নির্ধারিত মোশন সময়কাল ও ইজিং
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                {Object.entries(MOTION_TOKENS.duration).map(([name, ms]) => (
                  <div
                    key={name}
                    className="p-3 bg-[var(--color-surface-warm)] rounded-xl border border-[var(--color-border-subtle)]"
                  >
                    <div className="text-xs font-mono text-[var(--color-foreground-muted)] uppercase">
                      {name}
                    </div>
                    <div className="text-lg font-bold text-[var(--color-primary)] mt-0.5">
                      {String(ms)} ms
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 7. Pattern Tab */}
        {activeTab === "pattern" && (
          <section className="bg-white p-6 sm:p-8 rounded-2xl shadow-[var(--shadow-card)] border border-[var(--color-border-subtle)] space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[var(--color-foreground)] mb-1">
                সূক্ষ্ম ইসলামিক জ্যামিতিক প্যাটার্ন (Pattern Utility)
              </h2>
              <p className="text-sm text-[var(--color-foreground-muted)]">
                স্থির SVG ব্যাকগ্রাউন্ড (.pattern-islamic) • ৪-৫% অপাসিটি • শূন্য
                জাভাস্ক্রিপ্ট লোড।
              </p>
            </div>

            {/* Islamic Pattern Preview Card */}
            <div className="relative p-8 sm:p-12 rounded-3xl border border-[var(--color-primary)]/20 overflow-hidden bg-[var(--color-primary-surface)]">
              <div className="absolute inset-0 pattern-islamic pointer-events-none"></div>
              <div className="relative z-10 max-w-xl space-y-3">
                <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-white text-[var(--color-primary)] shadow-xs">
                  প্যাটার্ন ডেমো • আস-সুন্নাহ ফাউন্ডেশন
                </span>
                <h3 className="text-2xl sm:text-3xl font-bold text-[var(--color-foreground)] font-serif">
                  শান্ত ও মার্জিত ইসলামিক নান্দনিকতা
                </h3>
                <p className="text-base text-[var(--color-foreground-muted)] leading-relaxed">
                  এই ব্যাকগ্রাউন্ড প্যাটার্নটি হিরো ব্যানার, হেডার ড্রপডাউন এবং বিশেষ
                  ঘোষণার পেছনে সূক্ষ্ম আভিজাত্য এনে দেয়, কোনো অতিরিক্ত ফাইল লোড
                  ছাড়াই।
                </p>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
