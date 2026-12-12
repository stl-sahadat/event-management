# As-Sunnah Foundation: User Acceptance Testing (UAT) Scripts

## আস্-সুন্নাহ ফাউন্ডেশন: ব্যবহারকারী গ্রহণযোগ্যতা যাচাই (ইউএটি) স্ক্রিপ্ট

**Project:** Nationwide Imam & Trainee Management Platform  
**Target Environment:** Staging / Pre-Production (`https://staging.assunnah.org`)  
**Audience:** Foundation Executive Committee, Regional Coordinators, Imam Representatives, QA Lead  
**Document Version:** 1.0 (Production Release Verification)

---

## ১. ট্রেসেবিলিটি ম্যাট্রিক্স ও সংক্ষিপ্ত বিবরণী (Traceability Matrix Overview)

| Test ID     | Proposal Ref  | Functional Scenario (কার্যক্রম)                                                  | Priority | Test Category         |
| :---------- | :------------ | :----------------------------------------------------------------------------- | :------: | :-------------------- |
| **UAT-001** | `J-0 Core`    | ইভেন্ট প্রকাশ থেকে স্বয়ংক্রিয় নোটিশ বোর্ড (Event Publish $\rightarrow$ Auto Notice) |    P1    | Event Management      |
| **UAT-002** | `J-0 Core`    | হিজরি ও গ্রেগরিয়ান ক্যালেন্ডার সিঙ্ক (Calendar Behaviour & Timezone)               |    P1    | Calendar & Scheduling |
| **UAT-003** | `J-0 Core`    | লগইন ব্যতীত সরাসরি আবেদন (Apply Without Login / Guest Flow)                     |    P1    | Public Intake         |
| **UAT-004** | `J-0 Core`    | এসএমএস ওটিপি অটো-ফিল যাচাই (OTP Auto-fill / WebOTP API)                        |    P1    | Authentication        |
| **UAT-005** | `J-0 Core`    | স্বয়ংক্রিয় স্ক্রিনিং ও বাছাই ইঞ্জিন (Auto-Screening Criteria Engine)                |    P1    | Intake & Evaluation   |
| **UAT-006** | `J-0 Core`    | কিউআর কোড স্ক্যান ও অফলাইন গেট চেক-ইন (QR Code Check-in & Offline PWA)           |    P1    | On-Site Check-In      |
| **UAT-007** | `J-10 Core`   | ইভেন্ট সমাপ্তি ও পোর্টাল এক্টিভেশন (Completion $\rightarrow$ Portal Access)        |    P1    | Trainee Onboarding    |
| **UAT-008** | `J-1 Routine` | মঙ্গলবার সকালের খুতবা নোটিশ ও নোট ডাউনলোড (Tuesday Khutba Reminder)              |    P2    | Automation Routine    |
| **UAT-009** | `J-2 Routine` | রবি ও বুধবারের নফল রোজার রিমাইন্ডার (Sun/Wed Fasting Reminders)                  |    P2    | Automation Routine    |
| **UAT-010** | `J-3 Routine` | চাঁদ দেখা সমন্বয় সহ ১২ তারিখের আইয়ামে বীজ নোটিশ (12th-Day Moon Sighting)         |    P2    | Lunar Scheduling      |
| **UAT-011** | `J-7 Routine` | প্রতি মাসের ২৫ তারিখের মাসিক রিপোর্ট তাগিদ (25th Monthly Report Reminder)        |    P2    | Field Reporting       |
| **UAT-012** | `J-6 Routine` | অনলাইন স্কিল সেশন ও স্বয়ংক্রিয় উপস্থিতি (Online Class & Auto Attendance)           |    P1    | Trainee Portal        |
| **UAT-013** | `J-8 Ops`     | দাওয়াতুস সুন্নাহ হালকাহ আঞ্চলিক এলার্ট (Halaqa Regional Broadcast)                  |    P1    | Regional Broadcast    |
| **UAT-014** | `J-8 Ops`     | শায়খ আহমাদুল্লাহর জেলা সফর সংক্রান্ত নোটিশ (Sheikh Visit Targeted Notice)          |    P1    | Regional Broadcast    |
| **UAT-015** | `J-8 Ops`     | জরুরি দুর্যোগ সাড়া ও লোকাল রিলিফ টিম গঠন (Disaster Relief Team Poll)              |    P1    | Emergency Operations  |
| **UAT-016** | `J-5 Scoring` | পরিচ্ছন্নতা অভিযানের ছবি ও পয়েন্ট অর্জন (Cleanup Photo GPS Verification)           |    P1    | Points & Activity     |
| **UAT-017** | `J-5 Scoring` | অ্যাডমিন কর্তৃক ছবি বাতিল ও পয়েন্ট কর্তন (Admin Rejection & Clawback)               |    P1    | Moderation            |
| **UAT-018** | `SEC-1`       | গোপন স্টার রেটিং গোপনীয়তা যাচাই (Star Rating Confidentiality Check)             |    P0    | Security & Privacy    |
| **UAT-019** | `J-8 Ops`     | নিষ্ক্রিয় ইমামদের ফলো-আপ ও রেড ফ্ল্যাগ কল লগ (Red Flag & Call Log)                 |    P1    | Field Retention       |
| **UAT-020** | `J-10 Review` | বার্ষিক কার্যবিবরণী ও এক-ক্লিকে পিডিএফ (Annual J-10 Review Pack PDF)              |    P1    | Reporting & Analytics |
| **UAT-021** | `J-11 Awards` | সোশ্যাল মিডিয়া প্রমো ও ৪ মাস অন্তর সম্মাননা (Awards & Reunion Seating)             |    P2    | Recognition Workflows |
| **UAT-022** | `OPS Cutover` | প্রোডাকশন ডেটা ইমপোর্ট ও রোলব্যাক (Production Data Import & Rollback)             |    P0    | Production Readiness  |

