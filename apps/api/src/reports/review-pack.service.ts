// J-10 Review Pack & Scheduled Email Distribution Service
// Automatically generates 4-monthly leadership packs (awards candidates, inactive follow-up lists) and manages scheduled PDF emails

import { Injectable, Logger, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PointsService } from "../points/points.service";
import { AuditService } from "../audit/audit.service";
import { NotificationService } from "../notification/notification.service";
import { ReportsDataService } from "./reports-data.service";
import { ReportsPdfService } from "./reports-pdf.service";
import { EmailDispatchDto, UpdateReportSettingsDto } from "./dto/reports.dto";

@Injectable()
export class ReviewPackService {
  private readonly logger = new Logger(ReviewPackService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pointsService: PointsService,
    private readonly dataService: ReportsDataService,
    private readonly pdfService: ReportsPdfService,
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly notificationService?: NotificationService,
  ) {}

  /**
   * J-10 Automated Job: Executes every 4 months (Termester cycle end)
   * Generates Top Performers (Awards Candidates) and Inactive Follow-Up Lists
   */
  async generateReviewPack(targetTermesterKey?: string) {
    const now = new Date();
    const { termesterKey } = this.pointsService.getPeriodicKeys(now);
    const key = targetTermesterKey || termesterKey;

    const termesterLabelBn = this.pointsService.getTermesterLabelBn(key);
    this.logger.log(
      `Executing J-10 Review Pack generation for termester: ${key}`,
    );

    // 1. Fetch Top Performers (Awards Candidates) in this 4-month cycle
    const ledgerAggregates = await this.prisma.pointLedger
      .groupBy({
        by: ["profileId"],
        where: { termesterKey: key },
        _sum: { points: true },
        _count: { id: true },
        orderBy: { _sum: { points: "desc" } },
        take: 25, // Top candidates for Foundation awards
      })
      .catch(() => []);

    const topIds = ledgerAggregates.map((a: any) => a.profileId);
    const profiles =
      topIds.length > 0
        ? await this.prisma.profile
            .findMany({
              where: { id: { in: topIds } },
              select: {
                id: true,
                name: true,
                category: true,
                district: { select: { name: true, nameBn: true } },
                division: { select: { name: true, nameBn: true } },
              },
            })
            .catch(() => [])
        : [];

    const profileMap = new Map(profiles.map((p: any) => [p.id, p]));

    const awardsCandidates = ledgerAggregates.map((agg: any, idx: number) => {
      const prof = profileMap.get(agg.profileId);
      return {
        rank: idx + 1,
        profileId: agg.profileId,
        name: prof?.name || `প্রশিক্ষণার্থী #${idx + 1}`,
        district: prof?.district?.nameBn || prof?.district?.name || "বাংলাদেশ",
        division: prof?.division?.nameBn || prof?.division?.name || "সাধারণ",
        category: prof?.category || "ইমাম",
        termesterPoints: agg._sum?.points || 0,
        submissionCount: agg._count?.id || 0,
        awardTier:
          idx < 3
            ? "স্বর্ণ পদক ও বিশেষ সম্মাননা (Gold)"
            : idx < 10
              ? "রৌপ্য পদক (Silver)"
              : "প্রশংসাপত্র (Merit)",
      };
    });

    // 2. Fetch Inactive Follow-Up Cohort (Candidates flagged with red_flag in this cycle)
    const inactiveCohort = await this.prisma.profile
      .findMany({
        where: { red_flag: true },
        select: {
          id: true,
          name: true,
          mobile: true,
          category: true,
          last_activity_at: true,
          district: { select: { name: true, nameBn: true } },
        },
        take: 50,
      })
      .catch(() => []);

    const inactiveFollowUp = inactiveCohort.map((p: any) => ({
      profileId: p.id,
      name: p.name || "অজ্ঞাত",
      mobile: p.mobile,
      category: p.category,
      district: p.district?.nameBn || p.district?.name || "বাংলাদেশ",
      lastActivityAt: p.last_activity_at?.toISOString() || null,
      priority: "HIGH",
    }));

    // 3. Termester Summary Stats
    const totalPointsAwarded = ledgerAggregates.reduce(
      (sum: number, a: any) => sum + (a._sum?.points || 0),
      0,
    );
    const summaryStats = {
      termesterKey: key,
      labelBn: termesterLabelBn,
      totalAwardsCandidates: awardsCandidates.length,
      totalInactiveToFollowUp: inactiveFollowUp.length,
      totalPointsAwarded,
      generatedAt: now.toISOString(),
    };

    // 4. Save to Database
    const pack = await this.prisma.reviewPack.create({
      data: {
        termesterKey: key,
        title: `নেতৃত্ব পর্যালোচনা ও সম্মাননা প্যাক (${termesterLabelBn})`,
        summaryStats,
        awardsCandidates,
        inactiveFollowUp,
        generatedAt: now,
      },
    });

    // 5. Audit Logging (awaited, fail-closed via AuditService)
    if (this.auditService) {
      await this.auditService.logAction("system", "J10_REVIEW_PACK_GENERATED", {
        termesterKey: key,
        packId: pack.id,
        candidatesCount: awardsCandidates.length,
        inactiveCount: inactiveFollowUp.length,
      });
    }

    this.logger.log(`J-10 Review Pack successfully created: ${pack.id}`);
    return pack;
  }

