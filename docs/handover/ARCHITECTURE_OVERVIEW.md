# As-Sunnah Foundation: Comprehensive System Architecture Overview

## আস্-সুন্নাহ ফাউন্ডেশন: প্ল্যাটফর্ম আর্কিটেকচার ও কারিগরি রূপরেখা

**Document Version:** 1.0 (Production Architecture Reference)  
**System Name:** As-Sunnah Imam & Trainee Management Platform  
**Target Environments:** Staging (`staging.assunnah.org`) & Production (`assunnah.org`)

---

## ১. নির্বাহী সারসংক্ষেপ (Executive Architectural Summary)

আস্-সুন্নাহ ফাউন্ডেশনের দেশব্যাপী ইমাম ও দ্বীনি নেতৃবৃন্দের ব্যবস্থাপনা প্ল্যাটফর্মটি একটি উচ্চ-কার্যক্ষমতাসম্পন্ন, স্কেলেবল ও নিরাপদ ডিস্ট্রিবিউটেড ওয়েব অ্যাপ্লিকেশন। প্ল্যাটফর্মটি বাংলাদেশ সরকারের ভৌগোলিক প্রশাসনিক কাঠামো (৮টি বিভাগ, ৬৪টি জেলা, ৪৯৫টি উপজেলা এবং ৪৫৫৪টি ইউনিয়ন) সরাসরি ম্যাপিং করে পরিচালিত হয়।

### মূল আর্কিটেকচারাল মূলনীতি (Architectural Principles)

1. **কঠোর ডেটা গোপনীয়তা (Strict Privacy Boundaries):** অভ্যন্তরীণ মূল্যায়ন ও গোপন স্টার রেটিং (১-৫ স্টার) কেবল অনুমোদিত অ্যাডমিনের জন্য দৃশ্যমান। কোনো অবস্থাতেই এপিআই রেসপন্সে ট্রেইনিদের নিকট এটি প্রকাশ পায় না।
2. **ভৌগোলিক আইসোলেশন (Geographic Hierarchy Isolation):** আঞ্চলিক হালকাহ বা শায়খ সফরের বার্তা কঠোরভাবে সংশ্লিষ্ট এলাকার সীমানায় আবদ্ধ থাকে; অন্য জেলার একজন ইমামও তা পান না।
3. **উচ্চ সহনশীলতা ও অফলাইন ফার্স্ট (Offline-First Check-In):** প্রত্যন্ত অঞ্চলের দুর্বল ইন্টারনেট সংযোগেও গেট কিউআর চেক-ইন PWA অফলাইনে কাজ করে এবং নেটওয়ার্ক পেলেই সিংক্রোনাইজ হয়।
4. **অ্যাসিঙ্ক্রোনাস ও নন-ব্লকিং (BullMQ Automation):** হাজার হাজার এসএমএস প্রেরণ ও শিডিউল রুটিন মূল ওয়েব সার্ভারকে কোনোভাবেই ধীরগতি করে না।

---

## ২. সি৪ মডেল আর্কিটেকচার (C4 Model Architecture)

### লেভেল ১: সিস্টেম কনটেক্সট ডায়াগ্রাম (Level 1: System Context Diagram)

```mermaid
graph TD
    PublicUser[সাধারণ মুসুল্লি / দর্শনার্থী] -->|ইভেন্ট দেখা ও আবেদন| Platform[আস্-সুন্নাহ ইমাম প্ল্যাটফর্ম]
    Imam[প্রশিক্ষণার্থী ইমাম / খতীব] -->|ওটিপি / ম্যাজিক লিংক লগইন| Platform
    Coordinator[আঞ্চলিক সমন্বয়ক] -->|আঞ্চলিক ব্রডকাস্ট ও কল লগ| Platform
    GateStaff[গেট ভলান্টিয়ার] -->|কিউআর কোড স্ক্যানার| Platform
    Admin[সুপার অ্যাডমিন ও নেতৃত্ব] -->|নীতিমালা, হিজরি ও রিপোর্ট| Platform

    Platform -->|এসএমএস নোটিফিকেশন| SMSProvider[SSL Wireless Gateway]
    Platform -->|ম্যাপ ও নেভিগেশন| OpenStreetMap[OpenStreetMap & GeoData]
    Platform -->|লাইভ স্ট্রিম| YouTube[YouTube Video API]
```