---

## ২. বিস্তারিত ইউএটি স্ক্রিপ্ট (Detailed Bilingual Test Scripts)

---

### UAT-001: Event Publish to Automated Notice Board

- **Proposal Ref:** `J-0 Core`
- **Requirement:** When an admin publishes a draft event, an informational public notice must automatically be generated, published to the `/notice` board, and appear in search indices without manual administrative duplication.  
  _(বাংলা: যখন কোনো অ্যাডমিন একটি ড্রাফট ইভেন্ট পাবলিশ করবেন, তখন স্বয়ংক্রিয়ভাবে একটি নোটিশ তৈরি হয়ে নোটিশ বোর্ডে (`/notice`) প্রকাশিত হতে হবে।)_
- **Preconditions:** Logged in as Admin/Event Manager with a draft event created.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Navigate to `/admin/events`.
  2. Open an event with state `DRAFT` (e.g. "জাতীয় দাওয়াহ সম্মেলন ২০২৭").
  3. Click **"ইভেন্ট প্রকাশ করুন (Publish Event)"** and confirm modal.
  4. Open an incognito browser window and navigate to public URL `/notice`.
  5. Search for the published event title.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Event status changes from `DRAFT` to `PUBLISHED`.
  - A corresponding notice record is created in the database and visible at `/notice` with tag "ইভেন্ট নোটিশ".
  - Clicking the notice card smoothly navigates to the event registration details page.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-002: Calendar Behaviour, Hijri Sync & Timezone

- **Proposal Ref:** `J-0 Core`
- **Requirement:** The event and activity calendar must calculate accurate Hijri dates alongside Gregorian dates in the `Asia/Dhaka` timezone with zero calendar drift.  
  _(বাংলা: ক্যালেন্ডারে গ্রেগরিয়ান তারিখের পাশাপাশি হিজরি তারিখ এশিয়া/ঢাকা টাইমজোনে নির্ভুলভাবে প্রদর্শিত হতে হবে।)_
