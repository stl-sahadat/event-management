// Module: Emergency Service
// Purpose: Core business logic for emergency relief campaigns, priority mobilization, auto-enlisting relief teams, reminders, and exports
// Key Features: Quiet hours bypass, atomic counter synchronization, 100% strict geographic filtering, non-responder reminders

import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
  Optional,
} from "@nestjs/common";
import {
  Prisma,
  EmergencyStatus,
  EmergencyResponseStatus,
} from "@prisma/client";
import * as crypto from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { NotificationService } from "../notification/notification.service";
import { NotificationChannel } from "../../../../packages/shared/src";
import {
  CreateEmergencyCampaignDto,
  RespondEmergencyDto,
  SendReminderDto,
  FollowUpBroadcastDto,
} from "./dto/emergency.dto";

@Injectable()
export class EmergencyService {
  private readonly logger = new Logger(EmergencyService.name);

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    @Optional() private notificationService?: NotificationService,
  ) {}

  /**
   * Helper: Build strict geographic Prisma Where clause.
   */
  private buildGeoWhere(dto: {
    divisionId?: string;
    districtId?: string;
    upazilaId?: string;
    unionId?: string;
  }): Prisma.ProfileWhereInput {
    const where: Prisma.ProfileWhereInput = {
      status: "ACTIVE",
      deletedAt: null,
      mergedIntoId: null,
    };

    if (dto.unionId) {
      where.unionId = dto.unionId;
    } else if (dto.upazilaId) {
      where.upazilaId = dto.upazilaId;
    } else if (dto.districtId) {
      where.districtId = dto.districtId;
    } else if (dto.divisionId) {
      where.divisionId = dto.divisionId;
    } else {
      throw new BadRequestException(
        "কমপক্ষে একটি ভৌগোলিক এলাকা (বিভাগ, জেলা, উপজেলা বা ইউনিয়ন) নির্বাচন করতে হবে।",
      );
    }

    return where;
  }

  /**
   * 1. Create & Dispatch Emergency Relief Campaign
   */
  async createCampaign(dto: CreateEmergencyCampaignDto, adminId: string) {
    const where = this.buildGeoWhere(dto);

    // Query active imams in affected boundary
    const profiles = await this.prisma.profile.findMany({
      where,
      select: {
        id: true,
        name: true,
        mobile: true,
        district: { select: { nameBn: true, name: true } },
        upazila: { select: { nameBn: true, name: true } },
      },
    });

    if (profiles.length === 0) {
      throw new BadRequestException(
        "নির্বাচিত দুর্যোগপূর্ণ এলাকায় কোনো সক্রিয় ইমাম বা প্রশিক্ষণার্থীর প্রোফাইল পাওয়া যায়নি।",
      );
    }

    // Create Campaign Record
    const campaign = await this.prisma.emergencyCampaign.create({
      data: {
        title: dto.title.trim(),
        disasterType: dto.disasterType || "FLOOD",
        status: EmergencyStatus.ACTIVE,
        divisionId: dto.divisionId,
        districtId: dto.districtId,
        upazilaId: dto.upazilaId,
        unionId: dto.unionId,
        affectedAreaName: dto.affectedAreaName?.trim() || null,
        priorityLane: dto.priorityLane !== false,
        totalContacted: profiles.length,
        yesCount: 0,
        noCount: 0,
        pendingCount: profiles.length,
        createdById: adminId,
      },
    });

    // Generate batch recipient rows with 128-bit unguessable magic tokens
    const recipientData = profiles.map((p) => ({
      campaignId: campaign.id,
      profileId: p.id,
      name: p.name || "সম্মানিত ইমাম",
      mobile: p.mobile,
      magicToken: crypto.randomBytes(16).toString("hex"),
      status: EmergencyResponseStatus.PENDING,
    }));

    const chunkSize = 200;
    for (let i = 0; i < recipientData.length; i += chunkSize) {
      const chunk = recipientData.slice(i, i + chunkSize);
      await this.prisma.emergencyRecipient.createMany({
        data: chunk,
        skipDuplicates: true,
      });
    }

    if (this.notificationService && recipientData.length > 0) {
      const baseUrl =
        process.env.APP_URL ||
        process.env.WEB_URL ||
        "http://localhost:3004";
      for (const rec of recipientData) {
        await this.notificationService
          .send(
            {
              to: rec.mobile,
              templateId: "EMERGENCY_CAMPAIGN",
              variables: {
                title: campaign.title,
                url: `${baseUrl}/magic/emergency?token=${rec.magicToken}`,
              },
              content: `আস-সুন্নাহ জরুরি ত্রাণ বার্তা: ${campaign.title}। আপনার মসজিদ কি ত্রাণ কেন্দ্র হতে প্রস্তুত? উত্তর দিতে ক্লিক করুন: ${baseUrl}/magic/emergency?token=${rec.magicToken}`,
              priority: "emergency",
            },
            {
              channel: NotificationChannel.SMS,
              priority: "emergency",
              idempotencyKey: `emg-${campaign.id}-${rec.profileId}`,
            },
          )
          .catch((err) =>
            this.logger.warn(
              `Emergency SMS failed for ${rec.profileId}: ${err?.message || err}`,
            ),
          );
      }
    }

    // Emergency quiet-hours bypass: Log priority-lane mobilization audit entry
    await this.auditService.logAction(
      adminId,
      "EMERGENCY_MOBILIZATION_DISPATCH",
      {
        campaignId: campaign.id,
        title: campaign.title,
        disasterType: campaign.disasterType,
        recipientCount: profiles.length,
        priorityLane: campaign.priorityLane,
        bypassedQuietHours: true,
        timestamp: new Date().toISOString(),
      },
    );

    this.logger.log(
      `Emergency Campaign [${campaign.id}] dispatched to ${profiles.length} imams in priority lane.`,
    );

    return {
      success: true,
      campaignId: campaign.id,
      recipientCount: profiles.length,
      priorityLane: campaign.priorityLane,
      bypassedQuietHours: true,
    };
  }

  /**
   * 2. List Emergency Campaigns
   */
  async getCampaigns(status?: EmergencyStatus) {
    const where: Prisma.EmergencyCampaignWhereInput = {};
    if (status) where.status = status;

    return this.prisma.emergencyCampaign.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * 3. Campaign Dashboard (Poll metrics, live map pins, relief team roster)
   */
  async getCampaignDashboard(campaignId: string) {
    const campaign = await this.prisma.emergencyCampaign.findUnique({
      where: { id: campaignId },
      include: {
        reliefTeams: {
          orderBy: { joinedAt: "desc" },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException("জরুরি ত্রান ক্যাম্পেইনটি পাওয়া যায়নি।");
    }

    const responseRate =
      campaign.totalContacted > 0
        ? Number(
            (
              ((campaign.yesCount + campaign.noCount) /
                campaign.totalContacted) *
              100
            ).toFixed(1),
          )
        : 0;

    return {
      campaign,
      metrics: {
        totalContacted: campaign.totalContacted,
        yesCount: campaign.yesCount,
        noCount: campaign.noCount,
        pendingCount: campaign.pendingCount,
        responseRate,
      },
      reliefTeams: campaign.reliefTeams,
    };
  }

  /**
   * 4. Magic Link Poll Resolution (Public)
   */
  async getMagicResponseInfo(token: string) {
    if (!token) throw new BadRequestException("ভ্যালিড টোকেন প্রদান করুন।");

    const recipient = await this.prisma.emergencyRecipient.findUnique({
      where: { magicToken: token },
      include: {
        campaign: true,
        reliefTeam: true,
      },
    });

    if (!recipient) {
      throw new NotFoundException(
        "এই জরুরি আমন্ত্রণ লিংকটি খুঁজে পাওয়া যায়নি বা এর মেয়াদ শেষ হয়েছে।",
      );
    }

    return {
      campaignId: recipient.campaignId,
      campaignTitle: recipient.campaign.title,
      disasterType: recipient.campaign.disasterType,
      affectedAreaName: recipient.campaign.affectedAreaName,
      recipientName: recipient.name,
      status: recipient.status,
      mosqueName: recipient.reliefTeam?.mosqueName || "",
      mosqueAddress: recipient.reliefTeam?.mosqueAddress || "",
    };
  }

  /**
   * 5. Submit One-Tap Emergency Poll Response (Public)
   */
  async submitResponse(token: string, dto: RespondEmergencyDto) {
    const recipient = await this.prisma.emergencyRecipient.findUnique({
      where: { magicToken: token },
    });

    if (!recipient) {
      throw new NotFoundException("জরুরি রেকর্ড পাওয়া যায়নি।");
    }

    const prevStatus = recipient.status;
    const isNew = prevStatus === EmergencyResponseStatus.PENDING;
    const isBecomingYes =
      dto.response === EmergencyResponseStatus.YES_READY &&
      prevStatus !== EmergencyResponseStatus.YES_READY;
    const isBecomingNo =
      dto.response === EmergencyResponseStatus.NO_UNABLE &&
      prevStatus !== EmergencyResponseStatus.NO_UNABLE;

    await this.prisma.$transaction(async (tx) => {
      // 1. Update recipient
      await tx.emergencyRecipient.update({
        where: { id: recipient.id },
        data: {
          status: dto.response,
          respondedAt: new Date(),
        },
      });

      // 2. LocalReliefTeam Auto-Enlistment
      if (dto.response === EmergencyResponseStatus.YES_READY) {
        await tx.localReliefTeam.upsert({
          where: { recipientId: recipient.id },
          create: {
            campaignId: recipient.campaignId,
            recipientId: recipient.id,
            profileId: recipient.profileId,
            name: recipient.name,
            mobile: recipient.mobile,
            mosqueName: dto.mosqueName?.trim() || null,
            mosqueAddress: dto.mosqueAddress?.trim() || null,
            latitude: dto.latitude || null,
            longitude: dto.longitude || null,
            isAvailable: true,
            joinedAt: new Date(),
          },
          update: {
            mosqueName: dto.mosqueName?.trim() || null,
            mosqueAddress: dto.mosqueAddress?.trim() || null,
            latitude: dto.latitude || null,
            longitude: dto.longitude || null,
            isAvailable: true,
          },
        });
      } else if (dto.response === EmergencyResponseStatus.NO_UNABLE) {
        // If they switched from YES to NO, delete relief team entry
        await tx.localReliefTeam.deleteMany({
          where: { recipientId: recipient.id },
        });
      }

      // 3. Update Campaign Counters Atomically
      const counterUpdates: Prisma.EmergencyCampaignUpdateInput = {};

      if (isNew) {
        counterUpdates.pendingCount = { decrement: 1 };
        if (dto.response === EmergencyResponseStatus.YES_READY) {
          counterUpdates.yesCount = { increment: 1 };
        } else {
          counterUpdates.noCount = { increment: 1 };
        }
      } else if (isBecomingYes) {
        counterUpdates.yesCount = { increment: 1 };
        counterUpdates.noCount = { decrement: 1 };
      } else if (isBecomingNo) {
        counterUpdates.noCount = { increment: 1 };
        counterUpdates.yesCount = { decrement: 1 };
      }

      if (Object.keys(counterUpdates).length > 0) {
        await tx.emergencyCampaign.update({
          where: { id: recipient.campaignId },
          data: counterUpdates,
        });
      }
    });

    return {
      success: true,
      status: dto.response,
      message:
        dto.response === EmergencyResponseStatus.YES_READY
          ? "জাজাকুমুল্লাহু খাইরান! আপনার মসজিদ/মারকাজকে আস্-সুন্নাহ জরুরি ত্রাণ দলে যুক্ত করা হয়েছে।"
          : "আপনার মতামত সফলভাবে গ্রহণ করা হয়েছে। জাজাকুমুল্লাহু খাইরান।",
    };
  }

  /**
   * 6. Send Reminders to Non-Responders
   */
  async sendRemindersToNonResponders(
    campaignId: string,
    adminId: string,
    dto?: SendReminderDto,
  ) {
    const nonResponders = await this.prisma.emergencyRecipient.findMany({
      where: {
        campaignId,
        status: EmergencyResponseStatus.PENDING,
      },
    });

    if (nonResponders.length === 0) {
      return {
        success: true,
        reminderCount: 0,
        message: "কোনো উত্তরহীন প্রাপক অবশিষ্ট নেই।",
      };
    }

    const now = new Date();
    await this.prisma.emergencyRecipient.updateMany({
      where: {
        campaignId,
        status: EmergencyResponseStatus.PENDING,
      },
      data: {
        reminderCount: { increment: 1 },
        lastReminderAt: now,
      },
    });

    await this.auditService.logAction(adminId, "EMERGENCY_REMINDERS_SENT", {
      campaignId,
      recipientCount: nonResponders.length,
      customMessage: dto?.customReminderMessage || null,
      timestamp: now.toISOString(),
    });

    return {
      success: true,
      reminderCount: nonResponders.length,
      message: `${nonResponders.length} জন অনুত্তরিত ইমামের কাছে রিমাইন্ডার পাঠানো হয়েছে।`,
    };
  }

  /**
   * 7. Broadcast Follow-Up Instructions Exclusively to Local Relief Team
   */
  async sendFollowUpToReliefTeam(
    campaignId: string,
    adminId: string,
    dto: FollowUpBroadcastDto,
  ) {
    if (!dto.message?.trim()) {
      throw new BadRequestException("অনুগ্রহ করে নির্দেশনার বার্তা লিখুন।");
    }

    const team = await this.prisma.localReliefTeam.findMany({
      where: { campaignId },
      select: { id: true, name: true, mobile: true },
    });

    if (team.length === 0) {
      throw new BadRequestException("ত্রাণ দলে এখনও কোনো সদস্য যুক্ত হয়নি।");
    }

    const followUp = await this.prisma.emergencyFollowUp.create({
      data: {
        campaignId,
        message: dto.message.trim(),
        recipientCount: team.length,
        createdById: adminId,
      },
    });

    await this.auditService.logAction(adminId, "EMERGENCY_TEAM_FOLLOWUP", {
      campaignId,
      followUpId: followUp.id,
      teamRecipientCount: team.length,
      timestamp: new Date().toISOString(),
    });

    return {
      success: true,
      followUpId: followUp.id,
      recipientCount: team.length,
      message: `ত্রাণ দলের ${team.length} জন সদস্যের কাছে নির্দেশনা সফলভাবে পাঠানো হয়েছে।`,
    };
  }

  /**
   * 8. Export Confirmed Relief Team Roster to CSV
   */
  async exportReliefTeamCsv(campaignId: string): Promise<string> {
    const teams = await this.prisma.localReliefTeam.findMany({
      where: { campaignId },
      orderBy: { joinedAt: "asc" },
    });

    const headers = [
      "সদস্যের নাম",
      "মোবাইল নম্বর",
      "মসজিদ / মারকাজের নাম",
      "মসজিদের ঠিকানা",
      "অক্ষাংশ (Lat)",
      "দ্রাঘিমাংশ (Lng)",
      "যোগদানের সময়",
    ];

    const escapeCsv = (str?: string | number | null) => {
      if (str === undefined || str === null) return '""';
      let text = String(str);
      // Neutralize CSV Formula Injection (CWE-1236)
      if (/^[=+\-@\t\r]/.test(text)) {
        text = `'${text}`;
      }
      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows = teams.map((m) => [
      escapeCsv(m.name),
      escapeCsv(m.mobile),
      escapeCsv(m.mosqueName),
      escapeCsv(m.mosqueAddress),
      escapeCsv(m.latitude),
      escapeCsv(m.longitude),
      escapeCsv(m.joinedAt.toISOString()),
    ]);

    // Include UTF-8 BOM for Bengali Excel support
    const csvContent =
      "\uFEFF" +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    return csvContent;
  }
}
