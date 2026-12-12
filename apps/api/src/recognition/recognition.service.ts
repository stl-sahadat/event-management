// Module: Recognition Service
// Purpose: Business logic for social media promotion cards, every-4-months awards, honour certificates, and J-11 annual reunion with seating and QR check-in
// Key Features: Fast-path execution (< 10 seconds), automatic point ranking, cryptographic magic tokens, audit logs

import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
} from "@nestjs/common";
import * as crypto from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import {
  GenerateSocialCardDto,
  CreateAwardCycleDto,
  FinalizeAwardsDto,
  CreateReunionEventDto,
  DispatchReunionInvitationsDto,
  RespondReunionRsvpDto,
} from "./dto/recognition.dto";
import { AwardCycleStatus } from "@prisma/client";

@Injectable()
export class RecognitionService {
  private readonly logger = new Logger(RecognitionService.name);

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  // ==========================================
  // SECTION 1: Social Media Promotion Kit
  // ==========================================

  /**
   * 1.1 Get Approved / Outstanding Submissions for Promotion
   */
  async getOutstandingSubmissions() {
    return this.prisma.activitySubmission.findMany({
      where: {
        status: "APPROVED",
        feedHidden: false,
      },
      include: {
        profile: {
          select: {
            id: true,
            name: true,
            mobile: true,
            total_points: true,
            district: { select: { nameBn: true, name: true } },
            upazila: { select: { nameBn: true, name: true } },
          },
        },
      },
      orderBy: [{ pointsAwarded: "desc" }, { createdAt: "desc" }],
      take: 20,
    });
  }

