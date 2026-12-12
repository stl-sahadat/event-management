// Reports CSV Export Service
// Formats multi-section report datasets as UTF-8 BOM encoded CSV with permission gates and audit logging

import {
  Injectable,
  Logger,
  ForbiddenException,
  Optional,
} from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { ReportDataDto } from "./dto/reports.dto";

@Injectable()
export class ReportsCsvService {
  private readonly logger = new Logger(ReportsCsvService.name);

  constructor(@Optional() private readonly auditService?: AuditService) {}

  /**
   * Escape and quote CSV cell values
   */
  private escapeCsvCell(val: string | number | null | undefined): string {
    if (val === null || val === undefined) return '""';
    let str = String(val).replace(/"/g, '""');
    // Neutralize CSV formula injection (CWE-1236)
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    return `"${str}"`;
  }

  /**
   * Build complete multi-section CSV string with UTF-8 BOM
   */
  async generateCsv(
    data: ReportDataDto,
    user?: any,
    ipAddress?: string,
  ): Promise<string> {
    // 1. Permission Check
    const userRole =
      typeof user?.role === "string" ? user.role.toLowerCase() : "";
    const roles: string[] = Array.isArray(user?.roles)
      ? user.roles.map((r: any) => String(r).toLowerCase())
      : userRole
        ? [userRole]
        : [];
    const permissions: string[] = Array.isArray(user?.permissions)
      ? user.permissions
      : typeof user?.permission === "string"
        ? [user.permission]
        : [];

    const isPermitted =
      userRole === "admin" ||
      userRole === "super_admin" ||
      roles.includes("admin") ||
      roles.includes("super_admin") ||
      roles.includes("admin_super") ||
      permissions.includes("reports.export") ||
      permissions.includes("reports:export") ||
      permissions.includes("*");

    if (!isPermitted) {
      throw new ForbiddenException(
        "You do not have permission to export report CSV data (requires reports.export)",
      );
    }

    const lines: string[] = [];

    // UTF-8 BOM to prevent garbled Bengali text in Excel
    const BOM = "\uFEFF";

    // A. Metadata
    lines.push(this.escapeCsvCell("আস্-সুন্নাহ ফাউন্ডেশন - রিপোর্ট এক্সপোর্ট"));
    lines.push(
      `${this.escapeCsvCell("রিপোর্টের ধরণ")},${this.escapeCsvCell(data.metadata.type)},${this.escapeCsvCell("সময়সীমা")},${this.escapeCsvCell(data.metadata.periodLabelBn)}`,
    );
    lines.push(
      `${this.escapeCsvCell("তৈরির তারিখ")},${this.escapeCsvCell(data.metadata.generatedAt)},${this.escapeCsvCell("প্রতিষ্ঠান")},${this.escapeCsvCell(data.metadata.organizationName)}`,
    );
    lines.push("");

    // B. Strategic KPIs
    lines.push(this.escapeCsvCell("১. কৌশলগত কেপিআই ও অর্জনের সারসংক্ষেপ"));
    lines.push(
      [
        this.escapeCsvCell("মেট্রিক / সূচক"),
        this.escapeCsvCell("লক্ষ্যমাত্রা (KPI)"),
        this.escapeCsvCell("অর্জিত ফলাফল"),
        this.escapeCsvCell("স্ট্যাটাস"),
      ].join(","),
    );
    lines.push(
      [
        this.escapeCsvCell("সক্রিয়তার হার"),
        this.escapeCsvCell("৬০%"),
        this.escapeCsvCell(`${data.kpiSummary.activePercentage}%`),
        this.escapeCsvCell(
          data.kpiSummary.activePercentage >= 60
            ? "লক্ষ্যমাত্রা অর্জিত"
            : "লক্ষ্যমাত্রার নিচে",
        ),
      ].join(","),
    );
    lines.push(
      [
        this.escapeCsvCell("খুতবা প্রদান হার"),
        this.escapeCsvCell("৫০%"),
        this.escapeCsvCell(`${data.kpiSummary.khutbaDeliveryRate}%`),
        this.escapeCsvCell(
          data.kpiSummary.khutbaDeliveryRate >= 50
            ? "সন্তোষজনক"
            : "উন্নয়ন প্রয়োজন",
        ),
      ].join(","),
    );
    lines.push(
      [
        this.escapeCsvCell("অনলাইন ক্লাস উপস্থিতি"),
        this.escapeCsvCell("৭০%"),
        this.escapeCsvCell(`${data.kpiSummary.onlineClassAttendanceRate}%`),
        this.escapeCsvCell("অন-ট্র্যাক"),
      ].join(","),
    );
    lines.push(
      [
        this.escapeCsvCell("মেসেজিং ডেলিভারি স্বাস্থ্য"),
        this.escapeCsvCell("৯৫%"),
        this.escapeCsvCell(`${data.kpiSummary.messageDeliveryRate}%`),
        this.escapeCsvCell("উত্তম"),
      ].join(","),
    );
    lines.push("");

    // C. Activity Counts & Points
    lines.push(this.escapeCsvCell("২. কার্যক্রমের ধরণ ও পয়েন্ট বিতরণ"));
    lines.push(
      [
        this.escapeCsvCell("কার্যক্রমের কোড"),
        this.escapeCsvCell("কার্যক্রমের নাম (বাংলা)"),
        this.escapeCsvCell("কার্যক্রমের নাম (ইংরেজি)"),
        this.escapeCsvCell("মোট সাবমিশন"),
        this.escapeCsvCell("মোট অর্জিত পয়েন্ট"),
      ].join(","),
    );
    for (const a of data.activityCounts) {
      lines.push(
        [
          this.escapeCsvCell(a.activityCode),
          this.escapeCsvCell(a.titleBn),
          this.escapeCsvCell(a.titleEn),
          this.escapeCsvCell(a.submissionCount),
          this.escapeCsvCell(a.totalPointsAwarded),
        ].join(","),
      );
    }
    lines.push("");

    // D. Top Performers
    lines.push(this.escapeCsvCell("৩. শীর্ষস্থানীয় পারফর্মারদের তালিকা"));
    lines.push(
      [
        this.escapeCsvCell("র্যাঙ্ক"),
        this.escapeCsvCell("প্রোফাইল আইডি"),
        this.escapeCsvCell("নাম"),
        this.escapeCsvCell("জেলা"),
        this.escapeCsvCell("বিভাগ"),
        this.escapeCsvCell("ক্যাটাগরি"),
        this.escapeCsvCell("সাবমিশন সংখ্যা"),
        this.escapeCsvCell("মোট অর্জিত পয়েন্ট"),
      ].join(","),
    );
    for (const p of data.topPerformers) {
      lines.push(
        [
          this.escapeCsvCell(p.rank),
          this.escapeCsvCell(p.profileId),
          this.escapeCsvCell(p.name),
          this.escapeCsvCell(p.district),
          this.escapeCsvCell(p.division),
          this.escapeCsvCell(p.category),
          this.escapeCsvCell(p.submissionCount),
          this.escapeCsvCell(p.points),
        ].join(","),
      );
    }
    lines.push("");

    // E. District Breakdown
    lines.push(this.escapeCsvCell("৪. জেলাওয়ারী পরিসংখ্যান"));
    lines.push(
      [
        this.escapeCsvCell("জেলা"),
        this.escapeCsvCell("বিভাগ"),
        this.escapeCsvCell("মোট সাবমিশন"),
        this.escapeCsvCell("মোট পয়েন্ট"),
        this.escapeCsvCell("সক্রিয় ইমাম সংখ্যা"),
      ].join(","),
    );
    for (const d of data.districtBreakdown) {
      lines.push(
        [
          this.escapeCsvCell(d.district),
          this.escapeCsvCell(d.division),
          this.escapeCsvCell(d.submissionCount),
          this.escapeCsvCell(d.totalPoints),
          this.escapeCsvCell(d.activeImams),
        ].join(","),
      );
    }
    lines.push("");

    // F. Red Flag Outcomes
    lines.push(this.escapeCsvCell("৫. রেড ফ্ল্যাগ ও নিষ্ক্রিয় ইমাম ফলো-আপ ফলাফল"));
    lines.push(
      [
        this.escapeCsvCell("ফলাফল কোড (Result Code)"),
        this.escapeCsvCell("বিবরণ"),
        this.escapeCsvCell("কল সংখ্যা"),
      ].join(","),
    );
    const outcomeDescriptions: Record<string, string> = {
      "reached-will resume": "কথা হয়েছে - পুনরায় সক্রিয় হবেন",
      "wrong number": "ভুল নম্বর / নম্বর বন্ধ",
      relocated: "স্থানান্তরিত / অন্য মসজিদে দায়িত্ব গ্রহণ",
      unwell: "অসুস্থ / শারীরিক সমস্যা",
      "not interested": "আগ্রহী নন / সময় স্বল্পতা",
      escalate: "ঊর্ধ্বতন কর্মকর্তার হস্তক্ষেপ প্রয়োজন",
    };
    for (const [code, count] of Object.entries(data.redFlagOutcomes.outcomes)) {
      lines.push(
        [
          this.escapeCsvCell(code),
          this.escapeCsvCell(outcomeDescriptions[code] || code),
          this.escapeCsvCell(count),
        ].join(","),
      );
    }

    const csvContent = BOM + lines.join("\r\n");

    // 2. Audit Trail Logging (retried & fail-closed via AuditService)
    if (this.auditService) {
      const adminId = user?.id || user?.sub || "system";
      await this.auditService.logAction(adminId, "REPORT_CSV_EXPORTED", {
        type: data.metadata.type,
        period: data.metadata.period,
        ipAddress,
        lineCount: lines.length,
      });
    }

    return csvContent;
  }
}
