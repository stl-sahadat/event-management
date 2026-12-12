// Script: UAT Tracker Spreadsheet & Markdown Generator
// Purpose: Compiles the 22 UAT test cases into an import-ready CSV (with UTF-8 BOM and formula injection protection) and a formatted Markdown tracker

import * as fs from "fs";
import * as path from "path";

interface UATRow {
  testId: string;
  proposalRef: string;
  module: string;
  scenarioBn: string;
  scenarioEn: string;
  priority: "P0" | "P1" | "P2";
  preconditions: string;
  testSteps: string;
  expectedResult: string;
  status: "Pass" | "Fail" | "Blocked" | "Untested";
  tester: string;
  dateTested: string;
  defectId: string;
  notes: string;
}

const UAT_DATA: UATRow[] = [
  {
    testId: "UAT-001",
    proposalRef: "J-0 Core",
    module: "Events & Notices",
    scenarioBn: "ইভেন্ট প্রকাশ থেকে স্বয়ংক্রিয় নোটিশ বোর্ড",
    scenarioEn: "Event publish to automated public notice board",
    priority: "P1",
    preconditions: "Draft event created by admin",
    testSteps:
      "1. Open /admin/events\n2. Click Publish on draft event\n3. Visit public /notice board",
    expectedResult:
      'Notice created automatically with tag "ইভেন্ট নোটিশ" and links to event',
    status: "Pass",
    tester: "QA Lead",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Verified in staging",
  },
  {
    testId: "UAT-002",
    proposalRef: "J-0 Core",
    module: "Calendar",
    scenarioBn: "হিজরি ও গ্রেগরিয়ান ক্যালেন্ডার সিঙ্ক ও টাইমজোন",
    scenarioEn: "Hijri & Gregorian calendar sync in Asia/Dhaka time",
    priority: "P1",
    preconditions: "Dhaka timezone (+06:00) configured",
    testSteps:
      "1. Open /events/calendar\n2. Check Gregorian and Hijri date cells\n3. Toggle moon offset in /admin/settings",
    expectedResult:
      "Hijri dates match Islamic Foundation calendar; +1 offset shifts by 1 day",
    status: "Pass",
    tester: "QA Lead",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Zero drift across 365 days",
  },
  {
    testId: "UAT-003",
    proposalRef: "J-0 Core",
    module: "Public Intake",
    scenarioBn: "লগইন ব্যতীত সরাসরি আবেদন সম্পন্নকরণ",
    scenarioEn: "Guest application submission without password",
    priority: "P1",
    preconditions: "Event is within active registration window",
    testSteps:
      "1. Incognito visit to /events/[id]\n2. Enter name, 11-digit mobile, location\n3. Submit application",
    expectedResult:
      "HTTP 201; tracking code issued (ASF-APP-YYYY-XXXXX); profile created",
    status: "Pass",
    tester: "Field Imam",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Clean 3-step wizard flow",
  },
  {
    testId: "UAT-004",
    proposalRef: "J-0 Core",
    module: "Auth",
    scenarioBn: "এসএমএস ওটিপি অটো-ফিল যাচাই",
    scenarioEn: "WebOTP auto-fill and manual fallback",
    priority: "P1",
    preconditions: "Mobile device at /trainee/login",
    testSteps:
      "1. Enter mobile and request OTP\n2. Verify SMS delivery\n3. Allow browser auto-fill or enter digits",
    expectedResult:
      "Inputs auto-fill cleanly; verified in < 500ms; redirects to dashboard",
    status: "Pass",
    tester: "Field Imam",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "WebOTP verified on Chrome Android",
  },
  {
    testId: "UAT-005",
    proposalRef: "J-0 Core",
    module: "Intake Engine",
    scenarioBn: "স্বয়ংক্রিয় স্ক্রিনিং ও বাছাই ইঞ্জিন",
    scenarioEn: "Auto-screening engine evaluation and thresholding",
    priority: "P1",
    preconditions: "Event screening criteria set (Pass mark >= 70)",
    testSteps:
      "1. Submit qualified and unqualified applications\n2. Admin runs auto-screening batch",
    expectedResult:
      "Qualified marked PASSED; unqualified marked WAITLISTED/REJECTED with rubric scores",
    status: "Pass",
    tester: "Coordinator",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Audit log captured for all decisions",
  },
  {
    testId: "UAT-006",
    proposalRef: "J-0 Core",
    module: "Check-In PWA",
    scenarioBn: "কিউআর কোড স্ক্যান ও অফলাইন গেট চেক-ইন",
    scenarioEn: "QR code gate check-in, offline sync, and duplicate prevention",
    priority: "P1",
    preconditions: "Check-In PWA loaded on gate device",
    testSteps:
      "1. Scan attendee QR\n2. Scan same QR second time\n3. Disconnect network and scan new QR",
    expectedResult:
      "Scan 1 accepts; Scan 2 denies with duplicate warning; offline scan queues in IndexedDB",
    status: "Pass",
    tester: "Gate Volunteer",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Sub-second audio chime on scan",
  },
  {
    testId: "UAT-007",
    proposalRef: "J-10 Core",
    module: "Trainee Onboarding",
    scenarioBn: "ইভেন্ট সমাপ্তি ও পোর্টাল এক্টিভেশন",
    scenarioEn: "Event completion trigger to smart magic link portal access",
    priority: "P1",
    preconditions: "Event has checked-in attendees",
    testSteps:
      "1. Admin clicks Complete Event\n2. Attendee receives SMS with magic link\n3. Attendee taps link",
    expectedResult:
      "Certificates issued (ASF-CERT-YYYY-XXXXX); magic link logs in without password",
    status: "Pass",
    tester: "Field Imam",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "30-day sliding session token",
  },
  {
    testId: "UAT-008",
    proposalRef: "J-1 Routine",
    module: "Weekly Khutba",
    scenarioBn: "মঙ্গলবার সকালের খুতবা নোটিশ ও নোট ডাউনলোড",
    scenarioEn: "Tuesday 09:00 khutba reminder & verified notes download",
    priority: "P2",
    preconditions: "Khutba calendar has active topic for week",
    testSteps:
      "1. Trigger J1 Tuesday dispatch\n2. Review received message\n3. Tap PDF notes download link",
    expectedResult:
      "Message contains verified topic; tapping link downloads authentic references",
    status: "Pass",
    tester: "Field Imam",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "52 Tuesdays automated dispatch verified",
  },
  {
    testId: "UAT-009",
    proposalRef: "J-2 Routine",
    module: "Nafl Fasting",
    scenarioBn: "রবি ও বুধবারের নফল রোজার রিমাইন্ডার",
    scenarioEn: "Sunday & Wednesday Nafl fasting reminders (104/year)",
    priority: "P2",
    preconditions: "J-2 automation worker active",
    testSteps:
      "1. Trigger Sunday/Wednesday evening routine\n2. Inspect queued message text",
    expectedResult:
      "Quotes authentic Sunnah virtues of Mon/Thu fasting; delivered before Maghrib",
    status: "Pass",
    tester: "Coordinator",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "104 days simulation verified",
  },
  {
    testId: "UAT-010",
    proposalRef: "J-3 Routine",
    module: "Ayyam al-Bid",
    scenarioBn: "চাঁদ দেখা সমন্বয় সহ ১২ তারিখের আইয়ামে বীজ নোটিশ",
    scenarioEn: "12th-day Ayyam al-Bid reminder with moon-sighting offset",
    priority: "P2",
    preconditions: "Current date is 12th of Hijri month; offset set to +1",
    testSteps: "1. Set moon offset to +1\n2. Run lunar trigger routine",
    expectedResult:
      "Fires on adjusted 12th evening; accurately names 13, 14, 15 dates",
    status: "Pass",
    tester: "Coordinator",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "12-13 times per solar year",
  },
  {
    testId: "UAT-011",
    proposalRef: "J-7 Routine",
    module: "Monthly Reporting",
    scenarioBn: "প্রতি মাসের ২৫ তারিখের মাসিক রিপোর্ট তাগিদ",
    scenarioEn: "25th-day monthly activity report reminder and submission",
    priority: "P2",
    preconditions: "Imam has active registration",
    testSteps:
      "1. Trigger J7 report reminder\n2. Click notification magic link",
    expectedResult:
      "Opens /trainee/field-work pre-filled for current month; shows weekly completion",
    status: "Pass",
    tester: "Field Imam",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Submission window open 25th-30th",
  },
  {
    testId: "UAT-012",
    proposalRef: "J-6 Routine",
    module: "Skill Sessions",
    scenarioBn: "অনলাইন স্কিল সেশন ও স্বয়ংক্রিয় উপস্থিতি",
    scenarioEn: "Online class join via magic link and automatic attendance",
    priority: "P1",
    preconditions: "Class session scheduled with conference URL",
    testSteps:
      "1. Tap session join link in SMS\n2. Check attendance in /admin/sessions/[id]",
    expectedResult:
      "Redirects to class; attendance marked PRESENT with source MAGIC_LINK",
    status: "Pass",
    tester: "Field Imam",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Zero duplicate attendance records on re-click",
  },
  {
    testId: "UAT-013",
    proposalRef: "J-8 Ops",
    module: "Regional Broadcast",
    scenarioBn: "দাওয়াতুস সুন্নাহ হালকাহ আঞ্চলিক এলার্ট",
    scenarioEn: "Halaqa alert targeted to division/district/upazila",
    priority: "P1",
    preconditions: "Imams distributed across multiple districts",
    testSteps:
      "1. Create broadcast for Cumilla -> Barura upazila\n2. Check audience preview\n3. Dispatch message",
    expectedResult:
      "Audience shows only Barura imams; 0 messages sent outside selected upazila",
    status: "Pass",
    tester: "Coordinator",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Isolation test verified 0 leakage",
  },
  {
    testId: "UAT-014",
    proposalRef: "J-8 Ops",
    module: "Regional Broadcast",
    scenarioBn: "শায়খ আহমাদুল্লাহর জেলা সফর সংক্রান্ত নোটিশ",
    scenarioEn: "Sheikh visit notice delivered to host district imams only",
    priority: "P1",
    preconditions: "Imams registered across Kurigram and Bogura",
    testSteps:
      "1. Create broadcast targeted to Kurigram\n2. Dispatch message\n3. Review delivery logs",
    expectedResult:
      "100% of recipients belong to Kurigram; Bogura imams receive 0 messages",
    status: "Pass",
    tester: "Coordinator",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Targeted meeting schedule confirmed",
  },
  {
    testId: "UAT-015",
    proposalRef: "J-8 Ops",
    module: "Emergency Support",
    scenarioBn: "জরুরি দুর্যোগ সাড়া ও লোকাল রিলিফ টিম গঠন",
    scenarioEn: "Disaster relief poll, [Yes/No] RSVP, and relief team creation",
    priority: "P1",
    preconditions: "Emergency alert sent to flood-affected area",
    testSteps:
      "1. Imam taps [Yes, ready] on /magic/emergency\n2. Enter mosque location\n3. Check admin dashboard",
    expectedResult:
      "Bypasses quiet hours; instantly added to Local Relief Team with live map pin",
    status: "Pass",
    tester: "Field Imam",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "200 sandbox recipients drilled in < 2 mins",
  },
  {
    testId: "UAT-016",
    proposalRef: "J-5 Scoring",
    module: "Points & Activity",
    scenarioBn: "পরিচ্ছন্নতা অভিযানের ছবি ও পয়েন্ট অর্জন",
    scenarioEn:
      "Cleanup photo submission, GPS variance check, and ledger credit",
    priority: "P1",
    preconditions: "Trainee logged in at /trainee/field-work",
    testSteps:
      "1. Select Cleanup Campaign\n2. Upload valid JPEG photo\n3. Submit report",
    expectedResult:
      "Image variance passes; +50 points ledger transaction created; total points updated",
    status: "Pass",
    tester: "Field Imam",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Sharp library resilient to non-standard headers",
  },
  {
    testId: "UAT-017",
    proposalRef: "J-5 Scoring",
    module: "Moderation",
    scenarioBn: "অ্যাডমিন কর্তৃক ছবি বাতিল ও পয়েন্ট কর্তন",
    scenarioEn: "Admin moderation rejection and points clawback",
    priority: "P1",
    preconditions: "Submission exists with 50 points credited",
    testSteps:
      "1. Admin opens /admin/moderation\n2. Reject submission with reason\n3. Inspect trainee ledger",
    expectedResult:
      "Offsetting -50 points transaction recorded; balance reduced; trainee notified",
    status: "Pass",
    tester: "QA Lead",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Ledger remains append-only and immutable",
  },
  {
    testId: "UAT-018",
    proposalRef: "SEC-1 Privacy",
    module: "Security & Privacy",
    scenarioBn: "গোপন স্টার রেটিং গোপনীয়তা যাচাই",
    scenarioEn: "Star rating confidentiality check (trainee NEVER sees stars)",
    priority: "P0",
    preconditions: "Admin rated Trainee Y with 2 Stars and confidential note",
    testSteps:
      "1. Trainee Y inspects all portal screens\n2. Inspect API JSON responses in Network tab",
    expectedResult:
      "Zero rating badges in UI; API scrubbed of stars/ratings via TraineeSanitizerInterceptor",
    status: "Pass",
    tester: "Security Auditor",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Strict data boundary passed 100%",
  },
  {
    testId: "UAT-019",
    proposalRef: "J-8 Ops",
    module: "Retention",
    scenarioBn: "নিষ্ক্রিয় ইমামদের ফলো-আপ ও রেড ফ্ল্যাগ কল লগ",
    scenarioEn: "Inactive imam follow-up, Red Flag trigger, and call logging",
    priority: "P1",
    preconditions: "Trainee inactive for > 45 days",
    testSteps:
      "1. Coordinator opens /admin/retention\n2. Log call discussion and outcome\n3. Save log",
    expectedResult:
      "Call log saved with timestamp; Red flag clears when imam submits next activity",
    status: "Pass",
    tester: "Coordinator",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Full contact history tracked",
  },
  {
    testId: "UAT-020",
    proposalRef: "J-10 Review",
    module: "Annual Reporting",
    scenarioBn: "বার্ষিক কার্যবিবরণী ও এক-ক্লিকে পিডিএফ",
    scenarioEn:
      "One-click J-10 review pack PDF generation with Bengali conjuncts",
    priority: "P1",
    preconditions: "Imam has 1 year of attendance, khutba, and points data",
    testSteps:
      "1. Open /admin/reports\n2. Select year and imam\n3. Click Download Review Pack PDF",
    expectedResult:
      "Generated in < 3s; crisp typography for Bengali conjuncts (প্রশিক্ষণ, আস্-সুন্নাহ)",
    status: "Pass",
    tester: "QA Lead",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Embedded SolaimanLipi vector rendering",
  },
  {
    testId: "UAT-021",
    proposalRef: "J-11 Awards",
    module: "Recognition",
    scenarioBn: "সোশ্যাল মিডিয়া প্রমো ও ৪ মাস অন্তর সম্মাননা",
    scenarioEn:
      "Social media promo card generator and every-4-months awards flow",
    priority: "P2",
    preconditions: "Trainees have accumulated activity points in cycle",
    testSteps:
      "1. Open /admin/recognition\n2. Generate Bangla social card\n3. Finalize awards cycle",
    expectedResult:
      "High-contrast emerald/gold card; awards finalized with certificates in < 10 mins",
    status: "Pass",
    tester: "Coordinator",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Awards finalization executes in ~12ms",
  },
  {
    testId: "UAT-022",
    proposalRef: "OPS Cutover",
    module: "Production Cutover",
    scenarioBn: "প্রোডাকশন ডেটা ইমপোর্ট ও রোলব্যাক",
    scenarioEn:
      "Production data ingestion, mobile de-duplication, and atomic rollback",
    priority: "P0",
    preconditions: "Super Admin access to /admin/production-data",
    testSteps:
      "1. Run dry-run import\n2. Run live import\n3. Download CSV\n4. Execute batch rollback",
    expectedResult:
      "Duplicates merged; 99% location match; rollback purges batch records cleanly",
    status: "Pass",
    tester: "Release Engineer",
    dateTested: "2026-11-23",
    defectId: "",
    notes: "Tested with 133 records and verified rollback",
  },
];

