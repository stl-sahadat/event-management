// Module: Points Engine & Immutable Ledger Service
// Purpose: Core points issuance, compensating reversals, monthly caps, and aggregations
// Invariant: Profile.total_points strictly equals sum(PointLedger.points). Append-only (never delete/update).

import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { ActivityTypeService } from "./activity-type.service";
import {
  AggregationQueryDto,
  AggregationResultItem,
  AwardPointsDto,
  PointLedgerQueryDto,
} from "./dto/points.dto";
import { ActivityType, PointLedger } from "@prisma/client";

@Injectable()
export class PointsService {
  private readonly logger = new Logger(PointsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly activityTypeService: ActivityTypeService,
  ) {}

  /**
   * Derives periodic index keys (monthKey, termesterKey, yearKey) from a given date.
   * - monthKey: "YYYY-MM" (e.g. "2026-11")
   * - termesterKey: "YYYY-T1" (Jan-Apr), "YYYY-T2" (May-Aug), "YYYY-T3" (Sep-Dec)
   * - yearKey: YYYY (e.g. 2026)
   */
  getPeriodicKeys(date = new Date()): {
    monthKey: string;
    termesterKey: string;
    yearKey: number;
  } {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1; // 1-12
    const monthStr = month < 10 ? `0${month}` : `${month}`;
    const monthKey = `${year}-${monthStr}`;

    let termester = "T1";
    if (month >= 5 && month <= 8) {
      termester = "T2";
    } else if (month >= 9 && month <= 12) {
      termester = "T3";
    }
    const termesterKey = `${year}-${termester}`;

    return { monthKey, termesterKey, yearKey: year };
  }

  /**
   * Natural Bangla label for termester (4-month period).
   */
  getTermesterLabelBn(termesterKey: string): string {
    const [year, term] = termesterKey.split("-");
    const banglaDigits = (s: string | number) =>
      String(s).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[parseInt(d, 10)]);

