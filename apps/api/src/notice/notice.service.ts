// Module: Notice Service
// Purpose: Manage public notices and administrative notice operations
// Key Features: Published filtering, pagination, server-side HTML sanitization, event-link creation

import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Notice } from "@prisma/client";
import { HtmlSanitizerService } from "../common/html-sanitizer.service";

export interface NoticePaginationOptions {
  page?: number;
  limit?: number;
  search?: string;
  isPublished?: boolean;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class NoticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly htmlSanitizer: HtmlSanitizerService,
  ) {}

  /**
   * Public: Retrieve only published, non-expired notices with pagination
   */
  async findPublished(
    options: NoticePaginationOptions = {},
  ): Promise<PaginatedResult<Notice>> {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 10));
    const skip = (page - 1) * limit;

    const now = new Date();
    const where: any = {
      isPublished: true,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      AND: [
        {
          OR: [{ eventId: null }, { event: { state: { not: "DRAFT" } } }],
        },
      ],
    };

    if (options.search && options.search.trim()) {
      where.AND.push({
        OR: [
          { title: { contains: options.search.trim(), mode: "insensitive" } },
          {
            content: { contains: options.search.trim(), mode: "insensitive" },
          },
        ],
      });
    }

    const [data, total] = await Promise.all([
      this.prisma.notice.findMany({
        where,
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.notice.count({ where }),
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
   * Public: Retrieve a single published, non-expired notice by ID
   */
  async findOnePublished(id: string): Promise<Notice> {
    const notice = await this.prisma.notice.findUnique({
      where: { id },
      include: {
        event: {
          select: { state: true },
        },
      },
    });
    const now = new Date();
    if (
      !notice ||
      !notice.isPublished ||
      (notice.expiresAt && notice.expiresAt <= now) ||
      (notice.event && notice.event.state === "DRAFT")
    ) {
      throw new NotFoundException("নোটিশ পাওয়া যায়নি (Notice not found)");
    }
    return notice;
  }

  /**
   * Admin: Retrieve all notices with pagination and optional search / status filter
   */
  async findAdminAll(
    options: NoticePaginationOptions = {},
  ): Promise<PaginatedResult<Notice>> {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 10));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (options.isPublished !== undefined) {
      where.isPublished = options.isPublished;
    }

    if (options.search && options.search.trim()) {
      where.OR = [
        { title: { contains: options.search.trim(), mode: "insensitive" } },
        { content: { contains: options.search.trim(), mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.notice.findMany({
        where,
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.notice.count({ where }),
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
   * Admin: Retrieve a single notice by ID regardless of publish state
   */
  async findAdminOne(id: string): Promise<Notice> {
    const notice = await this.prisma.notice.findUnique({ where: { id } });
    if (!notice) {
      throw new NotFoundException("নোটিশ পাওয়া যায়নি (Notice not found)");
    }
    return notice;
  }

  /**
   * Admin: Create a notice with server-side rich-text HTML sanitization
   */
  async create(data: {
    title: string;
    content: string;
    isPinned?: boolean;
    isPublished?: boolean;
    expiresAt?: Date | string | null;
    eventId?: string | null;
    link?: string | null;
  }): Promise<Notice> {
    const sanitizedContent = this.htmlSanitizer.sanitize(data.content);
    return this.prisma.notice.create({
      data: {
        title: data.title,
        content: sanitizedContent,
        isPinned: data.isPinned ?? false,
        isPublished: data.isPublished ?? true,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        eventId: data.eventId || null,
        link: data.link || (data.eventId ? `/events/${data.eventId}` : null),
      },
    });
  }

  /**
   * Admin: Update a notice with server-side HTML sanitization
   */
  async update(
    id: string,
    data: Partial<{
      title: string;
      content: string;
      isPinned: boolean;
      isPublished: boolean;
      expiresAt: Date | string | null;
      eventId: string | null;
      link: string | null;
    }>,
  ): Promise<Notice> {
    await this.findAdminOne(id);

    const updateData: any = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.content !== undefined)
      updateData.content = this.htmlSanitizer.sanitize(data.content);
    if (data.isPinned !== undefined) updateData.isPinned = data.isPinned;
    if (data.isPublished !== undefined)
      updateData.isPublished = data.isPublished;
    if (data.expiresAt !== undefined) {
      updateData.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
    }
    if (data.eventId !== undefined) updateData.eventId = data.eventId;
    if (data.link !== undefined) {
      updateData.link = data.link;
    } else if (data.eventId) {
      updateData.link = `/events/${data.eventId}`;
    }

    return this.prisma.notice.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * Admin: Delete a notice
   */
  async delete(id: string): Promise<Notice> {
    await this.findAdminOne(id);
    return this.prisma.notice.delete({ where: { id } });
  }

  /**
   * Automatic: Create a linked notice when an event is published
   */
  async createForPublishedEvent(event: {
    id: string;
    title: string;
  }): Promise<Notice> {
    const existing = await this.prisma.notice.findFirst({
      where: { eventId: event.id },
    });

    if (existing) {
      return existing;
    }

    const title = `নতুন ইভেন্ট: ${event.title}`;
    const rawContent = `<p><strong>${event.title}</strong> সফলভাবে প্রকাশিত হয়েছে। বিস্তারিত বিবরণ দেখতে এবং রেজিস্ট্রেশন করতে ইভেন্ট পাতায় যান।</p>`;
    const content = this.htmlSanitizer.sanitize(rawContent);

    return this.prisma.notice.create({
      data: {
        title,
        content,
        eventId: event.id,
        link: `/events/${event.id}`,
        isPublished: true,
        isPinned: true,
      },
    });
  }

  /**
   * Backward-compatible legacy findAll helper
   */
  async findAll(): Promise<Notice[]> {
    return this.prisma.notice.findMany({
      where: { isPublished: true },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    });
  }
}