- **Preconditions:** System configured with standard Dhaka timezone offset (+06:00).
- **Test Steps (পরীক্ষার ধাপ):**
  1. Navigate to `/events/calendar`.
  2. Inspect the month header and individual calendar date cells.
  3. Verify that both Bengali numerals (e.g., ১৫ শাবান ১৪৪৭) and Gregorian dates appear.
  4. Change month to Ramadan and Shawwal; check the moon-sighting offset toggle in `/admin/settings`.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Lunar conversion accurately matches the Islamic Foundation Bangladesh Islamic calendar.
  - Modifying the moon-sighting offset by $+1$ immediately shifts subsequent Hijri dates by exactly 1 day.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-003: Public Application Without Prior Login

- **Proposal Ref:** `J-0 Core`
- **Requirement:** Guest applicants (imams/teachers) must be able to complete event registration by simply providing their mobile number, without creating a password beforehand.  
  _(বাংলা: সাধারণ আবেদনকারী পূর্ববর্তী পাসওয়ার্ড ছাড়াই শুধুমাত্র মোবাইল নম্বর দিয়ে আবেদন সম্পন্ন করতে পারবেন।)_
- **Preconditions:** Event is currently within its active application window.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Open a private/incognito browser and visit `/events/[id]`.
  2. Click **"আবেদন করুন (Apply Now)"**.
  3. In Step 1, enter applicant's name and valid 11-digit Bangladeshi mobile (e.g. `01712345678`).
  4. In Step 2, select Division, District, and Upazila from cascading dropdowns.
  5. In Step 3, enter institution name and past experience, then click **"আবেদন জমা দিন (Submit)"**.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Application is accepted with HTTP 201.
  - A success confirmation screen renders with a unique tracking number (`ASF-APP-YYYY-XXXXX`).
  - An underlying `Profile` is created or linked seamlessly without requiring password input.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-004: OTP Auto-Fill & WebOTP API Fallback

- **Proposal Ref:** `J-0 Core`
- **Requirement:** When an applicant or imam logs in via OTP, mobile browsers supporting WebOTP API must auto-fill the 6-digit code with standard manual fallback.  
  _(বাংলা: মোবাইল ডিভাইসে ওটিপি আসলে ব্রাউজার স্বয়ংক্রিয়ভাবে কোড ইনপুট করবে এবং ম্যানুয়াল ইনপুট কার্যকর থাকবে।)_
- **Preconditions:** Trainee login screen opened at `/trainee/login` on an Android/iOS mobile device.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Enter registered mobile number and click **"ওটিপি পাঠান (Send OTP)"**.
  2. Observe arrival of SMS with code formatted as `@staging.assunnah.org #123456`.
  3. Tap "Allow" / "Auto-fill" on browser prompt, or type `123456` into the digit boxes.
  4. Submit form.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Input boxes highlight and populate seamlessly.
  - Correct code is verified within $< 500\text{ ms}$ and redirects to `/trainee/dashboard`.
  - Rate limiting strictly blocks more than 5 attempts within 10 minutes.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-005: Auto-Screening Engine & Criteria Thresholds

- **Proposal Ref:** `J-0 Core`
- **Requirement:** The automated screening engine must score form submissions against configured rubrics and automatically classify candidates into `PASSED`, `WAITLISTED`, or `REJECTED`.  
  _(বাংলা: স্বয়ংক্রিয় স্ক্রিনিং ইঞ্জিন আবেদনকারীর উত্তরের ভিত্তিতে স্কোর গণনা করে উত্তীর্ণ/অপেক্ষমাণ/অননুমোদিত তালিকায় বিভক্ত করবে।)_
- **Preconditions:** Event has active screening criteria (e.g. Pass mark $\ge 70$, Age $\ge 25$, Khatib experience $\ge 2$ years).
- **Test Steps (পরীক্ষার ধাপ):**
  1. Submit Application A with qualifying criteria (10 years experience, Dawah graduate).
  2. Submit Application B with low experience.
  3. Log in as Admin and navigate to `/admin/events/[id]` -> Screening tab.
  4. Click **"Run Auto-Screening Batch"**.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Application A is marked `PASSED` (Score $\ge 70$) and invitation status becomes `INVITED`.
  - Application B is marked `WAITLISTED` or `REJECTED` with exact score breakdown logged in audit records.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-006: QR Gate Check-In & Duplicate Scan Prevention