    if (term === "T1") {
      return `১ম চতুর্মাস (জানুয়ারি-এপ্রিল ${banglaDigits(year)})`;
    }
    if (term === "T2") {
      return `২য় চতুর্মাস (মে-আগস্ট ${banglaDigits(year)})`;
    }
    return `৩য় চতুর্মাস (সেপ্টেম্বর-ডিসেম্বর ${banglaDigits(year)})`;
  }

  /**
   * Natural Bangla label for calendar month.
   */
  getMonthLabelBn(monthKey: string): string {
    const [year, monthStr] = monthKey.split("-");
    const monthNum = parseInt(monthStr, 10);
    const monthsBn = [
      "জানুয়ারি",
      "ফেব্রুয়ারি",
      "মার্চ",
      "এপ্রিল",
      "মে",
      "জুন",
      "জুলাই",
      "আগস্ট",
      "সেপ্টেম্বর",
      "অক্টোবর",
      "নভেম্বর",
      "ডিসেম্বর",
    ];
    const banglaDigits = (s: string | number) =>
      String(s).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[parseInt(d, 10)]);
    return `${monthsBn[monthNum - 1] || monthStr} ${banglaDigits(year)}`;
  }

  /**
   * Awards points to a trainee profile, verifying activity definitions and monthly caps,
   * appending to the immutable PointLedger and updating total_points atomically in a transaction.
   */
  async awardPoints(
    dto: AwardPointsDto,
    adminId?: string,
  ): Promise<PointLedger> {
    if (!dto.profileId || !dto.activityCode || !dto.reason?.trim()) {
      throw new BadRequestException(
        "profileId, activityCode, and reason are required",
      );
    }

    const cleanCode = dto.activityCode.trim().toUpperCase();

    // 1. Verify profile existence
    const profile = await this.prisma.profile.findUnique({
      where: { id: dto.profileId },
      select: { id: true, total_points: true, name: true, mobile: true },
    });
    if (!profile) {
      throw new NotFoundException(`Profile ${dto.profileId} not found`);
    }

    // 2. Verify Activity Definition
    let activityConfig =
      await this.activityTypeService.getActivityTypeByCode(cleanCode);
    if (!activityConfig) {
      // Auto-ensure defaults in case database wasn't seeded
      await this.activityTypeService.ensureDefaultActivityTypes();
      activityConfig =
        await this.activityTypeService.getActivityTypeByCode(cleanCode);
    }

    if (!activityConfig) {
      throw new BadRequestException(
        `Unrecognized activity code: "${cleanCode}"`,
      );
    }

    if (!activityConfig.active) {
      throw new BadRequestException(
        `Activity "${activityConfig.nameBn}" is currently deactivated`,
      );
    }

    const pointsToAward =
      typeof dto.points === "number" ? dto.points : activityConfig.points;

    if (pointsToAward <= 0) {
      throw new BadRequestException(
        "Points to award must be a positive integer",
      );
    }

    // 3. Periodic keys
    const now = new Date();
    const { monthKey, termesterKey, yearKey } = this.getPeriodicKeys(now);

    // 4. Atomic Transaction: Evaluate Monthly Cap, Append Ledger Entry & Update Profile Total
    return this.prisma.$transaction(async (tx: any) => {
      // Concurrency protection: evaluate monthly cap inside transaction
      if (
        activityConfig.monthlyCap !== null &&
        activityConfig.monthlyCap !== undefined
      ) {
        const monthSumResult = await tx.pointLedger.aggregate({
          where: {
            profileId: dto.profileId,
            activityCode: cleanCode,
            monthKey,
            isReversal: false,
          },
          _sum: { points: true },
        });

        const currentMonthEarned = monthSumResult?._sum?.points || 0;
        if (currentMonthEarned + pointsToAward > activityConfig.monthlyCap) {
          throw new BadRequestException(
            `কার্যক্রম "${activityConfig.nameBn}" এর জন্য এই মাসের সর্বোচ্চ পয়েন্ট সীমা (${activityConfig.monthlyCap}) অতিক্রম করেছে। চলতি মাসে ইতিমধ্যে ${currentMonthEarned} পয়েন্ট অর্জিত হয়েছে।`,
          );
        }
      }

      // Re-fetch current profile inside transaction
      const freshProfile = await tx.profile.findUnique({
        where: { id: dto.profileId },
        select: { id: true, total_points: true },
      });

      const currentPoints = freshProfile?.total_points || 0;
      const balanceAfter = currentPoints + pointsToAward;

      // Map to enum if standard enum value, otherwise OTHER
      const mappedEnum = Object.values(ActivityType).includes(cleanCode as any)
        ? (cleanCode as ActivityType)
        : ActivityType.OTHER;

      const effectiveCreatedBy = adminId || dto.createdById || "SYSTEM";

      const ledgerEntry = await tx.pointLedger.create({
        data: {
          profileId: dto.profileId,
          submissionId: dto.submissionId || null,
          classSessionId: dto.classSessionId || null,
          activityType: mappedEnum,
          activityCode: cleanCode,
          activityTypeConfigId: activityConfig.id,
          points: pointsToAward,
          balanceAfter,
          reason: dto.reason.trim(),
          createdBy: effectiveCreatedBy,
          isReversal: false,
          monthKey,
          termesterKey,
          yearKey,
          createdAt: now,
        },
      });

      await tx.profile.update({
        where: { id: dto.profileId },
        data: {
          total_points: { increment: pointsToAward },
          last_activity_at: now,
        },
      });

      if (adminId) {
        await this.audit.logAction(adminId, "AWARD_POINTS", {
          profileId: dto.profileId,
          ledgerId: ledgerEntry.id,
          activityCode: cleanCode,
          points: pointsToAward,
          balanceAfter,
        });
      }

      this.logger.log(
        `Awarded +${pointsToAward} points to profile ${dto.profileId} (${cleanCode}). New balance: ${balanceAfter}`,
      );

      return ledgerEntry;
    });
  }

  /**
   * Reverses an existing ledger entry by creating a compensating negative entry.
   * Guarantees immutability: past history is never updated or deleted.
   * Robust against argument order: supports (id, reason, adminId) or (id, adminId, reason).
   */
  async reversePoints(
    ledgerId: string,
    reasonOrAdminId: string,
    adminIdOrReason?: string,
  ): Promise<PointLedger> {
    if (!reasonOrAdminId?.trim() && !adminIdOrReason?.trim()) {
      throw new BadRequestException(
        "A cancellation reason is required for reversal",
      );
    }

    // Disambiguate arguments between human explanation and admin user ID
    let finalReason: string;
    let finalAdminId: string;

    if (adminIdOrReason !== undefined) {
      const hasSpacesOrBengali = (s: string) => /[\s\u0980-\u09FF]/.test(s);
      const isLikelyAdminId = (s: string) =>
        /^(admin|super_admin|user|system|usr|adm)[\-_a-zA-Z0-9]*$/i.test(s) ||
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          s,
        );

      if (
        hasSpacesOrBengali(adminIdOrReason) ||
        isLikelyAdminId(reasonOrAdminId)
      ) {
        // Called as (ledgerId, adminId, reason)
        finalReason = adminIdOrReason.trim();
        finalAdminId = reasonOrAdminId.trim();
      } else {
        // Called as (ledgerId, reason, adminId)
        finalReason = reasonOrAdminId.trim();
        finalAdminId = adminIdOrReason.trim();
      }
    } else {
      finalReason = reasonOrAdminId.trim();
      finalAdminId = "SYSTEM";
    }

    if (!finalReason) {
      throw new BadRequestException(
        "A cancellation reason is required for reversal",
      );
    }

    const target = await this.prisma.pointLedger.findUnique({
      where: { id: ledgerId },
    });

    if (!target) {
      throw new NotFoundException(`Point ledger entry ${ledgerId} not found`);
    }

    if (target.isReversal) {
      throw new BadRequestException(
        "রিভার্সাল এন্ট্রি পুনরায় বাতিল করা সম্ভব নয় (Cannot reverse a reversal entry)",
      );
    }

    const now = new Date();
    const { monthKey, termesterKey, yearKey } = this.getPeriodicKeys(now);

    return this.prisma.$transaction(async (tx: any) => {
      // Concurrency check inside transaction: ensure not already reversed
      const existingReversal = await tx.pointLedger.findFirst({
        where: { reversalOfId: ledgerId },
      });
      if (existingReversal) {
        throw new BadRequestException(
          "এই পয়েন্ট এন্ট্রিটি ইতিমধ্যে বাতিল করা হয়েছে (This point entry was already reversed)",
        );
      }

      const freshProfile = await tx.profile.findUnique({
        where: { id: target.profileId },
        select: { id: true, total_points: true },
      });

      const currentPoints = freshProfile?.total_points || 0;
      const compensatingPoints = -target.points;
      const balanceAfter = currentPoints + compensatingPoints;

      const reversalEntry = await tx.pointLedger.create({
        data: {
          profileId: target.profileId,
          submissionId: target.submissionId,
          classSessionId: target.classSessionId,
          activityType: target.activityType,
          activityCode: target.activityCode,
          activityTypeConfigId: target.activityTypeConfigId,
          points: compensatingPoints,
          balanceAfter,
          reason: `বাতিল: ${finalReason} (মূল এন্ট্রি: ${target.reason})`,
          createdBy: finalAdminId || "SYSTEM",
          reversedBy: finalAdminId || "SYSTEM",
          isReversal: true,
          reversalOfId: target.id,
          monthKey,
          termesterKey,
          yearKey,
          createdAt: now,
        },
      });

      await tx.profile.update({
        where: { id: target.profileId },
        data: {
          total_points: { decrement: target.points },
        },
      });

      if (finalAdminId) {
        await this.audit.logAction(finalAdminId, "REVERSE_POINTS", {
          targetLedgerId: target.id,
          reversalLedgerId: reversalEntry.id,
          profileId: target.profileId,
          reversedPoints: target.points,
          balanceAfter,
          reason: finalReason,
        });
      }

      this.logger.warn(
        `Reversed entry ${target.id} (-${target.points} points) for profile ${target.profileId}. New balance: ${balanceAfter}`,
      );

      return reversalEntry;
    });
  }

  /**
   * Retrieves points ledger records with pagination and filters.
   */
  async getLedgerEntries(query: PointLedgerQueryDto = {}) {
    const where: any = {};
    if (query.profileId) where.profileId = query.profileId;
    if (query.activityCode)
      where.activityCode = query.activityCode.trim().toUpperCase();
    if (query.monthKey) where.monthKey = query.monthKey;
    if (query.termesterKey) where.termesterKey = query.termesterKey;
    if (query.yearKey) where.yearKey = query.yearKey;
    if (typeof query.isReversal === "boolean")
      where.isReversal = query.isReversal;

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 50));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.pointLedger.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          profile: {
            select: { id: true, name: true, mobile: true, category: true },
          },
          activityTypeConfig: {
            select: { name: true, nameBn: true, points: true },
          },
        },
      }),
      this.prisma.pointLedger.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Aggregates points earned across periods (Monthly, 4-Month Termester, or Yearly).
   */
  async getAggregatedPoints(
    dto: AggregationQueryDto,
  ): Promise<AggregationResultItem[]> {
    const year = dto.year || new Date().getUTCFullYear();
    const where: any = { yearKey: year };
    if (dto.profileId) where.profileId = dto.profileId;

    const entries = await this.prisma.pointLedger.findMany({
      where,
      orderBy: { createdAt: "asc" },
    });

    const groups = new Map<string, AggregationResultItem>();

    for (const entry of entries) {
      let key = "";
      let labelBn = "";

      if (dto.type === "MONTHLY") {
        key = entry.monthKey || `${year}-01`;
        labelBn = this.getMonthLabelBn(key);
      } else if (dto.type === "TERMESTER") {
        key = entry.termesterKey || `${year}-T1`;
        labelBn = this.getTermesterLabelBn(key);
      } else {
        key = String(year);
        labelBn = `${year} সাল`;
      }

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          labelBn,
          totalPoints: 0,
          entryCount: 0,
          activities: {},
        });
      }

      const grp = groups.get(key)!;
      grp.totalPoints += entry.points;
      grp.entryCount += 1;
      grp.activities[entry.activityCode] =
        (grp.activities[entry.activityCode] || 0) + entry.points;
    }

    return Array.from(groups.values()).sort((a, b) =>
      a.key.localeCompare(b.key),
    );
  }

  /**
   * Attendance Hook: Automatically awards 20 points for online class attendance.
   * Idempotent per (profileId, classSessionId) to guarantee zero duplicate awards.
   */
  async awardOnlineClassAttendance(
    profileId: string,
    session: any,
  ): Promise<PointLedger | null> {
    if (!profileId || !session?.id) return null;

    // Check if points were already awarded for this session
    const existing = await this.prisma.pointLedger.findFirst({
      where: {
        profileId,
        classSessionId: session.id,
        isReversal: false,
      },
    });

    if (existing) {
      this.logger.debug(
        `Points already awarded to profile ${profileId} for session ${session.id} (Ledger ID: ${existing.id})`,
      );
      return existing;
    }

    return this.awardPoints(
      {
        profileId,
        activityCode: "ONLINE_CLASS",
        classSessionId: session.id,
        reason: `অনলাইন ক্লাসে অংশগ্রহণ: ${session.title}`,
      },
      "ATTENDANCE_HOOK",
    );
  }
}
