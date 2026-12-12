import { Test, TestingModule } from "@nestjs/testing";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { EventsManagementService } from "./events-management.service";
import { ExportService } from "./export.service";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { NotFoundException } from "@nestjs/common";

describe("EventsManagementService & ExportService", () => {
  let mgmtService: EventsManagementService;
  let exportService: ExportService;
  let prisma: any;
  let audit: any;

  beforeEach(async () => {
    prisma = {
      event: {
        findUnique: vi.fn(),
      },
      formDefinition: {
        findUnique: vi.fn(),
      },
      screeningResult: {
        findMany: vi.fn(),
      },
      checkIn: {
        count: vi.fn(),
        findMany: vi.fn(),
      },
      eventInvitation: {
        count: vi.fn(),
        findMany: vi.fn(),
      },
      notificationLog: {
        findMany: vi.fn(),
      },
      contactInquiry: {
        findMany: vi.fn(),
      },
      applicantNote: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
    };

    audit = {
      logAction: vi.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsManagementService,
        ExportService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
      ],
    }).compile();

    mgmtService = module.get<EventsManagementService>(EventsManagementService);
    exportService = module.get<ExportService>(ExportService);
  });

  describe("ExportService", () => {
    it("should generate CSV with UTF-8 BOM prefix and properly escape Bangla text", () => {
      const headers = ["Name", "District"];
      const rows = [
        ["মোঃ হাসান", "ঢাকা"],
        ["রহিম, করিম", "চট্টগ্রাম"],
      ];

      const csv = exportService.generateCsv(headers, rows);
      expect(csv.startsWith("\uFEFF")).toBe(true);
      expect(csv).toContain('"মোঃ হাসান"');
      expect(csv).toContain('"ঢাকা"');
      expect(csv).toContain('"রহিম, করিম"');
    });

    it("should neutralize CSV formula injection characters (=, +, -, @, \\t, \\r)", () => {
      const headers = ["Name", "Payload"];
      const rows = [
        ["=cmd|' /C calc'!A0", "+8801700000000"],
        ["@SUM(1+1)", "-100"],
      ];

      const csv = exportService.generateCsv(headers, rows);
      expect(csv).toContain("\"'=cmd|' /C calc'!A0\"");
      expect(csv).toContain('"\'+8801700000000"');
      expect(csv).toContain('"\'@SUM(1+1)"');
      expect(csv).toContain('"\'-100"');
    });

    it("should generate print-friendly HTML document with Bangla font stack", () => {
      const headers = ["ID", "Name"];
      const rows = [["1", "তানভীর"]];
      const html = exportService.generatePrintableHtml(
        "Applicant Report",
        headers,
        rows,
      );

      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("Noto Sans Bengali");
      expect(html).toContain("Kalpurush");
      expect(html).toContain("তানভীর");
      expect(html).toContain("@media print");
    });
  });

  describe("EventsManagementService.getAnalytics", () => {
    it("should throw NotFoundException if event does not exist", async () => {
      prisma.event.findUnique.mockResolvedValue(null);
      await expect(mgmtService.getAnalytics("invalid-id")).rejects.toThrow(
        NotFoundException,
      );
    });

    it("should calculate analytics, occupancy percentage, and screening pipeline accurately", async () => {
      const mockEvent = {
        id: "ev-1",
        title: "National Tech Summit",
        seats: 200,
        scheduleStart: new Date("2026-12-01"),
      };
      prisma.event.findUnique.mockResolvedValue(mockEvent);

      prisma.formDefinition.findUnique.mockResolvedValue({
        versions: [
          {
            submissions: [
              {
                id: "sub-1",
                createdAt: new Date("2026-11-15T10:00:00Z"),
                profile: {
                  category: "USER",
                  district: { name: "Dhaka", nameBn: "ঢাকা" },
                },
              },
              {
                id: "sub-2",
                createdAt: new Date("2026-11-15T12:00:00Z"),
                profile: {
                  category: "USER",
                  district: { name: "Chittagong", nameBn: "চট্টগ্রাম" },
                },
              },
            ],
          },
        ],
      });

      prisma.screeningResult.findMany.mockResolvedValue([
        { formSubmissionId: "sub-1", outcome: "ELIGIBLE" },
        { formSubmissionId: "sub-2", outcome: "WAITLIST" },
      ]);

      prisma.checkIn.count.mockResolvedValue(50);
      prisma.eventInvitation.count.mockResolvedValue(100);
      prisma.notificationLog.findMany.mockResolvedValue([
        { status: "DELIVERED" },
        { status: "FAILED" },
      ]);

      const analytics = await mgmtService.getAnalytics("ev-1");

      expect(analytics.eventId).toBe("ev-1");
      expect(analytics.totalApplications).toBe(2);
      expect(analytics.seatsFilled).toBe(100);
      expect(analytics.occupancyPercentage).toBe(50.0);
      expect(analytics.screeningResults.eligible).toBe(1);
      expect(analytics.screeningResults.waitlist).toBe(1);
      expect(analytics.screeningResults.pending).toBe(0);
      expect(analytics.districtDistribution.length).toBe(2);
      expect(analytics.messagesDelivery.total).toBe(2);
      expect(analytics.messagesDelivery.delivered).toBe(1);
      expect(analytics.messagesDelivery.failed).toBe(1);
    });
  });

  describe("Exports and Audit Logging", () => {
    it("should generate CSV export and log admin action", async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: "ev-1",
        title: "Tech Event",
      });
      prisma.formDefinition.findUnique.mockResolvedValue({
        versions: [{ submissions: [] }],
      });

      const csv = await mgmtService.exportApplicants(
        "ev-1",
        "csv",
        "admin-user-1",
      );
      expect(csv.startsWith("\uFEFF")).toBe(true);
      expect(audit.logAction).toHaveBeenCalledWith(
        "admin-user-1",
        "EXPORT_APPLICANTS",
        expect.objectContaining({ eventId: "ev-1", format: "csv" }),
      );
    });
  });
});
