// Module: Board Report Service
// Purpose: Aggregates cohort retention, district benchmarking, and message timing into an executive board presentation pack
// Key Features: Unified JSON dashboard, high-fidelity printable HTML/PDF, and formula-injection-safe (CWE-1236) CSV export

import { Injectable, Logger } from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import { PrismaService } from "../prisma/prisma.service";
import { escapeHtml } from "../common/security/html-escape.util";
import { resolveChromeExecutablePath } from "../common/utils/chrome-path.util";
import {
  CohortAnalyticsService,
  CohortAnalyticsSummary,
} from "./cohort-analytics.service";
import {
  DistrictComparisonService,
  DistrictComparisonReport,
} from "./district-comparison.service";
import {
  MessageEffectivenessService,
  MessageEffectivenessReport,
} from "./message-effectiveness.service";

const execFileAsync = promisify(execFile);

export interface BoardReportData {
  generatedAt: string;
  reportTitleBn: string;
  executiveSummary: {
    totalTrainees: number;
    overallRetentionRatePercentage: number;
    totalPointsAwarded: number;
    overallMessageDeliveryRatePercentage: number;
    overallClickRatePercentage: number;
    peakSendWindow: string;
    topDistrict: string;
  };
  cohortAnalytics: CohortAnalyticsSummary;
  districtComparison: DistrictComparisonReport;
  messageEffectiveness: MessageEffectivenessReport;
}

