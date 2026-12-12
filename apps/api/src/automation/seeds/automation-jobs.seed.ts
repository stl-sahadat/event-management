// Module: Automation Jobs & Templates Seeder
// Purpose: Seed standard catalog jobs J-1, J-2, J-3, J-4, J-5, and J-12 with idempotent upserts
// Key Features: Asia/Dhaka cron schedules, lunar milestone rules, Bangla templates, and idempotency

import { PrismaClient, AutomationScheduleType } from "@prisma/client";
import { SEED_TEMPLATES } from "./templates.data";

export async function seedAutomationJobsAndTemplates(prisma: PrismaClient) {
  // 1. Seed Notification Templates
  for (const t of SEED_TEMPLATES) {
    const existing = await prisma.notificationTemplate.findFirst({
      where: { name: t.name },
      orderBy: { version: "desc" },
    });

    if (!existing) {
      await prisma.notificationTemplate.create({
        data: {
          name: t.name,
          subject: t.subject,
          body: t.body,
          channel: t.channel,
          version: 1,
          isActive: true,
        },
      });
    }
  }

  // Helper to fetch template body
  const getTemplate = (name: string) => {
    const def = SEED_TEMPLATES.find((s) => s.name === name);
    return {
      name: def?.name || name,
      subject: def?.subject,
      body: def?.body || "",
    };
  };

  // 2. Define the Standard Automation Jobs
  const JOBS = [
    {
      name: "J-1: সাপ্তাহিক জুমার খুতবা সহায়িকা",
      description:
        "প্রতি মঙ্গলবার সকাল ৯টায় ইমামদের জন্য জুমার খুতবা নির্দেশিকা ও পোর্টালে প্রকাশিত পিডিএফ লিংক প্রেরণ।",
      scheduleType: AutomationScheduleType.CRON,
      cronExpression: "0 9 * * 2", // Every Tuesday at 09:00 Asia/Dhaka
      hijriRule: null,
      audienceConfig: { category: "IMAM" },
      template: getTemplate("j1_weekly_khutba"),
      channels: ["SMS", "EMAIL"],
      enabled: true,
    },
    {
      name: "J-2: সোম ও বৃহস্পতিবারের নফল রোজা স্মরণ",
      description:
        "প্রতি রবিবার ও বুধবার আসরের পর সোম ও বৃহস্পতিবারের সুন্নত নফল রোজার স্মরণ বার্তা।",
      scheduleType: AutomationScheduleType.CRON,
      cronExpression: "30 16 * * 0,3", // Every Sunday and Wednesday at 16:30 Asia/Dhaka (after Asr)
      hijriRule: null,
      audienceConfig: { all: true, activityStatus: "ACTIVE" },
      template: getTemplate("j2_nafl_fast_reminder"),
      channels: ["SMS"],
      enabled: true,
    },
    {
      name: "J-3: মাসিক আইয়ামে বিজের রোজা স্মরণ",
      description:
        "প্রতি হিজরি মাসের ১২ তারিখ মাগরিবের পর ১৩, ১৪ ও ১৫ তারিখের আইয়ামে বিজের সুন্নত রোজার স্মরণ বার্তা।",
      scheduleType: AutomationScheduleType.HIJRI,
      cronExpression: null,
      hijriRule: {
        type: "PREDEFINED",
        event: "AYYAM_AL_BEED_REMINDER",
        afterMaghrib: true,
        time: "18:30",
      },
      audienceConfig: { all: true, activityStatus: "ACTIVE" },
      template: getTemplate("j3_ayyam_al_bid_reminder"),
      channels: ["SMS"],
      enabled: true,
    },
    {
      name: "J-4: জিলহজের প্রথম ১০ দিনের বিশেষ আমল",
      description:
        "জিলহজের প্রথম দশক শুরু উপলক্ষ্যে বিশেষ তাকবির, দান-সদকা ও আমল স্মরণ।",
      scheduleType: AutomationScheduleType.HIJRI,
      cronExpression: null,
      hijriRule: {
        type: "PREDEFINED",
        event: "DHUL_HIJJAH_FIRST_10_DAYS",
        afterMaghrib: true,
        time: "19:00",
      },
      audienceConfig: { all: true, activityStatus: "ACTIVE" },
      template: getTemplate("j4_dhul_hijjah_10_days"),
      channels: ["SMS", "EMAIL"],
      enabled: true,
    },
    {
      name: "J-4: পবিত্র আশুরার রোজা স্মরণ",
      description: "মহররম মাসের ৯ ও ১০ তারিখের আশুরার রোজার সুন্নাহ আমল স্মরণ।",
      scheduleType: AutomationScheduleType.HIJRI,
      cronExpression: null,
      hijriRule: {
        type: "PREDEFINED",
        event: "ASHURA",
        afterMaghrib: true,
        time: "19:00",
      },
      audienceConfig: { all: true, activityStatus: "ACTIVE" },
      template: getTemplate("j4_ashura_fast"),
      channels: ["SMS"],
      enabled: true,
    },
    {
      name: "J-4: আসন্ন মাহে রমজানের পূর্বপ্রস্তুতি",
      description:
        "শাবান মাসের ১৫ তারিখ থেকে রমজানের স্বাগত প্রস্তুতিমূলক আমল ও নির্দেশনা।",
      scheduleType: AutomationScheduleType.HIJRI,
      cronExpression: null,
      hijriRule: {
        type: "PREDEFINED",
        event: "RAMADAN_PREPARATION",
        afterMaghrib: true,
        time: "19:00",
      },
      audienceConfig: { all: true, activityStatus: "ACTIVE" },
      template: getTemplate("j4_ramadan_preparation"),
      channels: ["SMS", "EMAIL"],
      enabled: true,
    },
    {
      name: "J-5: নতুন রিসোর্স প্রকাশনা বিজ্ঞপ্তি",
      description:
        "পোর্টালে নতুন শিক্ষা উপাদান বা খুতবা পিডিএফ আপলোড হওয়ার সাথে সাথে সংশ্লিষ্ট প্রশিক্ষণার্থীদের তাৎক্ষণিক নোটিফিকেশন।",
      scheduleType: AutomationScheduleType.EVENT_DRIVEN,
      cronExpression: null,
      hijriRule: null,
      audienceConfig: { all: true },
      template: getTemplate("j5_resource_published"),
      channels: ["SMS"],
      enabled: true,
    },
    {
      name: "J-12: প্রশিক্ষণ কার্যক্রম সময়সীমা ও চেক-ইন স্মরণ",
      description:
        "আবেদনের শেষ সময়সীমা, নির্বাচন ফলাফল ও ইভেন্ট শুরুর পূর্বে ভেন্যু নির্দেশনাসহ কিউআর পাস সরবরাহ।",
      scheduleType: AutomationScheduleType.EVENT_DRIVEN,
      cronExpression: null,
      hijriRule: null,
      audienceConfig: { all: true },
      template: getTemplate("j12_event_t_minus_1_day"),
      channels: ["SMS"],
      enabled: true,
    },
    {
      name: "J-6: সমকালীন বিষয়ে ত্রৈমাসিক অনলাইন দক্ষতা সেশন",
      description:
        "প্রতি ৩-৪ মাস পর পর প্রোডাক্টিভিটি, সোশ্যাল মিডিয়া আসক্তি হ্রাস ও মানসিক স্বাস্থ্য বিষয়ক বিশেষ অনলাইন ক্লাস।",
      scheduleType: AutomationScheduleType.CRON,
      cronExpression: "0 20 15 1,4,7,10 *", // Quarterly on the 15th at 20:00 Asia/Dhaka
      hijriRule: null,
      audienceConfig: { all: true, activityStatus: "ACTIVE" },
      template: getTemplate("j6_skill_session_quarterly"),
      channels: ["SMS", "EMAIL"],
      enabled: true,
    },
    {
      name: "J-9: শায়খ আহমাদুল্লাহর সাথে লাইভ পরামর্শ সভা",
      description:
        "প্রতি ৪ মাস পর পর (বছরে ৩ বার) ইমাম ও প্রশিক্ষণার্থীদের সাথে শায়খ আহমাদুল্লাহর সরাসরি প্রশ্নোত্তর ও পরামর্শ।",
      scheduleType: AutomationScheduleType.CRON,
      cronExpression: "0 20 20 3,7,11 *", // Every 4 months on the 20th at 20:00 Asia/Dhaka
      hijriRule: null,
      audienceConfig: {
        category: ["IMAM", "MADRASA_TEACHER"],
        activityStatus: "ACTIVE",
      },
      template: getTemplate("sheikh_consultation_invite"),
      channels: ["SMS", "EMAIL"],
      enabled: true,
    },
    {
      name: "J-7: মাসিক কার্যক্রম রিপোর্ট ও ছবি সংগ্রহ রিমাইন্ডার",
      description:
        "প্রতি মাসের ২৫ তারিখ সকাল ১০:০০ টায় প্রশিক্ষণপ্রাপ্ত ইমাম ও ভলান্টিয়ারদের কাছে মাসিক কাজের রিপোর্ট ও ছবি জমার স্মার্ট ম্যাজিক লিংক প্রেরণ।",
      scheduleType: AutomationScheduleType.CRON,
      cronExpression: "0 10 25 * *",
      hijriRule: null,
      audienceConfig: { all: true, activityStatus: "ACTIVE" },
      template:
        "আসসালামু আলাইকুম! আস-সুন্নাহ ফাউন্ডেশন থেকে অনুরোধ: অনুগ্রহ করে আপনার চলতি মাসের দাওয়াহ ও সমাজসেবামূলক কাজের ছবি ও সংক্ষিপ্ত রিপোর্ট জমা দিন: {{portalUrl}}",
      channels: ["SMS", "EMAIL"],
      enabled: true,
    },
  ];

  // 3. Upsert Automation Jobs
  for (const job of JOBS) {
    const existing = await prisma.automationJob.findUnique({
      where: { name: job.name },
    });

    if (!existing) {
      await prisma.automationJob.create({
        data: {
          name: job.name,
          description: job.description,
          scheduleType: job.scheduleType,
          cronExpression: job.cronExpression,
          hijriRule: job.hijriRule || undefined,
          audienceConfig: job.audienceConfig,
          template: job.template,
          channels: job.channels,
          enabled: job.enabled,
        },
      });
    } else {
      await prisma.automationJob.update({
        where: { id: existing.id },
        data: {
          description: job.description,
          scheduleType: job.scheduleType,
          cronExpression: job.cronExpression,
          hijriRule: job.hijriRule || undefined,
          audienceConfig: job.audienceConfig,
          template: job.template,
          channels: job.channels,
          enabled: job.enabled,
        },
      });
    }
  }
}