- **Proposal Ref:** `J-0 Core`
- **Requirement:** The on-site Check-In PWA must scan attendee QR passes, work offline, and strictly prevent duplicate admissions with audio/visual feedback.  
  _(বাংলা: গেটে কিউআর কোড স্ক্যান করে উপস্থিতি নিশ্চিত করতে হবে এবং দ্বিতীয়বার স্ক্যান করলে লাল সতর্কবার্তা দেখাতে হবে।)_
- **Preconditions:** Event is on-site today; volunteer logged into `/check-in?eventId=...`.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Point camera at Attendee A's QR gate pass.
  2. Verify screen turns green with a pleasant check-in chime and attendee details appear.
  3. Immediately point camera at the same QR pass a second time.
  4. Turn off Wi-Fi/cellular on device and scan Attendee B's QR pass.
  5. Re-enable Wi-Fi.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Scan 1: Verified (`CHECKED_IN`, status updated in DB).
  - Scan 2: Denied with clear red visual banner: "ইতিপূর্বে প্রবেশ সম্পন্ন হয়েছে (Duplicate Scan Prevented)".
  - Offline Scan: Stored in IndexedDB (`PENDING`) and synced automatically upon network reconnection.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-007: Event Completion to Immediate Portal Activation

- **Proposal Ref:** `J-10 Core`
- **Requirement:** Completing an event must instantly issue verifiable digital certificates and send a Smart Magic Link granting 30-day one-tap portal access.  
  _(বাংলা: অ্যাডমিন ইভেন্ট সমাপ্ত ঘোষণা করলে উপস্থিত সকল ট্রেইনিকে সনদপত্র প্রদান ও পোর্টাল এক্সেস লিঙ্ক পাঠাতে হবে।)_
- **Preconditions:** Event has 50 checked-in participants.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Admin opens `/admin/events/[id]` and clicks **"ইভেন্ট সমাপ্ত ঘোষণা করুন (Complete Event)"**.
  2. Check BullMQ queue logs or trainee phone.
  3. Tap the received SMS magic link on a mobile device (`https://staging.assunnah.org/magic/xxxx`).
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Certificates are issued in the database with unique IDs (`ASF-CERT-YYYY-XXXXX`).
  - Magic Link signs the trainee in instantly to `/trainee/dashboard` without requiring a password.
  - The trainee can view and download their vector PDF certificate with intact Bengali conjuncts.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-008: Tuesday-Morning Khutba Reminder & Resource Notes

- **Proposal Ref:** `J-1 Routine`
- **Requirement:** Every Tuesday morning at 09:00 AM Asia/Dhaka, an automated notification must trigger to all active imams containing the upcoming Friday khutba topic and PDF notes link.  
  _(বাংলা: প্রতি মঙ্গলবার সকাল ৯টায় সকল ইমামের মোবাইলে শুক্রবারের জুমার খুতবার বিষয়বস্তু ও নোটের লিংক পৌঁছাতে হবে।)_
- **Preconditions:** Khutba calendar has an active topic published for the current calendar week.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Log into `/admin/automation` and trigger test execution for `J1_TUESDAY_KHUTBA_DISPATCH`.
  2. Review received SMS/Push notification as an active Imam.
  3. Tap the download link.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Message arrives with the correct Bangla khutba title and Sheikh Ahmadullah's verified references.
  - Tapping the resource link opens the authenticated PDF notes without 403 or redirect loops.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-009: Sunday & Wednesday Nafl Fasting Reminders

- **Proposal Ref:** `J-2 Routine`
- **Requirement:** Automated reminders for Monday and Thursday Nafl fasts must trigger on Sunday and Wednesday evenings before Maghrib.  
  _(বাংলা: সোমবার ও বৃহস্পতিবারের নফল রোজার কথা স্মরণ করিয়ে দিতে প্রতি রবি ও বুধবার মাগরিবের পূর্বে রিমাইন্ডার যাবে।)_
