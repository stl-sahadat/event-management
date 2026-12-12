import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../common/redis/redis.service";
import { retryAsync } from "../common/utils/retry.util";
import { Event, Prisma } from "@prisma/client";
import { EventState } from "./events.constants";
import { isValidBuilderFormFields } from "@as-sunnah/shared";
import { NoticeService } from "../notice/notice.service";
import { MeetingProvisionerService } from "./meeting-provisioner.service";
import { validateMeetingUrl } from "../common/security/meeting-url.util";
import { AuditService } from "../audit/audit.service";
import { StorageService } from "../common/storage/storage.service";
import sharp from "sharp";
import { randomUUID } from "node:crypto";

function parseDhakaTimestamp(value?: Date | string | null): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  const s = String(value).trim();
  if (!s) return 0;
  // If no timezone offset is present, interpret as Asia/Dhaka (+06:00)
  if (!/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    const normalized = s.includes("T") ? s : `${s}T23:59:59`;
    const t = Date.parse(`${normalized}+06:00`);
    if (!Number.isNaN(t)) return t;
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? 0 : t;
}

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);
  private redisService: RedisService;

  constructor(
    private prisma: PrismaService,
    @Optional() private noticeService?: NoticeService,
    @Optional() private meetingProvisioner?: MeetingProvisionerService,
    @Optional() redisService?: RedisService,
    @Optional() private auditService?: AuditService,
    @Optional() private storageService?: StorageService,
  ) {
    this.redisService = redisService || new RedisService();
  }

  private readonly cachePrefix =
    process.env.REDIS_KEY_PREFIX || "sahadat:";

  private get eventsPublicCacheKey() {
    return `${this.cachePrefix}cache:events:published:public`;
  }

  private get eventsPublishedCacheKey() {
    return `${this.cachePrefix}cache:events:published`;
  }

  private async invalidateEventsCache() {
    await Promise.all([
      this.redisService.del(this.eventsPublicCacheKey).catch(() => {}),
      this.redisService.del(this.eventsPublishedCacheKey).catch(() => {}),
    ]);
  }

  private async logAudit(
    actorId: string,
    action: string,
    entityId: string,
    metadata?: Record<string, any>,
  ) {
    if (!this.auditService) return;
    await this.auditService.logAction(actorId || "system", action, {
      entityType: "Event",
      entityId,
      ...metadata,
    });
  }

  private async createPublishedNotice(eventId: string, title: string) {
    if (!this.noticeService) return;
    await retryAsync(
      () => this.noticeService!.createForPublishedEvent({ id: eventId, title }),
      {
        retries: 3,
        logger: this.logger,
        context: `EventsService.createPublishedNotice(event=${eventId})`,
      },
    );
  }

  async create(data: any, actorId = "system"): Promise<Event> {
    const { trainerIds, albumIds, videoUrls, ...scalarData } = data || {};

    if (
      scalarData.meetingUrl !== undefined &&
      scalarData.meetingUrl !== null &&
      String(scalarData.meetingUrl).trim() !== ""
    ) {
      scalarData.meetingUrl = validateMeetingUrl(
        scalarData.meetingUrl,
        "EventsService.create",
      );
    }

    const startMs = parseDhakaTimestamp(scalarData.scheduleStart);
    const endMs = parseDhakaTimestamp(scalarData.scheduleEnd);
    if (startMs && endMs && endMs < startMs) {
      throw new BadRequestException(
        "ইভেন্ট সমাপ্তির সময় শুরুর সময়ের আগে হতে পারবে না",
      );
    }

    const isOnline = Boolean(
      scalarData.isOnline ||
      (typeof scalarData.type === "string" &&
        scalarData.type.toUpperCase() === "ONLINE"),
    );

    const createPayload: any = {
      ...scalarData,
      isOnline,
      state: scalarData.state || EventState.DRAFT,
    };

    if (Array.isArray(trainerIds) && trainerIds.length > 0) {
      createPayload.trainers = {
        connect: trainerIds.map((tid: string) => ({ id: tid })),
      };
    }
    if (Array.isArray(albumIds) && albumIds.length > 0) {
      createPayload.albums = {
        connect: albumIds.map((aid: string) => ({ id: aid })),
      };
    }
    if (Array.isArray(videoUrls) && videoUrls.length > 0) {
      createPayload.videos = {
        create: videoUrls.map((v: { url: string; title?: string }) => ({
          url: v.url,
          title: v.title || null,
        })),
      };
    }

    let created: any = await this.prisma.event.create({
      data: createPayload,
      include: {
        trainers: {
          where: { deletedAt: null },
          select: { id: true, name: true, bio: true, photoUrl: true },
        },
        albums: {
          select: {
            id: true,
            title: true,
            photos: {
              take: 6,
              select: { id: true, url: true, title: true },
            },
          },
        },
        videos: { select: { id: true, title: true, url: true } },
      },
    });

    // Auto-create virtual meeting if online and autoCreateMeeting is true
    if (
      isOnline &&
      (data as any).autoCreateMeeting !== false &&
      !created.meetingUrl
    ) {
      if (this.meetingProvisioner) {
        const provisioned = await retryAsync(
          () =>
            this.meetingProvisioner!.provisionMeeting({
              eventId: created.id,
              title: created.title,
              platform: (data as any).meetingPlatform || "ZOOM",
              scheduleStart: created.scheduleStart,
              scheduleEnd: created.scheduleEnd,
            }),
          {
            retries: 3,
            logger: this.logger,
            context: `EventsService.provisionMeeting(event=${created.id})`,
          },
        );

        created = await this.prisma.event.update({
          where: { id: created.id },
          data: {
            meetingUrl: provisioned.meetingUrl,
            meetingPassword: provisioned.meetingPassword,
            meetingPlatform: provisioned.meetingPlatform,
          },
        });
      }
    }

    await this.invalidateEventsCache();
    await this.logAudit(actorId, "EVENT_CREATE", created.id, {
      title: created.title,
      state: created.state,
    });
    if (
      created.state === EventState.UPCOMING ||
      created.state === EventState.APPLICATIONS_OPEN
    ) {
      await this.createPublishedNotice(created.id, created.title);
    }
    return created;
  }

  async update(id: string, data: any, actorId = "system"): Promise<Event> {
    const existing = await this.findOne(id, true);
    const { trainerIds, albumIds, videoUrls, ...scalarData } = data || {};

    // Completed/Archived events cannot be edited except reportText and recordingNotes
    if (
      existing.state === EventState.COMPLETED ||
      existing.state === EventState.ARCHIVED
    ) {
      const allowedKeys = new Set(["reportText", "recordingNotes"]);
      const attemptedDisallowed = Object.entries(data || {}).some(
        ([k, v]) => v !== undefined && !allowedKeys.has(k),
      );
      if (attemptedDisallowed) {
        throw new BadRequestException(
          "সম্পন্ন বা বাতিলকৃত ইভেন্টের শুধুমাত্র প্রতিবেদন ও নোট সম্পাদনা করা যাবে",
        );
      }
    }

    // Seats cannot go below accepted applications count
    if (scalarData.seats !== undefined && scalarData.seats !== null) {
      const acceptedCount = await this.prisma.screeningResult
        .count({
          where: {
            formSubmission: {
              formVersion: { formDefinition: { eventId: id } },
            },
            outcome: { in: ["ELIGIBLE", "SELECTED", "ACCEPTED"] },
          },
        })
        .catch(() => 0);
      if (Number(scalarData.seats) < acceptedCount) {
        throw new BadRequestException(
          `আসন সংখ্যা গৃহীত আবেদনের (${acceptedCount}) চেয়ে কম হতে পারবে না`,
        );
      }
    }

    if (
      scalarData.meetingUrl !== undefined &&
      scalarData.meetingUrl !== null &&
      String(scalarData.meetingUrl).trim() !== ""
    ) {
      scalarData.meetingUrl = validateMeetingUrl(
        scalarData.meetingUrl,
        "EventsService.update",
      );
    }

    const updatePayload: any = { ...scalarData };
    if (Array.isArray(trainerIds)) {
      updatePayload.trainers = {
        set: trainerIds.map((tid: string) => ({ id: tid })),
      };
    }
    if (Array.isArray(albumIds)) {
      updatePayload.albums = {
        set: albumIds.map((aid: string) => ({ id: aid })),
      };
    }
    if (Array.isArray(videoUrls)) {
      updatePayload.videos = {
        deleteMany: {},
        create: videoUrls.map((v: { url: string; title?: string }) => ({
          url: v.url,
          title: v.title || null,
        })),
      };
    }

    const updated = await this.prisma.event.update({
      where: { id },
      data: updatePayload,
      include: {
        trainers: {
          where: { deletedAt: null },
          select: { id: true, name: true, bio: true, photoUrl: true },
        },
        albums: {
          select: {
            id: true,
            title: true,
            photos: {
              take: 6,
              select: { id: true, url: true, title: true },
            },
          },
        },
        videos: { select: { id: true, title: true, url: true } },
      },
    });

    await this.invalidateEventsCache();
    await this.logAudit(actorId, "EVENT_UPDATE", id, {
      fields: Object.keys(data || {}),
    });

    return updated;
  }

  async publish(id: string, actorId = "system"): Promise<Event> {
    const existing = await this.findOne(id, true);
    if (
      existing.state === EventState.COMPLETED ||
      existing.state === EventState.ARCHIVED
    ) {
      throw new BadRequestException(
        "সম্পন্ন বা বাতিলকৃত ইভেন্ট পুনরায় প্রকাশ করা যাবে না",
      );
    }

    const formDef = await this.prisma.formDefinition?.findUnique({
      where: { eventId: id },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    });
    if (formDef?.versions?.length) {
      const fields = (formDef.versions[0].schema as { fields?: unknown })
        ?.fields;
      if (!isValidBuilderFormFields(fields)) {
        throw new BadRequestException(
          "ইভেন্ট প্রকাশ করা সম্ভব নয়: আবেদন ফরমের স্কিমা সঠিক নয়। অনুগ্রহ করে ফরম বিল্ডার দিয়ে ফরমটি সংরক্ষণ করুন।",
        );
      }
    }

    const nowMs = Date.now();
    const winStartMs = parseDhakaTimestamp(existing.applicationWindowStart);
    const winEndMs = parseDhakaTimestamp(existing.applicationWindowEnd);

    let targetState: EventState = EventState.APPLICATIONS_OPEN;
    if (winEndMs && winEndMs <= nowMs) {
      targetState = EventState.APPLICATIONS_CLOSED;
    } else if (winStartMs && winStartMs > nowMs) {
      targetState = EventState.UPCOMING;
    }

    const alreadyPublished =
      existing.state === EventState.UPCOMING ||
      existing.state === EventState.APPLICATIONS_OPEN ||
      existing.state === EventState.APPLICATIONS_CLOSED;

    let result = existing;
    if (!alreadyPublished) {
      result = await this.prisma.event.update({
        where: { id },
        data: { state: targetState as any },
      });
      await this.invalidateEventsCache();
      await this.logAudit(actorId, "EVENT_PUBLISH", id, {
        from: existing.state,
        to: targetState,
      });
    }

    await this.createPublishedNotice(result.id, result.title);

    return result;
  }

  async unpublish(id: string, actorId = "system"): Promise<Event> {
    const existing = await this.findOne(id, true);
    if (
      existing.state === EventState.COMPLETED ||
      existing.state === EventState.ARCHIVED
    ) {
      throw new BadRequestException(
        "সম্পন্ন বা বাতিলকৃত ইভেন্ট খসড়ায় ফেরানো যাবে না",
      );
    }
    if (existing.state === EventState.DRAFT) {
      return existing;
    }

    const updated = await this.prisma.event.update({
      where: { id },
      data: { state: EventState.DRAFT as any },
    });
    await this.invalidateEventsCache();
    await this.logAudit(actorId, "EVENT_UNPUBLISH", id, {
      from: existing.state,
      to: EventState.DRAFT,
    });
    return updated;
  }

  async cancel(id: string, actorId = "system"): Promise<Event> {
    const existing = await this.findOne(id, true);
    if (
      existing.state === EventState.COMPLETED ||
      existing.state === EventState.ARCHIVED
    ) {
      throw new BadRequestException(
        "সম্পন্ন বা ইতোমধ্যে বাতিলকৃত ইভেন্ট বাতিল করা যাবে না",
      );
    }

    const updated = await this.prisma.event.update({
      where: { id },
      data: { state: EventState.ARCHIVED as any },
    });
    await this.invalidateEventsCache();
    await this.logAudit(actorId, "EVENT_CANCEL", id, {
      from: existing.state,
      to: EventState.ARCHIVED,
    });
    return updated;
  }

  async uploadBanner(rawData: string): Promise<{ url: string }> {
    if (!rawData || typeof rawData !== "string") {
      throw new BadRequestException("ব্যানার ছবির ডেটা প্রয়োজন");
    }
    const MAX_BYTES = 5 * 1024 * 1024;
    const MAX_BASE64_CHARS = Math.ceil((MAX_BYTES * 4) / 3) + 256;
    if (rawData.length > MAX_BASE64_CHARS) {
      throw new BadRequestException(
        "ব্যানার ছবির আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে",
      );
    }
    if (
      /^data:/i.test(rawData) &&
      !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(rawData)
    ) {
      throw new BadRequestException(
        "শুধুমাত্র JPEG, PNG বা WebP ছবি আপলোড করা যাবে",
      );
    }

    const cleanBase64 = rawData.replace(
      /^data:image\/(jpeg|jpg|png|webp);base64,/i,
      "",
    );
    const buf = Buffer.from(cleanBase64, "base64");
    if (buf.length === 0 || buf.length > MAX_BYTES) {
      throw new BadRequestException(
        "ব্যানার ছবির আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে",
      );
    }

    let meta;
    try {
      meta = await sharp(buf, { failOn: "error" }).metadata();
    } catch {
      throw new BadRequestException("অবৈধ বা ক্ষতিগ্রস্ত ছবির ফাইল");
    }

    const fmt = (meta.format || "").toLowerCase();
    if (!["jpeg", "jpg", "png", "webp"].includes(fmt)) {
      throw new BadRequestException(
        "শুধুমাত্র JPEG, PNG বা WebP ছবি আপলোড করা যাবে",
      );
    }

    const sanitized =
      fmt === "png"
        ? await sharp(buf).rotate().png().toBuffer()
        : fmt === "webp"
          ? await sharp(buf).rotate().webp({ quality: 85 }).toBuffer()
          : await sharp(buf).rotate().jpeg({ quality: 85 }).toBuffer();

    const ext = fmt === "png" ? "png" : fmt === "webp" ? "webp" : "jpg";
    const mime =
      ext === "png"
        ? "image/png"
        : ext === "webp"
          ? "image/webp"
          : "image/jpeg";
    const filename = `${randomUUID()}.${ext}`;
    const storageKey = `events/banners/${filename}`;
    const storage = this.storageService || new StorageService();
    await storage.putObject(storageKey, sanitized, mime);

    return { url: `/api/events/banner/${filename}` };
  }

  async getBannerFile(
    filename: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "");
    if (!safeName || safeName !== filename) {
      throw new NotFoundException("Banner not found");
    }
    const storage = this.storageService || new StorageService();
    const key = `events/banners/${safeName}`;
    const exists = await storage.exists(key).catch(() => false);
    if (!exists) {
      throw new NotFoundException("Banner not found");
    }
    const buffer = await storage.getObject(key);
    const mimeType = safeName.endsWith(".png")
      ? "image/png"
      : safeName.endsWith(".webp")
        ? "image/webp"
        : "image/jpeg";
    return { buffer, mimeType };
  }

  private sanitizePublicEvent(event: any): any {
    if (!event) return event;
    const { meetingPassword: _mp, meetingUrl: _mu, ...rest } = event;
    return {
      ...rest,
      classSessions: Array.isArray(event.classSessions)
        ? event.classSessions.map(({ meetingUrl: _smu, ...s }: any) => s)
        : event.classSessions,
    };
  }

  async findAll(includeAll = false): Promise<Event[]> {
    const cacheKey = includeAll ? null : this.eventsPublicCacheKey;
    if (cacheKey) {
      try {
        const cached = await this.redisService.get(cacheKey);
        if (cached) {
          return JSON.parse(cached);
        }
      } catch {
        // Fall through to database
      }
    }

    const events = await this.prisma.event.findMany({
      where: includeAll ? undefined : { state: { not: EventState.DRAFT } },
      orderBy: { scheduleStart: "desc" },
      include: {
        trainers: {
          where: { deletedAt: null },
          select: { id: true, name: true, bio: true, photoUrl: true },
        },
        albums: {
          select: {
            id: true,
            title: true,
            photos: {
              take: 6,
              select: { id: true, url: true, title: true },
            },
          },
        },
        videos: { select: { id: true, title: true, url: true } },
        classSessions: {
          select: {
            id: true,
            title: true,
            meetingUrl: includeAll,
            platform: true,
            startTime: true,
            endTime: true,
          },
        },
      },
    });

    const result = includeAll
      ? events
      : events.map((e) => this.sanitizePublicEvent(e));

    if (cacheKey) {
      try {
        await this.redisService.set(cacheKey, JSON.stringify(result), 60);
      } catch {
        // Ignore cache write error
      }
    }
    return result;
  }

  async findOne(id: string, includeAll = false): Promise<Event> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: {
        trainers: {
          where: { deletedAt: null },
          select: { id: true, name: true, bio: true, photoUrl: true },
        },
        albums: {
          select: {
            id: true,
            title: true,
            photos: {
              take: 6,
              select: { id: true, url: true, title: true },
            },
          },
        },
        videos: { select: { id: true, title: true, url: true } },
        classSessions: {
          select: {
            id: true,
            title: true,
            meetingUrl: includeAll,
            platform: true,
            startTime: true,
            endTime: true,
          },
        },
      },
    });
    if (!event || (!includeAll && event.state === EventState.DRAFT)) {
      throw new NotFoundException("Event not found");
    }
    return includeAll ? event : this.sanitizePublicEvent(event);
  }

  async updateRecording(
    id: string,
    recordingUrl: string,
    recordingNotes?: string,
  ): Promise<Event> {
    const event = await this.findOne(id);
    const updated = await this.prisma.event.update({
      where: { id: event.id },
      data: {
        recordingUrl,
        recordingNotes: recordingNotes ?? event.recordingNotes,
      },
    });
    await this.redisService.del(this.eventsPublishedCacheKey).catch(() => {});
    return updated;
  }

  /**
   * Online Event Attendee Join & Auto-Attendance Logger
   */
  async recordOnlineAttendanceAndJoin(
    eventId: string,
    profileId: string,
  ): Promise<{
    meetingUrl: string;
    meetingPassword?: string | null;
    meetingPlatform?: string | null;
    attended: boolean;
  }> {
    if (!profileId) {
      throw new ForbiddenException("প্রশিক্ষণার্থী পরিচয় যাচাই করা যায়নি");
    }

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: { classSessions: true },
    });

    if (!event) {
      throw new NotFoundException("ইভেন্ট খুঁজে পাওয়া যায়নি");
    }

    if (!event.isOnline && event.type?.toUpperCase() !== "ONLINE") {
      throw new BadRequestException("এই ইভেন্টটি অনলাইন ইভেন্ট নয়");
    }

    if (!event.meetingUrl) {
      throw new BadRequestException("অনলাইন মিটিং লিংক প্রস্তুত হয়নি");
    }

    // Verify participant is registered / entitled for this event
    const [submission, checkIn, existingAttendance] = await Promise.all([
      this.prisma.formSubmission.findFirst({
        where: {
          profileId,
          formVersion: { formDefinition: { eventId } },
        },
        select: { id: true },
      }),
      this.prisma.checkIn.findFirst({
        where: { profileId, eventId },
        select: { id: true },
      }),
      this.prisma.attendance.findFirst({
        where: { profileId, classSession: { eventId } },
        select: { id: true },
      }),
    ]);

    if (!submission && !checkIn && !existingAttendance) {
      throw new ForbiddenException("আপনি এই অনলাইন ইভেন্টে নিবন্ধিত নন");
    }

    let classSession = event.classSessions?.[0];
    if (!classSession) {
      classSession = await this.prisma.classSession.create({
        data: {
          eventId: event.id,
          title: event.title,
          type: "ONLINE",
          meetingUrl: event.meetingUrl,
          startTime: event.scheduleStart,
          endTime: event.scheduleEnd,
        },
      });
    }

    await this.prisma.attendance.upsert({
      where: {
        profileId_classSessionId: {
          profileId,
          classSessionId: classSession.id,
        },
      },
      update: {
        status: "PRESENT",
        lastJoinedAt: new Date(),
        joinCount: { increment: 1 },
      },
      create: {
        profileId,
        classSessionId: classSession.id,
        status: "PRESENT",
        firstJoinedAt: new Date(),
        lastJoinedAt: new Date(),
        joinCount: 1,
        source: "ONLINE_EVENT_PORTAL",
      },
    });

    return {
      meetingUrl: event.meetingUrl,
      meetingPassword: event.meetingPassword,
      meetingPlatform: event.meetingPlatform,
      attended: Boolean(profileId),
    };
  }

  async transitionState(id: string, newState: EventState): Promise<Event> {
    const event = await this.findOne(id, true);

    this.validateTransition(event.state as EventState, newState);

    const updated = await this.prisma.event.update({
      where: { id },
      data: { state: newState as any },
    });
    await this.redisService
      .del(this.eventsPublicCacheKey)
      .catch(() => {});

    if (
      newState === EventState.UPCOMING ||
      newState === EventState.APPLICATIONS_OPEN
    ) {
      await this.createPublishedNotice(updated.id, updated.title);
    }

    return updated;
  }

  private validateTransition(currentState: EventState, newState: EventState) {
    const allowedTransitions: Record<EventState, EventState[]> = {
      [EventState.DRAFT]: [EventState.UPCOMING, EventState.APPLICATIONS_OPEN],
      [EventState.UPCOMING]: [
        EventState.APPLICATIONS_OPEN,
        EventState.APPLICATIONS_CLOSED,
      ],
      [EventState.APPLICATIONS_OPEN]: [
        EventState.APPLICATIONS_CLOSED,
        EventState.SCREENING,
      ],
      [EventState.APPLICATIONS_CLOSED]: [EventState.SCREENING],
      [EventState.SCREENING]: [EventState.ONGOING],
      [EventState.ONGOING]: [EventState.COMPLETED],
      [EventState.COMPLETED]: [EventState.ARCHIVED],
      [EventState.ARCHIVED]: [],
    };

    if (!allowedTransitions[currentState].includes(newState)) {
      throw new BadRequestException(
        `Cannot transition from ${currentState} to ${newState}`,
      );
    }
  }
}
