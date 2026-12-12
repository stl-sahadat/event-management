import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { retryAsync } from "../common/utils/retry.util";
import {
  CreateCallLogDto,
  UpdateRetentionSettingsDto,
  RedFlagFilterDto,
  ResponseCriteria,
  RedFlaggedImamItem,
} from "./dto/retention.dto";

export const DEFAULT_RETENTION_SETTINGS = {
  inactivityDays: 60,
  responseCriteria: "ANY" as ResponseCriteria,
};

@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Retrieves active retention settings or defaults (60 days, criteria: ANY).
   */
  async getSetting(): Promise<{
    inactivityDays: number;
    responseCriteria: ResponseCriteria;
  }> {
    if (typeof this.prisma?.retentionSetting?.findFirst !== "function") {
      return DEFAULT_RETENTION_SETTINGS;
    }
    const sett = await retryAsync(
      () => this.prisma.retentionSetting.findFirst(),
      {
        retries: 3,
        logger: this.logger,
        context: "RetentionService.getSetting",
      },
    );
    if (sett) {
      return {
        inactivityDays: sett.inactivityDays || 60,
        responseCriteria: (sett.responseCriteria as ResponseCriteria) || "ANY",
      };
    }
    return DEFAULT_RETENTION_SETTINGS;
  }

  /**
   * Updates configurable retention settings.
   */
  async updateSetting(
    adminId: string,
    dto: UpdateRetentionSettingsDto,
  ): Promise<{ inactivityDays: number; responseCriteria: ResponseCriteria }> {
    const existing = await this.prisma.retentionSetting.findFirst();
    const updated = await this.prisma.retentionSetting.upsert({
      where: { id: existing?.id || "default-retention-setting" },
      create: {
        id: "default-retention-setting",
        inactivityDays: dto.inactivityDays ?? 60,
        responseCriteria: dto.responseCriteria ?? "ANY",
        updatedBy: adminId,
      },
      update: {
        inactivityDays: dto.inactivityDays ?? 60,
        responseCriteria: dto.responseCriteria ?? "ANY",
        updatedBy: adminId,
      },
    });

    await this.audit.logAction(adminId, "RETENTION_SETTINGS_UPDATED", {
      inactivityDays: updated.inactivityDays,
      responseCriteria: updated.responseCriteria,
    });

    return {
      inactivityDays: updated.inactivityDays,
      responseCriteria: updated.responseCriteria as ResponseCriteria,
    };
  }

  /**
   * Evaluates the latest verified response date for a profile based on configured criteria.
   */
  async getLatestResponseDate(
    profileId: string,
    criteria: ResponseCriteria,
    fallbackDate: Date,
  ): Promise<Date> {
    const candidates: Date[] = [fallbackDate];

    if (criteria === "LINK_CLICK" || criteria === "ANY") {
      const latestLink = await this.prisma.magicLink.findFirst({
        where: { profileId, usedAt: { not: null } },
        orderBy: { usedAt: "desc" },
      });
      if (latestLink && latestLink.usedAt) {
        candidates.push(latestLink.usedAt);
      }
    }

    if (criteria === "PORTAL_VISIT" || criteria === "ANY") {
      const latestSession = await this.prisma.deviceSession.findFirst({
        where: { profileId },
        orderBy: { lastActive: "desc" },
      });
      if (latestSession && latestSession.lastActive) {
        candidates.push(latestSession.lastActive);
      }
    }

    if (criteria === "SUBMISSION" || criteria === "ANY") {
      const latestSub = await this.prisma.activitySubmission.findFirst({
        where: { profileId },
        orderBy: { createdAt: "desc" },
      });
      if (latestSub && latestSub.createdAt) {
        candidates.push(latestSub.createdAt);
      }
    }

    // Return the latest date found among candidates matching the criteria
    if (criteria === "SUBMISSION") {
      const latestSub = candidates.find((_, idx) => idx > 0);
      return latestSub || fallbackDate;
    }
    if (criteria === "LINK_CLICK") {
      const latestClick = candidates.find((_, idx) => idx > 0);
      return latestClick || fallbackDate;
    }
    if (criteria === "PORTAL_VISIT") {
      const latestVisit = candidates.find((_, idx) => idx > 0);
      return latestVisit || fallbackDate;
    }

    // Default 'ANY': maximum across all candidates
    return candidates.reduce(
      (max, d) => (d.getTime() > max.getTime() ? d : max),
      fallbackDate,
    );
  }

  /**
   * J-8 Daily Inactivity Sweep:
   * Flags imams with no response for 60 consecutive days based on responseCriteria.
   */
  async runDailyInactivitySweep(referenceDate = new Date()): Promise<{
    flaggedCount: number;
    unflaggedCount: number;
    totalEvaluated: number;
    referenceDate: Date;
  }> {
    const { inactivityDays, responseCriteria } = await this.getSetting();

    const imams = await this.prisma.profile.findMany({
      where: {
        status: "ACTIVE",
      },
      include: { district: true },
    });

    let flaggedCount = 0;
    let unflaggedCount = 0;

    for (const imam of imams) {
      const latestResponse = await this.getLatestResponseDate(
        imam.id,
        responseCriteria,
        imam.last_activity_at,
      );

      const diffMs = referenceDate.getTime() - latestResponse.getTime();
      const diffDays = Math.floor(diffMs / (24 * 3600 * 1000));

      if (diffDays >= inactivityDays) {
        if (!imam.red_flag) {
          await this.prisma.profile.update({
            where: { id: imam.id },
            data: { red_flag: true },
          });

          await this.audit.logAction("SYSTEM_J8", "IMAM_RED_FLAG_TRIGGERED", {
            profileId: imam.id,
            daysInactive: diffDays,
            responseCriteria,
            referenceDate: referenceDate.toISOString(),
          });

          flaggedCount++;
        }
      } else {
        if (imam.red_flag) {
          await this.prisma.profile.update({
            where: { id: imam.id },
            data: { red_flag: false },
          });
          unflaggedCount++;
        }
      }
    }

    this.logger.log(
      `J-8 Inactivity Sweep completed for ${imams.length} imams. New flags: ${flaggedCount}, Unflagged: ${unflaggedCount}.`,
    );

    return {
      flaggedCount,
      unflaggedCount,
      totalEvaluated: imams.length,
      referenceDate,
    };
  }

  /**
   * Records an outreach phone call by a call officer and preserves history permanently.
   * Optionally clears the red flag if indicated by the officer.
   */
  async recordCallLog(
    adminId: string,
    profileId: string,
    dto: CreateCallLogDto,
  ) {
    const callLog = await this.prisma.callLog.create({
      data: {
        profileId,
        callerAdminId: adminId,
        outcome: dto.outcome || dto.resultCode,
        resultCode: dto.resultCode,
        notes: dto.notes,
        nextAction: dto.nextAction,
        callbackDate: dto.callbackDate ? new Date(dto.callbackDate) : null,
        followUpDate: dto.callbackDate ? new Date(dto.callbackDate) : null,
        clearedRedFlag: Boolean(dto.clearedRedFlag),
      },
    });

    if (dto.clearedRedFlag) {
      await this.prisma.profile.update({
        where: { id: profileId },
        data: {
          red_flag: false,
          last_activity_at: new Date(),
        },
      });

      await this.audit.logAction(
        adminId,
        "RED_FLAG_MANUALLY_CLEARED_VIA_CALL",
        {
          profileId,
          callLogId: callLog.id,
          resultCode: dto.resultCode,
        },
      );
    }

    await this.audit.logAction(adminId, "OUTREACH_CALL_LOGGED", {
      profileId,
      callLogId: callLog.id,
      resultCode: dto.resultCode,
    });

    return callLog;
  }

  /**
   * Fetches complete permanent call history for an imam.
   */
  async getCallHistory(profileId: string) {
    return this.prisma.callLog.findMany({
      where: { profileId },
      orderBy: { createdAt: "desc" },
      include: {
        callerAdmin: {
          select: { id: true, email: true },
        },
      },
    });
  }

  /**
   * Fetches all currently red-flagged imams for the Red Flag panel.
   */
  async getRedFlaggedImams(query: RedFlagFilterDto): Promise<{
    data: RedFlaggedImamItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
    const skip = (page - 1) * limit;

    const where: any = {
      red_flag: true,
      status: "ACTIVE",
    };

    if (query.district) {
      where.district = {
        OR: [
          { name: { contains: query.district, mode: "insensitive" } },
          { nameBn: { contains: query.district } },
        ],
      };
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: "insensitive" } },
        { mobile: { contains: query.search } },
      ];
    }

    const [profiles, total] = await Promise.all([
      this.prisma.profile.findMany({
        where,
        include: {
          district: true,
          callLogs: {
            take: 1,
            orderBy: { createdAt: "desc" },
          },
        },
        skip,
        take: limit,
        orderBy: { last_activity_at: "asc" }, // Most inactive first
      }),
      this.prisma.profile.count({ where }),
    ]);

    const now = Date.now();
    const data: RedFlaggedImamItem[] = profiles.map((p) => {
      const daysInactive = Math.floor(
        (now - new Date(p.last_activity_at).getTime()) / (24 * 3600 * 1000),
      );
      const lastCall = p.callLogs?.[0];

      return {
        id: p.id,
        name: p.name,
        mobile: p.mobile,
        email: p.email,
        category: p.category,
        status: p.status,
        districtId: p.districtId,
        districtName: p.district?.nameBn || p.district?.name || null,
        red_flag: p.red_flag,
        total_points: p.total_points,
        last_activity_at: p.last_activity_at,
        daysInactive,
        lastCallDate: lastCall?.createdAt ?? null,
        lastCallOutcome: lastCall?.resultCode || lastCall?.outcome || null,
        lastCallNotes: lastCall?.notes ?? null,
      };
    });

    return {
      data,
      total,
      page,
      limit,
    };
  }

  /**
   * Response Hook:
   * Called when an imam responds (magic link click, portal visit, activity submission).
   * Automatically clears red_flag and preserves historical call logs permanently.
   */
  async recordProfileResponse(
    profileId: string,
    responseType: ResponseCriteria,
    timestamp = new Date(),
  ): Promise<{ success: boolean; clearedRedFlag: boolean }> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });

    if (!profile) {
      return { success: false, clearedRedFlag: false };
    }

    const wasFlagged = Boolean(profile.red_flag);

    await this.prisma.profile.update({
      where: { id: profileId },
      data: {
        last_activity_at: timestamp,
        red_flag: false, // Automatically clears red flag
      },
    });

    if (wasFlagged) {
      await this.audit.logAction("SYSTEM", "RED_FLAG_AUTO_CLEARED", {
        profileId,
        responseType,
        clearedAt: timestamp.toISOString(),
      });
      this.logger.log(
        `Red flag automatically cleared for profile ${profileId} upon verified ${responseType}.`,
      );
    }

    return {
      success: true,
      clearedRedFlag: wasFlagged,
    };
  }
}