- **Preconditions:** J-2 automation worker active in scheduler.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Trigger `J2_NAFL_FAST_SUNDAY` or simulate Sunday 17:00 Asia/Dhaka time.
  2. Inspect queued message text in `/admin/automation/logs`.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Message text quotes authentic Sunnah benefits of fasting on Mondays/Thursdays.
  - Audience targeting includes only active imams and opt-in volunteers with zero message drops.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-010: 12th-Day Moon-Sighting Adjusted Ayyam al-Bid Reminder

- **Proposal Ref:** `J-3 Routine`
- **Requirement:** Reminder for the White Days (13, 14, 15 of lunar month) must trigger on the 12th of the Hijri month after Maghrib, adapting to the national moon-sighting offset.  
  _(বাংলা: হিজরি ১২ তারিখ মাগরিবের পর আইয়ামে বীজের রোজার নোটিশ যাবে, যা চাঁদ দেখার হিসাব পরিবর্তনের সাথে সাথে শিফট হবে।)_
- **Preconditions:** Current Hijri date set to 12th of lunar month; moon-sighting offset set to $+1$.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Verify active offset in `/admin/settings` (e.g. Moon offset = +1).
  2. Run `time-travel-annual-simulation` or trigger Ayyam al-Bid job.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Reminder triggers exactly on the adjusted 12th evening, correctly naming the upcoming 13th, 14th, and 15th dates.
  - Trigger fires exactly 12-13 times per solar year.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-011: 25th-Day Monthly Activity Report Reminder

- **Proposal Ref:** `J-7 Routine`
- **Requirement:** On the 25th of every calendar month, imams must receive an actionable reminder to submit their monthly activity report before month-end.  
  _(বাংলা: প্রতি মাসের ২৫ তারিখে ট্রেইনি ইমামদের নিকট মাসিক খুতবা ও সামাজিক কার্যক্রমের রিপোর্ট জমা দেওয়ার তাগিদ যাবে।)_
- **Preconditions:** Imam has registered activities during the current month.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Trigger `J7_MONTHLY_REPORT_REMINDER` job from the Automation console.
  2. Click the Magic Link button in the notification.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Opens `/trainee/field-work` pre-selected to the current month's reporting template.
  - Submission progress indicator displays completed vs. pending weekly submissions.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-012: Online Skill Session via Magic Link & Auto-Attendance

- **Proposal Ref:** `J-6 Routine`
- **Requirement:** Tapping the online class invitation link must authenticate the trainee, redirect to the live Zoom/Stream session, and instantly record class attendance in the database.  
  _(বাংলা: ক্লাসের লিঙ্কে ক্লিক করার সাথে সাথে ট্রেইনি লগইন হবেন, ক্লাসে প্রবেশ করবেন এবং তাঁর উপস্থিতি ডাটাবেজে রেকর্ড হবে।)_
- **Preconditions:** Online class session scheduled with a valid external conference URL.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Open SMS with session link: `/magic/class-join?token=...`.
  2. Tap the link in mobile browser.
  3. Verify attendance record as an admin under `/admin/sessions/[id]/attendance`.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Trainee's browser redirects to the class URL.
  - Database reflects a new `Attendance` record with `status: 'PRESENT'`, `source: 'MAGIC_LINK'`, and timestamp.
  - Repeat clicks within the session do not create duplicate attendance records.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-013: Regional Broadcast: Dawatus Sunnah Halaqa Alert

- **Proposal Ref:** `J-8 Ops`
- **Requirement:** When an admin announces a Dawatus Sunnah Halaqa in an upazila, only imams residing within that geographical boundary must receive the invitation.  
  _(বাংলা: নির্দিষ্ট উপজেলার দাওয়াতুস সুন্নাহ হালকার বার্তা শুধুমাত্র সংশ্লিষ্ট এলাকার ইমামদের কাছে যাবে, বাইরে কারও কাছে যাবে না।)_