---

### লেভেল ২: কনটেইনার ডায়াগ্রাম (Level 2: Container Diagram)

```mermaid
graph LR
    subgraph Web_Tier[ফ্রন্টএন্ড লেয়ার]
        NextApp[Next.js 16 Web App<br/>React Server Components<br/>Port 3000]
    end

    subgraph API_Tier[অ্যাপ্লিকেশন লেয়ার]
        NestAPI[NestJS Core API<br/>REST Endpoints<br/>Port 3001]
        Worker[BullMQ Standalone Worker<br/>Async Job Processor]
    end

    subgraph Data_Tier[পারসিস্টেন্স লেয়ার]
        PostgreSQL[(PostgreSQL 15 Database<br/>Prisma ORM<br/>Port 5432)]
        Redis[(Redis 7 Cache<br/>Queues & Locks<br/>Port 6379)]
    end

    NextApp -->|JSON / HTTPS| NestAPI
    NestAPI -->|Prisma Pg Adapter| PostgreSQL
    NestAPI -->|ioredis / Cache| Redis
    Worker -->|Job Queue Consumption| Redis
    Worker -->|Atomic Transactions| PostgreSQL
```

---

### লেভেল ৩: ব্যাকএন্ড কম্পোনেন্ট ডায়াগ্রাম (Level 3: Component Diagram)

```mermaid
graph TD
    subgraph Core_Modules[কোর মডিউলসমূহ]
        AuthModule[Auth & TOTP Module]
        EventModule[Event & Form Engine]
        ScreeningModule[Auto-Screening Engine]
        CheckInModule[QR Check-In Engine]
    end

    subgraph Operational_Modules[অপারেশনাল মডিউলসমূহ]
        BroadcastModule[Regional Broadcast Engine]
        EmergencyModule[Disaster Relief Engine]
        AutomationModule[Annual Calendar Scheduler]
        ActivityModule[Photo & Points Ledger]
        RetentionModule[Red Flag & Call Logs]
        ReportsModule[J-10 Review Pack Generator]
    end

    AuthModule --> NestAPI
    EventModule --> NestAPI
    BroadcastModule --> Worker
    AutomationModule --> Worker
    ActivityModule --> NestAPI
```

---

## ৩. গুরুত্বপূর্ণ ডেটা ফ্লো ও লাইফসাইকেল (Key Data Flows)

### ক) গেস্ট আবেদন ও ওটিপি ভেরিফিকেশন ফ্লো (Guest Application & OTP Flow)

1. আবেদনকারী কোনো পূর্ব পাসওয়ার্ড ছাড়াই ১১ ডিজিটের মোবাইল নম্বর দিয়ে আবেদন জমা দেন।
2. সার্ভার নম্বরটিকে `+8801XXXXXXXXX` ফরম্যাটে নরমালাইজ করে এবং ডুপ্লিকেট প্রোফাইল মার্জ করে।
3. ক্রোম অ্যান্ড্রয়েডে WebOTP API স্বয়ংক্রিয়ভাবে এসএমএস থেকে কোড রিড করে ফর্ম পূরণ করে।

### খ) কিউআর চেক-ইন ও কনকারেন্সি প্রটেকশন (Gate Check-In & Idempotency)

- গেটের ভলান্টিয়ার কিউআর কোড স্ক্যান করলে PWA লোকাল IndexedDB-তে ক্যাশ থাকা টোকেনের সাথে মিলিয়ে দেখে।
- ডুপ্লিকেট স্ক্যান রোধে ডাটাবেজ লেভেলে কন্ডিশনাল আপডেট `UPDATE "CheckIn" SET "checkedIn" = true WHERE id = $1 AND "checkedIn" = false` চালানো হয়, যা TOCTOU রেস কন্ডিশন পুরোপুরি দূর করে।

