// Module: Regional Broadcasts Service
// Purpose: Core logic for regional audience segmentation, message templating, rate limiting, and RSVP tracking
// Key Features: 100% strict geographic confinement, Halaqa & Sheikh Visit formatters, dry-run simulation, Redis cooldowns

import {
  Injectable,
  BadRequestException,
  NotFoundException,
  HttpException,
  HttpStatus,
  Logger,
  Optional,
} from "@nestjs/common";
import { Prisma, BroadcastType, BroadcastStatus } from "@prisma/client";
import * as crypto from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { RedisService } from "../common/redis/redis.service";
import { NotificationService } from "../notification/notification.service";
import { NotificationChannel } from "../../../../packages/shared/src";
import {
  CreateBroadcastDto,
  QueryAudienceDto,
  PreviewBroadcastDto,
  RsvpResponseDto,
  BroadcastFilterDto,
} from "./dto/broadcast.dto";

@Injectable()
export class BroadcastService {
  private readonly logger = new Logger(BroadcastService.name);
  private redisService: RedisService;

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    @Optional() redisService?: RedisService,
    @Optional() private notificationService?: NotificationService,
  ) {
    this.redisService = redisService || new RedisService();
  }

  /**
   * Helper: Build strict geographic Prisma Where clause.
   * Guarantees 100% isolation so nobody outside the selected boundary matches.
   */
  private buildGeoWhere(dto: {
    divisionId?: string;
    districtId?: string;
    upazilaId?: string;
    unionId?: string;
    category?: string;
  }): Prisma.ProfileWhereInput {
    const where: Prisma.ProfileWhereInput = {
      status: "ACTIVE",
      deletedAt: null,
      mergedIntoId: null,
    };

    if (dto.category) {
      where.category = dto.category as any;
    }

    // Narrowest geographic selector takes strict precedence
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
   * 1. Query Audience Count & Summary
   */
  async getAudienceCount(dto: QueryAudienceDto): Promise<{
    count: number;
    geoHierarchy: {
      division?: string;
      district?: string;
      upazila?: string;
      union?: string;
    };
  }> {
    const where = this.buildGeoWhere(dto);
    const count = await this.prisma.profile.count({ where });

    // Fetch names of selected units
    const geoHierarchy: {
      division?: string;
      district?: string;
      upazila?: string;
      union?: string;
    } = {};

    if (dto.divisionId) {
      const u = await this.prisma.geoUnit.findUnique({
        where: { id: dto.divisionId },
      });
      if (u) geoHierarchy.division = u.nameBn || u.name;
    }
    if (dto.districtId) {
      const u = await this.prisma.geoUnit.findUnique({
        where: { id: dto.districtId },
      });
      if (u) geoHierarchy.district = u.nameBn || u.name;
    }
    if (dto.upazilaId) {
      const u = await this.prisma.geoUnit.findUnique({
        where: { id: dto.upazilaId },
      });
      if (u) geoHierarchy.upazila = u.nameBn || u.name;
    }
    if (dto.unionId) {
      const u = await this.prisma.geoUnit.findUnique({
        where: { id: dto.unionId },
      });
      if (u) geoHierarchy.union = u.nameBn || u.name;
    }

    return { count, geoHierarchy };
  }

  /**
   * 2. Message Formatter & Live Preview
   */
  formatMessage(dto: PreviewBroadcastDto): string {
    const baseUrl = process.env.APP_BASE_URL || "http://localhost:3000";

    if (dto.type === BroadcastType.HALAQA_ALERT) {
      const loc = dto.locationName ? `\nস্থান: ${dto.locationName}` : "";
      const time = dto.eventTime ? `\nসময়: ${dto.eventTime}` : "";
      const custom = dto.message?.trim() ? `\n${dto.message.trim()}` : "";
      const rsvp = dto.includeRsvp
        ? `\n\nউপস্থিতি নিশ্চিত করতে ক্লিক করুন:\n${baseUrl}/bn/magic/rsvp?t=SAMPLE_TOKEN`
        : "";

      return `আস-সালামু আলাইকুম। আস্-সুন্নাহ ফাউন্ডেশনের দাওয়াতুস সুন্নাহ হালাকা অনুষ্ঠিত হতে যাচ্ছে।${loc}${time}${custom}\n\nসম্মানিত ইমাম ও দাঈদের অংশগ্রহণের জন্য বিনীত আহ্বান জানানো হচ্ছে।${rsvp}`;
    }

    if (dto.type === BroadcastType.SHEIKH_VISIT) {
      const start = dto.startDate
        ? new Date(dto.startDate).toLocaleDateString("bn-BD")
        : "";
      const end = dto.endDate
        ? new Date(dto.endDate).toLocaleDateString("bn-BD")
        : "";
      const dateRange =
        start && end
          ? ` আগামী ${start} হতে ${end}`
          : start
            ? ` আগামী ${start}`
            : "";
      const custom = dto.message?.trim() ? `\n${dto.message.trim()}` : "";
      const rsvp = dto.includeRsvp
        ? `\n\nসাক্ষাতে সম্মতি জানাতে ক্লিক করুন:\n${baseUrl}/bn/magic/rsvp?t=SAMPLE_TOKEN`
        : "";

      return `আস-সালামু আলাইকুম। সম্মানিত শায়খ আহমাদুল্লাহ${dateRange} আপনার জেলায় সফর করবেন ইনশাআল্লাহ।\nসাক্ষাত ও পরামর্শ সভায় অংশগ্রহণে আগ্রহী সম্মানিত ইমামদের উপস্থিত থাকার জন্য অনুরোধ করা হচ্ছে।${custom}${rsvp}`;
    }

    // GENERAL_ALERT
    const rsvp = dto.includeRsvp
      ? `\n\nমতামত জানাতে ক্লিক করুন:\n${baseUrl}/bn/magic/rsvp?t=SAMPLE_TOKEN`
      : "";
    return `${(dto.message || "").trim()}${rsvp}`;
  }

  /**
   * Preview endpoint returning character count, SMS segments, and sample text
   */
  previewBroadcast(dto: PreviewBroadcastDto): {
    previewText: string;
    characterCount: number;
    segmentCount: number;
    estimatedCostPerRecipient: number;
  } {
    const previewText = this.formatMessage(dto);
    const characterCount = previewText.length;

    // Unicode Bengali SMS segments: 1 part <= 70 chars, multi-part 67 chars each
    const segmentCount =
      characterCount <= 70 ? 1 : Math.ceil(characterCount / 67);
    const costPerSegment = Number(process.env.SMS_COST_PER_SEGMENT) || 0.45;
    const estimatedCostPerRecipient = Number(
      (segmentCount * costPerSegment).toFixed(2),
    );

    return {
      previewText,
      characterCount,
      segmentCount,
      estimatedCostPerRecipient,
    };
  }

  /**
   * 3. Send / Execute Broadcast (Dry-Run or Live)
   */
  async sendBroadcast(
    dto: CreateBroadcastDto,
    adminId: string,
  ): Promise<{
    success: boolean;
    broadcastId: string;
    recipientCount: number;
    dryRun: boolean;
    previewText: string;
    sampleRecipients?: { name: string; mobile: string; area: string }[];
  }> {
    const where = this.buildGeoWhere(dto);

    // Rate Limiting & Cooldown Check (12 hours = 43200 seconds)
    const targetGeoId =
      dto.unionId || dto.upazilaId || dto.districtId || dto.divisionId;
    const cooldownKey = `broadcast:cooldown:${targetGeoId}`;

    if (!dto.dryRun && !dto.emergencyOverride) {
      const ttl = await this.redisService.ttl(cooldownKey);
      if (ttl > 0) {
        const remainingHours = Math.ceil(ttl / 3600);
        throw new HttpException(
          `এই এলাকায় গত ১২ ঘণ্টার মধ্যে ইতিমধ্যে একটি আঞ্চলিক সম্প্রচার পাঠানো হয়েছে। অতিরিক্ত বার্তা এড়াতে আরো ${remainingHours} ঘণ্টা অপেক্ষা করুন।`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // Resolve audience strictly
    const profiles = await this.prisma.profile.findMany({
      where,
      select: {
        id: true,
        name: true,
        mobile: true,
        division: { select: { nameBn: true, name: true } },
        district: { select: { nameBn: true, name: true } },
        upazila: { select: { nameBn: true, name: true } },
        union: { select: { nameBn: true, name: true } },
      },
    });

    if (profiles.length === 0) {
      throw new BadRequestException(
        "নির্বাচিত এলাকায় কোনো সক্রিয় প্রশিক্ষণার্থী বা ইমামের প্রোফাইল পাওয়া যায়নি।",
      );
    }

    const preview = this.previewBroadcast(dto);
    const finalTitle =
      dto.title?.trim() ||
      (dto.type === BroadcastType.HALAQA_ALERT
        ? "দাওয়াতুস সুন্নাহ হালাকা নোটিশ"
        : dto.type === BroadcastType.SHEIKH_VISIT
          ? "শায়খ আহমাদুল্লাহর জেলা সফর সংক্রান্ত"
          : "আঞ্চলিক বার্তা");

    // Create Broadcast DB Record
    const broadcast = await this.prisma.regionalBroadcast.create({
      data: {
        title: finalTitle,
        type: dto.type,
        message: dto.message || preview.previewText,
        channel: dto.channel || "SMS",
        divisionId: dto.divisionId,
        districtId: dto.districtId,
        upazilaId: dto.upazilaId,
        unionId: dto.unionId,
        locationName: dto.locationName,
        eventTime: dto.eventTime,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        includeRsvp: dto.includeRsvp || false,
        dryRun: dto.dryRun || false,
        status: dto.dryRun
          ? BroadcastStatus.COMPLETED
          : BroadcastStatus.PROCESSING,
        recipientCount: profiles.length,
        createdById: adminId,
        sentAt: dto.dryRun ? null : new Date(),
      },
    });

    // 3a. Handle Dry-Run
    if (dto.dryRun) {
      await this.auditService.logAction(adminId, "REGIONAL_BROADCAST_DRY_RUN", {
        broadcastId: broadcast.id,
        type: dto.type,
        recipientCount: profiles.length,
        targetGeoId,
      });

      const sampleRecipients = profiles.slice(0, 5).map((p) => ({
        name: p.name || "সম্মানিত ইমাম",
        mobile: p.mobile
          ? p.mobile.slice(0, 4) + "XXXX" + p.mobile.slice(-3)
          : "",
        area: `${p.district?.nameBn || p.district?.name || ""} ${p.upazila?.nameBn || p.upazila?.name || ""}`.trim(),
      }));

      return {
        success: true,
        broadcastId: broadcast.id,
        recipientCount: profiles.length,
        dryRun: true,
        previewText: preview.previewText,
        sampleRecipients,
      };
    }

    // 3b. Live Execution: Batch create recipients and queue SMS
    const baseUrl = process.env.APP_BASE_URL || "http://localhost:3000";
    const recipientData = profiles.map((p) => {
      const magicToken = dto.includeRsvp
        ? crypto.randomBytes(16).toString("hex")
        : null;
      return {
        broadcastId: broadcast.id,
        profileId: p.id,
        mobile: p.mobile,
        name: p.name,
        status: "QUEUED",
        magicToken,
      };
    });

    // Chunk insert recipients to avoid parameter limits on large audiences
    const chunkSize = 200;
    for (let i = 0; i < recipientData.length; i += chunkSize) {
      const chunk = recipientData.slice(i, i + chunkSize);
      await this.prisma.broadcastRecipient.createMany({
        data: chunk,
        skipDuplicates: true,
      });
    }

    let deliveredCount = 0;
    if (this.notificationService && recipientData.length > 0) {
      for (const rec of recipientData) {
        const rsvpLink = rec.magicToken
          ? ` ${baseUrl}/magic/rsvp?token=${rec.magicToken}`
          : "";
        const res = await this.notificationService
          .send(
            {
              to: rec.mobile,
              templateId: `BROADCAST_${dto.type}`,
              variables: {
                title: finalTitle,
                rsvpLink,
              },
              content: `${preview.previewText}${rsvpLink}`,
            },
            {
              channel: NotificationChannel.SMS,
              idempotencyKey: `bcast-${broadcast.id}-${rec.profileId}`,
            },
          )
          .catch(() => null);
        if (res && !("skipped" in res && res.skipped)) deliveredCount++;
      }
    }

    await this.prisma.regionalBroadcast.update({
      where: { id: broadcast.id },
      data: {
        status: BroadcastStatus.COMPLETED,
        deliveredCount:
          this.notificationService ? deliveredCount : profiles.length,
      },
    });

    // Set cooldown in Redis (12 hours = 43200s)
    await this.redisService.set(cooldownKey, "1", 43200);

    // Audit log
    await this.auditService.logAction(adminId, "REGIONAL_BROADCAST_SENT", {
      broadcastId: broadcast.id,
      title: finalTitle,
      type: dto.type,
      recipientCount: profiles.length,
      targetGeoId,
    });

    this.logger.log(
      `Regional Broadcast [${broadcast.id}] sent to ${profiles.length} imams in area [${targetGeoId}].`,
    );

    return {
      success: true,
      broadcastId: broadcast.id,
      recipientCount: profiles.length,
      dryRun: false,
      previewText: preview.previewText,
    };
  }

  /**
   * 4. List Broadcasts with Pagination & Filters
   */
  async listBroadcasts(filters: BroadcastFilterDto) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.RegionalBroadcastWhereInput = {};
    if (filters.type) where.type = filters.type;
    if (filters.status) where.status = filters.status;
    if (filters.search) {
      where.OR = [
        { title: { contains: filters.search, mode: "insensitive" } },
        { locationName: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.regionalBroadcast.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.regionalBroadcast.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * 5. Get Broadcast Details by ID
   */
  async getBroadcastById(id: string) {
    const broadcast = await this.prisma.regionalBroadcast.findUnique({
      where: { id },
      include: {
        recipients: {
          take: 50,
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!broadcast) {
      throw new NotFoundException("ব্রডকাস্ট তথ্যটি পাওয়া যায়নি।");
    }

    return broadcast;
  }

  /**
   * 6. RSVP Flow: Query Info by Token
   */
  async getRsvpInfo(token: string) {
    if (!token) {
      throw new BadRequestException("ভ্যালিড টোকেন প্রদান করুন।");
    }

    const recipient = await this.prisma.broadcastRecipient.findUnique({
      where: { magicToken: token },
      include: {
        broadcast: true,
      },
    });

    if (!recipient) {
      throw new NotFoundException(
        "এই আরএসভিপি আমন্ত্রণটি খুঁজে পাওয়া যায়নি বা মেয়াদ শেষ হয়েছে।",
      );
    }

    return {
      broadcastId: recipient.broadcastId,
      title: recipient.broadcast.title,
      type: recipient.broadcast.type,
      locationName: recipient.broadcast.locationName,
      eventTime: recipient.broadcast.eventTime,
      startDate: recipient.broadcast.startDate,
      endDate: recipient.broadcast.endDate,
      message: recipient.broadcast.message,
      recipientName: recipient.name || "সম্মানিত ইমাম",
      rsvpStatus: recipient.rsvpStatus,
    };
  }

  /**
   * 7. RSVP Flow: Submit One-Tap Response
   */
  async submitRsvp(token: string, dto: RsvpResponseDto) {
    const recipient = await this.prisma.broadcastRecipient.findUnique({
      where: { magicToken: token },
    });

    if (!recipient) {
      throw new NotFoundException("আরএসভিপি রেকর্ড পাওয়া যায়নি।");
    }

    const prevStatus = recipient.rsvpStatus;
    const isNewAccept =
      dto.response === "ACCEPTED" && prevStatus !== "ACCEPTED";
    const isNewDecline =
      dto.response === "DECLINED" && prevStatus !== "DECLINED";

    await this.prisma.$transaction(async (tx) => {
      await tx.broadcastRecipient.update({
        where: { id: recipient.id },
        data: {
          rsvpStatus: dto.response,
          rsvpAt: new Date(),
        },
      });

      const updateData: Prisma.RegionalBroadcastUpdateInput = {};
      if (isNewAccept) {
        updateData.rsvpYesCount = { increment: 1 };
        if (prevStatus === "DECLINED") {
          updateData.rsvpNoCount = { decrement: 1 };
        }
      } else if (isNewDecline) {
        updateData.rsvpNoCount = { increment: 1 };
        if (prevStatus === "ACCEPTED") {
          updateData.rsvpYesCount = { decrement: 1 };
        }
      }

      if (Object.keys(updateData).length > 0) {
        await tx.regionalBroadcast.update({
          where: { id: recipient.broadcastId },
          data: updateData,
        });
      }
    });

    return {
      success: true,
      message:
        dto.response === "ACCEPTED"
          ? "জাজাকুমুল্লাহু খাইরান! আপনার উপস্থিতি নিশ্চিত করা হয়েছে।"
          : "আপনার মতামত সফলভাবে গ্রহণ করা হয়েছে। জাজাকুমুল্লাহু খাইরান।",
      status: dto.response,
    };
  }
}