- **Preconditions:** Imams distributed across Dhaka, Cumilla, and Sylhet.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Navigate to `/admin/broadcasts/new`.
  2. Select Type: "দাওয়াতুস সুন্নাহ হালাকা এলার্ট (Halaqa Alert)".
  3. Target Geographic Filter: Division: "Chattogram", District: "Cumilla", Upazila: "Barura".
  4. Observe estimated audience counter on screen.
  5. Click **"ড্রাই-রান যাচাই (Dry-Run)"**, then click **"সম্প্রচার করুন (Broadcast)"**.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Audience preview correctly reflects only Barura upazila imams.
  - Audit log and delivery reports confirm zero messages sent to Dhaka, Sylhet, or other Cumilla upazilas.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-014: Sheikh Visit Notice: Targeted District Imams Only

- **Proposal Ref:** `J-8 Ops`
- **Requirement:** Sheikh Ahmadullah's visit announcements must only reach imams in the selected host district.  
  _(বাংলা: শায়খ আহমাদুল্লাহর সফরসূচি শুধুমাত্র সংশ্লিষ্ট জেলার ইমামদের কাছে পৌঁছাবে যেন তাঁরা সাক্ষাৎ করতে পারেন।)_
- **Preconditions:** Imams registered across Kurigram and Bogura.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Create broadcast targeted strictly to District: "Kurigram (কুড়িগ্রাম)".
  2. Enter visit date, mosque venue, and invitation text.
  3. Dispatch broadcast.
  4. Inspect delivery log.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Exactly 100% of recipients belong to Kurigram district.
  - Imams in adjacent Bogura or Rangpur receive 0 messages.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-015: Emergency Support: Priority Disaster Poll & Relief Team

- **Proposal Ref:** `J-8 Ops`
- **Requirement:** Admin launches an emergency priority-lane poll to flood/disaster areas; imams tapping [Yes, ready] are instantly mobilized into a Local Relief Team with live map view.  
  _(বাংলা: দুর্যোগকালীন জরুরি মেসেজে [হ্যাঁ, প্রস্তুত] চাপলে ইমাম তাৎক্ষণিকভাবে স্থানীয় ত্রাণ দলে যুক্ত হবেন এবং ম্যাপে দৃশ্যমান হবেন।)_
- **Preconditions:** Emergency campaign created for flood-affected district (e.g. Feni / Noakhali).
- **Test Steps (পরীক্ষার ধাপ):**
  1. Admin opens `/admin/emergency/new` and sends emergency poll: "আপনার মসজিদ কি আস্-সুন্নাহ ত্রাণ কার্যক্রমে যুক্ত হতে প্রস্তুত?".
  2. Simulate recipient receiving message with Magic Link.
  3. Recipient opens `/magic/emergency` and taps **"✅ হ্যাঁ, প্রস্তুত (Yes, Ready)"**.
  4. Enter mosque address and click confirm.
  5. Admin inspects `/admin/emergency` live dashboard.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Emergency message bypasses quiet hours while maintaining full audit logging.
  - Tapping [Yes] creates a `LocalReliefTeamMember` record within seconds.
  - Coordinator dashboard displays updated team member count, mobile number, and map pin.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-016: Activity Photo Submission, GPS Verification & Ledger Points

- **Proposal Ref:** `J-5 Scoring`
- **Requirement:** Trainees submitting evidence photos for cleanup campaigns or tree planting must be validated against blank-image variance, awarded points, and receive an immutable ledger entry.  
  _(বাংলা: পরিচ্ছন্নতা অভিযানের ছবি আপলোড করলে সিস্টেম ছবি যাচাই করে ট্রেইনিকে পয়েন্ট প্রদান করবে এবং লেজারে যুক্ত হবে।)_
- **Preconditions:** Trainee logged in to `/trainee/field-work`.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Choose Activity: "পরিচ্ছন্নতা অভিযান (Cleanup Campaign)" (50 points).
  2. Upload valid JPEG photo taken at the local mosque premises.
  3. Submit report.
  4. Inspect `/trainee/dashboard` points counter.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Image variance and dHash verification pass without error.
  - Points ledger records `+50` points with description "পরিচ্ছন্নতা অভিযান সম্পন্ন".
  - Trainee profile `total_points` increases by exactly 50.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-017: Admin Moderation Rejection & Points Clawback

