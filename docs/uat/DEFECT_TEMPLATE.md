# As-Sunnah Foundation: UAT Defect Reporting Template & Guidelines

## আস্-সুন্নাহ ফাউন্ডেশন: ব্যবহারকারী গ্রহণযোগ্যতা যাচাই (ইউএটি) ত্রুটি প্রতিবেদন টেমপ্লেট ও নির্দেশিকা

**Document Version:** 1.0  
**Effective Date:** 2026-11-23  
**Target Systems:** Trainee Portal (`/portal`), Admin Console (`/admin`), Gate Scanner PWA (`/checkin`), Public Website (`/`)  
**Audience:** Foundation UAT Testers, Field Coordinators, QA Engineers, Core Development Team

---

### ১. ত্রুটি তীব্রতা ও অগ্রাধিকার শ্রেণিবিভাগ (Defect Severity & Priority Matrix)

যেকোনো ত্রুটি নথিবদ্ধ করার পূর্বে এর তীব্রতা (Severity) সঠিকভাবে নির্ধারণ করা জরুরি। নিম্নের ম্যাট্রিক্স অনুযায়ী শ্রেণিবিন্যাস করুন:

| তীব্রতা (Severity)    | সংজ্ঞা ও ব্যবসায়িক প্রভাব (Definition & Business Impact)                                                                  | সার্ভিস লেভেল এগ্রিমেন্ট (SLA) | উদাহরণ (Examples)                                                                                                                                                |
| :------------------- | :--------------------------------------------------------------------------------------------------------------------- | :-------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🔴 **Critical (P0)** | সিস্টেম ক্র্যাশ, নিরাপত্তা লঙ্ঘন, গোপনীয় তথ্য ফাঁস (যেমন: ইমামদের গোপন স্টার রেটিং প্রকাশ), ডেটাবেজ ক্ষতি বা কোর অথেনটিকেশন অচল। |        **< ২ ঘণ্টা**         | - ট্রেইনি পোর্টালে অ্যাডমিনের গোপন স্টার রেটিং ফাঁস হওয়া<br>- ওটিপি বা ম্যাজিক লিংক লগইন সম্পূর্ণ বন্ধ থাকা<br>- প্রোডাকশন ডেটা ইমপোর্টে ডেটাবেজ ক্র্যাশ বা রোলব্যাক ব্যর্থতা     |
| 🟠 **High (P1)**     | মূল কার্যক্রমে গুরুতর ত্রুটি যার কোনো বিকল্প পথ (Workaround) নেই। অপারেশনাল কাজ আটকে থাকা।                                     |        **< ৬ ঘণ্টা**         | - কিউআর কোড স্ক্যানে গেট চেক-ইন ব্যর্থ হওয়া<br>- আঞ্চলিক ব্রডকাস্টে অনাকাঙ্ক্ষিত জেলায় মেসেজ যাওয়া<br>- পরিচ্ছন্নতা অভিযানের ফটো আপলোডের পর পয়েন্ট লেজারে জমা না হওয়া        |
| 🟡 **Medium (P2)**   | কোনো ফিচারে সমস্যা তবে বিকল্প উপায়ে কাজ সম্পন্ন করা সম্ভব, অথবা নির্দিষ্ট ব্রাউজার/ডিভাইসে সীমাবদ্ধ।                            |        **< ২৪ ঘণ্টা**        | - খুতবা নোটিশের পিডিএফ ডাউনলোড বোতামে সাময়িক বিভ্রাট<br>- নির্দিষ্ট অ্যান্ড্রয়েড সংস্করণে ক্যালেন্ডার ভিউতে মার্জিন বিভ্রাট<br>- বাংলা ফন্ট রেন্ডারিংয়ে কিছু যুক্তাক্ষর ভেঙে যাওয়া |
| 🟢 **Low (P3)**      | ভিজ্যুয়াল বা কসমেটিক সমস্যা, বানানের ভুল বা ছোটখাটো ইউজার এক্সপেরিয়েন্স সমস্যা যা মূল কাজে বাধা দেয় না।                        |      **পরবর্তী স্প্রিন্ট**      | - বাটন প্যাডিং বা আইকন প্রান্তিককরণে সামান্য পার্থক্য<br>- কোনো ফিল্ডের বাংলা অনুবাদের পরিভাষা পরিমার্জন<br>- খালি অবস্থায় সহায়ক বার্তার টেক্সট ফন্ট সাইজ                     |

---

### ২. ত্রুটি নথিভুক্তকরণ প্রক্রিয়া (Defect Lifecycle & Triage Workflow)

```mermaid
flowchart LR
    A[UAT টেস্টার ত্রুটি শনাক্তকরণ] --> B[DEFECT_TEMPLATE পূরণ ও জমা]
    B --> C{ট্রিয়াজ ও তীব্রতা নির্ধারণ}
    C -->|P0 / P1| D[তাত্ক্ষণিক ফিক্স ও হটফিক্স ব্রাঞ্চ]
    C -->|P2 / P3| E[নিয়মিত স্প্রিন্ট ব্যাকলগে অন্তর্ভুক্তি]
    D --> F[ডেভ ফিক্স + স্বয়ংক্রিয় টেস্ট + Strix সিকিউরিটি স্ক্যান]
    E --> F
    F --> G[স্টেজিংয়ে ডেপ্লয় ও রি-টেস্ট]
    G --> H{টেস্টার কর্তৃক নিশ্চিতকরণ}
    H -->|Verified Pass| I[Defect CLOSED]
    H -->|Failed / Incomplete| B
```

