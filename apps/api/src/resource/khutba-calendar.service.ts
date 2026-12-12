// Module: Khutba Calendar Service
// Purpose: Manages Friday Khutba topic scheduling and automated Tuesday morning (06:00 Asia/Dhaka) release engine
// Key Features: Friday-to-Tuesday date calculations, Asia/Dhaka timezone alignment, automated release execution, audience notification triggers

import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface AssignKhutbaDto {
  fridayDate: string | Date;
  resourceId?: string;
  topic: string;
  notes?: string;
}

export interface UpcomingKhutbaSlot {
  fridayDate: Date;
  scheduledReleaseDate: Date;
  schedule?: any;
}

import { RedisService } from "../common/redis/redis.service";
import { Optional } from "@nestjs/common";

@Injectable()
export class KhutbaCalendarService {
  private readonly logger = new Logger(KhutbaCalendarService.name);
  private redisService: RedisService;

  constructor(
    private prisma: PrismaService,
    @Optional() redisService?: RedisService,
  ) {
    this.redisService = redisService || new RedisService();
  }

  /**
   * Calculates the Tuesday morning 06:00 Asia/Dhaka (00:00 UTC) release date corresponding to a Friday
   */
  calculateTuesdayReleaseDate(fridayDate: Date): Date {
    const fDate = new Date(fridayDate);
    // Find the year, month, date in UTC for normalizing to Friday
    const dayOfWeek = fDate.getUTCDay(); // 5 = Friday in UTC
    const diffToFriday = (5 - dayOfWeek + 7) % 7;

    // Normalize to exact Friday 00:00:00 UTC
    const normalizedFriday = new Date(fDate);
    normalizedFriday.setUTCDate(normalizedFriday.getUTCDate() + diffToFriday);
    normalizedFriday.setUTCHours(0, 0, 0, 0);

    // Tuesday is 3 days before Friday
    const tuesday = new Date(normalizedFriday);
    tuesday.setUTCDate(normalizedFriday.getUTCDate() - 3);
    // 06:00 Asia/Dhaka (+06:00) is 00:00 UTC
    tuesday.setUTCHours(0, 0, 0, 0);

    return tuesday;
  }

  /**
   * Generates upcoming Friday slots with calculated Tuesday release times
   */
  async getUpcomingSlots(count: number = 8): Promise<UpcomingKhutbaSlot[]> {
    const cacheKey = `cache:khutba:slots:${count}`;
    try {
      const cached = await this.redisService.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch {
      // Fall through to query
    }

    const now = new Date();
    const slots: UpcomingKhutbaSlot[] = [];

    // Find next Friday
    const currentDay = now.getUTCDay();
    let daysUntilFriday = (5 - currentDay + 7) % 7;
    if (daysUntilFriday === 0 && now.getUTCHours() >= 12) {
      // Past Friday noon, jump to next Friday
      daysUntilFriday = 7;
    }

    const firstFriday = new Date(now);
    firstFriday.setUTCDate(now.getUTCDate() + daysUntilFriday);
    firstFriday.setUTCHours(0, 0, 0, 0);

    for (let i = 0; i < count; i++) {
      const friday = new Date(firstFriday);
      friday.setUTCDate(firstFriday.getUTCDate() + i * 7);
      const tuesday = this.calculateTuesdayReleaseDate(friday);

      const existingSchedule = await this.prisma.khutbaSchedule.findFirst({
        where: {
          fridayDate: {
            gte: new Date(friday.getTime() - 12 * 60 * 60 * 1000),
            lte: new Date(friday.getTime() + 12 * 60 * 60 * 1000),
          },
        },
        include: {
          resource: true,
        },
      });

      slots.push({
        fridayDate: friday,
        scheduledReleaseDate: tuesday,
        schedule: existingSchedule,
      });
    }

    try {
      await this.redisService.set(cacheKey, JSON.stringify(slots), 300);
    } catch {
      // Ignore cache write error
    }

    return slots;
  }

  /**
   * Assigns a khutba resource to a Friday date
   */
  async assignKhutba(dto: AssignKhutbaDto): Promise<any> {
    const rawFriday = new Date(dto.fridayDate);
    const scheduledReleaseDate = this.calculateTuesdayReleaseDate(rawFriday);

    // Normalize Friday date
    const fridayDate = new Date(rawFriday);
    const dayDiff = (5 - fridayDate.getUTCDay() + 7) % 7;
    fridayDate.setUTCDate(fridayDate.getUTCDate() + dayDiff);
    fridayDate.setUTCHours(0, 0, 0, 0);

    // Check for existing schedule on this Friday
    const existing = await this.prisma.khutbaSchedule.findFirst({
      where: {
        fridayDate: {
          gte: new Date(fridayDate.getTime() - 12 * 60 * 60 * 1000),
          lte: new Date(fridayDate.getTime() + 12 * 60 * 60 * 1000),
        },
      },
    });

    if (existing) {
      await this.redisService.del("cache:khutba:slots:8").catch(() => {});
      return this.prisma.khutbaSchedule.update({
        where: { id: existing.id },
        data: {
          resourceId: dto.resourceId || existing.resourceId,
          topic: dto.topic,
          notes: dto.notes,
          scheduledReleaseDate,
        },
        include: { resource: true },
      });
    }

    await this.redisService.del("cache:khutba:slots:8").catch(() => {});
    return this.prisma.khutbaSchedule.create({
      data: {
        fridayDate,
        scheduledReleaseDate,
        resourceId: dto.resourceId,
        topic: dto.topic,
        notes: dto.notes,
        published: false,
      },
      include: { resource: true },
    });
  }

  /**
   * Executes scheduled Tuesday morning releases: marks schedules published and makes resources available
   */
  async triggerScheduledReleases(
    referenceTime: Date = new Date(),
    onPublishCallback?: (resourceId: string, topic: string) => Promise<void>,
  ): Promise<{ releasedCount: number; releasedSchedules: any[] }> {
    const pendingSchedules = await this.prisma.khutbaSchedule.findMany({
      where: {
        published: false,
        scheduledReleaseDate: {
          lte: referenceTime,
        },
      },
      include: {
        resource: true,
      },
    });

    const releasedSchedules: any[] = [];

    for (const schedule of pendingSchedules) {
      const updated = await this.prisma.khutbaSchedule.update({
        where: { id: schedule.id },
        data: {
          published: true,
          publishedAt: referenceTime,
        },
        include: { resource: true },
      });

      if (schedule.resourceId) {
        await this.prisma.resource.update({
          where: { id: schedule.resourceId },
          data: {
            isPublished: true,
            publishDate: referenceTime,
          },
        });

        if (onPublishCallback) {
          try {
            await onPublishCallback(schedule.resourceId, schedule.topic);
          } catch (err) {
            this.logger.error(
              `Error notifying audience for released khutba ${schedule.id}:`,
              err,
            );
          }
        }
      }

      releasedSchedules.push(updated);
    }

    this.logger.log(
      `Released ${releasedSchedules.length} scheduled khutbas as of ${referenceTime.toISOString()}`,
    );

    return {
      releasedCount: releasedSchedules.length,
      releasedSchedules,
    };
  }

  /**
   * Lists all khutba schedules with pagination and filters
   */
  async listSchedules(
    options: { published?: boolean; limit?: number } = {},
  ): Promise<any[]> {
    const where: any = {};
    if (typeof options.published === "boolean") {
      where.published = options.published;
    }

    return this.prisma.khutbaSchedule.findMany({
      where,
      include: {
        resource: true,
      },
      orderBy: {
        fridayDate: "desc",
      },
      take: options.limit || 50,
    });
  }
}
