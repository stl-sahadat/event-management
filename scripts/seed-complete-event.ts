// Module: Seed Complete Event Simulation
// Purpose: Simulates a complete event lifecycle with 300 applicants:
//          - Event creation with form schema and screening rules
//          - 300 applicant submissions (200 eligible, 70 ineligible, 30 duplicates)
//          - Screening evaluation & ranking
//          - Final selection (150 seats) & sandbox SMS dispatch
//          - QR Check-in verification (120 attendees, 10 duplicate scans blocked, 5 walk-ins)
//          - Event completion and reporting

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import * as crypto from "crypto";

import * as path from "path";

dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

export interface SimulationResult {
  eventId: string;
  eventTitle: string;
  totalApplicantAttempts: number;
  duplicateAttemptsBlocked: number;
  uniqueSubmissions: number;
  eligibleCount: number;
  ineligibleCount: number;
  seats: number;
  selectedAndInvitedCount: number;
  sandboxSmsDispatchedCount: number;
  qrCheckedInCount: number;
  walkInCount: number;
  duplicateScansBlocked: number;
  totalAttendeesVerified: number;
  finalEventState: string;
}

export async function runCompleteEventSimulation(): Promise<SimulationResult> {
  console.log(
    "================================================================",
  );
  console.log(
    "🚀 Starting Complete Event Simulation (300 Applicants Lifecycle)",
  );
  console.log(
    "================================================================",
  );

  const EVENT_ID = "evt-complete-sim-2026";

  // 1. Clean up prior simulation data if exists (idempotency)
  console.log("\n[1/7] Cleaning up any prior simulation artifacts...");
  await prisma.attendance.deleteMany({
    where: { classSession: { eventId: EVENT_ID } },
  });
  await prisma.classSession.deleteMany({ where: { eventId: EVENT_ID } });
  await prisma.resource.deleteMany({
    where: { id: { in: ["res-sim-video-01", "res-sim-khutba-01"] } },
  });
  await prisma.certificate.deleteMany({ where: { eventId: EVENT_ID } });
  await prisma.checkIn.deleteMany({ where: { eventId: EVENT_ID } });
  await prisma.eventInvitation.deleteMany({ where: { eventId: EVENT_ID } });
  await prisma.screeningResult.deleteMany({
    where: {
      formSubmission: {
        formVersion: { formDefinition: { eventId: EVENT_ID } },
      },
    },
  });
  await prisma.formSubmission.deleteMany({
    where: { formVersion: { formDefinition: { eventId: EVENT_ID } } },
  });
  await prisma.formVersion.deleteMany({
    where: { formDefinition: { eventId: EVENT_ID } },
  });
  await prisma.formDefinition.deleteMany({ where: { eventId: EVENT_ID } });
  await prisma.screeningCriteria.deleteMany({ where: { eventId: EVENT_ID } });
  await prisma.notificationLog.deleteMany({
    where: { idempotencyKey: { startsWith: `sandbox-sel-${EVENT_ID}` } },
  });
  await prisma.contactInquiry.deleteMany({
    where: { subject: { contains: "ইমাম সম্মেলন" } },
  });
  await prisma.event.deleteMany({ where: { id: EVENT_ID } });

  // Ensure system role & admin user exist for audit logging
  const systemRole = await prisma.role.upsert({
    where: { name: "system" },
    update: {},
    create: { name: "system" },
  });
  await prisma.adminUser.upsert({
    where: { email: "system@internal.local" },
    update: {},
    create: { email: "system@internal.local", roleId: systemRole.id },
  });

  // 2. Create Event
  console.log("\n[2/7] Creating Event & Application Form Builder schema...");
  const event = await prisma.event.create({
    data: {
      id: EVENT_ID,
      title: "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ ২০২৬",
      type: "Workshop",
      objective:
        "ইমাম ও খতিবদের সমকালীন সামাজিক চ্যালেঞ্জ মোকাবেলায় সক্ষমতা বৃদ্ধি ও পেশাগত দক্ষতা উন্নয়ন",
      scheduleStart: new Date(Date.now() + 86400000), // tomorrow
      scheduleEnd: new Date(Date.now() + 172800000), // day after tomorrow
      venue: "আস্-সুন্নাহ অডিটোরিয়াম, বাড্ডা, ঢাকা",
      duration: "২ দিনব্যাপী আবাসিক প্রশিক্ষণ",
      eligibility:
        "কমপক্ষে ২ বছরের ইমামতির অভিজ্ঞতা এবং দাওরায়ে হাদিস বা কামিল সনদ",
      content:
        "খুতবা প্রস্তুতি, সমকালীন ফিকহ, আধুনিক যোগাযোগ মাধ্যম ব্যবহার ও সামাজিক নেতৃত্ব",
      seats: 150,
      applicationWindowStart: new Date(Date.now() - 7 * 86400000),
      applicationWindowEnd: new Date(Date.now() + 7 * 86400000),
      instructions:
        "সকল আবেদনকারীকে প্রয়োজনীয় সনদ ও অভিজ্ঞতা বিবরণী সতর্কতার সাথে জমা দিতে হবে।",
      state: "APPLICATIONS_OPEN",
    },
  });

  // Form Definition & Form Version
  const formDef = await prisma.formDefinition.create({
    data: {
      title: "ইমাম সম্মেলন ২০২৬ আবেদন ফরম",
      eventId: EVENT_ID,
    },
  });

  const formVersion = await prisma.formVersion.create({
    data: {
      formDefinitionId: formDef.id,
      version: 1,
      isActive: true,
      schema: {
        fields: [
          {
            id: "fullName",
            label: "পূর্ণ নাম",
            type: "short-text",
            required: true,
          },
          {
            id: "experienceYears",
            label: "ইমামতির অভিজ্ঞতা (বছর)",
            type: "number",
            required: true,
          },
          {
            id: "educationLevel",
            label: "সর্বোচ্চ শিক্ষাগত যোগ্যতা",
            type: "dropdown",
            required: true,
            options: ["Dawra-e-Hadith", "Kamil", "Fazil", "Alim"],
          },
          {
            id: "quranHifz",
            label: "হিফজুল কুরআন সম্পন্ন?",
            type: "yes-no",
            required: true,
          },
          {
            id: "district",
            label: "জেলা",
            type: "district-selector",
            required: true,
          },
        ],
      },
    },
  });

  // Screening Criteria
  const screeningRules = {
    type: "AND",
    conditions: [
      {
        type: "CONDITION",
        field: "experienceYears",
        operator: ">=",
        value: 2,
        points: 40,
      },
      {
        type: "CONDITION",
        field: "educationLevel",
        operator: "in",
        value: ["Dawra-e-Hadith", "Kamil", "Fazil"],
        points: 40,
      },
      {
        type: "CONDITION",
        field: "quranHifz",
        operator: "==",
        value: "yes",
        points: 20,
      },
    ],
  };

  await prisma.screeningCriteria.create({
    data: {
      eventId: EVENT_ID,
      rules: screeningRules,
    },
  });

  console.log(
    `✓ Event created: "${event.title}" (ID: ${event.id}, Seats: ${event.seats})`,
  );

  // 3. Simulate 300 Applicant Submissions
  // Structure:
  // - 200 Eligible unique applicants (160 full 100pts, 40 good scores)
  // - 70 Ineligible unique applicants (40 fail experience, 30 fail education)
  // - 30 Duplicate submission attempts (using identical phone numbers as earlier applicants)
  console.log(
    "\n[3/7] Generating 300 Applicant Submissions (Eligible, Ineligible, Duplicates)...",
  );

  const districts = [
    { name: "Dhaka", id: "BD3026" },
    { name: "Chattogram", id: "BD2015" },
    { name: "Sylhet", id: "BD6091" },
    { name: "Rajshahi", id: "BD5081" },
    { name: "Khulna", id: "BD4047" },
    { name: "Barishal", id: "BD1006" },
    { name: "Rangpur", id: "BD5585" },
    { name: "Mymensingh", id: "BD4561" },
  ];
  const applicantNames = [
    "মাওলানা আব্দুল্লাহ আল-মামুন",
    "মুফতি তানভীর আহমেদ",
    "হাফেজ জুবায়ের হোসেন",
    "মাওলানা মাহমুদ হাসান",
    "মুফতি আব্দুর রহমান",
    "মাওলানা নুরুল ইসলাম",
    "হাফেজ সাইফুল্লাহ",
    "মাওলানা রফিকুল ইসলাম",
    "মাওলানা মিজানুর রহমান",
    "হাফেজ তাওহীদুল ইসলাম",
    "মুফতি তারেক মনোয়ার",
    "মাওলানা আসাদুজ্জামান",
  ];

  let totalAttempts = 0;
  let duplicateAttemptsBlocked = 0;
  const createdSubmissions: Array<{
    id: string;
    profileId: string;
    mobile: string;
    fullName: string;
    data: any;
  }> = [];

  // Helper to create or get profile and submit
  async function processSubmission(
    mobile: string,
    fullName: string,
    data: any,
    districtId: string,
  ) {
    totalAttempts++;

    const profile = await prisma.profile.upsert({
      where: { mobile },
      update: { name: fullName, districtId },
      create: {
        name: fullName,
        mobile,
        category: "USER",
        status: "ACTIVE",
        districtId,
        metadata: { source: "simulation_seed" },
      },
    });

    // Check duplicate prevention against database
    const existingSubmission = await prisma.formSubmission.findFirst({
      where: {
        profileId: profile.id,
        formVersion: { formDefinition: { eventId: EVENT_ID } },
      },
    });

    if (existingSubmission) {
      duplicateAttemptsBlocked++;
      return; // Duplicate blocked by database state!
    }

    const submission = await prisma.formSubmission.create({
      data: {
        formVersionId: formVersion.id,
        profileId: profile.id,
        data,
      },
    });

    createdSubmissions.push({
      id: submission.id,
      profileId: profile.id,
      mobile,
      fullName,
      data,
    });
  }

  // 3a. Generate 200 Eligible Applicants
  for (let i = 1; i <= 200; i++) {
    const mobile = `+88017${String(10000000 + i).slice(1)}`;
    const baseName = applicantNames[(i - 1) % applicantNames.length];
    const fullName = `${baseName} (${i})`;
    const dist = districts[i % districts.length];

    // High scoring candidates (100 points: experience >= 2, Dawra-e-Hadith or Kamil, quranHifz: yes)
    const experienceYears = 3 + (i % 15);
    const educationLevel = i % 2 === 0 ? "Dawra-e-Hadith" : "Kamil";
    const quranHifz = "yes";

    const data = {
      fullName,
      experienceYears,
      educationLevel,
      quranHifz,
      district: dist.name,
    };

    await processSubmission(mobile, fullName, data, dist.id);
  }

  // 3b. Generate 70 Ineligible Applicants
  // 40 applicants with experience < 2 years
  for (let i = 1; i <= 40; i++) {
    const mobile = `+88018${String(20000000 + i).slice(1)}`;
    const fullName = `শিক্ষানবিস ইমাম ${i}`;
    const dist = districts[i % districts.length];
    const data = {
      fullName,
      experienceYears: 1, // Fails < 2
      educationLevel: "Dawra-e-Hadith",
      quranHifz: "yes",
      district: dist.name,
    };
    await processSubmission(mobile, fullName, data, dist.id);
  }

  // 30 applicants with unapproved education level
  for (let i = 1; i <= 30; i++) {
    const mobile = `+88019${String(30000000 + i).slice(1)}`;
    const fullName = `জেনারেল প্রার্থী ${i}`;
    const dist = districts[i % districts.length];
    const data = {
      fullName,
      experienceYears: 5,
      educationLevel: "General", // Fails education criteria
      quranHifz: "no",
      district: dist.name,
    };
    await processSubmission(mobile, fullName, data, dist.id);
  }

  // 3c. Simulate 30 Duplicate Submission Attempts (using first 30 eligible mobiles)
  for (let i = 1; i <= 30; i++) {
    const duplicateMobile = `+88017${String(10000000 + i).slice(1)}`;
    const dist = districts[i % districts.length];
    const data = {
      fullName: `ডুপ্লিকেট চেষ্টা ${i}`,
      experienceYears: 4,
      educationLevel: "Dawra-e-Hadith",
      quranHifz: "yes",
      district: dist.name,
    };
    await processSubmission(
      duplicateMobile,
      `ডুপ্লিকেট চেষ্টা ${i}`,
      data,
      dist.id,
    );
  }

  console.log(`✓ Total applicant submission attempts: ${totalAttempts}`);
  console.log(
    `✓ Duplicate attempts intercepted & blocked: ${duplicateAttemptsBlocked}`,
  );
  console.log(
    `✓ Unique submissions stored in DB: ${createdSubmissions.length}`,
  );

  // 4. Automated Criteria Screening Evaluation & Ranking
  console.log(
    "\n[4/7] Running Automated Criteria Screening Evaluation & Ranking...",
  );

  // Update Event state to APPLICATIONS_CLOSED -> SCREENING
  await prisma.event.update({
    where: { id: EVENT_ID },
    data: { state: "SCREENING" },
  });

  // Evaluate each submission against the stored screening rules
  function evaluateCriteria(
    data: any,
    rules: any,
  ): { eligible: boolean; points: number; reasonCode: string | null } {
    if (!rules) return { eligible: true, points: 0, reasonCode: null };
    if (rules.type === "CONDITION") {
      const val = data ? data[rules.field] : undefined;
      const target = rules.value;
      const points = Number(rules.points) || 10;
      switch (rules.operator) {
        case "==":
          return val == target
            ? { eligible: true, points, reasonCode: null }
            : {
                eligible: false,
                points: 0,
                reasonCode: `FAILED_${rules.field}`,
              };
        case ">=":
          return Number(val) >= Number(target)
            ? { eligible: true, points, reasonCode: null }
            : {
                eligible: false,
                points: 0,
                reasonCode: `FAILED_${rules.field}`,
              };
        case "in":
          return Array.isArray(target) && target.includes(val)
            ? { eligible: true, points, reasonCode: null }
            : {
                eligible: false,
                points: 0,
                reasonCode: `FAILED_${rules.field}`,
              };
        default:
          return { eligible: false, points: 0, reasonCode: "INVALID_OPERATOR" };
      }
    }
    if (rules.type === "AND") {
      let totalPts = 0;
      for (const cond of rules.conditions || []) {
        const res = evaluateCriteria(data, cond);
        if (!res.eligible) return res;
        totalPts += res.points;
      }
      return { eligible: true, points: totalPts, reasonCode: null };
    }
    return { eligible: false, points: 0, reasonCode: "INVALID_RULE_TYPE" };
  }

  const dbSubmissions = await prisma.formSubmission.findMany({
    where: { formVersion: { formDefinition: { eventId: EVENT_ID } } },
    include: { profile: true },
    orderBy: { createdAt: "asc" },
  });

  const evaluated = dbSubmissions.map((sub) => {
    const evalRes = evaluateCriteria(sub.data, screeningRules);
    return {
      submissionId: sub.id,
      profileId: sub.profileId,
      eligible: evalRes.eligible,
      points: evalRes.points,
      reasonCode: evalRes.reasonCode,
    };
  });

  const eligibleList = evaluated
    .filter((s) => s.eligible)
    .sort((a, b) => b.points - a.points);
  const ineligibleList = evaluated.filter((s) => !s.eligible);

  // Bulk save screening results
  await prisma.screeningResult.createMany({
    data: [
      ...eligibleList.map((item, idx) => ({
        formSubmissionId: item.submissionId,
        outcome: "ELIGIBLE",
        points: item.points,
        rank: idx + 1,
        reasonCode: null,
      })),
      ...ineligibleList.map((item) => ({
        formSubmissionId: item.submissionId,
        outcome: "NOT_ELIGIBLE",
        points: 0,
        rank: null,
        reasonCode: item.reasonCode,
      })),
    ],
  });

  console.log(
    `✓ Evaluated ${dbSubmissions.length} candidates against screening criteria:`,
  );
  console.log(`   - Eligible: ${eligibleList.length}`);
  console.log(`   - Not Eligible: ${ineligibleList.length}`);

  // 5. Candidate Selection & Sandbox SMS Dispatch
  console.log(
    "\n[5/7] Finalizing Selection (150 Seats) & Dispatching SMS to Sandbox...",
  );

  // Seats = 150. Top 150 eligible candidates by rank
  const selectedCandidates = eligibleList.slice(0, event.seats);

  // Create EventInvitation with unique QR tokens
  const invitationsData = selectedCandidates.map((c, idx) => {
    const rawToken = `PASS-${EVENT_ID}-${idx + 1}-${crypto.randomBytes(6).toString("hex")}`;
    return {
      submissionId: c.submissionId,
      eventId: EVENT_ID,
      qrToken: rawToken,
      qrExpiry: event.scheduleEnd,
      status: "INVITED",
    };
  });

  await prisma.eventInvitation.createMany({
    data: invitationsData,
  });

  // Fetch created invitations with IDs
  const createdInvitations = await prisma.eventInvitation.findMany({
    where: { eventId: EVENT_ID },
    include: { submission: { include: { profile: true } } },
  });

  // Sandbox SMS logs
  const smsLogs = createdInvitations.map((inv) => ({
    templateId: "SELECTION_CONFIRMATION",
    receiverId: inv.submission.profile.mobile,
    channel: "SMS",
    status: "SENT",
    providerId: `sandbox-sms-${inv.qrToken.slice(0, 16)}`,
    idempotencyKey: `sandbox-sel-${EVENT_ID}-${inv.submissionId}`,
  }));

  await prisma.notificationLog.createMany({
    data: smsLogs,
    skipDuplicates: true,
  });

  console.log(
    `✓ Selected top ${selectedCandidates.length} candidates by rank.`,
  );
  console.log(`✓ Generated ${invitationsData.length} digital QR passes.`);
  console.log(
    `✓ Dispatched ${smsLogs.length} confirmation SMS notifications to sandbox gateway.`,
  );

  // 6. Gate QR Check-in Simulation
  console.log(
    "\n[6/7] Simulating QR Gate Check-in & Duplicate Scan Rejection...",
  );

  // Update Event state to ONGOING
  await prisma.event.update({
    where: { id: EVENT_ID },
    data: { state: "ONGOING" },
  });

  const gates = ["Gate 1 (Main Entrance)", "Gate 2 (East Wing)", "VIP Gate"];
  let checkedInCount = 0;
  let duplicateScansBlocked = 0;

  // 6a. 120 Invited attendees successfully check in
  const attendeesToCheckIn = createdInvitations.slice(0, 120);

  for (let i = 0; i < attendeesToCheckIn.length; i++) {
    const inv = attendeesToCheckIn[i];
    const gate = gates[i % gates.length];

    await prisma.checkIn.create({
      data: {
        profileId: inv.submission.profileId,
        eventId: EVENT_ID,
        gateId: gate,
        status: "CHECKED_IN",
        syncStatus: "SYNCED",
        offlineId: `offline-sim-${i + 1}`,
      },
    });

    await prisma.eventInvitation.update({
      where: { id: inv.id },
      data: { status: "ATTENDED" },
    });

    checkedInCount++;
  }

  // 6b. Simulate 10 Duplicate Check-in Scan Attempts at the gate
  for (let i = 0; i < 10; i++) {
    const inv = attendeesToCheckIn[i];
    try {
      // Attempt duplicate check-in directly against database unique constraint
      await prisma.checkIn.create({
        data: {
          profileId: inv.submission.profileId,
          eventId: EVENT_ID,
          gateId: "Gate 1 (Main Entrance)",
          status: "CHECKED_IN",
          syncStatus: "SYNCED",
          offlineId: `dup-scan-${i + 1}`,
        },
      });
    } catch (err: any) {
      // Prisma P2002 or PostgreSQL duplicate key constraint caught & blocked!
      if (err.code === "P2002" || err.message?.includes("Unique constraint")) {
        duplicateScansBlocked++;
      }
    }
  }

  // 6c. 5 Walk-in Attendees registered on the spot
  let walkInCount = 0;
  for (let i = 1; i <= 5; i++) {
    const walkInMobile = `+88015${String(50000000 + i).slice(1)}`;
    const walkInProfile = await prisma.profile.upsert({
      where: { mobile: walkInMobile },
      update: {},
      create: {
        name: `ওয়াক-ইন অতিথি ${i}`,
        mobile: walkInMobile,
        category: "USER",
        status: "ACTIVE",
      },
    });

    await prisma.checkIn.create({
      data: {
        profileId: walkInProfile.id,
        eventId: EVENT_ID,
        gateId: "VIP Gate",
        status: "WALK_IN",
        syncStatus: "SYNCED",
        offlineId: `walkin-${i}`,
      },
    });

    walkInCount++;
  }

  const totalAttendeesVerified = checkedInCount + walkInCount;

  // Update Event attendee count
  await prisma.event.update({
    where: { id: EVENT_ID },
    data: { attendeeCount: totalAttendeesVerified },
  });

  console.log(`✓ Regular QR check-ins verified: ${checkedInCount}`);
  console.log(`✓ Duplicate gate scans prevented: ${duplicateScansBlocked}`);
  console.log(`✓ Walk-in attendees registered: ${walkInCount}`);
  console.log(`✓ Total attendees checked in: ${totalAttendeesVerified}`);

  // 7. Event Completion & Report Generation
  console.log("\n[7/7] Completing Event & Generating Official Report...");

  const completionReport = `ইভেন্ট সফলভাবে সম্পন্ন হয়েছে। মোট আবেদনকারী: ${totalAttempts} (যার মধ্যে ${duplicateAttemptsBlocked}টি দ্বৈত আবেদন প্রতিহত করা হয়েছে এবং ${ineligibleList.length}টি অযোগ্য আবেদন পাওয়া গেছে)। অনন্য আবেদনকারী: ${createdSubmissions.length} জন (যোগ্য: ${eligibleList.length}, অযোগ্য: ${ineligibleList.length})। শীর্ষ ${selectedCandidates.length} জনকে আসন অনুসারে চূড়ান্ত নির্বাচন ও স্যান্ডবক্স এসএমএস কনফার্মেশন প্রদান করা হয়। গেট যাচাইকরণে মোট ${totalAttendeesVerified} জন উপস্থিতি নিশ্চিত করা হয়েছে (${checkedInCount} জন আমন্ত্রিত + ${walkInCount} জন ওয়াক-ইন অতিথি; ${duplicateScansBlocked}টি দ্বৈত স্ক্যান প্রচেষ্টা প্রতিহত)।`;

  const finalizedEvent = await prisma.event.update({
    where: { id: EVENT_ID },
    data: {
      state: "COMPLETED",
      reportText: completionReport,
      attendeeCount: totalAttendeesVerified,
    },
  });

  console.log(`✓ Event transitioned to state: ${finalizedEvent.state}`);
  console.log(
    `✓ Official report recorded: "${finalizedEvent.reportText?.slice(0, 80)}..."`,
  );

  // Seed sample contact inquiries for event helpdesk tab
  await prisma.contactInquiry.createMany({
    data: [
      {
        senderName: "মাওলানা মাহমুদ হাসান",
        email: "mahmud@example.com",
        mobile: "+8801710000001",
        subject: "ইমাম সম্মেলন ২০২৬ - আবাসন সংক্রান্ত তথ্য",
        message:
          "দূরবর্তী জেলা থেকে আসা ইমামদের জন্য কি রাত্রিকালীন আবাসনের ব্যবস্থা থাকবে?",
        status: "NEW",
      },
      {
        senderName: "মুফতি আব্দুর রহমান",
        email: "arahman@example.com",
        mobile: "+8801710000002",
        subject: "ইমাম সম্মেলন ২০২৬ - ডিজিটাল কিউআর পাস প্রাপ্তি",
        message: "এসএমএস পেয়েছি এবং কিউআর পাস ডাউনলোড সম্পন্ন হয়েছে। ধন্যবাদ।",
        status: "RESOLVED",
      },
    ],
  });
  console.log("✓ Seeded operational helpdesk inquiries for the event.");

  // Seed Trainer
  const trainer = await prisma.trainer.upsert({
    where: { id: "tr-ahmadullah" },
    update: { name: "মাওলানা আহমাদুল্লাহ", bio: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন" },
    create: {
      id: "tr-ahmadullah",
      name: "মাওলানা আহমাদুল্লাহ",
      bio: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
      photoUrl: "/assets/logo.png",
    },
  });

  // Connect trainer to event
  await prisma.event.update({
    where: { id: EVENT_ID },
    data: {
      trainers: {
        connect: { id: trainer.id },
      },
    },
  });

  // Seed ClassSession records
  const session1 = await prisma.classSession.create({
    data: {
      id: "session-sim-live-01",
      eventId: EVENT_ID,
      title: "সমকালীন ফিকহি মাসায়িল ও খুতবা বিন্যাস",
      type: "ONLINE",
      meetingUrl: "https://meet.google.com/asf-training-live",
      venue: "গুগল মিট / আস্-সুন্নাহ ক্যাম্পাস",
      startTime: new Date(Date.now() + 86400000), // tomorrow
      endTime: new Date(Date.now() + 86400000 + 5400000),
      duration: "১ ঘণ্টা ৩০ মিনিট",
      status: "SCHEDULED",
      trainerId: trainer.id,
    },
  });

  const session2 = await prisma.classSession.create({
    data: {
      id: "session-sim-past-01",
      eventId: EVENT_ID,
      title: "খুতবা উপস্থাপনা ও বাচনভঙ্গি কৌশল",
      type: "ONLINE",
      meetingUrl: "https://meet.google.com/asf-past-lecture",
      venue: "গুগল মিট / আস্-সুন্নাহ ক্যাম্পাস",
      startTime: new Date(Date.now() - 86400000), // yesterday
      endTime: new Date(Date.now() - 86400000 + 7200000),
      duration: "২ ঘণ্টা",
      status: "COMPLETED",
      trainerId: trainer.id,
    },
  });

  // Seed real Resource of type VIDEO (educational URL, NO rickroll!)
  await prisma.resource.create({
    data: {
      id: "res-sim-video-01",
      title: "জুমুআর খুতবা প্রস্তুতি ও বাচনভঙ্গি কৌশল",
      type: "VIDEO",
      topic: "খুতবা প্রস্তুতি ও বাচনভঙ্গি",
      fileUrl: "https://www.youtube.com/watch?v=k1BneeJTDcU",
      isPublished: true,
      publishDate: new Date(),
    },
  });

  // Seed Khutba PDF resource
  await prisma.resource.create({
    data: {
      id: "res-sim-khutba-01",
      title: "জুমুআ খুতবা: তাকওয়া ও আখিরাতের প্রস্তুতি",
      type: "KHUTBA_PDF",
      topic: "তাকওয়া ও আত্মশুদ্ধি",
      fileUrl: "/uploads/resources/khutba_taqwa.pdf",
      isPublished: true,
      publishDate: new Date(),
    },
  });

  // Seed Attendance and Certificate for the test participant (+880170000029)
  const testTraineeProfile = await prisma.profile.findUnique({
    where: { mobile: "+880170000029" },
  });

  if (testTraineeProfile) {
    // Attendance
    await prisma.attendance.create({
      data: {
        profileId: testTraineeProfile.id,
        classSessionId: session2.id,
        status: "PRESENT",
      },
    });

    // Certificate
    await prisma.certificate.upsert({
      where: {
        profileId_eventId: {
          profileId: testTraineeProfile.id,
          eventId: EVENT_ID,
        },
      },
      update: {},
      create: {
        certificateNumber: "ASF-CERT-2026-029",
        eventId: EVENT_ID,
        profileId: testTraineeProfile.id,
        traineeName: testTraineeProfile.name || "মাওলানা মাহমুদ হাসান",
        eventTitle: finalizedEvent.title,
        grade: "উত্তীর্ণ (A+)",
        status: "VALID",
        qrToken: `ASF-QR-TOKEN-${testTraineeProfile.id}`,
      },
    });

    // Seed notifications in metadata
    const existingMeta = (testTraineeProfile.metadata as any) || {};
    await prisma.profile.update({
      where: { id: testTraineeProfile.id },
      data: {
        total_points: 150,
        is_verified_imam: true,
        portal_enabled: true,
        metadata: {
          ...existingMeta,
          fieldWorkSubmissions: [],
          notifications: [
            {
              id: "notif-sim-1",
              title: "নতুন জুমুআ খুতবা প্রকাশিত হয়েছে",
              message:
                'আগামী জুমার জন্য "তাকওয়া ও আখিরাতের প্রস্তুতি" শীর্ষক খুতবা উন্মুক্ত করা হয়েছে।',
              type: "RESOURCE",
              linkUrl: "/bn/trainee/resources",
              isRead: false,
              createdAt: new Date().toISOString(),
            },
            {
              id: "notif-sim-2",
              title: "আগামীকাল লাইভ ক্লাস অনুষ্ঠিত হবে",
              message: "সমকালীন ফিকহি মাসায়িল ও খুতবা বিন্যাস ক্লাসটি অনুষ্ঠিত হবে।",
              type: "CLASS",
              linkUrl: "/bn/trainee/classes",
              isRead: false,
              createdAt: new Date().toISOString(),
            },
          ],
        },
      },
    });
  }

  console.log(
    "✓ Seeded ClassSession, Resource (VIDEO & PDF), Attendance, and Certificate.",
  );

  console.log(
    "================================================================",
  );
  console.log("🎉 Complete Event Simulation Finished Successfully!");
  console.log(
    "================================================================",
  );

  return {
    eventId: EVENT_ID,
    eventTitle: finalizedEvent.title,
    totalApplicantAttempts: totalAttempts,
    duplicateAttemptsBlocked,
    uniqueSubmissions: createdSubmissions.length,
    eligibleCount: eligibleList.length,
    ineligibleCount: ineligibleList.length,
    seats: event.seats,
    selectedAndInvitedCount: selectedCandidates.length,
    sandboxSmsDispatchedCount: smsLogs.length,
    qrCheckedInCount: checkedInCount,
    walkInCount,
    duplicateScansBlocked,
    totalAttendeesVerified,
    finalEventState: finalizedEvent.state,
  };
}

if (typeof require !== "undefined" && require.main === module) {
  runCompleteEventSimulation()
    .then((summary) => {
      console.log("\nSimulation Summary:", JSON.stringify(summary, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("Simulation Failed:", err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
      await pool.end();
    });
}