---

### ৩. স্ট্যান্ডার্ড ডিফেক্ট রিপোর্ট টেমপ্লেট (Standard Defect Report Template)

_নতুন কোনো বাগ বা সমস্যা পেলে নিম্নের মার্কডাউন ফরম্যাটটি কপি করে GitHub Issues, Linear অথবা ত্রুটি ট্র্যাকিং সিস্টেমে সাবমিট করুন:_

````markdown
# [DEF-YYYY-XXXX] [Severity] সংক্ষিপ্ত ও স্পষ্ট শিরোনাম (Bangla / English)

### ১. সাধারণ তথ্য (General Information)

- **Defect ID:** DEF-2026-0001 _(অটো বা ম্যানুয়াল ক্রমিক নম্বর)_
- **Linked UAT Test ID:** UAT-00X _(যেমন: UAT-006, UAT-018 ইত্যাদি)_
- **Proposal Reference:** J-X / SEC-X _(যেমন: J-5 Scoring, SEC-1 Privacy)_
- **Module / Subsystem:** [ ] Public Intake | [ ] Auth | [ ] Portal | [ ] Check-In | [ ] Scoring | [ ] Broadcasts | [ ] Emergency | [ ] Admin Console
- **Severity Level:** [ ] Critical (P0) | [ ] High (P1) | [ ] Medium (P2) | [ ] Low (P3)
- **Priority:** [ ] Blocker / Urgent | [ ] High | [ ] Medium | [ ] Low
- **Reporter:** [নাম, পদবি ও ইমেইল/মোবাইল]
- **Assigned Developer:** [ডেভেলপারের নাম]
- **Date Reported:** YYYY-MM-DD

---

### ২. পরিবেশের বিবরণ (Test Environment)

- **Environment:** [ ] Local Dev (`localhost:3000`) | [ ] Staging (`staging.assunnah.org`) | [ ] Production Pre-cutover
- **Device / Hardware:** [যেমন: Samsung Galaxy A52 / iPhone 13 / Windows PC Laptop]
- **Operating System:** [যেমন: Android 13, iOS 17, Windows 11, Ubuntu 22.04]
- **Browser & Version:** [যেমন: Google Chrome 120.0, Mobile Safari, Firefox 121]
- **Screen Resolution:** [যেমন: 360x800 (Mobile), 1440x900 (Desktop)]
- **Network Condition:** [ ] 4G Mobile Data | [ ] Broadband WiFi | [ ] Offline Mode (PWA)

---

### ৩. সারসংক্ষেপ ও ব্যবসায়িক প্রভাব (Summary & Business Impact)

- **Summary:** সমস্যার সংক্ষিপ্ত বিবরণ (২-৩ বাক্যে বাংলা ও ইংরেজিতে)।
- **Business Impact:** এই ত্রুটির ফলে আস্-সুন্নাহ ফাউন্ডেশনের কার্যক্রমে কী বিঘ্ন ঘটছে (যেমন: "মাঠপর্যায়ের ইমামগণ জরুরি বন্যায় সাড়া দিতে পারছেন না")।

---

### ৪. পুনরাবৃত্তির সুনির্দিষ্ট ধাপসমূহ (Steps to Reproduce)

_ত্রুটিটি পুনরায় ঘটানোর প্রতিটি ধাপ ক্রমানুসারে লিখুন:_

1. ব্রাউজারে `https://staging.assunnah.org/portal/login` লিংকে প্রবেশ করুন।
2. পরীক্ষামূলক মোবাইল নম্বর `01711111111` দিন এবং "ওটিপি পাঠান" বোতাম চাপুন।
3. ওটিপি `123456` প্রদান করে পোর্টালে লগইন করুন।
4. মেনু থেকে "কার্যক্রম জমা দিন (Submit Activity)" অপশনে যান।
5. একটি ছবি নির্বাচন করুন এবং "জমা দিন" বোতাম চাপুন।

---

### ৫. প্রত্যাশিত আচরণ (Expected Result)

- ফর্ম জমা সফল হবে এবং পয়েন্ট লেজারে স্ট্যাটাস "পেন্ডিং রিভিউ" হিসেবে প্রদর্শিত হবে।
- স্ক্রিনে একটি সবুজ রঙের সফলতার বার্তা ("আপনার কার্যক্রম সফলভাবে গৃহীত হয়েছে") প্রদর্শিত হবে।

---

### ৬. প্রকৃত আচরণ ও ত্রুটি (Actual Result / Bug Observed)

