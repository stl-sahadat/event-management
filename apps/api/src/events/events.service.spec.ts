import { Test, TestingModule } from "@nestjs/testing";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { EventsService } from "./events.service";
import { PrismaService } from "../prisma/prisma.service";
import { BadRequestException } from "@nestjs/common";
import { EventState } from "./events.constants";
import { NoticeService } from "../notice/notice.service";
import { AuditService } from "../audit/audit.service";

describe("EventsService State Machine & Business Rules", () => {
  let service: EventsService;
  let prisma: any;
  let noticeService: any;
  let auditService: any;

  beforeEach(async () => {
    noticeService = {
      createForPublishedEvent: vi.fn().mockResolvedValue({ id: "notice-1" }),
    };
    auditService = {
      logAction: vi.fn().mockResolvedValue({ id: "audit-1" }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        {
          provide: PrismaService,
          useValue: {
            event: {
              findUnique: vi.fn(),
              update: vi.fn(),
              create: vi.fn(),
            },
            screeningResult: {
              count: vi.fn().mockResolvedValue(0),
            },
          },
        },
        { provide: NoticeService, useValue: noticeService },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<EventsService>(EventsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("should transition from DRAFT to UPCOMING", async () => {
    const event = { id: "1", title: "Test", state: EventState.DRAFT };
    vi.spyOn(prisma.event, "findUnique").mockResolvedValue(event);
    vi.spyOn(prisma.event, "update").mockResolvedValue({
      ...event,
      state: EventState.UPCOMING,
    });

    const result = await service.transitionState("1", EventState.UPCOMING);
    expect(result.state).toBe(EventState.UPCOMING);
  });

  it("should throw BadRequestException for invalid transition", async () => {
    const event = { id: "1", state: EventState.DRAFT };
    vi.spyOn(prisma.event, "findUnique").mockResolvedValue(event);

    await expect(
      service.transitionState("1", EventState.ONGOING),
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects editing non-report fields on a COMPLETED event, but allows reportText/recordingNotes", async () => {
    const completed = {
      id: "ev-comp",
      title: "Done",
      state: EventState.COMPLETED,
      seats: 50,
    };
    prisma.event.findUnique.mockResolvedValue(completed);
    prisma.event.update.mockResolvedValue({
      ...completed,
      reportText: "Final report",
    });

    await expect(
      service.update("ev-comp", { title: "Mutated Title" } as any, "admin-1"),
    ).rejects.toThrow(BadRequestException);

    const ok = await service.update(
      "ev-comp",
      { reportText: "Final report", recordingNotes: "Notes" },
      "admin-1",
    );
    expect(ok.reportText).toBe("Final report");
    expect(auditService.logAction).toHaveBeenCalled();
  });

  it("rejects reducing seats below accepted applications count", async () => {
    prisma.event.findUnique.mockResolvedValue({
      id: "ev-seats",
      state: EventState.APPLICATIONS_OPEN,
      seats: 20,
    });
    prisma.screeningResult.count.mockResolvedValue(12);

    await expect(
      service.update("ev-seats", { seats: 8 }, "admin-1"),
    ).rejects.toThrow(BadRequestException);
  });

  it("publish is idempotent, respects Asia/Dhaka deadline, and creates Notice once", async () => {
    const futureWinStart = new Date(Date.now() - 3600_000).toISOString();
    const futureWinEnd = new Date(Date.now() + 86400_000).toISOString();
    const draftEvent = {
      id: "ev-pub",
      title: "Publishable",
      state: EventState.DRAFT,
      applicationWindowStart: futureWinStart,
      applicationWindowEnd: futureWinEnd,
    };
    prisma.event.findUnique.mockResolvedValue(draftEvent);
    prisma.event.update.mockResolvedValue({
      ...draftEvent,
      state: EventState.APPLICATIONS_OPEN,
    });

    const first = await service.publish("ev-pub", "admin-1");
    expect(first.state).toBe(EventState.APPLICATIONS_OPEN);
    expect(noticeService.createForPublishedEvent).toHaveBeenCalledTimes(1);

    // Second publish call when already APPLICATIONS_OPEN must succeed idempotently
    prisma.event.findUnique.mockResolvedValue({
      ...draftEvent,
      state: EventState.APPLICATIONS_OPEN,
    });
    const second = await service.publish("ev-pub", "admin-1");
    expect(second.state).toBe(EventState.APPLICATIONS_OPEN);

    // Past deadline in Asia/Dhaka closes applications on publish
    prisma.event.findUnique.mockResolvedValue({
      ...draftEvent,
      state: EventState.DRAFT,
      applicationWindowEnd: new Date(Date.now() - 3600_000).toISOString(),
    });
    prisma.event.update.mockResolvedValue({
      ...draftEvent,
      state: EventState.APPLICATIONS_CLOSED,
    });
    const closed = await service.publish("ev-pub", "admin-1");
    expect(closed.state).toBe(EventState.APPLICATIONS_CLOSED);
  });

  it("supports unpublish to DRAFT and cancel to ARCHIVED, rejecting COMPLETED", async () => {
    prisma.event.findUnique.mockResolvedValue({
      id: "ev-u",
      title: "Live",
      state: EventState.APPLICATIONS_OPEN,
    });
    prisma.event.update.mockResolvedValue({
      id: "ev-u",
      state: EventState.DRAFT,
    });
    const unpub = await service.unpublish("ev-u", "admin-1");
    expect(unpub.state).toBe(EventState.DRAFT);

    prisma.event.findUnique.mockResolvedValue({
      id: "ev-c",
      title: "Live",
      state: EventState.DRAFT,
    });
    prisma.event.update.mockResolvedValue({
      id: "ev-c",
      state: EventState.ARCHIVED,
    });
    const cancelled = await service.cancel("ev-c", "admin-1");
    expect(cancelled.state).toBe(EventState.ARCHIVED);

    prisma.event.findUnique.mockResolvedValue({
      id: "ev-done",
      state: EventState.COMPLETED,
    });
    await expect(service.cancel("ev-done", "admin-1")).rejects.toThrow(
      BadRequestException,
    );
  });
});