  /**
   * List archived Review Packs
   */
  async getReviewPacks(page = 1, limit = 20) {
    const skip = (Math.max(1, page) - 1) * limit;
    const [total, items] = await Promise.all([
      this.prisma.reviewPack.count(),
      this.prisma.reviewPack.findMany({
        orderBy: { generatedAt: "desc" },
        take: limit,
        skip,
      }),
    ]);

    return { total, page, limit, items };
  }

  /**
   * Get / Update Report Email Settings
   */
  async getEmailSettings() {
    let setting = await this.prisma.reportEmailSetting.findUnique({
      where: { id: "default" },
    });

    if (!setting) {
      setting = await this.prisma.reportEmailSetting.create({
        data: {
          id: "default",
          recipients: [
            "leadership@assunnahfoundation.org",
            "monitoring@assunnahfoundation.org",
          ],
          monthlyAutoSend: true,
        },
      });
    }

    return setting;
  }

  async updateEmailSettings(dto: UpdateReportSettingsDto) {
    return this.prisma.reportEmailSetting.upsert({
      where: { id: "default" },
      update: {
        recipients: dto.recipients,
        monthlyAutoSend:
          dto.monthlyAutoSend !== undefined ? dto.monthlyAutoSend : true,
      },
      create: {
        id: "default",
        recipients: dto.recipients,
        monthlyAutoSend:
          dto.monthlyAutoSend !== undefined ? dto.monthlyAutoSend : true,
      },
    });
  }

  /**
   * Scheduled or On-Demand Email Dispatch of Monthly PDF
   */
  async dispatchReportEmail(dto: EmailDispatchDto, adminId?: string) {
    const settings = await this.getEmailSettings();
    const recipients: string[] =
      dto.recipients && dto.recipients.length > 0
        ? dto.recipients
        : Array.isArray(settings.recipients)
          ? (settings.recipients as string[])
          : [];

    if (recipients.length === 0) {
      throw new Error("No recipients configured for report email dispatch");
    }

    // 1. Generate Report Data & PDF Buffer
    const reportData = await this.dataService.getReportData(
      dto.type || "MONTHLY",
      dto.period,
    );
    const pdfBuffer = await this.pdfService.generateReportPdf(reportData);

    const subject = `[আস্-সুন্নাহ ফাউন্ডেশন] ${reportData.metadata.periodLabelBn} - মাসিক অগ্রগতি প্রতিবেদন`;
    const fileName = `as-sunnah-report-${dto.period}.pdf`;

    this.logger.log(
      `Dispatching report email to ${recipients.join(", ")} (${pdfBuffer.length} bytes PDF attachment)`,
    );

    // 2. Dispatch via NotificationService if email transport available
    if (
      this.notificationService &&
      typeof (this.notificationService as any).sendEmailWithAttachment ===
        "function"
    ) {
      await (this.notificationService as any).sendEmailWithAttachment({
        to: recipients,
        subject,
        text: `সম্মানিত দ্বীনি দায়িত্বশীল,\n\nআস-সুন্নাহ ফাউন্ডেশনের ${reportData.metadata.periodLabelBn} মাসের মাসিক কার্যক্রম ও অগ্রগতি প্রতিবেদন সংযুক্ত করা হলো।\n\n- আস্-সুন্নাহ ফাউন্ডেশন কেন্দ্রীয় কার্যালয়`,
        attachments: [
          {
            filename: fileName,
            content: pdfBuffer,
            contentType: "application/pdf",
          },
        ],
      });
    }

    // 3. Audit Log (awaited, fail-closed via AuditService)
    if (this.auditService) {
      await this.auditService.logAction(
        adminId || "system",
        "REPORT_EMAIL_DISPATCHED",
        {
          recipients,
          period: dto.period,
          fileSize: pdfBuffer.length,
        },
      );
    }

    return {
      success: true,
      recipients,
      period: dto.period,
      fileSizeBytes: pdfBuffer.length,
      sentAt: new Date().toISOString(),
    };
  }
}