### গ) ফটো ভেরিফিকেশন ও ইমিউটেবল পয়েন্ট লেজার (Activity & Ledger Flow)

1. ইমামের আপলোডকৃত ছবি `sharp` লাইব্রেরির মাধ্যমে এক্সিফ মেটাডেটা যাচাই হয় এবং ভৌগোলিক স্থানাঙ্ক রিড করা হয়।
2. পারসেপচুয়াল হ্যাশ (`pHash`) গণনার মাধ্যমে পূর্বে জমা দেওয়া কোনো ডুপ্লিকেট ছবি সাথে সাথে চিহ্নিত হয়।
3. অনুমোদনের পর `PointLedger` টেবিলে অপরিবর্তনীয় (Append-only) ক্রেডিট এন্ট্রি তৈরি হয়। বাতিল করা হলে নতুন ডেবিট এন্ট্রি দ্বারা পয়েন্ট রিভার্স করা হয়।

---

## ৪. নিরাপত্তা ও আইসোলেশন ফ্রেমওয়ার্ক (Security Architecture)

1. **গোপন স্টার রেটিং সুরক্ষা:**
   - ডেটাবেজ কুয়েরি সিলেকশনে সাধারণ ট্রেইনিদের ক্ষেত্রে `stars`, `internalNotes` ফিল্ড পুরোপুরি বাদ থাকে।
   - `TraineeSanitizerInterceptor` গ্লোবালি যেকোনো আউটগোয়িং JSON রেসপন্স থেকে সংবেদনশীল ফিল্ডগুলো স্বয়ংক্রিয়ভাবে স্ক্র্যাব (Scrub) করে ফেলে।
2. **ন্যূনতম সুবিধাপ্রাপ্ত ডাটাবেজ ইউজার (Least-Privilege DB Users):**
   - সাধারণ অ্যাপ চলে `assunnah_app` ইউজার দ্বারা (কোনো `DROP TABLE` বা `ALTER` অনুমতি নেই)।
   - মাইগ্রেশন চালানো হয় পৃথক `assunnah_migration` ইউজার দিয়ে।
3. **ক্রিপ্টোগ্রাফিক সুরক্ষা ও ব্রুটফোর্স প্রতিরোধ:**
   - পাসওয়ার্ড সংরক্ষণে ব্যবহৃত হয়েছে মেমোরি-হার্ড **Argon2id** হ্যাশিং।
   - অ্যাডমিন লগইনে ৫ বার ভুল হলে স্বয়ংক্রিয়ভাবে অ্যাকাউন্ট ১৫ মিনিটের জন্য লক হয়।
   - ম্যাজিক লিংক তৈরিতে ব্যবহৃত হয়েছে ১২৮-বিট ক্রিপ্টোগ্রাফিক র্যান্ডম সিএসপিআরএনজি (`crypto.randomBytes(16)`), যা ব্রুটফোর্স অনুমান অসম্ভব করে তোলে।

---

## ৫. স্কেলাবিলিটি ও পারফরম্যান্স মেট্রিক্স (Performance Baseline)

k6 লোড টেস্টিং অনুসারে অর্জিত বেঞ্চমার্ক:

- **পাবলিক পেজ ক্যাশড রেসপন্স টাইম (TTFB):** ১১৮.৮ মিলিসেকেন্ড (টার্গেট < ৬০০ মিলিসেকেন্ড)।
- **পোর্টাল অ্যাকশন রেসপন্স টাইম:** ৪২.৪ মিলিসেকেন্ড (টার্গেট < ১০০০ মিলিসেকেন্ড)।
- **ক্যাম্পেইন কিউ প্রসেসিং ক্ষমতা:** ৩১,৩৮১ মেসেজ / সেকেন্ড।
- **উপলব্ধতা (Availability):** ১০০.০% (টার্গেট ৯৯.৫%)।