@Injectable()
export class BoardReportService {
  private readonly logger = new Logger(BoardReportService.name);
  private readonly chromePath: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cohortService: CohortAnalyticsService,
    private readonly districtService: DistrictComparisonService,
    private readonly messageService: MessageEffectivenessService,
  ) {
    this.chromePath = resolveChromeExecutablePath();
  }

  /**
   * Translates numbers into natural Bengali numerals
   */
  private toBn(val: number | string): string {
    const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    return String(val).replace(/\d/g, (d) => bnDigits[Number(d)] ?? d);
  }

  /**
   * Aggregates complete board intelligence payload
   */
  async getBoardReportData(): Promise<BoardReportData> {
    const [cohortAnalytics, districtComparison, messageEffectiveness] =
      await Promise.all([
        this.cohortService.getCohortAnalytics(),
        this.districtService.getDistrictComparison(),
        this.messageService.getMessageEffectiveness(),
      ]);

    const totalPointsAgg = await this.prisma.pointLedger.aggregate({
      _sum: { points: true },
    });
    const totalPointsAwarded = totalPointsAgg._sum.points || 0;

    const peakSendWindow =
      messageEffectiveness.recommendedWindows[0]?.windowLabel ||
      "সকাল ০৬:০০ - ০৭:০০";
    const topDistrict =
      districtComparison.topPerformingDistricts[0]?.districtName || "ঢাকা";

    return {
      generatedAt: new Date().toISOString(),
      reportTitleBn: `আস্-সুন্নাহ ফাউন্ডেশন • পরিচালনা পর্ষদ কৌশলগত প্রতিবেদন (${this.toBn(new Date().getFullYear())})`,
      executiveSummary: {
        totalTrainees: cohortAnalytics.totalTraineesTracked,
        overallRetentionRatePercentage:
          cohortAnalytics.overallRetentionPercentage,
        totalPointsAwarded,
        overallMessageDeliveryRatePercentage:
          messageEffectiveness.overallDeliveryRatePercentage,
        overallClickRatePercentage:
          messageEffectiveness.overallClickRatePercentage,
        peakSendWindow,
        topDistrict,
      },
      cohortAnalytics,
      districtComparison,
      messageEffectiveness,
    };
  }

  /**
   * Generates a formula-injection-safe (CWE-1236) CSV with UTF-8 BOM
   */
  async exportBoardReportCsv(): Promise<string> {
    const data = await this.getBoardReportData();

    const sanitize = (val: any): string => {
      if (val === null || val === undefined) return '""';
      let str = String(val).replace(/"/g, '""');
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str}"`;
    };

    const lines: string[] = [];

    // Section 1: Executive Summary
    lines.push(
      sanitize(
        "=== আস্-সুন্নাহ ফাউন্ডেশন পরিচালনা পর্ষদ প্রতিবেদন (EXECUTIVE SUMMARY) ===",
      ),
    );
    lines.push(["মেট্রিক", "মান"].map(sanitize).join(","));
    lines.push(
      [
        sanitize("মোট নিবন্ধিত প্রশিক্ষণার্থী"),
        sanitize(data.executiveSummary.totalTrainees),
      ].join(","),
    );
    lines.push(
      [
        sanitize("সামগ্রিক সক্রিয় রিটেনশন হার (%)"),
        sanitize(data.executiveSummary.overallRetentionRatePercentage + "%"),
      ].join(","),
    );
    lines.push(
      [
        sanitize("মোট অর্জিত পয়েন্ট"),
        sanitize(data.executiveSummary.totalPointsAwarded),
      ].join(","),
    );
    lines.push(
      [
        sanitize("বার্তা ডেলিভারি হার (%)"),
        sanitize(
          data.executiveSummary.overallMessageDeliveryRatePercentage + "%",
        ),
      ].join(","),
    );
    lines.push(
      [
        sanitize("বার্তা ক্লিক হার (%)"),
        sanitize(data.executiveSummary.overallClickRatePercentage + "%"),
      ].join(","),
    );
    lines.push(
      [
        sanitize("সেরা বার্তা প্রেরণ উইন্ডো"),
        sanitize(data.executiveSummary.peakSendWindow),
      ].join(","),
    );
    lines.push(
      [
        sanitize("শীর্ষ পারফর্মিং জেলা"),
        sanitize(data.executiveSummary.topDistrict),
      ].join(","),
    );
    lines.push("");

    // Section 2: Cohort Analytics (Retention by Batch)
    lines.push(
      sanitize("=== কোহর্ট রিটেনশন বিশ্লেষণ (COHORT RETENTION BY BATCH) ==="),
    );
    lines.push(
      [
        "ব্যাচের নাম",
        "পিরিয়ড",
        "মোট প্রশিক্ষণার্থী",
        "মাস ১ রিটেনশন (%)",
        "মাস ৩ রিটেনশন (%)",
        "মাস ৬ রিটেনশন (%)",
        "মাস ১২ রিটেনশন (%)",
        "বর্তমান সক্রিয়",
        "ঝুঁকিপূর্ণ",
        "নিষ্ক্রিয়",
        "সক্রিয়তার হার (%)",
        "গড় পয়েন্ট",
      ]
        .map(sanitize)
        .join(","),
    );

    for (const c of data.cohortAnalytics.cohorts) {
      lines.push(
        [
          sanitize(c.cohortName),
          sanitize(c.inductionPeriod),
          sanitize(c.totalEnrolled),
          sanitize(c.retentionMonth1Percentage + "%"),
          sanitize(c.retentionMonth3Percentage + "%"),
          sanitize(c.retentionMonth6Percentage + "%"),
          sanitize(c.retentionMonth12Percentage + "%"),
          sanitize(c.currentActive),
          sanitize(c.currentAtRisk),
          sanitize(c.currentLapsed),
          sanitize(c.activeRatePercentage + "%"),
          sanitize(c.averagePointsPerTrainee),
        ].join(","),
      );
    }
    lines.push("");

    // Section 3: District Comparison
    lines.push(
      sanitize("=== জেলাভিত্তিক পারফরম্যান্স তুলনা (DISTRICT BENCHMARKING) ==="),
    );
    lines.push(
      [
        "র‍্যাঙ্ক",
        "জেলা",
        "বিভাগ",
        "মোট প্রশিক্ষণার্থী",
        "সক্রিয় প্রশিক্ষণার্থী",
        "অংশগ্রহণের হার (%)",
        "মোট পয়েন্ট",
        "গড় পয়েন্ট (সক্রিয়)",
        "খুতবা সংখ্যা",
        "পারফরম্যান্স স্ট্যাটাস",
      ]
        .map(sanitize)
        .join(","),
    );

    for (const d of data.districtComparison.allDistricts) {
      lines.push(
        [
          sanitize(d.rank),
          sanitize(d.districtName),
          sanitize(d.divisionName),
          sanitize(d.totalTrainees),
          sanitize(d.activeTrainees),
          sanitize(d.participationRatePercentage + "%"),
          sanitize(d.totalPoints),
          sanitize(d.averagePointsPerActiveTrainee),
          sanitize(d.khutbaCount),
          sanitize(d.performanceTier),
        ].join(","),
      );
    }
    lines.push("");

    // Section 4: Message Effectiveness & Optimal Send Times
    lines.push(
      sanitize(
        "=== বার্তা কার্যকারিতা ও সেরা প্রেরণ সময় (MESSAGE TIMING EFFECTIVENESS) ===",
      ),
    );
    lines.push(
      [
        "সময় উইন্ডো (ঢাকা সময়)",
        "মোট প্রেরিত",
        "ডেলিভারি সংখ্যা",
        "ক্লিক সংখ্যা",
        "ডেলিভারি হার (%)",
        "ক্লিক হার (%)",
        "কার্যকারিতা স্কোর",
      ]
        .map(sanitize)
        .join(","),
    );

    for (const h of data.messageEffectiveness.hourlyDistribution) {
      lines.push(
        [
          sanitize(h.timeWindowLabel),
          sanitize(h.totalSent),
          sanitize(h.totalDelivered),
          sanitize(h.totalClicked),
          sanitize(h.deliveryRatePercentage + "%"),
          sanitize(h.clickRatePercentage + "%"),
          sanitize(h.score),
        ].join(","),
      );
    }

    return "\uFEFF" + lines.join("\n");
  }

  /**
   * Generates high-fidelity PDF buffer for the Board Report
   */
  async generateBoardReportPdf(): Promise<Buffer> {
    const data = await this.getBoardReportData();

    const html = `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(data.reportTitleBn)}</title>
  <style>
    @page { size: A4; margin: 12mm 15mm; }
    body { font-family: 'Noto Sans Bengali', sans-serif; color: #1e293b; margin: 0; padding: 0; font-size: 11px; }
    .header { border-bottom: 2px solid #0f766e; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
    .title { font-size: 16px; font-weight: bold; color: #0f766e; }
    .meta { font-size: 10px; color: #64748b; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .kpi-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px; text-align: center; }
    .kpi-val { font-size: 16px; font-weight: bold; color: #0f766e; margin-top: 4px; }
    .kpi-label { font-size: 10px; color: #64748b; }
    .section-title { font-size: 12px; font-weight: bold; color: #0f766e; margin: 12px 0 6px 0; border-left: 3px solid #0f766e; padding-left: 6px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; }
    th { background: #f1f5f9; font-weight: bold; color: #334155; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 9px; font-weight: bold; }
    .badge-top { background: #dcfce7; color: #166534; }
    .badge-warn { background: #fef3c7; color: #92400e; }
    .footer { border-top: 1px solid #e2e8f0; padding-top: 6px; margin-top: 16px; font-size: 9px; color: #94a3b8; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">${escapeHtml(data.reportTitleBn)}</div>
      <div class="meta">আস্-সুন্নাহ ফাউন্ডেশন • প্রশিক্ষণ ও মাঠপর্যায় পর্যবেক্ষণ বিভাগ</div>
    </div>
    <div class="meta text-right">
      প্রস্তুতকরণ তারিখ: ${this.toBn(new Date().toLocaleDateString("bn-BD"))}<br>
      গোপনীয় • শুধুমাত্র পরিচালনা পর্ষদ
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">মোট প্রশিক্ষণার্থী</div>
      <div class="kpi-val">${this.toBn(data.executiveSummary.totalTrainees)} জন</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">সক্রিয় রিটেনশন হার</div>
      <div class="kpi-val">${this.toBn(data.executiveSummary.overallRetentionRatePercentage)}%</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">বার্তা ডেলিভারি হার</div>
      <div class="kpi-val">${this.toBn(data.executiveSummary.overallMessageDeliveryRatePercentage)}%</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">সেরা প্রেরণ সময়</div>
      <div class="kpi-val" style="font-size: 12px;">${escapeHtml(data.executiveSummary.peakSendWindow)}</div>
    </div>
  </div>

  <div class="section-title">১. ব্যাচভিত্তিক কোহর্ট রিটেনশন ও স্থায়িত্ব বিশ্লেষণ (Cohort Retention)</div>
  <table>
    <thead>
      <tr>
        <th>ব্যাচের নাম</th>
        <th class="text-center">নিবন্ধিত</th>
        <th class="text-center">১ মাস রিটেনশন</th>
        <th class="text-center">৩ মাস রিটেনশন</th>
        <th class="text-center">৬ মাস রিটেনশন</th>
        <th class="text-center">১২ মাস রিটেনশন</th>
        <th class="text-center">বর্তমান সক্রিয়</th>
        <th class="text-right">গড় পয়েন্ট</th>
      </tr>
    </thead>
    <tbody>
      ${data.cohortAnalytics.cohorts
        .map(
          (c) => `
        <tr>
          <td><strong>${escapeHtml(c.cohortName)}</strong></td>
          <td class="text-center">${this.toBn(c.totalEnrolled)}</td>
          <td class="text-center">${this.toBn(c.retentionMonth1Percentage)}%</td>
          <td class="text-center">${this.toBn(c.retentionMonth3Percentage)}%</td>
          <td class="text-center">${this.toBn(c.retentionMonth6Percentage)}%</td>
          <td class="text-center">${this.toBn(c.retentionMonth12Percentage)}%</td>
          <td class="text-center"><span class="badge badge-top">${this.toBn(c.activeRatePercentage)}%</span></td>
          <td class="text-right">${this.toBn(c.averagePointsPerTrainee)}</td>
        </tr>
      `,
        )
        .join("")}
    </tbody>
  </table>

  <div class="section-title">২. শীর্ষ ও অগ্রাধিকার জেলা পারফরম্যান্স (District Benchmarks)</div>
  <table>
    <thead>
      <tr>
        <th class="text-center">ক্রম</th>
        <th>জেলা</th>
        <th>বিভাগ</th>
        <th class="text-center">মোট ইমাম</th>
        <th class="text-center">সক্রিয় ইমাম</th>
        <th class="text-center">অংশগ্রহণ হার</th>
        <th class="text-right">মোট পয়েন্ট</th>
        <th class="text-center">স্ট্যাটাস</th>
      </tr>
    </thead>
    <tbody>
      ${data.districtComparison.topPerformingDistricts
        .map(
          (d) => `
        <tr>
          <td class="text-center">${this.toBn(d.rank)}</td>
          <td><strong>${escapeHtml(d.districtName)}</strong></td>
          <td>${escapeHtml(d.divisionName)}</td>
          <td class="text-center">${this.toBn(d.totalTrainees)}</td>
          <td class="text-center">${this.toBn(d.activeTrainees)}</td>
          <td class="text-center">${this.toBn(d.participationRatePercentage)}%</td>
          <td class="text-right font-bold">${this.toBn(d.totalPoints)}</td>
          <td class="text-center"><span class="badge badge-top">শীর্ষ জেলা</span></td>
        </tr>
      `,
        )
        .join("")}
    </tbody>
  </table>

  <div class="section-title">৩. বার্তা প্রেরণ কার্যকারিতা ও সেরা সময়সীমা (Optimal Timing)</div>
  <table>
    <thead>
      <tr>
        <th class="text-center">অগ্রাধিকার</th>
        <th>সময়সীমা (বাংলাদেশ মান সময়)</th>
        <th>কৌশলগত বর্ণনা</th>
        <th class="text-center">প্রত্যাশিত ক্লিক হার (CTR)</th>
        <th class="text-center">ডেলিভারি হার</th>
      </tr>
    </thead>
    <tbody>
      ${data.messageEffectiveness.recommendedWindows
        .map(
          (w) => `
        <tr>
          <td class="text-center">${this.toBn(w.rank)}</td>
          <td><strong>${w.windowLabel}</strong></td>
          <td>${w.recommendedDescription}</td>
          <td class="text-center font-bold" style="color: #0f766e;">${this.toBn(w.clickRatePercentage)}%</td>
          <td class="text-center">${this.toBn(w.deliveryRatePercentage)}%</td>
        </tr>
      `,
        )
        .join("")}
    </tbody>
  </table>

  <div class="footer">
    <div>আস্-সুন্নাহ ফাউন্ডেশন • পরিচালনা পর্ষদ পলিসি ডেস্ক</div>
    <div>পৃষ্ঠা ১ / ১ • সিস্টেম জেনারেটেড ডিজিটাল রিপোর্ট</div>
  </div>
</body>
</html>`;

    const tempHtml = path.join(os.tmpdir(), `board_rep_${Date.now()}.html`);
    const tempPdf = path.join(os.tmpdir(), `board_rep_${Date.now()}.pdf`);

    fs.writeFileSync(tempHtml, html, "utf8");

    try {
      await execFileAsync(this.chromePath, [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        `--print-to-pdf=${tempPdf}`,
        tempHtml,
      ]);

      if (fs.existsSync(tempPdf)) {
        const buffer = fs.readFileSync(tempPdf);
        try {
          fs.unlinkSync(tempHtml);
        } catch {}
        try {
          fs.unlinkSync(tempPdf);
        } catch {}
        return buffer;
      }
    } catch (err: any) {
      this.logger.warn(
        `Chrome PDF rendering failed, falling back to HTML buffer: ${err?.message}`,
      );
    }

    try {
      fs.unlinkSync(tempHtml);
    } catch {}
    return Buffer.from(html, "utf8");
  }
}