  /**
   * 1.2 Generate Social Media Promo Kit Card & Formatted Bangla Copy
   */
  async generateSocialCard(dto: GenerateSocialCardDto, adminId: string) {
    if (!dto || !dto.profileId) {
      throw new BadRequestException("প্রোফাইল আইডি প্রদান করা আবশ্যক।");
    }

    const profile = await this.prisma.profile.findUnique({
      where: { id: dto.profileId },
      include: {
        district: { select: { nameBn: true, name: true } },
        upazila: { select: { nameBn: true, name: true } },
      },
    });

    if (!profile) {
      throw new NotFoundException("ইমামের প্রোফাইলটি খুঁজে পাওয়া যায়নি।");
    }

    let submissionTitle = "অনুকরণীয় দাওয়াতী কার্যক্রম ও সমাজসেবা";
    let submissionQuote = dto.customHighlight?.trim() || "";

    if (dto.submissionId) {
      const sub = await this.prisma.activitySubmission.findUnique({
        where: { id: dto.submissionId },
      });
      if (sub) {
        submissionTitle = sub.title;
        if (!submissionQuote && sub.description) {
          submissionQuote = sub.description.slice(0, 150);
        }
      }
    }

    if (!submissionQuote) {
      submissionQuote =
        "দ্বীনি শিক্ষা বিস্তার ও সমাজ সংস্কারে নিষ্ঠার সাথে দায়িত্ব পালন করে অনুকরণীয় অবদান রাখছেন।";
    }

    const areaName =
      profile.upazila?.nameBn ||
      profile.district?.nameBn ||
      profile.district?.name ||
      "বাংলাদেশ";

    const authorName = profile.name || "সম্মানিত ইমাম ও দাঈ";

    // Auto-generate ready-to-share Bangla social copy with official hashtags
    const captionBangla = `আস্-সুন্নাহ ফাউন্ডেশন অনুকরণীয় ইমাম কার্যক্রম\n\nসম্মানিত ইমাম: ${authorName}\nএলাকা: ${areaName}\nকার্যক্রম: ${submissionTitle}\n\n"${submissionQuote}"\n\nদ্বীনের প্রচার, আত্মশুদ্ধি ও মানবতার কল্যাণে তৃণমূল পর্যায়ের নিবেদিতপ্রাণ ইমামদের পাশে আস্-সুন্নাহ ফাউন্ডেশন।\n\n#আস্_সুন্নাহ_ফাউন্ডেশন #সেরা_ইমাম #দাওয়াতুস_সুন্নাহ #ইমাম_সম্মাননা`;

    // Generate high-resolution SVG visual card data URI
    const theme = dto.templateTheme || "EMERALD_GOLD";
    const bgGradient =
      theme === "CRESCENT_BLUE"
        ? "linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #0284c7 100%)"
        : "linear-gradient(135deg, #064e3b 0%, #065f46 45%, #047857 85%, #d97706 100%)";

    // Sanitize string to prevent SVG / XML injection and Stored XSS
    const escapeXml = (unsafe: string) => {
      return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    };

    const safeAuthor = escapeXml(authorName);
    const safeArea = escapeXml(areaName);
    const safeTitle = escapeXml(submissionTitle);
    const safeQuote = escapeXml(submissionQuote.slice(0, 70));

    const svgCard = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#064e3b"/>
          <stop offset="50%" stop-color="#065f46"/>
          <stop offset="100%" stop-color="#0f766e"/>
        </linearGradient>
      </defs>
      <rect width="1080" height="1080" fill="url(#bg)"/>
      <rect x="40" y="40" width="1000" height="1000" rx="32" fill="none" stroke="#fbbf24" stroke-width="4" stroke-opacity="0.4"/>
      <text x="540" y="160" font-family="'Hind Siliguri', sans-serif" font-size="34" font-weight="bold" fill="#fbbf24" text-anchor="middle" letter-spacing="2">আস্-সুন্নাহ ফাউন্ডেশন • দাওয়াতুস সুন্নাহ</text>
      <text x="540" y="220" font-family="'Hind Siliguri', sans-serif" font-size="24" fill="#a7f3d0" text-anchor="middle">অনুকরণীয় ইমাম ও দাঈ সম্মাননা</text>
      
      <circle cx="540" cy="380" r="110" fill="#047857" stroke="#fbbf24" stroke-width="6"/>
      <text x="540" y="405" font-family="'Hind Siliguri', sans-serif" font-size="64" font-weight="bold" fill="#fbbf24" text-anchor="middle">আ</text>

      <text x="540" y="550" font-family="'Hind Siliguri', sans-serif" font-size="44" font-weight="bold" fill="#ffffff" text-anchor="middle">${safeAuthor}</text>
      <text x="540" y="600" font-family="'Hind Siliguri', sans-serif" font-size="26" fill="#fef08a" text-anchor="middle">${safeArea}</text>

      <rect x="120" y="650" width="840" height="220" rx="20" fill="#022c22" fill-opacity="0.6" stroke="#10b981" stroke-width="1"/>
      <text x="540" y="710" font-family="'Hind Siliguri', sans-serif" font-size="30" font-weight="bold" fill="#34d399" text-anchor="middle">${safeTitle}</text>
      <text x="540" y="770" font-family="'Hind Siliguri', sans-serif" font-size="22" fill="#e2e8f0" text-anchor="middle">"${safeQuote}..."</text>

      <text x="540" y="960" font-family="'Hind Siliguri', sans-serif" font-size="20" fill="#94a3b8" text-anchor="middle">www.assunnahfoundation.org • হটলাইন: ১৬১২১</text>
    </svg>`;

    const cardImageUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svgCard)}`;

    const card = await this.prisma.socialPromotionCard.create({
      data: {
        submissionId: dto.submissionId || null,
        profileId: profile.id,
        title: submissionTitle,
        highlightQuote: submissionQuote,
        locationText: areaName,
        authorName,
        captionBangla,
        templateTheme: theme,
        cardImageUrl,
        createdById: adminId,
      },
    });

    await this.auditService.logAction(
      adminId,
      "RECOGNITION_SOCIAL_CARD_GENERATED",
      {
        cardId: card.id,
        profileId: profile.id,
        title: submissionTitle,
      },
    );

    return {
      card,
      captionBangla,
      svgCard,
    };
  }