- **Proposal Ref:** `J-5 Scoring`
- **Requirement:** When an admin rejects an invalid or fraudulent activity submission, the awarded points must be clawed back via an offsetting ledger debit with notification to the trainee.  
  _(বাংলা: অ্যাডমিন ভুয়া বা ভুল ছবি বাতিল করলে ইতিমধ্যে দেওয়া পয়েন্ট স্বয়ংক্রিয়ভাবে কর্তন হবে এবং ট্রেইনি নোটিশ পাবেন।)_
- **Preconditions:** An approved submission exists with 50 points credited to Trainee X.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Admin opens `/admin/moderation`.
  2. Locate Trainee X's submission.
  3. Click **"বাতিল করুন (Reject Submission)"** and enter rejection reason: "অস্পষ্ট ও অপ্রাসঙ্গিক ছবি".
  4. Confirm rejection.
  5. Check Trainee X's profile points and notification tab.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Points ledger appends a new offsetting transaction `-50` points with reason "কার্যক্রম বাতিল - অস্পষ্ট ও অপ্রাসঙ্গিক ছবি".
  - Net points balance decreases by 50 without deleting previous history.
  - Trainee receives explanation notice in their portal notification inbox.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-018: Confidential Staff Star Rating Leak Check (STRICT SECURITY GATE)

- **Proposal Ref:** `SEC-1 Privacy`
- **Requirement:** Internal staff evaluations (1-5 star ratings, red flags, internal notes) must NEVER be exposed to trainees via portal UI, API JSON responses, or notification interpolations.  
  _(বাংলা: ট্রেইনি কোনো অবস্থাতেই তাঁর ১-৫ স্টার রেটিং বা অভ্যন্তরীণ মূল্যায়ন দেখতে পাবেন না; এটি কঠোরভাবে গোপন থাকবে।)_
- **Preconditions:** Admin assigned Trainee Y a confidential rating of `2 Stars` with internal note "Need improvement".
- **Test Steps (পরীক্ষার ধাপ):**
  1. Trainee Y logs into `/trainee/dashboard`, `/trainee/profile`, and `/trainee/classes`.
  2. Inspect entire visible DOM, badges, and headers.
  3. Open Browser DevTools Network tab and inspect all JSON responses returned from `/api/trainee/*`.
  4. Search network responses for keys `stars`, `rating`, `red_flag`, `internalNotes`.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Zero star badges or rating texts visible in the UI.
  - API responses strictly filter out rating keys via `TraineeSanitizerInterceptor` allow-lists.
  - Star ratings remain exclusively visible to authorized super admins at `/admin/ratings`.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-019: Inactive Imam Follow-Up, Red Flag & Coordinator Call Log

- **Proposal Ref:** `J-8 Ops`
- **Requirement:** Imams with zero activity over 45 days must be flagged as inactive, appear on the regional coordinator's follow-up workbench, and track call attempts until resolved.  
  _(বাংলা: ৪৫ দিন নিষ্ক্রিয় থাকা ইমামের নামের পাশে রেড ফ্ল্যাগ আসবে এবং সমন্বয়ক কল করে আলোচনার নোট সংরক্ষণ করতে পারবেন।)_
- **Preconditions:** Trainee profile with `last_activity_at` > 45 days ago.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Admin navigates to `/admin/retention`.
  2. Locate the flagged imam in the "নিষ্ক্রিয় ইমামদের তালিকা (Follow-Up List)".
  3. Click **"কল লগ লিখুন (Log Call)"**.
  4. Enter outcome: "অসুস্থ ছিলেন, আগামী সপ্তাহ থেকে খুতবা নোট জমা শুরু করবেন", Status: "FOLLOW_UP_SCHEDULED".
  5. Save call log.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Call log is saved with coordinator's name and timestamp.
  - Profile audit log documents the contact attempt.
  - Once the imam submits their next activity, the red flag automatically clears.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-020: One-Click J-10 Annual Review Pack PDF Generation

