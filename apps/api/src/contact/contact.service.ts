// Module: Contact Service
// Purpose: Manage contact message persistence, inbox triage, and status progression
// Key Features: Validation, ContactMessage table persistence, unread tally, administrative inbox

import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ContactMessage } from "@prisma/client";
import { createContactSchema, CreateContactDto } from "./contact.dto";
import { HtmlSanitizerService } from "../common/html-sanitizer.service";

export interface ContactInboxQueryOptions {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}

export interface PaginatedInboxResult {
  data: ContactMessage[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class ContactService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly htmlSanitizer: HtmlSanitizerService,
  ) {}

  /**
   * Public: Validate and persist incoming contact message to ContactMessage table
   */
  async submitMessage(
    payload: CreateContactDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<{ success: boolean; id: string; message: string }> {
    const parsed = createContactSchema.safeParse(payload);
    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ||
        "অবৈধ তথ্য প্রদান করা হয়েছে (Invalid input)";
      throw new BadRequestException(firstError);
    }

    const { name, email, mobile, subject, message } = parsed.data;

    // Sanitize user message to neutralize any HTML / XSS payloads
    const sanitizedMessage = this.htmlSanitizer.sanitize(message);
    const sanitizedSubject = subject
      ? this.htmlSanitizer.sanitize(subject)
      : null;

    const contactMessage = await this.prisma.contactMessage.create({
      data: {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        mobile: mobile && mobile.trim().length > 0 ? mobile.trim() : null,
        subject: sanitizedSubject || "সাধারণ অনুসন্ধান (General Inquiry)",
        message: sanitizedMessage,
        status: "UNREAD",
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      },
    });

    return {
      success: true,
      id: contactMessage.id,
      message:
        "আপনার বার্তাটি সফলভাবে পাঠানো হয়েছে। আমরা দ্রুত যোগাযোগ করব। (Message sent successfully)",
    };
  }

  /**
   * Admin: List messages with pagination, status filter, and unread count
   */
  async getInbox(
    options: ContactInboxQueryOptions = {},
  ): Promise<PaginatedInboxResult> {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (options.status && options.status !== "ALL") {
      where.status = options.status.toUpperCase();
    }
    if (options.search && options.search.trim()) {
      where.OR = [
        { name: { contains: options.search.trim(), mode: "insensitive" } },
        { email: { contains: options.search.trim(), mode: "insensitive" } },
        { message: { contains: options.search.trim(), mode: "insensitive" } },
        { subject: { contains: options.search.trim(), mode: "insensitive" } },
      ];
    }

    const [data, total, unreadCount] = await Promise.all([
      this.prisma.contactMessage.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.contactMessage.count({ where }),
      this.prisma.contactMessage.count({ where: { status: "UNREAD" } }),
    ]);

    return {
      data,
      total,
      unreadCount,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Admin: Get single message by ID, auto-marking UNREAD as READ
   */
  async getMessage(id: string): Promise<ContactMessage> {
    const message = await this.prisma.contactMessage.findUnique({
      where: { id },
    });
    if (!message) {
      throw new NotFoundException("বার্তা পাওয়া যায়নি (Message not found)");
    }

    if (message.status === "UNREAD") {
      return this.prisma.contactMessage.update({
        where: { id },
        data: { status: "READ" },
      });
    }

    return message;
  }

  /**
   * Admin: Update message status (e.g. READ, UNREAD, REPLIED, ARCHIVED)
   */
  async updateStatus(id: string, status: string): Promise<ContactMessage> {
    await this.getMessage(id);
    return this.prisma.contactMessage.update({
      where: { id },
      data: { status: status.toUpperCase() },
    });
  }

  /**
   * Admin: Delete contact message
   */
  async deleteMessage(id: string): Promise<ContactMessage> {
    await this.getMessage(id);
    return this.prisma.contactMessage.delete({ where: { id } });
  }
}