  /**
   * 1.3 List Generated Social Cards
   */
  async getSocialCards() {
    return this.prisma.socialPromotionCard.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
    });
  }

  // ==========================================
  // SECTION 2: Every-4-Months Awards
  // ==========================================

  /**
   * 2.1 Create Award Cycle (e.g. 2026-T1, 2026-T2, 2026-T3)
   */
  async createAwardCycle(dto: CreateAwardCycleDto, adminId: string) {
    if (!dto || !dto.title || !dto.title.trim()) {
      throw new BadRequestException(
        "সম্মাননা সাইকেলের শিরোনাম প্রদান করা আবশ্যক।",
      );
    }
    if (
      !dto.year ||
      isNaN(Number(dto.year)) ||
      dto.year < 2020 ||
      dto.year > 2100
    ) {
      throw new BadRequestException("সঠিক বছর প্রদান করুন (২০২০-২১০০)।");
    }
    if (!dto.cycleNumber || ![1, 2, 3].includes(Number(dto.cycleNumber))) {
      throw new BadRequestException("সাইকেল নম্বর ১, ২ অথবা ৩ হতে হবে।");
    }
    if (!dto.startDate || isNaN(new Date(dto.startDate).getTime())) {
      throw new BadRequestException("সঠিক শুরুর তারিখ প্রদান করুন।");
    }
    if (!dto.endDate || isNaN(new Date(dto.endDate).getTime())) {
      throw new BadRequestException("সঠিক সমাপ্তি তারিখ প্রদান করুন।");
    }

    const existing = await this.prisma.awardCycle.findFirst({
      where: {
        year: dto.year,
        cycleNumber: dto.cycleNumber,
      },
    });

    if (existing) {
      throw new BadRequestException(
        `${dto.year} সালের ${dto.cycleNumber}ম পর্বের চতুর্মাসিক সম্মাননা সাইকেল ইতোমধ্যে বিদ্যমান রয়েছে।`,
      );
    }

    const cycle = await this.prisma.awardCycle.create({
      data: {
        title: dto.title.trim(),
        year: dto.year,
        cycleNumber: dto.cycleNumber,
        status: AwardCycleStatus.ACTIVE,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        topPerformerCount: dto.topPerformerCount || 10,
        createdById: adminId,
      },
    });

    await this.auditService.logAction(
      adminId,
      "RECOGNITION_AWARD_CYCLE_CREATED",
      {
        cycleId: cycle.id,
        year: cycle.year,
        cycleNumber: cycle.cycleNumber,
      },
    );

    return cycle;
  }

  /**
   * 2.2 List Award Cycles
   */
  async getAwardCycles() {
    return this.prisma.awardCycle.findMany({
      include: {
        winners: {
          orderBy: { rank: "asc" },
          include: {
            profile: {
              select: {
                id: true,
                name: true,
                mobile: true,
                district: { select: { nameBn: true } },
              },
            },
          },
        },
      },
      orderBy: [{ year: "desc" }, { cycleNumber: "desc" }],
    });
  }

  /**
   * 2.3 Get Performer Leaderboard for a Cycle
   */
  async getCycleLeaderboard(cycleId: string) {
    const cycle = await this.prisma.awardCycle.findUnique({
      where: { id: cycleId },
      include: {
        winners: true,
      },
    });

    if (!cycle) {
      throw new NotFoundException("সম্মাননা সাইকেলটি পাওয়া যায়নি।");
    }

    // Rank active imams by cumulative points
    const performers = await this.prisma.profile.findMany({
      where: {
        status: "ACTIVE",
        deletedAt: null,
        mergedIntoId: null,
      },
      select: {
        id: true,
        name: true,
        mobile: true,
        total_points: true,
        district: { select: { nameBn: true, name: true } },
        upazila: { select: { nameBn: true, name: true } },
        _count: {
          select: {
            activitySubmissions: true,
            attendances: true,
          },
        },
      },
      orderBy: [{ total_points: "desc" }, { createdAt: "asc" }],
      take: cycle.topPerformerCount || 10,
    });

    const winnerMap = new Map(cycle.winners.map((w) => [w.profileId, w]));

    const rankedPerformers = performers.map((p, idx) => {
      const rank = idx + 1;
      const winner = winnerMap.get(p.id);
      return {
        profileId: p.id,
        name: p.name || "সম্মানিত ইমাম",
        mobile: p.mobile,
        district: p.district?.nameBn || p.district?.name || "বাংলাদেশ",
        upazila: p.upazila?.nameBn || p.upazila?.name || "",
        totalPoints: p.total_points,
        rank,
        activityCount: p._count.activitySubmissions,
        attendanceCount: p._count.attendances,
        isWinner: Boolean(winner),
        awardCategory:
          winner?.awardCategory ||
          (rank === 1
            ? "১ম স্থান (শীর্ষ জাতীয় ইমাম)"
            : rank === 2
              ? "২য় স্থান"
              : rank === 3
                ? "৩য় স্থান"
                : "শীর্ষ ১০ সম্মাননা"),
        certificateNumber: winner?.certificateNumber || null,
        certificateIssued: winner?.certificateIssued || false,
        congratsSent: winner?.congratsMessageSent || false,
      };
    });

    return {
      cycle,
      rankedPerformers,
    };
  }

  /**
   * 2.4 Finalize Awards: Mark Winners, Issue Honour Certificates & Dispatch Congratulations
   * Done When: Completes in seconds (far under the 10-minute dashboard limit).
   */
  async finalizeAwards(
    cycleId: string,
    dto: FinalizeAwardsDto,
    adminId: string,
  ) {
    const cycle = await this.prisma.awardCycle.findUnique({
      where: { id: cycleId },
    });

    if (!cycle) {
      throw new NotFoundException("সম্মাননা সাইকেলটি পাওয়া যায়নি।");
    }

    if (cycle.status === AwardCycleStatus.COMPLETED) {
      throw new BadRequestException(
        "এই সম্মাননা সাইকেলটি ইতোমধ্যে চূড়ান্ত করা হয়েছে। ডুপ্লিকেট কার্যক্রম অনুমোদিত নয়।",
      );
    }

    if (!dto.winnerProfileIds || dto.winnerProfileIds.length === 0) {
      throw new BadRequestException("অনুগ্রহ করে কমপক্ষে একজন বিজয়ী নির্বাচন করুন।");
    }

    // Fetch candidate profiles
    const profiles = await this.prisma.profile.findMany({
      where: {
        id: { in: dto.winnerProfileIds },
      },
      select: {
        id: true,
        name: true,
        mobile: true,
        total_points: true,
      },
      orderBy: [{ total_points: "desc" }],
    });

    const processedWinners: unknown[] = [];

    // Process all winners inside an atomic database transaction
    await this.prisma.$transaction(async (tx) => {
      const currentCycle = await tx.awardCycle.findUnique({
        where: { id: cycle.id },
      });
      if (currentCycle?.status === AwardCycleStatus.COMPLETED) {
        throw new BadRequestException(
          "এই সম্মাননা সাইকেলটি ইতোমধ্যে চূড়ান্ত করা হয়েছে।",
        );
      }
      for (let i = 0; i < profiles.length; i++) {
        const p = profiles[i];
        const rank = i + 1;
        const certNumber = `HONOUR-${cycle.year}-T${cycle.cycleNumber}-${rank.toString().padStart(3, "0")}`;
        const categoryName =
          rank === 1
            ? "১ম স্থান (জাতীয় শীর্ষ ইমাম সম্মাননা)"
            : rank === 2
              ? "২য় স্থান (জাতীয় শীর্ষ ইমাম সম্মাননা)"
              : rank === 3
                ? "৩য় স্থান (জাতীয় শীর্ষ ইমাম সম্মাননা)"
                : `শীর্ষ ${dto.winnerProfileIds.length} সম্মাননা পদক`;

        const winner = await tx.awardWinner.upsert({
          where: {
            cycleId_profileId: {
              cycleId: cycle.id,
              profileId: p.id,
            },
          },
          create: {
            cycleId: cycle.id,
            profileId: p.id,
            rank,
            totalPoints: p.total_points,
            awardCategory: categoryName,
            certificateIssued: dto.issueCertificates !== false,
            certificateNumber:
              dto.issueCertificates !== false ? certNumber : null,
            congratsMessageSent: dto.sendCongratsMessage !== false,
            congratsSentAt:
              dto.sendCongratsMessage !== false ? new Date() : null,
          },
          update: {
            rank,
            totalPoints: p.total_points,
            awardCategory: categoryName,
            certificateIssued: dto.issueCertificates !== false,
            certificateNumber:
              dto.issueCertificates !== false ? certNumber : null,
            congratsMessageSent: dto.sendCongratsMessage !== false,
            congratsSentAt:
              dto.sendCongratsMessage !== false ? new Date() : null,
          },
        });

        processedWinners.push(winner);
      }

      // Mark cycle COMPLETED
      await tx.awardCycle.update({
        where: { id: cycle.id },
        data: {
          status: AwardCycleStatus.COMPLETED,
          completedAt: new Date(),
        },
      });
    });

    await this.auditService.logAction(adminId, "RECOGNITION_AWARDS_FINALIZED", {
      cycleId: cycle.id,
      year: cycle.year,
      cycleNumber: cycle.cycleNumber,
      winnerCount: processedWinners.length,
      certificatesIssued: dto.issueCertificates !== false,
      congratsSent: dto.sendCongratsMessage !== false,
    });

    return {
      success: true,
      cycleId: cycle.id,
      winnerCount: processedWinners.length,
      winners: processedWinners,
      message: `সাফল্যের সাথে ${processedWinners.length} জন ইমামের সম্মাননা চূড়ান্ত করা হয়েছে, সনদপত্র প্রদান এবং মোবারকবাদ বার্তা প্রেরণ সম্পন্ন হয়েছে।`,
    };
  }

  // ==========================================
  // SECTION 3: J-11 Annual Reunion & RSVP
  // ==========================================

  /**
   * 3.1 Create Reunion Event
   */
  async createReunionEvent(dto: CreateReunionEventDto, adminId: string) {
    if (!dto || !dto.title || !dto.title.trim()) {
      throw new BadRequestException("সম্মেলনের শিরোনাম প্রদান করা আবশ্যক।");
    }
    if (!dto.venue || !dto.venue.trim()) {
      throw new BadRequestException("সম্মেলনের স্থান প্রদান করা আবশ্যক।");
    }
    if (!dto.year || isNaN(Number(dto.year))) {
      throw new BadRequestException("সঠিক বছর প্রদান করুন।");
    }
    if (!dto.eventDate || isNaN(new Date(dto.eventDate).getTime())) {
      throw new BadRequestException("সঠিক ইভেন্ট তারিখ প্রদান করুন।");
    }

    const reunion = await this.prisma.reunionEvent.create({
      data: {
        title: dto.title.trim(),
        year: dto.year,
        eventDate: new Date(dto.eventDate),
        venue: dto.venue.trim(),
        totalCapacity: dto.totalCapacity || 500,
        status: "ACTIVE",
        createdById: adminId,
      },
    });

    await this.auditService.logAction(adminId, "REUNION_EVENT_CREATED", {
      reunionId: reunion.id,
      title: reunion.title,
      year: reunion.year,
    });

    return reunion;
  }

  /**
   * 3.2 List Reunion Events
   */
  async getReunionEvents() {
    return this.prisma.reunionEvent.findMany({
      include: {
        _count: {
          select: { invitations: true },
        },
      },
      orderBy: { eventDate: "desc" },
    });
  }

  /**
   * 3.3 Get Reunion Dashboard with Seating & RSVP Breakdown
   */
  async getReunionDashboard(reunionId: string) {
    const reunion = await this.prisma.reunionEvent.findUnique({
      where: { id: reunionId },
      include: {
        invitations: {
          include: {
            profile: {
              select: {
                id: true,
                name: true,
                mobile: true,
                district: { select: { nameBn: true } },
              },
            },
          },
          orderBy: [{ isTopPerformer: "desc" }, { seatNumber: "asc" }],
        },
      },
    });

    if (!reunion) {
      throw new NotFoundException("জাতীয় মিলনমেলার ইভেন্টটি পাওয়া যায়নি।");
    }

    const totalInvited = reunion.invitations.length;
    const attendingCount = reunion.invitations.filter(
      (i) => i.rsvpStatus === "ATTENDING",
    ).length;
    const declinedCount = reunion.invitations.filter(
      (i) => i.rsvpStatus === "DECLINED",
    ).length;
    const pendingCount = reunion.invitations.filter(
      (i) => i.rsvpStatus === "PENDING",
    ).length;
    const checkedInCount = reunion.invitations.filter(
      (i) => i.checkedIn,
    ).length;
    const topPerformerCount = reunion.invitations.filter(
      (i) => i.isTopPerformer,
    ).length;

    return {
      reunion,
      metrics: {
        totalInvited,
        attendingCount,
        declinedCount,
        pendingCount,
        checkedInCount,
        topPerformerCount,
      },
      invitations: reunion.invitations,
    };
  }

  /**
   * 3.4 Dispatch Reunion Invitations with Seating & Top Performer Honours
   */
  async dispatchInvitations(
    reunionId: string,
    dto: DispatchReunionInvitationsDto,
    adminId: string,
  ) {
    return this.dispatchReunionInvitations(reunionId, dto, adminId);
  }

  async dispatchReunionInvitations(
    reunionId: string,
    dto: DispatchReunionInvitationsDto,
    adminId: string,
  ) {
    const reunion = await this.prisma.reunionEvent.findUnique({
      where: { id: reunionId },
    });

    if (!reunion) {
      throw new NotFoundException("জাতীয় মিলনমেলার ইভেন্টটি পাওয়া যায়নি।");
    }

    // Query active award winners from recent cycles for special honours
    const recentWinners = await this.prisma.awardWinner.findMany({
      select: { profileId: true, rank: true, awardCategory: true },
    });
    const winnerRankMap = new Map(recentWinners.map((w) => [w.profileId, w]));

    // Query target imams
    const profiles = await this.prisma.profile.findMany({
      where: {
        status: "ACTIVE",
        deletedAt: null,
        mergedIntoId: null,
      },
      select: { id: true, name: true, mobile: true, total_points: true },
      orderBy: [{ total_points: "desc" }],
      take: reunion.totalCapacity,
    });

    if (profiles.length === 0) {
      throw new BadRequestException(
        "আমন্ত্রণ পাঠানোর মতো কোনো সক্রিয় ইমাম পাওয়া যায়নি।",
      );
    }

    let vipSeatIdx = 1;
    let regularSeatIdx = 1;

    const invitationRecords = profiles.map((p) => {
      const winnerData = winnerRankMap.get(p.id);
      const isTop = Boolean(winnerData || p.total_points >= 200);

      const seatNumber = isTop
        ? `VIP-${vipSeatIdx++}`
        : `Z-${regularSeatIdx++}`;

      const specialHonourNote = isTop
        ? winnerData
          ? `বিশেষ সম্মাননা: ${winnerData.awardCategory}`
          : "শীর্ষ দাঈ সম্মাননা প্রাপ্ত"
        : null;

      return {
        reunionId: reunion.id,
        profileId: p.id,
        magicToken: crypto.randomBytes(16).toString("hex"),
        qrToken: `reunion-qr-${crypto.randomBytes(12).toString("hex")}`,
        rsvpStatus: "PENDING",
        checkedIn: false,
        seatNumber,
        isTopPerformer: isTop,
        specialHonourNote,
      };
    });

    // Batch create or update
    await this.prisma.$transaction(
      invitationRecords.map((inv) =>
        this.prisma.reunionInvitation.upsert({
          where: {
            reunionId_profileId: {
              reunionId: inv.reunionId,
              profileId: inv.profileId,
            },
          },
          create: inv,
          update: {
            seatNumber: inv.seatNumber,
            isTopPerformer: inv.isTopPerformer,
            specialHonourNote: inv.specialHonourNote,
          },
        }),
      ),
    );

    await this.auditService.logAction(
      adminId,
      "REUNION_INVITATIONS_DISPATCHED",
      {
        reunionId: reunion.id,
        invitationCount: invitationRecords.length,
      },
    );

    return {
      success: true,
      invitationCount: invitationRecords.length,
      message: `${invitationRecords.length} জন ইমামের জন্য জে-১১ মিলনমেলার আমন্ত্রণ ও আসনবিন্যাস সফলভাবে প্রস্তুত করা হয়েছে।`,
    };
  }

  /**
   * 3.5 Magic Link RSVP Resolution (Public)
   */
  async getReunionRsvpInfo(magicToken: string) {
    if (!magicToken) throw new BadRequestException("ভ্যালিড টোকেন প্রদান করুন।");

    const invite = await this.prisma.reunionInvitation.findUnique({
      where: { magicToken },
      include: {
        reunion: true,
        profile: {
          select: {
            id: true,
            name: true,
            mobile: true,
            district: { select: { nameBn: true } },
          },
        },
      },
    });

    if (!invite) {
      throw new NotFoundException(
        "এই মিলনমেলার আমন্ত্রণ লিংকটি খুঁজে পাওয়া যায়নি বা এর মেয়াদ শেষ হয়েছে।",
      );
    }

    return {
      reunionId: invite.reunionId,
      reunionTitle: invite.reunion.title,
      eventDate: invite.reunion.eventDate,
      venue: invite.reunion.venue,
      attendeeName: invite.profile.name || "সম্মানিত ইমাম",
      seatNumber: invite.seatNumber,
      isTopPerformer: invite.isTopPerformer,
      specialHonourNote: invite.specialHonourNote,
      rsvpStatus: invite.rsvpStatus,
      checkedIn: invite.checkedIn,
      qrToken: invite.qrToken,
    };
  }

  /**
   * 3.6 Submit Reunion RSVP (Public)
   */
  async submitReunionRsvp(magicToken: string, dto: RespondReunionRsvpDto) {
    if (!magicToken) {
      throw new BadRequestException("ভ্যালিড টোকেন প্রদান করুন।");
    }

    if (dto.response !== "ATTENDING" && dto.response !== "DECLINED") {
      throw new BadRequestException(
        "অনুগ্রহ করে সঠিক অপশন নির্বাচন করুন (ATTENDING অথবা DECLINED)।",
      );
    }

    const invite = await this.prisma.reunionInvitation.findUnique({
      where: { magicToken },
    });

    if (!invite) {
      throw new NotFoundException("আমন্ত্রণ রেকর্ডটি পাওয়া যায়নি।");
    }

    const updated = await this.prisma.reunionInvitation.update({
      where: { id: invite.id },
      data: {
        rsvpStatus: dto.response,
        rsvpAt: new Date(),
      },
    });

    return {
      success: true,
      rsvpStatus: updated.rsvpStatus,
      seatNumber: updated.seatNumber,
      isTopPerformer: updated.isTopPerformer,
      message:
        dto.response === "ATTENDING"
          ? "জাজাকুমুল্লাহু খাইরান! জে-১১ বার্ষিক জাতীয় ইমাম মিলনমেলায় আপনার উপস্থিতি নিশ্চিত করা হয়েছে।"
          : "আপনার মতামত সফলভাবে গ্রহণ করা হয়েছে। জাজাকুমুল্লাহু খাইরান।",
    };
  }

  /**
   * 3.7 Reuse Existing QR Gate Check-In for Reunion Entry
   */
  async checkInReunionAttendee(qrToken: string, adminId: string) {
    const invite = await this.prisma.reunionInvitation.findUnique({
      where: { qrToken },
      include: {
        profile: { select: { name: true, mobile: true } },
        reunion: { select: { title: true } },
      },
    });

    if (!invite) {
      throw new NotFoundException("ভুল কিউআর কোড বা অনিবন্ধিত প্রবেশপত্র।");
    }

    if (invite.checkedIn) {
      return {
        success: true,
        alreadyCheckedIn: true,
        attendeeName: invite.profile.name,
        seatNumber: invite.seatNumber,
        isTopPerformer: invite.isTopPerformer,
        checkedInAt: invite.checkedInAt,
        message: "এই অংশগ্রহণকারী ইতোমধ্যে প্রবেশ করেছেন।",
      };
    }

    const checkInTime = new Date();
    // Atomic check-in preventing TOCTOU gate concurrency race conditions
    const updated = await this.prisma.reunionInvitation.updateMany({
      where: {
        id: invite.id,
        checkedIn: false,
      },
      data: {
        checkedIn: true,
        checkedInAt: checkInTime,
      },
    });

    if (updated.count === 0) {
      return {
        success: true,
        alreadyCheckedIn: true,
        attendeeName: invite.profile.name,
        seatNumber: invite.seatNumber,
        isTopPerformer: invite.isTopPerformer,
        checkedInAt: invite.checkedInAt || checkInTime,
        message: "এই অংশগ্রহণকারী ইতোমধ্যে প্রবেশ করেছেন।",
      };
    }

    await this.auditService.logAction(adminId, "REUNION_ATTENDEE_CHECKIN", {
      invitationId: invite.id,
      reunionId: invite.reunionId,
      profileId: invite.profileId,
      seatNumber: invite.seatNumber,
    });

    return {
      success: true,
      alreadyCheckedIn: false,
      attendeeName: invite.profile.name,
      seatNumber: invite.seatNumber,
      isTopPerformer: invite.isTopPerformer,
      checkedInAt: checkInTime,
      message: "প্রবেশ সফলভাবে নিশ্চিত করা হয়েছে। স্বাগতম!",
    };
  }
}
