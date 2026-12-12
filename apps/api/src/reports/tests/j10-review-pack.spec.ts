import { describe, it, expect, beforeEach, vi } from "vitest";
import { ReviewPackService } from "../review-pack.service";

describe("ReviewPackService - J-10 4-Monthly Automation & Email Dispatch", () => {
  let service: ReviewPackService;
  let mockPrisma: any;
  let mockPointsService: any;
  let mockDataService: any;
  let mockPdfService: any;
  let mockAudit: any;
  let mockNotification: any;

  beforeEach(() => {
    mockPrisma = {
      pointLedger: {
        groupBy: vi.fn().mockResolvedValue([
          { profileId: "prof-1", _sum: { points: 950 }, _count: { id: 35 } },
          { profileId: "prof-2", _sum: { points: 820 }, _count: { id: 30 } },
        ]),
      },
      profile: {
        findMany: vi.fn().mockImplementation((args: any) => {
          if (args.where?.id) {
            return Promise.resolve([
              {
                id: "prof-1",
                name: "মাওলানা আব্দুর রহমান",
                category: "IMAM",
                district: { name: "Cumilla", nameBn: "কুমিল্লা" },
                division: { name: "Chittagong", nameBn: "চট্টগ্রাম" },
              },
              {
                id: "prof-2",
                name: "হাফেজ তানভীর আহমেদ",
                category: "IMAM",
                district: { name: "Dhaka", nameBn: "ঢাকা" },
                division: { name: "Dhaka", nameBn: "ঢাকা" },
              },
            ]);
          }
          if (args.where?.red_flag) {
            return Promise.resolve([
              {
                id: "prof-inactive-1",
                name: "নিষ্ক্রিয় ইমাম সাহেব",
                mobile: "+8801700000000",
                category: "IMAM",
                last_activity_at: new Date("2026-08-01"),
                district: { name: "Sylhet", nameBn: "সিলেট" },
              },
            ]);
          }
          return Promise.resolve([]);
        }),
      },
      reviewPack: {
        create: vi.fn().mockImplementation((args: any) =>
          Promise.resolve({
            id: "pack-101",
            ...args.data,
          }),
        ),
        count: vi.fn().mockResolvedValue(3),
        findMany: vi.fn().mockResolvedValue([]),
      },
      reportEmailSetting: {
        findUnique: vi.fn().mockResolvedValue({
          id: "default",
          recipients: ["leadership@assunnahfoundation.org"],
          monthlyAutoSend: true,
        }),
        create: vi.fn(),
        upsert: vi.fn(),
      },
    };

    mockPointsService = {
      getPeriodicKeys: vi.fn().mockReturnValue({
        monthKey: "2026-11",
        termesterKey: "2026-T3",
        yearKey: 2026,
      }),
      getTermesterLabelBn: vi
        .fn()
        .mockReturnValue("৩য় চতুর্মাস (সেপ্টেম্বর-ডিসেম্বর ২০২৬)"),
    };

    mockDataService = {
      getReportData: vi.fn().mockResolvedValue({
        metadata: {
          type: "MONTHLY",
          period: "2026-11",
          periodLabelBn: "নভেম্বর ২০২৬",
        },
        kpiSummary: { activePercentage: 70 },
      }),
    };

    mockPdfService = {
      generateReportPdf: vi
        .fn()
        .mockResolvedValue(Buffer.from("%PDF-1.4 test buffer")),
    };

    mockAudit = {
      log: vi.fn(),
      logAction: vi.fn(),
    };

    mockNotification = {
      sendEmailWithAttachment: vi.fn().mockResolvedValue({ success: true }),
    };

    service = new ReviewPackService(
      mockPrisma,
      mockPointsService,
      mockDataService,
      mockPdfService,
      mockAudit,
      mockNotification,
    );
  });

  it("should generate 4-monthly J-10 Review Pack with awards candidates and inactive cohort", async () => {
    const pack = await service.generateReviewPack("2026-T3");

    expect(pack.id).toBe("pack-101");
    expect(pack.termesterKey).toBe("2026-T3");
    expect(pack.title).toContain("৩য় চতুর্মাস");

    const awardsCandidates = pack.awardsCandidates as any[];
    const inactiveFollowUp = pack.inactiveFollowUp as any[];

    // Check awards candidates list
    expect(awardsCandidates.length).toBe(2);
    expect(awardsCandidates[0].awardTier).toContain("স্বর্ণ পদক");
    expect(awardsCandidates[0].name).toBe("মাওলানা আব্দুর রহমান");

    // Check inactive follow-up list
    expect(inactiveFollowUp.length).toBe(1);
    expect(inactiveFollowUp[0].profileId).toBe("prof-inactive-1");

    // Check audit log
    expect(mockAudit.logAction).toHaveBeenCalledWith(
      "system",
      "J10_REVIEW_PACK_GENERATED",
      expect.objectContaining({
        termesterKey: "2026-T3",
      }),
    );
  });

  it("should dispatch monthly report email with PDF attachment", async () => {
    const result = await service.dispatchReportEmail(
      {
        type: "MONTHLY",
        period: "2026-11",
        recipients: ["director@assunnahfoundation.org"],
      },
      "admin-1",
    );

    expect(result.success).toBe(true);
    expect(result.recipients).toContain("director@assunnahfoundation.org");
    expect(mockNotification.sendEmailWithAttachment).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ["director@assunnahfoundation.org"],
        subject: expect.stringContaining("নভেম্বর ২০২৬"),
        attachments: expect.arrayContaining([
          expect.objectContaining({
            filename: "as-sunnah-report-2026-11.pdf",
            contentType: "application/pdf",
          }),
        ]),
      }),
    );

    // Audit log
    expect(mockAudit.logAction).toHaveBeenCalledWith(
      "admin-1",
      "REPORT_EMAIL_DISPATCHED",
      expect.objectContaining({
        period: "2026-11",
      }),
    );
  });
});