- **Proposal Ref:** `J-10 Review`
- **Requirement:** Admin must be able to export a comprehensive annual review pack PDF for any imam in under 3 seconds, rendering Bengali conjuncts (যুক্তাক্ষর) cleanly without broken glyphs.  
  _(বাংলা: এক ক্লিকে ইমামের বার্ষিক কর্মক্ষমতা ও সনদ সহ পূর্ণাঙ্গ পিডিএফ রিপোর্ট তৈরি হবে যেখানে বাংলা যুক্তাক্ষর নিখুঁত থাকবে।)_
- **Preconditions:** Imam has 1 year of attendance, khutba submissions, and certificates.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Admin opens `/admin/reports` -> Annual Reviews tab.
  2. Select Year: "2026", Imam: "মাওলানা মুহাম্মদ আব্দুর রশীদ".
  3. Click **"পিডিএফ ডাউনলোড (Generate Review Pack PDF)"**.
  4. Open downloaded PDF in Adobe Acrobat or browser PDF viewer.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Generation completes in $< 3.0\text{ seconds}$.
  - PDF contains As-Sunnah official logo, watermark, and summary metrics table.
  - Bengali conjuncts such as `প্রশিক্ষণ`, `আস্-সুন্নাহ`, `সম্মাননা`, `উত্তীর্ণ` render with crisp typography and zero overlapping fonts.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-021: Recognition Workflows: Social Promo Kit & 4-Month Awards

- **Proposal Ref:** `J-11 Awards`
- **Requirement:** Admin selects an outstanding activity submission to generate a branded Bangla social share card, runs the 4-month awards leaderboard, and allocates reunion seating.  
  _(বাংলা: সেরা কাজের জন্য সোশ্যাল মিডিয়া পোস্ট কার্ড তৈরি এবং ৪ মাসের শ্রেষ্ঠ ইমামদের সম্মাননা সনদ প্রদান।)_
- **Preconditions:** Trainees have accumulated activity points in the current cycle.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Admin navigates to `/admin/recognition`.
  2. In Tab 1, pick an outstanding khutba submission and click **"সোশ্যাল কার্ড তৈরি করুন (Generate Card)"**.
  3. In Tab 2, view the 4-month leaderboard, mark the top 10 winners, and click **"চূড়ান্ত সম্মাননা প্রদান করুন (Finalize Awards)"**.
  4. In Tab 3, review J-11 reunion seating allocations.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Social card renders high-contrast emerald/gold Bangla card with copyable hashtags.
  - Finalizing awards issues Honour Certificates and congratulation SMS in $< 10\text{ seconds}$.
  - Reunion seating table allocates unique seat numbers to award winners.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________

---

### UAT-022: Production Data Ingestion, De-Duplication & Rollback

- **Proposal Ref:** `OPS Cutover`
- **Requirement:** The platform must ingest existing trainee rosters with mobile de-duplication, map locations, and support atomic batch rollback if migration errors occur.  
  _(বাংলা: মূল রস্টার ইমপোর্টে ডুপ্লিকেট মোবাইল রোধ এবং ত্রুটি হলে সম্পূর্ণ ব্যাচ নিরাপদে পূর্বাবস্থায় ফিরিয়ে নেওয়া।)_
- **Preconditions:** Super Admin access to `/admin/production-data` or CLI runner.
- **Test Steps (পরীক্ষার ধাপ):**
  1. Open `/admin/production-data`.
  2. Click **"ড্রাই-রান যাচাই (Dry-Run)"**; verify statistics and anomaly logs.
  3. Click **"প্রোডাকশন ইমপোর্ট চালান (Run Live Import)"**.
  4. Download Reconciliation CSV.
  5. Go to Tab 4 (ব্যাচ রোলব্যাক), enter batch ID, confirm checkbox, and click **"রোলব্যাক শুরু করুন"**.
- **Expected Result (প্রত্যাশিত ফলাফল):**
  - Live import creates valid profiles and merges duplicates without 500 errors.
  - Rollback purges only records tagged with that batch ID, restoring database to previous baseline.
- **Pass/Fail/Notes:** `[ ] Pass   [ ] Fail   [ ] Blocked` | Notes: __________________________