- ফর্ম জমা না হয়ে স্ক্রিন লোডিং অবস্থায় আটকে থাকে।
- ব্রাউজার কনসোলে HTTP 500 Internal Server Error দেখা যায়।
- ব্যবহারকারীর স্ক্রিনে কোনো সহায়ক বার্তা প্রদর্শিত হয় না।

---

### ৭. প্রমাণক ও স্ক্রিনশট (Evidence & Screenshots)

- [ ] স্ক্রিনশট সংযুক্ত (Mobile & Desktop)
- [ ] স্ক্রিন রেকর্ডিং ভিডিও লিংক (যদি থাকে)
- [ ] ব্রাউজার কনসোল এরর লগ (Console Errors)
- [ ] নেটওয়ার্ক রেসপন্স বডি (Network Tab Payload / Response)

_(এখানে স্ক্রিনশট বা ছবি ড্র্যাগ করে যুক্ত করুন)_

---

### ৮. লগ ও এরর ট্রেস (Logs & Error Traces)

```text
[API Error Log / Console Stack Trace]
TypeError: Cannot read properties of undefined (reading 'coordinates')
    at ActivityService.submitPhoto (/apps/api/src/activities/activity.service.ts:142:35)
    at ActivityController.submit (/apps/api/src/activities/activity.controller.ts:48:12)
```
````

---

### ৯. ডেভেলপার বিশ্লেষণ ও সমাধান যাচাই (Triage, Fix & Verification) - _Dev & QA Only_

- **Root Cause Analysis (মূল কারণ):** ছবির EXIF ডেটাতে GPS কোঅর্ডিনেট না থাকলে সার্ভিস ক্র্যাশ করছিল।
- **Pull Request / Commit Ref:** `fix(activities): sanitize null exif coordinates and add fallback` (PR #142)
- **Automated Regression Test Added:** `apps/api/src/activities/tests/activity-exif.spec.ts`
- **Security Check (Strix / SAST):** Clean (Zero CWE vulnerabilities)
- **QA Verification Sign-off:**
  - Verified by: [QA Lead Name]
  - Date: YYYY-MM-DD
  - Verdict: [ ] PASS - Closed | [ ] REOPENED

````

---

### ৪. ত্রুটির নমুনা উদাহরণ (Real-world Defect Example)

#### উদাহরণ ১: গোপনীয়তা লঙ্ঘন ত্রুটি (Critical P0 Defect Example)

```markdown
# [DEF-2026-0042] [CRITICAL P0] Trainee profile API response leaks confidential star ratings

### ১. সাধারণ তথ্য (General Information)
- **Defect ID:** DEF-2026-0042
- **Linked UAT Test ID:** UAT-018 (গোপন স্টার রেটিং গোপনীয়তা যাচাই)
- **Proposal Reference:** SEC-1 Privacy & Access Boundaries
- **Module / Subsystem:** Trainee Portal & Profile API
- **Severity Level:** 🔴 Critical (P0)
- **Priority:** Blocker
- **Reporter:** আসাদুল্লাহ আল গালিব (Security Auditor & QA Lead)
- **Date Reported:** 2026-11-23

### ২. সারসংক্ষেপ ও ব্যবসায়িক প্রভাব
- **Summary:** ট্রেইনি তার নিজস্ব প্রোফাইল ভিউ করার সময় নেটওয়ার্ক রেসপন্সে অ্যাডমিনের দেওয়া অভ্যন্তরীণ ১-৫ স্টার রেটিং দেখা যাচ্ছিল।
- **Business Impact:** ফাউন্ডেশনের নির্দেশিকা অনুযায়ী প্রশিক্ষণার্থীদের রেটিং কঠোরভাবে গোপনীয়। এটি উন্মুক্ত হলে ইমামদের মধ্যে ক্ষোভ বা ভুল বোঝাবুঝি তৈরি হতে পারে।

### ৩. পুনরাবৃত্তির ধাপসমূহ
1. ট্রেইনি ক্রেডেনশিয়াল দিয়ে পোর্টালে লগইন করুন।
2. ব্রাউজার DevTools এর Network ট্যাব ওপেন করুন।
3. `/api/v1/trainee/profile` কলটি ফিল্টার করুন।
4. JSON রেসপন্স বডিটি পরীক্ষা করুন।

### ৪. প্রত্যাশিত বনাম প্রকৃত আচরণ
- **প্রত্যাশিত:** রেসপন্সে `star_rating`, `internal_notes`, বা `admin_tier` ফিল্ড সম্পূর্ণ অনুপস্থিত থাকবে।
- **প্রকৃত:** রেসপন্সে `"star_rating": 4, "coordinator_flag": "RECOMMENDED_SCHOLAR"` মান দেখা গেছে।

### ৫. রেজোলিউশন ও সাইন-অফ
- **Fix:** `TraineeProfileResponseDto` তে `@Exclude()` যুক্ত করা হয়েছে এবং ফিল্ড মাস্কিং সার্ভিস নিশ্চিত করা হয়েছে।
- **Test:** `trainee-confidentiality.spec.ts` এ অটোমেটেড সিকিউরিটি টেস্ট যুক্ত হয়েছে।
- **Status:** ✅ VERIFIED & CLOSED.
````