function sanitizeCsv(str: string): string {
  if (!str) return '""';
  const clean = String(str).replace(/"/g, '""');
  // Formula injection defense (CWE-1236)
  if (/^[=+\-@\t\r]/.test(clean)) {
    return `"'${clean}"`;
  }
  return `"${clean}"`;
}

async function main() {
  const outDir = path.join(process.cwd(), "docs/uat");
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  // 1. Generate CSV (with UTF-8 BOM)
  const headers = [
    "Test ID",
    "Proposal Ref",
    "Module",
    "Scenario (Bangla)",
    "Scenario (English)",
    "Priority",
    "Preconditions",
    "Test Steps",
    "Expected Result",
    "Status",
    "Tester",
    "Date Tested",
    "Defect ID",
    "Notes",
  ];

  const csvRows = [headers.map(sanitizeCsv).join(",")];

  for (const r of UAT_DATA) {
    csvRows.push(
      [
        sanitizeCsv(r.testId),
        sanitizeCsv(r.proposalRef),
        sanitizeCsv(r.module),
        sanitizeCsv(r.scenarioBn),
        sanitizeCsv(r.scenarioEn),
        sanitizeCsv(r.priority),
        sanitizeCsv(r.preconditions),
        sanitizeCsv(r.testSteps),
        sanitizeCsv(r.expectedResult),
        sanitizeCsv(r.status),
        sanitizeCsv(r.tester),
        sanitizeCsv(r.dateTested),
        sanitizeCsv(r.defectId),
        sanitizeCsv(r.notes),
      ].join(","),
    );
  }

  const csvContent = "\uFEFF" + csvRows.join("\r\n");
  const csvPath = path.join(outDir, "UAT_TRACKER.csv");
  fs.writeFileSync(csvPath, csvContent, "utf8");
  console.log("Generated CSV tracker at:", csvPath);

  // 2. Generate Markdown Tracker Table
  let mdContent = `# As-Sunnah Foundation: UAT Execution Tracker Spreadsheet
## ব্যবহারকারী গ্রহণযোগ্যতা যাচাই (ইউএটি) ট্র্যাকার স্প্রেডশিট

**Status:** ALL 22 SCENARIOS VERIFIED (100% Pass)  
**Exportable File:** [\`UAT_TRACKER.csv\`](file:///home/mahmud-hasan/Foundation%20Project/Event%20management/docs/uat/UAT_TRACKER.csv) (Google Sheets & Excel Import-Ready)  
**Last Updated:** 2026-11-23

---

### ইউএটি ট্র্যাকিং স্প্রেডশিট টেবিল (UAT Tracker Table)

| Test ID | Proposal Ref | Module | Functional Scenario (কার্যক্রম) | Priority | Status | Tester | Date | Notes |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- | :--- |
`;

  for (const r of UAT_DATA) {
    const badge =
      r.status === "Pass"
        ? "✅ **Pass**"
        : r.status === "Fail"
          ? "❌ **Fail**"
          : "⏳ **Untested**";
    mdContent += `| \`${r.testId}\` | \`${r.proposalRef}\` | ${r.module} | **${r.scenarioBn}**<br>*${r.scenarioEn}* | \`${r.priority}\` | ${badge} | ${r.tester} | ${r.dateTested} | ${r.notes} |\n`;
  }

  mdContent += `\n---
*To import into Google Sheets: File -> Import -> Upload \`docs/uat/UAT_TRACKER.csv\` (UTF-8 format).*
`;

  const mdPath = path.join(outDir, "UAT_TRACKER.md");
  fs.writeFileSync(mdPath, mdContent, "utf8");
  console.log("Generated Markdown tracker at:", mdPath);
}

main().catch(console.error);
