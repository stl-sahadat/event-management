// Test: CMS Features & Security Boundary Verification Suite
// Purpose: Verify public and admin CMS operations, event publication notice trigger,
//          unpublished content isolation, contact message persistence, and server-side XSS neutralization.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException, BadRequestException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ArticleStatus } from "@prisma/client";
import { EventState } from "../../events/events.constants";
import { NoticeService } from "../../notice/notice.service";
import { ArticleService } from "../../article/article.service";
import { ContactService } from "../../contact/contact.service";
import { EventsService } from "../../events/events.service";
import { GalleryService } from "../../gallery/gallery.service";
import { RolesGuard } from "../../auth/roles.guard";
import { HtmlSanitizerService } from "../html-sanitizer.service";
import { PrismaService } from "../../prisma/prisma.service";

describe("CMS Features & Security Suite", () => {
  let noticeService: NoticeService;
  let articleService: ArticleService;
  let contactService: ContactService;
  let eventsService: EventsService;
  let galleryService: GalleryService;
  let rolesGuard: RolesGuard;
  let htmlSanitizer: HtmlSanitizerService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      notice: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      article: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      contactMessage: {
        create: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      event: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn(),
      },
      trainer: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
      },
      album: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        Reflector,
        RolesGuard,
        HtmlSanitizerService,
        NoticeService,
        ArticleService,
        ContactService,
        EventsService,
        GalleryService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    noticeService = module.get<NoticeService>(NoticeService);
    articleService = module.get<ArticleService>(ArticleService);
    contactService = module.get<ContactService>(ContactService);
    eventsService = module.get<EventsService>(EventsService);
    galleryService = module.get<GalleryService>(GalleryService);
    rolesGuard = module.get<RolesGuard>(RolesGuard);
    htmlSanitizer = module.get<HtmlSanitizerService>(HtmlSanitizerService);
  });

  describe("1. Server-Side Rich-Text HTML Sanitization (XSS Neutralization)", () => {
    it("should strip script tags and inline executable javascript", () => {
      const maliciousPayload =
        '<p>সাধারণ লেখা <script>alert("XSS Attack!");</script> আরো লেখা</p>';
      const cleaned = htmlSanitizer.sanitize(maliciousPayload);

      expect(cleaned).not.toContain("<script>");
      expect(cleaned).not.toContain("alert");
      expect(cleaned).toContain("<p>সাধারণ লেখা  আরো লেখা</p>");
    });

    it("should strip dangerous event handlers like onerror and onload", () => {
      const payload =
        '<img src="invalid-image" onerror="alert(\'pwned\')" alt="Test" />';
      const cleaned = htmlSanitizer.sanitize(payload);

      expect(cleaned).not.toContain("onerror");
      expect(cleaned).not.toContain("alert");
      expect(cleaned).toContain('alt="Test"');
    });

    it("should strip javascript: pseudo-protocol in links while preserving valid http/https URLs", () => {
      const payload =
        '<a href="javascript:evilCode()">ক্ষতিকর লিংক</a> এবং <a href="https://assunnah.org">নিরাপদ লিংক</a>';
      const cleaned = htmlSanitizer.sanitize(payload);

      expect(cleaned).not.toContain("javascript:");
      expect(cleaned).not.toContain("evilCode");
      expect(cleaned).toContain('href="https://assunnah.org"');
      expect(cleaned).toContain("ক্ষতিকর লিংক");
    });

    it("should strip data: scheme from images to neutralize SVG/data-URI embedded scripts", () => {
      const payload =
        '<img src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxzY3JpcHQ+YWxlcnQoMSk8L3NjcmlwdD48L3N2Zz4=" alt="Malicious SVG" /> এবং <img src="https://example.com/valid.jpg" alt="Valid Image" />';
      const cleaned = htmlSanitizer.sanitize(payload);

      expect(cleaned).not.toContain("data:");
      expect(cleaned).toContain('src="https://example.com/valid.jpg"');
    });

    it("should neutralize XSS payload when saving an article or notice", async () => {
      const maliciousBlog = {
        title: "প্রযুক্তি ও নিরাপত্তা",
        content:
          '<h1>শিরোনাম</h1><script>document.cookie</script><p onerror="steal()">বিস্তারিত</p>',
        category: "নিরাপত্তা",
      };

      prisma.article.create.mockImplementation((args: any) =>
        Promise.resolve({ id: "art-1", ...args.data }),
      );

      const saved = await articleService.create(maliciousBlog);
      expect(saved.content).not.toContain("<script>");
      expect(saved.content).not.toContain("document.cookie");
      expect(saved.content).not.toContain("onerror");
      expect(saved.content).toContain("<h1>শিরোনাম</h1>");
      expect(saved.content).toContain("<p>বিস্তারিত</p>");
    });
  });

  describe("2. Event Publication Notice Automation", () => {
    it("should automatically create a notice linked to event page when event transitions from DRAFT to UPCOMING", async () => {
      const event = {
        id: "evt-101",
        title: "হিফজ প্রতিযোগিতা ২০২৬",
        state: EventState.DRAFT,
      };
      prisma.event.findUnique.mockResolvedValue(event);
      prisma.event.update.mockResolvedValue({
        ...event,
        state: EventState.UPCOMING,
      });
      prisma.notice.findFirst.mockResolvedValue(null);
      prisma.notice.create.mockResolvedValue({
        id: "notice-1",
        title: "নতুন ইভেন্ট: হিফজ প্রতিযোগিতা ২০২৬",
        eventId: "evt-101",
        link: "/events/evt-101",
        isPublished: true,
      });

      const spyNotice = vi.spyOn(noticeService, "createForPublishedEvent");

      await eventsService.transitionState("evt-101", EventState.UPCOMING);

      expect(spyNotice).toHaveBeenCalledWith({
        id: "evt-101",
        title: "হিফজ প্রতিযোগিতা ২০২৬",
      });
      expect(prisma.notice.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            eventId: "evt-101",
            link: "/events/evt-101",
            isPublished: true,
          }),
        }),
      );
    });

    it("should not duplicate notice if one already exists for the event", async () => {
      prisma.notice.findFirst.mockResolvedValue({
        id: "notice-existing",
        eventId: "evt-101",
        title: "বিদ্যমান নোটিশ",
      });

      const result = await noticeService.createForPublishedEvent({
        id: "evt-101",
        title: "হিফজ প্রতিযোগিতা ২০২৬",
      });

      expect(result.id).toBe("notice-existing");
      expect(prisma.notice.create).not.toHaveBeenCalled();
    });
  });

  describe("3. Public Read Isolation: Unpublished Content Is Not Public", () => {
    it("should return only published articles in public findPublished and exclude drafts", async () => {
      prisma.article.findMany.mockResolvedValue([
        { id: "1", title: "প্রকাশিত নিবন্ধ", status: ArticleStatus.PUBLISHED },
      ]);
      prisma.article.count.mockResolvedValue(1);

      const result = await articleService.findPublished({ page: 1, limit: 10 });

      expect(prisma.article.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: ArticleStatus.PUBLISHED,
          }),
        }),
      );
      expect(result.data.length).toBe(1);
    });

    it("should reject public detail request for a DRAFT article with 404 NotFound", async () => {
      prisma.article.findUnique.mockResolvedValue({
        id: "draft-1",
        title: "খসড়া নিবন্ধ",
        status: ArticleStatus.DRAFT,
      });

      await expect(articleService.findOnePublished("draft-1")).rejects.toThrow(
        NotFoundException,
      );
    });

    it("should return only published, non-expired notices in public notice search", async () => {
      prisma.notice.findMany.mockResolvedValue([
        {
          id: "n-1",
          title: "জরুরী বিজ্ঞপ্তি",
          isPublished: true,
          expiresAt: null,
        },
      ]);
      prisma.notice.count.mockResolvedValue(1);

      await noticeService.findPublished({ page: 1, limit: 10 });

      expect(prisma.notice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            isPublished: true,
          }),
        }),
      );
    });

    it("should reject public detail request for an unpublished notice with 404 NotFound", async () => {
      prisma.notice.findUnique.mockResolvedValue({
        id: "n-unpub",
        title: "খসড়া নোটিশ",
        isPublished: false,
      });

      await expect(noticeService.findOnePublished("n-unpub")).rejects.toThrow(
        NotFoundException,
      );
    });

    it("should reject public detail request for an expired notice with 404 NotFound", async () => {
      const pastDate = new Date(Date.now() - 24 * 3600 * 1000);
      prisma.notice.findUnique.mockResolvedValue({
        id: "n-expired",
        title: "মেয়াদোত্তীর্ণ নোটিশ",
        isPublished: true,
        expiresAt: pastDate,
      });

      await expect(noticeService.findOnePublished("n-expired")).rejects.toThrow(
        NotFoundException,
      );
    });

    it("should reject public detail request for a notice linked to a DRAFT event with 404 NotFound", async () => {
      prisma.notice.findUnique.mockResolvedValue({
        id: "n-draft-event",
        title: "ড্রাফট ইভেন্টের নোটিশ",
        isPublished: true,
        eventId: "evt-draft",
        event: { state: "DRAFT" },
      });

      await expect(
        noticeService.findOnePublished("n-draft-event"),
      ).rejects.toThrow(NotFoundException);
    });

    it("should isolate gallery albums linked to DRAFT events from public read APIs", async () => {
      // 1. findAlbums with isPublic: true must include condition OR: [{ eventId: null }, { event: { state: { not: "DRAFT" } } }]
      prisma.album.findMany.mockResolvedValue([]);
      prisma.album.count.mockResolvedValue(0);

      await galleryService.findAlbums({ page: 1, limit: 12, isPublic: true });

      expect(prisma.album.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [{ eventId: null }, { event: { state: { not: "DRAFT" } } }],
          }),
        }),
      );

      // 2. findAlbum detail with isPublic: true must reject album linked to DRAFT event
      prisma.album.findUnique.mockResolvedValue({
        id: "album-draft-evt",
        title: "খসড়া ইভেন্টের ছবি",
        event: { id: "evt-draft", state: "DRAFT" },
        photos: [],
      });

      await expect(
        galleryService.findAlbum("album-draft-evt", true),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("4. Contact Form Validation & Persistence", () => {
    it("should validate and persist valid contact message into ContactMessage table with UNREAD status", async () => {
      const validPayload = {
        name: "আব্দুর রহমান",
        email: "rahman@example.com",
        mobile: "01711122233",
        subject: "অনুসন্ধান",
        message: "আস-সালামু আলাইকুম, আমি পরবর্তী ইভেন্টে অংশগ্রহণ করতে আগ্রহী।",
      };

      prisma.contactMessage.create.mockResolvedValue({
        id: "msg-01",
        ...validPayload,
        status: "UNREAD",
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const response = await contactService.submitMessage(validPayload, {
        ipAddress: "192.168.1.100",
        userAgent: "Mozilla/5.0 TestBrowser",
      });

      expect(response.success).toBe(true);
      expect(response.id).toBe("msg-01");
      expect(prisma.contactMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: "আব্দুর রহমান",
          email: "rahman@example.com",
          status: "UNREAD",
          ipAddress: "192.168.1.100",
        }),
      });
    });

    it("should reject contact submission with invalid email format", async () => {
      const invalidPayload = {
        name: "আব্দুর রহমান",
        email: "invalid-email-address",
        message: "আস-সালামু আলাইকুম, বিস্তারিত জানতে চাই।",
      };

      await expect(
        contactService.submitMessage(invalidPayload as any),
      ).rejects.toThrow(BadRequestException);
    });

    it("should reject contact submission with short message (< 10 chars)", async () => {
      const invalidPayload = {
        name: "আব্দুর রহমান",
        email: "rahman@example.com",
        message: "হাই",
      };

      await expect(
        contactService.submitMessage(invalidPayload as any),
      ).rejects.toThrow(BadRequestException);
    });

    it("should sanitize HTML in contact message to prevent stored XSS in admin inbox", async () => {
      const xssPayload = {
        name: "হ্যাকার",
        email: "attacker@example.com",
        subject: "<script>alert(1)</script>বিষয়",
        message:
          "হ্যালো <img src=x onerror=alert(document.cookie)> বিস্তারিত তথ্য।",
      };

      prisma.contactMessage.create.mockImplementation((args: any) =>
        Promise.resolve({ id: "msg-xss", ...args.data }),
      );

      await contactService.submitMessage(xssPayload);

      expect(prisma.contactMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          subject: "বিষয়",
          message: expect.not.stringContaining("onerror"),
        }),
      });
    });

    it("should allow admin to retrieve inbox, view message and update status", async () => {
      prisma.contactMessage.findMany.mockResolvedValue([
        { id: "m1", name: "কামাল", status: "UNREAD" },
      ]);
      prisma.contactMessage.count.mockResolvedValue(1);

      const inbox = await contactService.getInbox({
        page: 1,
        limit: 10,
        status: "UNREAD",
      });
      expect(inbox.data.length).toBe(1);

      prisma.contactMessage.findUnique.mockResolvedValue({
        id: "m1",
        status: "UNREAD",
      });
      prisma.contactMessage.update.mockResolvedValue({
        id: "m1",
        status: "READ",
      });

      const msg = await contactService.getMessage("m1");
      expect(msg.status).toBe("READ");
    });
  });

  describe("5. Role-Based Access Control for Content Editors", () => {
    it("should allow a user with role 'editor' to access routes protected by @Roles('admin', 'editor')", () => {
      const mockContext = {
        getHandler: vi.fn(),
        getClass: vi.fn(),
        switchToHttp: () => ({
          getRequest: () => ({
            user: { userId: "user-editor", role: "editor" },
          }),
        }),
      } as any;

      const reflector = (rolesGuard as any).reflector;
      vi.spyOn(reflector, "getAllAndOverride").mockReturnValue([
        "admin",
        "editor",
      ]);

      const canActivate = rolesGuard.canActivate(mockContext);
      expect(canActivate).toBe(true);
    });

    it("should reject a trainee role even if accessing protected CMS admin routes", () => {
      const mockContext = {
        getHandler: vi.fn(),
        getClass: vi.fn(),
        switchToHttp: () => ({
          getRequest: () => ({
            user: { userId: "user-trainee", role: "trainee" },
          }),
        }),
      } as any;

      const reflector = (rolesGuard as any).reflector;
      vi.spyOn(reflector, "getAllAndOverride").mockReturnValue([
        "admin",
        "editor",
      ]);

      const canActivate = rolesGuard.canActivate(mockContext);
      expect(canActivate).toBe(false);
    });
  });
});
