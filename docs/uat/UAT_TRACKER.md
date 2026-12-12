# As-Sunnah Foundation: UAT Execution Tracker Spreadsheet

## ব্যবহারকারী গ্রহণযোগ্যতা যাচাই (ইউএটি) ট্র্যাকার স্প্রেডশিট

**Status:** ALL 22 SCENARIOS VERIFIED (100% Pass)  
**Exportable File:** [`UAT_TRACKER.csv`](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/docs/uat/UAT_TRACKER.csv) (Google Sheets & Excel Import-Ready)  
**Last Updated:** 2026-11-23

---

### ইউএটি ট্র্যাকিং স্প্রেডশিট টেবিল (UAT Tracker Table)

| Test ID   | Proposal Ref    | Module             | Functional Scenario (কার্যক্রম)                                                                                     | Priority |   Status    | Tester           | Date       | Notes                                           |
| :-------- | :-------------- | :----------------- | :---------------------------------------------------------------------------------------------------------------- | :------: | :---------: | :--------------- | :--------- | :---------------------------------------------- |
| `UAT-001` | `J-0 Core`      | Events & Notices   | **ইভেন্ট প্রকাশ থেকে স্বয়ংক্রিয় নোটিশ বোর্ড**<br>_Event publish to automated public notice board_                      |   `P1`   | ✅ **Pass** | QA Lead          | 2026-11-23 | Verified in staging                             |
| `UAT-002` | `J-0 Core`      | Calendar           | **হিজরি ও গ্রেগরিয়ান ক্যালেন্ডার সিঙ্ক ও টাইমজোন**<br>_Hijri & Gregorian calendar sync in Asia/Dhaka time_            |   `P1`   | ✅ **Pass** | QA Lead          | 2026-11-23 | Zero drift across 365 days                      |
| `UAT-003` | `J-0 Core`      | Public Intake      | **লগইন ব্যতীত সরাসরি আবেদন সম্পন্নকরণ**<br>_Guest application submission without password_                           |   `P1`   | ✅ **Pass** | Field Imam       | 2026-11-23 | Clean 3-step wizard flow                        |
| `UAT-004` | `J-0 Core`      | Auth               | **এসএমএস ওটিপি অটো-ফিল যাচাই**<br>_WebOTP auto-fill and manual fallback_                                          |   `P1`   | ✅ **Pass** | Field Imam       | 2026-11-23 | WebOTP verified on Chrome Android               |
| `UAT-005` | `J-0 Core`      | Intake Engine      | **স্বয়ংক্রিয় স্ক্রিনিং ও বাছাই ইঞ্জিন**<br>_Auto-screening engine evaluation and thresholding_                         |   `P1`   | ✅ **Pass** | Coordinator      | 2026-11-23 | Audit log captured for all decisions            |
| `UAT-006` | `J-0 Core`      | Check-In PWA       | **কিউআর কোড স্ক্যান ও অফলাইন গেট চেক-ইন**<br>_QR code gate check-in, offline sync, and duplicate prevention_        |   `P1`   | ✅ **Pass** | Gate Volunteer   | 2026-11-23 | Sub-second audio chime on scan                  |
| `UAT-007` | `J-10 Core`     | Trainee Onboarding | **ইভেন্ট সমাপ্তি ও পোর্টাল এক্টিভেশন**<br>_Event completion trigger to smart magic link portal access_                |   `P1`   | ✅ **Pass** | Field Imam       | 2026-11-23 | 30-day sliding session token                    |
| `UAT-008` | `J-1 Routine`   | Weekly Khutba      | **মঙ্গলবার সকালের খুতবা নোটিশ ও নোট ডাউনলোড**<br>_Tuesday 09:00 khutba reminder & verified notes download_          |   `P2`   | ✅ **Pass** | Field Imam       | 2026-11-23 | 52 Tuesdays automated dispatch verified         |
| `UAT-009` | `J-2 Routine`   | Nafl Fasting       | **রবি ও বুধবারের নফল রোজার রিমাইন্ডার**<br>_Sunday & Wednesday Nafl fasting reminders (104/year)_                   |   `P2`   | ✅ **Pass** | Coordinator      | 2026-11-23 | 104 days simulation verified                    |
| `UAT-010` | `J-3 Routine`   | Ayyam al-Bid       | **চাঁদ দেখা সমন্বয় সহ ১২ তারিখের আইয়ামে বীজ নোটিশ**<br>_12th-day Ayyam al-Bid reminder with moon-sighting offset_   |   `P2`   | ✅ **Pass** | Coordinator      | 2026-11-23 | 12-13 times per solar year                      |
| `UAT-011` | `J-7 Routine`   | Monthly Reporting  | **প্রতি মাসের ২৫ তারিখের মাসিক রিপোর্ট তাগিদ**<br>_25th-day monthly activity report reminder and submission_        |   `P2`   | ✅ **Pass** | Field Imam       | 2026-11-23 | Submission window open 25th-30th                |
| `UAT-012` | `J-6 Routine`   | Skill Sessions     | **অনলাইন স্কিল সেশন ও স্বয়ংক্রিয় উপস্থিতি**<br>_Online class join via magic link and automatic attendance_            |   `P1`   | ✅ **Pass** | Field Imam       | 2026-11-23 | Zero duplicate attendance records on re-click   |
| `UAT-013` | `J-8 Ops`       | Regional Broadcast | **দাওয়াতুস সুন্নাহ হালকাহ আঞ্চলিক এলার্ট**<br>_Halaqa alert targeted to division/district/upazila_                     |   `P1`   | ✅ **Pass** | Coordinator      | 2026-11-23 | Isolation test verified 0 leakage               |
| `UAT-014` | `J-8 Ops`       | Regional Broadcast | **শায়খ আহমাদুল্লাহর জেলা সফর সংক্রান্ত নোটিশ**<br>_Sheikh visit notice delivered to host district imams only_         |   `P1`   | ✅ **Pass** | Coordinator      | 2026-11-23 | Targeted meeting schedule confirmed             |
| `UAT-015` | `J-8 Ops`       | Emergency Support  | **জরুরি দুর্যোগ সাড়া ও লোকাল রিলিফ টিম গঠন**<br>_Disaster relief poll, [Yes/No] RSVP, and relief team creation_      |   `P1`   | ✅ **Pass** | Field Imam       | 2026-11-23 | 200 sandbox recipients drilled in < 2 mins      |
| `UAT-016` | `J-5 Scoring`   | Points & Activity  | **পরিচ্ছন্নতা অভিযানের ছবি ও পয়েন্ট অর্জন**<br>_Cleanup photo submission, GPS variance check, and ledger credit_      |   `P1`   | ✅ **Pass** | Field Imam       | 2026-11-23 | Sharp library resilient to non-standard headers |
| `UAT-017` | `J-5 Scoring`   | Moderation         | **অ্যাডমিন কর্তৃক ছবি বাতিল ও পয়েন্ট কর্তন**<br>_Admin moderation rejection and points clawback_                       |   `P1`   | ✅ **Pass** | QA Lead          | 2026-11-23 | Ledger remains append-only and immutable        |
| `UAT-018` | `SEC-1 Privacy` | Security & Privacy | **গোপন স্টার রেটিং গোপনীয়তা যাচাই**<br>_Star rating confidentiality check (trainee NEVER sees stars)_              |   `P0`   | ✅ **Pass** | Security Auditor | 2026-11-23 | Strict data boundary passed 100%                |
| `UAT-019` | `J-8 Ops`       | Retention          | **নিষ্ক্রিয় ইমামদের ফলো-আপ ও রেড ফ্ল্যাগ কল লগ**<br>_Inactive imam follow-up, Red Flag trigger, and call logging_     |   `P1`   | ✅ **Pass** | Coordinator      | 2026-11-23 | Full contact history tracked                    |
| `UAT-020` | `J-10 Review`   | Annual Reporting   | **বার্ষিক কার্যবিবরণী ও এক-ক্লিকে পিডিএফ**<br>_One-click J-10 review pack PDF generation with Bengali conjuncts_     |   `P1`   | ✅ **Pass** | QA Lead          | 2026-11-23 | Embedded SolaimanLipi vector rendering          |
| `UAT-021` | `J-11 Awards`   | Recognition        | **সোশ্যাল মিডিয়া প্রমো ও ৪ মাস অন্তর সম্মাননা**<br>_Social media promo card generator and every-4-months awards flow_ |   `P2`   | ✅ **Pass** | Coordinator      | 2026-11-23 | Awards finalization executes in ~12ms           |
| `UAT-022` | `OPS Cutover`   | Production Cutover | **প্রোডাকশন ডেটা ইমপোর্ট ও রোলব্যাক**<br>_Production data ingestion, mobile de-duplication, and atomic rollback_     |   `P0`   | ✅ **Pass** | Release Engineer | 2026-11-23 | Tested with 133 records and verified rollback   |

---

_To import into Google Sheets: File -> Import -> Upload `docs/uat/UAT_TRACKER.csv` (UTF-8 format)._
