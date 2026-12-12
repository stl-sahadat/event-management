"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Button,
  IconButton,
  Input,
  Textarea,
  Select,
  Checkbox,
  RadioGroup,
  Switch,
  DatePicker,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  Badge,
  Tabs,
  Modal,
  Drawer,
  Toast,
  Tooltip,
  Table,
  Pagination,
  Breadcrumb,
  Accordion,
  EmptyState,
  Skeleton,
  Spinner,
  StatTile,
  SectionHeader,
  PatternBackground,
} from "@/components/ui";

import {
  Reveal,
  Stagger,
  CountUp,
  Ticker,
  Slider,
  ScrollProgress,
} from "@/components/motion";

import { useMotionOk } from "@/lib/motion.config";

export default function ComponentLibraryPage() {
  const realMotionOk = useMotionOk();
  const [simulatedReducedMotion, setSimulatedReducedMotion] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [switchChecked, setSwitchChecked] = useState(true);
  const [checkboxChecked, setCheckboxChecked] = useState(true);
  const [radioValue, setRadioValue] = useState("online");
  const [currentPage, setCurrentPage] = useState(2);
  const [toastDismissed, setToastDismissed] = useState(false);

  // Design Token Reference Table Data
  const tableData = [
    {
      id: "1",
      componentName: "প্রাথমিক বাটন (Primary Button)",
      token: "--color-primary",
      category: "অ্যাকশন",
      a11yTarget: "৪৪px+",
      status: "সক্রিয়",
    },
    {
      id: "2",
      componentName: "কার্ড সারফেস (Card Surface)",
      token: "--color-surface-warm",
      category: "লেআউট",
      a11yTarget: "AA কন্ট্রাস্ট",
      status: "পরীক্ষিত",
    },
    {
      id: "3",
      componentName: "গোল্ড অ্যাকসেন্ট ব্যাজ (Gold Badge)",
      token: "--color-accent-gold",
      category: "নির্দেশক",
      a11yTarget: "AA টেক্সট",
      status: "সক্রিয়",
    },
  ];

  return (
    <div
      className={`min-h-screen bg-[var(--color-surface-warm)] text-[var(--color-foreground)] py-10 px-4 sm:px-6 lg:px-8 ${simulatedReducedMotion ? "motion-reduce" : ""}`}
    >
      <ScrollProgress />

      <div className="max-w-6xl mx-auto space-y-12">
        {/* Header & Motion Playground Toolbar */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-[var(--shadow-card)] border border-[var(--color-border-subtle)] space-y-4">
          <Breadcrumb
            items={[
              { label: "হোম", href: "/bn" },
              { label: "ডিজাইন সিস্টেম", href: "/bn/design-system" },
              { label: "কম্পোনেন্ট লাইব্রেরি" },
            ]}
          />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="primary" size="sm">
                  প্রম্পট U-4 কম্পোনেন্ট লাইব্রেরি
                </Badge>
                <Badge variant="gold" size="sm">
                  WCAG 2.1 AA Compliant
                </Badge>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold font-serif text-[var(--color-foreground)]">
                আস্-সুন্নাহ ডিজাইন সিস্টেম (Component Library)
              </h1>
              <p className="text-base text-[var(--color-foreground-muted)] mt-1">
                সকল প্রিমটিভ, স্টেট, অ্যাক্সেসিবিলিটি কন্ট্রোল এবং মোশন প্লেগ্রাউন্ড
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/bn/design-system/tokens"
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--color-primary-surface)] text-[var(--color-primary-text)] hover:bg-[var(--color-primary)] hover:text-white transition-colors"
              >
                টোকেন শোকেস দেখুন
              </Link>
              <Link
                href="/bn"
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)] transition-colors"
              >
                হোমপেজ
              </Link>
            </div>
          </div>

          {/* Motion Playground Controller */}
          <div className="pt-4 border-t border-[var(--color-border-subtle)] flex flex-wrap items-center justify-between gap-4 bg-[var(--color-surface-subtle)] p-4 rounded-xl">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)] animate-ping" />
              <span className="text-sm font-semibold text-[var(--color-foreground)]">
                মোশন প্লেগ্রাউন্ড (Motion Playground):
              </span>
              <span className="text-xs text-[var(--color-foreground-muted)]">
                {realMotionOk
                  ? "সিস্টেম অ্যানিমেশন অনুমোদিত"
                  : "সিস্টেমে রিডিউসড-মোশন চালু"}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <Switch
                checked={simulatedReducedMotion}
                onChange={setSimulatedReducedMotion}
                label={
                  <span className="text-xs font-semibold">
                    রিডিউসড মোশন সিমুলেশন (Simulate Reduced Motion)
                  </span>
                }
              />
            </div>
          </div>
        </div>

        {/* Section 1: Buttons & Interactive Controls */}
        <Card variant="default" padding="lg">
          <SectionHeader
            badge="ইন্টারঅ্যাক্টিভ বাটনসমূহ"
            title="বাটন ভ্যারিয়েন্ট ও স্টেটসমূহ (Buttons & IconButtons)"
            subtitle="প্রতিটি বাটনে ৪৪px স্পর্শ টার্গেট, ভিজিবল ফোকাস ও সকল ইন্টারঅ্যাক্টিভ স্টেট বাস্তবায়িত"
            align="left"
            className="mb-8"
          />

          <div className="space-y-6">
            {/* Variants */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                বাটন ভ্যারিয়েন্টসমূহ (Button Variants)
              </h4>
              <div className="flex flex-wrap gap-3">
                <Button variant="primary">প্রাইমারি বাটন (Primary)</Button>
                <Button variant="secondary">সেকেন্ডারি গোল্ড (Secondary)</Button>
                <Button variant="outline">আউটলাইন বাটন (Outline)</Button>
                <Button variant="ghost">ঘোস্ট বাটন (Ghost)</Button>
                <Button variant="destructive">
                  ডেসট্রাক্টিভ বাটন (Destructive)
                </Button>
              </div>
            </div>

            {/* States */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                বাটন স্টেটসমূহ (States: Default, Hover/Focus, Loading, Success,
                Disabled)
              </h4>
              <div className="flex flex-wrap gap-3">
                <Button variant="primary">ডিফল্ট স্টেট</Button>
                <Button variant="primary" isLoading>
                  অপেক্ষা করুন...
                </Button>
                <Button variant="primary" isSuccess>
                  সফল হয়েছে
                </Button>
                <Button variant="primary" disabled>
                  নিষ্ক্রিয় (Disabled)
                </Button>
                <Button variant="outline" disabled>
                  আউটলাইন নিষ্ক্রিয়
                </Button>
              </div>
            </div>

            {/* Sizes */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                সাইজ স্কেল (Sizes: Sm, Md, Lg)
              </h4>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm">স্মল বাটন (Sm)</Button>
                <Button size="md">মিডিয়াম বাটন (Md)</Button>
                <Button size="lg">লার্জ হিরো বাটন (Lg)</Button>
              </div>
            </div>

            {/* Icon Buttons */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                আইকন বাটনসমূহ (Icon Buttons with Screen-Reader Accessible Labels)
              </h4>
              <div className="flex flex-wrap items-center gap-3">
                <IconButton aria-label="অনুসন্ধান করুন" variant="primary">
                  <svg
                    className="w-5 h-5 fill-none stroke-current stroke-2"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </IconButton>
                <IconButton aria-label="নোটিফিকেশন" variant="outline">
                  <svg
                    className="w-5 h-5 fill-none stroke-current stroke-2"
                    viewBox="0 0 24 24"
                  >
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                </IconButton>
                <IconButton aria-label="পছন্দ তালিকা" variant="ghost">
                  <svg
                    className="w-5 h-5 fill-none stroke-current stroke-2"
                    viewBox="0 0 24 24"
                  >
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </IconButton>
                <IconButton aria-label="মুছে ফেলুন" variant="destructive">
                  <svg
                    className="w-5 h-5 fill-none stroke-current stroke-2"
                    viewBox="0 0 24 24"
                  >
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                </IconButton>
              </div>
            </div>
          </div>
        </Card>

        {/* Section 2: Form Controls */}
        <Card variant="default" padding="lg">
          <SectionHeader
            badge="ফর্ম এলিমেন্টস"
            title="ফর্ম ইনপুটসমূহ (Form Inputs & Validations)"
            subtitle="ক্লিন লেবেল, এরর স্টেট, হেল্পার টেক্সট ও কাস্টম অ্যাক্সেসিবল সিলেকশন"
            align="left"
            className="mb-8"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Input
              label="আপনার পূর্ণ নাম (Full Name)"
              placeholder="যেমন: মাওলানা মাহমুদ হাসান"
              helperText="জাতীয় পরিচয়পত্র অনুযায়ী লিখুন"
              required
            />

            <Input
              label="মোবাইল নম্বর (Mobile Number)"
              placeholder="+880 1XXXXXXXXX"
              error="সঠিক বাংলাদেশি মোবাইল নম্বর প্রদান করুন"
              required
            />

            <Select
              label="প্রশিক্ষণ বিভাগ (Training Category)"
              options={[
                { label: "সকল ক্যাটাগরি", value: "all" },
                { label: "ইমাম ও খতিব প্রশিক্ষণ", value: "imam" },
                { label: "সমাজসেবা ও দুর্যোগ ব্যবস্থাপনা", value: "relief" },
                { label: "দাওয়াহ ও ইসলামিক স্টাডিজ", value: "dawah" },
              ]}
              required
            />

            <DatePicker
              label="প্রশিক্ষণ শুরুর তারিখ (Start Date)"
              helperText="আপনার সুবিধাজনক সম্ভাব্য তারিখ বাছাই করুন"
            />

            <div className="md:col-span-2">
              <Textarea
                label="প্রশিক্ষণে অংশগ্রহণের উদ্দেশ্য (Motivation)"
                placeholder="সংক্ষেপে আপনার উদ্দেশ্য বর্ণনা করুন..."
                maxCharacters={300}
                value="ইসলামিক সমাজসেবা এবং দাওয়াহ কার্যক্রমে দক্ষতা বৃদ্ধি করতে আগ্রহী।"
                onChange={() => {}}
              />
            </div>

            <div className="space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)]">
                চেকবক্স ও রেডিও কন্ট্রোল (Checkbox & Radio)
              </h4>
              <Checkbox
                checked={checkboxChecked}
                onChange={(e) => setCheckboxChecked(e.target.checked)}
                label="আমি আস-সুন্নাহ ফাউন্ডেশনের নীতিমালা মেনে চলতে সম্মত"
                description="নিবন্ধন সম্পন্ন হলে এসএমএস নোটিফিকেশন পাবেন"
              />
              <Checkbox
                disabled
                checked={false}
                label="নিষ্ক্রিয় চেকবক্স অপশন (Disabled option)"
              />
            </div>

            <div className="space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)]">
                অংশগ্রহণের মাধ্যম (Format Selection)
              </h4>
              <RadioGroup
                name="format"
                value={radioValue}
                onChange={(e) => setRadioValue(e.target.value)}
                options={[
                  {
                    label: "সরাসরি অডিটোরিয়ামে উপস্থিত (In-person)",
                    value: "in-person",
                  },
                  {
                    label: "অনলাইন লাইভ স্ট্রিমিং (Online)",
                    value: "online",
                    description: "জুম লিংকের মাধ্যমে সরাসরি অংশগ্রহণ",
                  },
                ]}
              />

              <div className="pt-2">
                <Switch
                  checked={switchChecked}
                  onChange={setSwitchChecked}
                  label="এসএমএস নোটিফিকেশন অ্যালার্ট (SMS Alert)"
                  description="নতুন ইভেন্ট ঘোষণা হলে তাৎক্ষণিক বার্তা পাবেন"
                />
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[var(--color-border-subtle)]">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
              স্ট্রাকচার্ড কার্ড সাব-কম্পোনেন্টস (CardHeader, CardTitle, CardContent,
              CardFooter)
            </h4>
            <Card variant="elevated" padding="none" className="max-w-xl">
              <CardHeader className="p-5 pb-2">
                <Badge variant="gold" size="sm" className="w-fit mb-1">
                  গবেষণা সেল
                </Badge>
                <CardTitle>আস-সুন্নাহ স্কলারস ফোরাম</CardTitle>
                <CardDescription>
                  উন্নত ফিকহ ও ফতোয়া গবেষণা পরিষদ
                </CardDescription>
              </CardHeader>
              <CardContent className="px-5 py-2">
                <p className="text-sm text-[var(--color-foreground)] leading-relaxed">
                  নিয়মিত গবেষণাপত্র ও সাময়িকী প্রকাশের মাধ্যমে জাতির সমকালীন শরিয়াহ
                  ও সমাজসেবার চাহিদা পূরণ করা হয়।
                </p>
              </CardContent>
              <CardFooter className="p-5 pt-3">
                <span className="text-xs text-[var(--color-foreground-muted)]">
                  নিবন্ধিত স্কলার: ২৫০+
                </span>
                <Button size="sm" variant="outline">
                  বিস্তারিত দেখুন
                </Button>
              </CardFooter>
            </Card>
          </div>
        </Card>

        {/* Section 3: Badges, StatTiles & Feedback */}
        <Card variant="default" padding="lg">
          <SectionHeader
            badge="স্ট্যাটাস ও পরিমাপক"
            title="ব্যাজ, নোটিফিকেশন ও পরিসংখ্যান (Badges & StatTiles)"
            subtitle="বাংলা সংখ্যা, অ্যাক্সেন্ট কালার ও মার্জিত ফিডব্যাক ব্যানার"
            align="left"
            className="mb-8"
          />

          <div className="space-y-8">
            {/* Badges */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                ব্যাজ ভ্যারিয়েন্টসমূহ (Badge Palette)
              </h4>
              <div className="flex flex-wrap gap-2.5">
                <Badge variant="primary" dot>
                  আসন্ন ইভেন্ট
                </Badge>
                <Badge variant="gold" dot>
                  বিশেষ কর্মশালা
                </Badge>
                <Badge variant="success" dot>
                  রেজিস্ট্রেশন উন্মুক্ত
                </Badge>
                <Badge variant="warning" dot>
                  সীমিত আসন বাকি
                </Badge>
                <Badge variant="error" dot>
                  রেজিস্ট্রেশন সম্পন্ন
                </Badge>
                <Badge variant="neutral">আর্কাইভ</Badge>
                <Badge variant="outline">সার্টিফিকেট প্রাপ্ত</Badge>
              </div>
            </div>

            {/* StatTiles */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                পরিসংখ্যান ও ইমপ্যাক্ট টাইলস (StatTiles with Bengali Numerals)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatTile
                  value={<CountUp end={100} suffix="+" />}
                  label="মোট ইভেন্ট সম্পন্ন"
                  description="সারাদেশে আয়োজিত কর্মশালা"
                  icon={
                    <svg
                      className="w-5 h-5 fill-none stroke-current stroke-2"
                      viewBox="0 0 24 24"
                    >
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                  }
                />
                <StatTile
                  value={<CountUp end={10000} suffix="+" />}
                  label="প্রশিক্ষিত অংশগ্রহণকারী"
                  description="ইমাম, খতিব ও স্বেচ্ছাসেবক"
                  icon={
                    <svg
                      className="w-5 h-5 fill-none stroke-current stroke-2"
                      viewBox="0 0 24 24"
                    >
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  }
                />
                <StatTile
                  value={<CountUp end={50} suffix="+" />}
                  label="বিজ্ঞ প্রশিক্ষক ও স্কলার"
                  description="জাতীয় পর্যায়ের বিশেষজ্ঞবৃন্দ"
                  icon={
                    <svg
                      className="w-5 h-5 fill-none stroke-current stroke-2"
                      viewBox="0 0 24 24"
                    >
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  }
                />
                <StatTile
                  value={<CountUp end={64} />}
                  label="জেলা নেটওয়ার্ক কভারেজ"
                  description="বাংলাদেশের সকল প্রান্ত"
                  icon={
                    <svg
                      className="w-5 h-5 fill-none stroke-current stroke-2"
                      viewBox="0 0 24 24"
                    >
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                  }
                />
              </div>
            </div>

            {/* Toasts & Tooltips */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                ফিডব্যাক টোস্ট ও টুলটিপ (Toasts & Tooltips)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {!toastDismissed && (
                  <Toast
                    type="success"
                    title="রেজিস্ট্রেশন সফল হয়েছে"
                    message="আপনার আবেদনটি যাচাই করা হচ্ছে। শীঘ্রই কনফার্মেশন পাবেন।"
                    onDismiss={() => setToastDismissed(true)}
                  />
                )}
                <Toast
                  type="warning"
                  title="গুরুত্বপূর্ণ সতর্কতা"
                  message="আজ রাত ১২টার মধ্যে আবেদন সম্পন্ন করতে অনুরোধ করা হচ্ছে।"
                />
              </div>

              <div className="flex items-center gap-4 mt-4">
                <Tooltip content="আপনার অ্যাকাউন্টের বিস্তারিত তথ্য দেখুন">
                  <Button variant="outline" size="sm">
                    টুলটিপ টেস্ট (হোভার করুন)
                  </Button>
                </Tooltip>
                <Tooltip content="সনদ ডাউনলোড লিংক প্রস্তুত" position="bottom">
                  <Badge variant="primary" pill>
                    সার্টিফিকেট স্ট্যাটাস
                  </Badge>
                </Tooltip>
              </div>

              <div className="flex items-center gap-4 mt-4 pt-4 border-t border-[var(--color-border-subtle)]">
                <span className="text-xs font-semibold text-[var(--color-foreground-muted)]">
                  স্পিনার লোডার সাইজ:
                </span>
                <Spinner size="sm" />
                <Spinner size="md" />
                <Spinner size="lg" />
              </div>
            </div>
          </div>
        </Card>

        {/* Section 4: Disclosure, Tabs & Data Table */}
        <Card variant="default" padding="lg">
          <SectionHeader
            badge="তথ্য উপস্থাপন"
            title="ডিসক্লোজার, অ্যাকর্ডিয়ন ও ডেটা টেবিল"
            subtitle="ক্লিন গ্রিড উচ্চতা অ্যানিমেশন, অ্যাক্সেসিবল কিবোর্ড ট্যাব এবং পেজিনেশন"
            align="left"
            className="mb-8"
          />

          <div className="space-y-8">
            {/* Tabs */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                ট্যাব নেভিগেশন (Tabs Component)
              </h4>
              <Tabs
                items={[
                  {
                    id: "tab1",
                    label: "কোর্স বিবরণী (Overview)",
                    content: (
                      <div className="p-4 bg-[var(--color-surface-warm)] rounded-xl border border-[var(--color-border-subtle)] text-sm leading-relaxed">
                        ইমাম ও খতিবদের আধুনিক যোগাযোগ ও নেতৃত্ব দক্ষতা বৃদ্ধির জন্য এই
                        বিশেষ ৩ দিনের কোর্স প্রস্তুত করা হয়েছে।
                      </div>
                    ),
                  },
                  {
                    id: "tab2",
                    label: "পাঠ্যক্রম (Curriculum)",
                    content: (
                      <div className="p-4 bg-[var(--color-surface-warm)] rounded-xl border border-[var(--color-border-subtle)] text-sm leading-relaxed">
                        মডিউল ১: দাওয়াহ মূলনীতি • মডিউল ২: সামাজিক সংকট নিরসন •
                        মডিউল ৩: দুর্যোগ ব্যবস্থাপনা ও ত্রাণ কার্যক্রম।
                      </div>
                    ),
                  },
                  {
                    id: "tab3",
                    label: "যোগ্যতা ও শর্তাবলী (Eligibility)",
                    content: (
                      <div className="p-4 bg-[var(--color-surface-warm)] rounded-xl border border-[var(--color-border-subtle)] text-sm leading-relaxed">
                        ন্যূনতম কামিল বা দাওরায়ে হাদিস পাস এবং যেকোনো মসজিদে খতিব
                        বা ইমাম হিসেবে দায়িত্ব পালনরত।
                      </div>
                    ),
                  },
                ]}
              />
            </div>

            {/* Accordion */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                স্মুথ অ্যাকর্ডিয়ন (Accordion with Grid-Rows Height Animation)
              </h4>
              <Accordion
                items={[
                  {
                    id: "q1",
                    title: "প্রশিক্ষণে অংশগ্রহণের জন্য কি কোনো ফি প্রদান করতে হবে?",
                    content:
                      "না, আস-সুন্নাহ ফাউন্ডেশনের ইমাম ও খতিব প্রশিক্ষণ সম্পূর্ণ বিনামূল্যে আয়োজিত হয়। নির্বাচিত অংশগ্রহণকারীদের থাকা ও খাওয়ার ব্যবস্থা ফাউন্ডেশন বহন করে।",
                  },
                  {
                    id: "q2",
                    title: "বাছাই প্রক্রিয়া কীভাবে পরিচালিত হয়?",
                    content:
                      "আবেদনকারীদের তথ্য এবং সংক্ষিপ্ত প্রশ্নের উত্তরের ওপর ভিত্তি করে বিজ্ঞ স্কলার প্যানেল নিরপেক্ষভাবে প্রাথমিক বাছাই তালিকা চূড়ান্ত করেন।",
                  },
                  {
                    id: "q3",
                    title: "প্রশিক্ষণ শেষে কি সনদ প্রদান করা হবে?",
                    content:
                      "হ্যাঁ, সফলভাবে প্রশিক্ষণ এবং ফিল্ডওয়ার্ক সম্পন্নকারী সকল ট্রেইনিকে আস-সুন্নাহ ফাউন্ডেশনের পক্ষ থেকে ট্রু-টাইপ অফিসিয়াল সার্টিফিকেট প্রদান করা হয়।",
                  },
                ]}
              />
            </div>

            {/* Table & Pagination */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-3">
                ডেটা টেবিল ও পেজিনেশন (Sticky Header & Responsive Table)
              </h4>
              <Table
                columns={[
                  {
                    key: "componentName",
                    header: "কম্পোনেন্টের নাম",
                    sortable: true,
                  },
                  { key: "token", header: "CSS টোকেন" },
                  { key: "category", header: "ক্যাটাগরি" },
                  {
                    key: "a11yTarget",
                    header: "অ্যাক্সেসিবিলিটি",
                    align: "center",
                  },
                  {
                    key: "status",
                    header: "স্ট্যাটাস",
                    align: "center",
                    render: (row) => (
                      <Badge
                        variant={
                          row.status === "সক্রিয়"
                            ? "primary"
                            : row.status === "পরীক্ষিত"
                              ? "success"
                              : "gold"
                        }
                        size="sm"
                      >
                        {row.status}
                      </Badge>
                    ),
                  },
                ]}
                data={tableData}
                keyExtractor={(row) => row.id}
              />
              <div className="mt-4">
                <Pagination
                  currentPage={currentPage}
                  totalPages={5}
                  onPageChange={setCurrentPage}
                />
              </div>
            </div>

            {/* Modal & Drawer Triggers */}
            <div className="pt-4 flex flex-wrap items-center gap-4">
              <Button onClick={() => setIsModalOpen(true)}>
                মডাল ডায়ালগ খুলুন (Open Modal)
              </Button>
              <Button variant="outline" onClick={() => setIsDrawerOpen(true)}>
                মোবাইল ড্রয়ার খুলুন (Open Drawer)
              </Button>
            </div>
          </div>
        </Card>

        {/* Section 5: Motion Primitives Showcase */}
        <Card variant="default" padding="lg">
          <SectionHeader
            badge="মোশন প্রিমটিভস"
            title="মোশন কম্পোনেন্টস ও ইন্টারঅ্যাকশন"
            subtitle="জিরো লেআউট শিফট (CLS < 0.05), অটো-পজ, সোয়াইপ ও অ্যাক্সেসিবল ফলব্যাক"
            align="left"
            className="mb-8"
          />

          <div className="space-y-8">
            {/* Ticker */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-2">
                জরুরি নোটিশ টিকার (Continuous Marquee Ticker)
              </h4>
              <Ticker
                items={[
                  "জরুরি নোটিশ: আগামী ১২ ডিসেম্বরের ব্যাচের আবেদন গ্রহণ শেষ হচ্ছে",
                  "আস-সুন্নাহ স্কিল ডেভেলপমেন্ট ইনস্টিটিউটের নতুন ব্যাচ ঘোষণা",
                  "জাতীয় ইমাম সম্মেলনে অংশগ্রহণের জন্য ট্রেইনি পোর্টালে লগইন করুন",
                ]}
              />
            </div>

            {/* Slider */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-2">
                হিরো ইভেন্ট স্লাইডার (Hero Event Slider with Zoom & Touch Swipe)
              </h4>
              <Slider
                slides={[
                  {
                    id: "s1",
                    content: (
                      <PatternBackground className="w-full h-full p-8 sm:p-12 flex flex-col justify-center bg-gradient-to-r from-[var(--color-primary-surface)] to-white">
                        <Badge
                          variant="primary"
                          size="sm"
                          className="w-fit mb-3"
                        >
                          আসন্ন ফ্ল্যাগশিপ ইভেন্ট
                        </Badge>
                        <h3 className="text-2xl sm:text-4xl font-bold font-serif text-[var(--color-foreground)] max-w-xl leading-tight">
                          জাতীয় ইমাম ও খতিব সম্মেলন ২০২৬
                        </h3>
                        <p className="text-sm sm:text-base text-[var(--color-foreground-muted)] max-w-lg mt-2 leading-relaxed">
                          আস-সুন্নাহ অডিটোরিয়ামে আয়োজিত ৩ দিনব্যাপী বিশেষ কর্মশালায়
                          অংশগ্রহণের সুযোগ।
                        </p>
                        <div className="mt-6 flex items-center gap-3">
                          <Button size="md">নিবন্ধন করুন</Button>
                          <Button variant="outline" size="md">
                            বিস্তারিত জানুন
                          </Button>
                        </div>
                      </PatternBackground>
                    ),
                  },
                  {
                    id: "s2",
                    content: (
                      <div className="w-full h-full p-8 sm:p-12 flex flex-col justify-center bg-[var(--color-primary)] text-white">
                        <Badge variant="gold" size="sm" className="w-fit mb-3">
                          সমাজকল্যাণ কর্মসূচি
                        </Badge>
                        <h3 className="text-2xl sm:text-4xl font-bold font-serif max-w-xl leading-tight">
                          বৃক্ষরোপণ ও পরিবেশ সুরক্ষা উদ্যোগ
                        </h3>
                        <p className="text-sm sm:text-base opacity-90 max-w-lg mt-2 leading-relaxed">
                          দেশব্যাপী ১০ লক্ষ বৃক্ষরোপণের মাধ্যমে সবুজ বাংলাদেশ গড়ার
                          ইসলামিক প্রেরণা।
                        </p>
                        <div className="mt-6">
                          <Button variant="secondary" size="md">
                            অংশগ্রহণ করুন
                          </Button>
                        </div>
                      </div>
                    ),
                  },
                ]}
              />
            </div>

            {/* Reveal Single Item */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-2">
                রিভিল অ্যানিমেশন (Reveal Single Viewport Entry)
              </h4>
              <Reveal direction="up" distance={20} duration={400}>
                <div className="p-4 rounded-xl bg-white border border-[var(--color-primary)]/20 shadow-xs flex items-center justify-between">
                  <div>
                    <h5 className="font-bold text-sm text-[var(--color-foreground)]">
                      একক ভিউপোর্ট ফেড-আপ রিভিল
                    </h5>
                    <p className="text-xs text-[var(--color-foreground-muted)]">
                      স্ক্রল করার সাথে সাথে শুধুমাত্র একবার আলতো করে ফেড-আপ হবে।
                    </p>
                  </div>
                  <Badge variant="primary" size="sm">
                    Reveal Active
                  </Badge>
                </div>
              </Reveal>
            </div>

            {/* Stagger Grid */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-2">
                স্টেগার অ্যানিমেশন গ্রিড (Stagger Animation: ৬০ms Delay Step)
              </h4>
              <Stagger className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  {
                    num: "০১",
                    title: "নৈতিক নেতৃত্ব",
                    desc: "রাসূলুল্লাহ (সা.)-এর সুন্নাহর আলোকে নেতৃত্ব প্রদান",
                  },
                  {
                    num: "০২",
                    title: "সামাজিক ইতিবাচকতা",
                    desc: "মাদক, সন্ত্রাস ও অপরাধমুক্ত সমাজ গঠন",
                  },
                  {
                    num: "০৩",
                    title: "জরুরি ত্রাণ সহায়তা",
                    desc: "বন্যা ও প্রাকৃতিক দুর্যোগে মানুষের পাশে দাঁড়ানো",
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="p-5 rounded-2xl bg-white border border-[var(--color-border-subtle)] shadow-[var(--shadow-card)] space-y-2"
                  >
                    <span className="font-mono text-xl font-bold text-[var(--color-primary)]">
                      {item.num}
                    </span>
                    <h5 className="font-bold text-base text-[var(--color-foreground)]">
                      {item.title}
                    </h5>
                    <p className="text-xs text-[var(--color-foreground-muted)] leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </Stagger>
            </div>
          </div>
        </Card>

        {/* Section 6: Skeletons & Empty State */}
        <Card variant="default" padding="lg">
          <SectionHeader
            badge="লোডিং ও ফলব্যাক"
            title="স্কেলিটন শিমার ও এম্পটি স্টেট (Skeleton & Empty States)"
            subtitle="তথ্য না থাকলে সৌজন্যমূলক উপস্থাপন ও লোডিং অবস্থায় মসৃণ রূপান্তর"
            align="left"
            className="mb-8"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)]">
                স্কেলিটন লোডার (Loading Skeleton Placeholders)
              </h4>
              <div className="p-4 rounded-xl border border-[var(--color-border-subtle)] bg-white space-y-3">
                <div className="flex items-center gap-3">
                  <Skeleton variant="circle" width={44} height={44} />
                  <div className="space-y-1.5 flex-1">
                    <Skeleton variant="text" width="60%" />
                    <Skeleton variant="text" width="40%" />
                  </div>
                </div>
                <Skeleton variant="rect" height={80} />
                <div className="flex justify-end gap-2">
                  <Skeleton variant="text" width={80} height={36} />
                  <Skeleton variant="text" width={100} height={36} />
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-foreground-muted)] mb-2">
                এম্পটি স্টেট (No Data Fallback)
              </h4>
              <EmptyState
                title="কোনো নিবন্ধিত ইভেন্ট পাওয়া যায়নি"
                description="আপনি এখনো কোনো কর্মশালায় নিবন্ধন করেননি। অনুগ্রহ করে আসন্ন ইভেন্ট তালিকা দেখুন।"
                action={<Button size="sm">ইভেন্ট তালিকা দেখুন</Button>}
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Accessible Modal Demo */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="ইমাম প্রশিক্ষণ আবেদন নিশ্চিতকরণ"
        description="অনুগ্রহ করে আপনার তথ্যগুলো যাচাই করে নিন।"
      >
        <div className="space-y-4 text-sm">
          <p className="text-[var(--color-foreground-muted)] leading-relaxed">
            আপনি কি আস-সুন্নাহ অডিটোরিয়ামে অনুষ্ঠিতব্য ৩ দিনব্যাপী ইমাম ও খতিব প্রশিক্ষণ
            কর্মশালায় আবেদন করতে নিশ্চিত?
          </p>
          <div className="p-3 rounded-xl bg-[var(--color-primary-surface)] text-[var(--color-primary-text)] font-medium text-xs">
            আবেদন জমা দেওয়ার পর স্ক্রিনিং কমিটি যাচাই করে মোবাইলে ফলাফল জানাবে।
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[var(--color-border-subtle)]">
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              বাতিল করুন
            </Button>
            <Button variant="primary" onClick={() => setIsModalOpen(false)}>
              আবেদন জমা দিন
            </Button>
          </div>
        </div>
      </Modal>

      {/* Accessible Drawer Demo */}
      <Drawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title="দ্রুত নেভিগেশন মেনু"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--color-foreground-muted)]">
            মোবাইল ডিভাইসের জন্য টাচ-অপ্টিমাইজড স্লাইড-ওভার ড্রয়ার।
          </p>
          <div className="space-y-2">
            {[
              { label: "আমাদের সম্পর্কে", href: "/bn/about" },
              { label: "ইভেন্ট ক্যালেন্ডার", href: "/bn/events/calendar" },
              { label: "নোটিশ বোর্ড", href: "/bn/notice" },
              { label: "রিসোর্স লাইব্রেরি", href: "/bn/resources" },
              { label: "যোগাযোগ ও হেল্পলাইন", href: "/bn/contact" },
            ].map((link, idx) => (
              <Link
                key={idx}
                href={link.href}
                onClick={() => setIsDrawerOpen(false)}
                className="block p-3 rounded-xl hover:bg-[var(--color-primary-surface)] text-sm font-medium text-[var(--color-foreground)] transition-colors min-h-[44px] flex items-center"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </Drawer>
    </div>
  );
}
