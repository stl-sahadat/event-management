// Module: Trainer Service
// Purpose: Provide public and administrative operations for trainers linked to events
// Key Features: Pagination, event relations, soft-delete, photo upload with validation, audit logging

import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { StorageService } from "../common/storage/storage.service";
import { Trainer } from "@prisma/client";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

export interface TrainerPaginationOptions {
  page?: number;
  limit?: number;
  search?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class TrainerService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly storageService?: StorageService,
  ) {}

  /**
   * Public: List active (non-deleted) trainers with pagination and published linked events
   */
  async findPublished(
    options: TrainerPaginationOptions = {},
  ): Promise<PaginatedResult<Trainer>> {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 12));
    const skip = (page - 1) * limit;

    const where: any = { deletedAt: null };
    if (options.search && options.search.trim()) {
      where.OR = [
        { name: { contains: options.search.trim(), mode: "insensitive" } },
        { bio: { contains: options.search.trim(), mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.trainer.findMany({
        where,
        include: {
          events: {
            where: {
              state: {
                not: "DRAFT",
              },
            },
            select: {
              id: true,
              title: true,
              state: true,
              scheduleStart: true,
              venue: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
        skip,
        take: limit,
      }),
      this.prisma.trainer.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Admin: List all active (non-deleted) trainers including all linked events (including drafts)
   */
  async findAllAdmin(
    options: TrainerPaginationOptions = {},
  ): Promise<PaginatedResult<Trainer>> {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 50));
    const skip = (page - 1) * limit;

    const where: any = { deletedAt: null };
    if (options.search && options.search.trim()) {
      where.OR = [
        { name: { contains: options.search.trim(), mode: "insensitive" } },
        { bio: { contains: options.search.trim(), mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.trainer.findMany({
        where,
        include: {
          events: {
            select: {
              id: true,
              title: true,
              state: true,
              scheduleStart: true,
              venue: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.trainer.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Public: Retrieve single active trainer by ID with associated published events
   */
  async findOne(id: string): Promise<Trainer> {
    const trainer = await this.prisma.trainer.findFirst({
      where: { id, deletedAt: null },
      include: {
        events: {
          where: {
            state: { not: "DRAFT" },
          },
          select: {
            id: true,
            title: true,
            state: true,
            scheduleStart: true,
            scheduleEnd: true,
            venue: true,
          },
        },
      },
    });

    if (!trainer) {
      throw new NotFoundException("প্রশিক্ষক পাওয়া যায়নি (Trainer not found)");
    }

    return trainer;
  }

  /**
   * Admin: Upload & sanitize trainer photo (JPEG/PNG/WebP, max 2 MB)
   */
  async uploadPhoto(
    rawData: string,
    actorId = "system",
  ): Promise<{ url: string }> {
    if (!rawData || typeof rawData !== "string") {
      throw new BadRequestException("ছবির ডেটা প্রয়োজন");
    }
    const MAX_BYTES = 2 * 1024 * 1024; // 2 MB limit for trainer profile photos
    const MAX_BASE64_CHARS = Math.ceil((MAX_BYTES * 4) / 3) + 256;
    if (rawData.length > MAX_BASE64_CHARS) {
      throw new BadRequestException(
        "প্রশিক্ষকের ছবির আকার সর্বোচ্চ ২ মেগাবাইট হতে পারবে",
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
        "প্রশিক্ষকের ছবির আকার সর্বোচ্চ ২ মেগাবাইট হতে পারবে",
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
    const storageKey = `trainers/photos/${filename}`;
    const storage = this.storageService || new StorageService();
    await storage.putObject(storageKey, sanitized, mime);

    if (this.auditService) {
      await this.auditService.logAction(actorId, "TRAINER_PHOTO_UPLOADED", {
        entityType: "Trainer",
        filename,
        sizeBytes: sanitized.length,
      });
    }

    return { url: `/api/trainers/photo/${filename}` };
  }

  /**
   * Public: Retrieve uploaded trainer photo
   */
  async getPhotoFile(
    filename: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "");
    if (!safeName || safeName !== filename) {
      throw new NotFoundException("Photo not found");
    }
    const storage = this.storageService || new StorageService();
    const key = `trainers/photos/${safeName}`;
    try {
      const buffer = await storage.getObject(key);
      const ext = safeName.split(".").pop()?.toLowerCase();
      const mimeType =
        ext === "png"
          ? "image/png"
          : ext === "webp"
            ? "image/webp"
            : "image/jpeg";
      return { buffer, mimeType };
    } catch {
      throw new NotFoundException("Photo not found");
    }
  }

  /**
   * Admin: Create a trainer
   */
  async create(
    data: {
      name: string;
      bio?: string;
      photoUrl?: string;
      eventIds?: string[];
    },
    actorId = "system",
  ): Promise<Trainer> {
    const { eventIds, ...rest } = data;
    const created = await this.prisma.trainer.create({
      data: {
        ...rest,
        events:
          eventIds && eventIds.length > 0
            ? { connect: eventIds.map((id) => ({ id })) }
            : undefined,
      },
      include: { events: true },
    });

    if (this.auditService) {
      await this.auditService.logAction(actorId, "TRAINER_CREATED", {
        entityType: "Trainer",
        entityId: created.id,
        name: created.name,
        eventIds: eventIds || [],
      });
    }

    return created;
  }

  /**
   * Admin: Update trainer
   */
  async update(
    id: string,
    data: Partial<{
      name: string;
      bio: string;
      photoUrl: string;
      eventIds: string[];
    }>,
    actorId = "system",
  ): Promise<Trainer> {
    await this.findOne(id);
    const { eventIds, ...rest } = data;

    const updated = await this.prisma.trainer.update({
      where: { id },
      data: {
        ...rest,
        events: eventIds
          ? { set: eventIds.map((eid) => ({ id: eid })) }
          : undefined,
      },
      include: { events: true },
    });

    if (this.auditService) {
      await this.auditService.logAction(actorId, "TRAINER_UPDATED", {
        entityType: "Trainer",
        entityId: id,
        updatedFields: Object.keys(data),
      });
    }

    return updated;
  }

  /**
   * Admin: Soft-delete trainer
   */
  async delete(id: string, actorId = "system"): Promise<Trainer> {
    const existing = await this.findOne(id);
    const deleted = await this.prisma.trainer.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    if (this.auditService) {
      await this.auditService.logAction(actorId, "TRAINER_SOFT_DELETED", {
        entityType: "Trainer",
        entityId: id,
        name: existing.name,
      });
    }

    return deleted;
  }
}
