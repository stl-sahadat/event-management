// Reports PDF Service
// Renders high-fidelity Bangla PDF reports with Noto Sans Bengali font, SVG charts, and headless Chrome vector printing

import { Injectable, Logger } from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import { ReportDataDto } from "./dto/reports.dto";
import { resolveChromeExecutablePath } from "../common/utils/chrome-path.util";

const execFileAsync = promisify(execFile);

export function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

@Injectable()
export class ReportsPdfService {
  private readonly logger = new Logger(ReportsPdfService.name);
  private regularFontBase64: string = "";
  private boldFontBase64: string = "";
  private readonly chromePath: string;

  constructor() {
    this.chromePath = resolveChromeExecutablePath();
    this.loadFonts();
  }

  private loadFonts() {
    try {
      const regularCandidates = [
        path.resolve(process.cwd(), "assets/fonts/NotoSansBengali-Regular.ttf"),
        path.resolve(
          process.cwd(),
          "apps/api/assets/fonts/NotoSansBengali-Regular.ttf",
        ),
        "/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf",
      ];
      const boldCandidates = [
        path.resolve(process.cwd(), "assets/fonts/NotoSansBengali-Bold.ttf"),
        path.resolve(
          process.cwd(),
          "apps/api/assets/fonts/NotoSansBengali-Bold.ttf",
        ),
        "/usr/share/fonts/truetype/noto/NotoSansBengali-Bold.ttf",
      ];

      const reg = regularCandidates.find((p) => fs.existsSync(p));
      const bold = boldCandidates.find((p) => fs.existsSync(p));

      if (reg) this.regularFontBase64 = fs.readFileSync(reg).toString("base64");
      if (bold) this.boldFontBase64 = fs.readFileSync(bold).toString("base64");
    } catch (err: any) {
      this.logger.warn(`Could not load local font files: ${err.message}`);
    }
  }

  /**
   * Convert numbers to Bengali digits
   */
  private bn(val: number | string): string {
    const bengaliDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    return String(val).replace(/\d/g, (d) => bengaliDigits[Number(d)]);
  }

  /**
   * Build complete printable HTML with embedded styles, fonts, and SVG charts
   */
  buildReportHtml(data: ReportDataDto): string {
    const isAnnual = data.metadata.type === "ANNUAL";
    const title = isAnnual
      ? `বার্ষিক কার্যক্রম ও অগ্রগতি প্রতিবেদন (${escapeHtml(data.metadata.period)})`
      : `মাসিক কার্যক্রম ও অগ্রগতি প্রতিবেদন (${escapeHtml(data.metadata.periodLabelBn)})`;

    // Calculate maximum activity count for SVG bar chart scaling
    const maxSubCount = Math.max(
      ...data.activityCounts.map((a) => a.submissionCount),
      1,
    );

    return `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 12mm 10mm;
  }
  ${
    this.regularFontBase64
      ? `@font-face {
          font-family: 'Noto Sans Bengali';
          src: url(data:font/truetype;charset=utf-8;base64,${this.regularFontBase64}) format('truetype');
          font-weight: normal;
          font-style: normal;
        }`
      : ""
  }
  ${
    this.boldFontBase64
      ? `@font-face {
          font-family: 'Noto Sans Bengali';
          src: url(data:font/truetype;charset=utf-8;base64,${this.boldFontBase64}) format('truetype');
          font-weight: bold;
          font-style: normal;
        }`
      : ""
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  body {
    font-family: 'Noto Sans Bengali', 'SolaimanLipi', 'SutonnyMJ', sans-serif;
    color: #1e293b;
    margin: 0;
    padding: 0;
    font-size: 11px;
    line-height: 1.5;
    background: #ffffff;
  }
  .header {
    border-bottom: 2px solid #059669;
    padding-bottom: 10px;
    margin-bottom: 14px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .org-title {
    font-size: 18px;
    font-weight: bold;
    color: #047857;
    margin: 0 0 2px 0;
  }
  .report-title {
    font-size: 14px;
    font-weight: bold;
    color: #0f172a;
    margin: 0;
  }
  .report-meta {
    text-align: right;
    font-size: 10px;
    color: #64748b;
  }

  /* Grid Layouts */
  .grid-2 {
    display: flex;
    gap: 12px;
    margin-bottom: 14px;
  }
  .col-2 {
    flex: 1;
  }

  /* Section Styling */
  .section-title {
    font-size: 12px;
    font-weight: bold;
    color: #065f46;
    border-left: 3px solid #059669;
    padding-left: 6px;
    margin: 12px 0 6px 0;
    text-transform: uppercase;
  }

  /* KPI Cards */
  .kpi-row {
    display: flex;
    gap: 8px;
    margin-bottom: 14px;
  }
  .kpi-card {
    flex: 1;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 8px 10px;
    text-align: center;
  }
  .kpi-val {
    font-size: 16px;
    font-weight: bold;
    color: #0f172a;
    margin: 2px 0;
  }
  .kpi-lbl {
    font-size: 9px;
    color: #64748b;
    font-weight: 500;
  }
  .kpi-badge {
    display: inline-block;
    padding: 1px 5px;
    border-radius: 3px;
    font-size: 8px;
    font-weight: bold;
  }
  .badge-pass { background: #dcfce7; color: #166534; }
  .badge-warn { background: #fee2e2; color: #991b1b; }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 12px;
    font-size: 10px;
  }
  th {
    background: #f1f5f9;
    color: #334155;
    font-weight: bold;
    text-align: left;
    padding: 5px 6px;
    border: 1px solid #cbd5e1;
  }
  td {
    padding: 4px 6px;
    border: 1px solid #e2e8f0;
    color: #1e293b;
  }
  tr:nth-child(even) {
    background: #f8fafc;
  }
  .text-right { text-align: right; }
  .text-center { text-align: center; }

  /* Charts */
  .chart-box {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 10px;
    margin-bottom: 12px;
  }
  .bar-row {
    display: flex;
    align-items: center;
    margin-bottom: 5px;
    font-size: 9.5px;
  }
  .bar-lbl {
    width: 32%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bar-container {
    flex: 1;
    background: #e2e8f0;
    height: 12px;
    border-radius: 3px;
    overflow: hidden;
    margin: 0 8px;
  }
  .bar-fill {
    background: #10b981;
    height: 100%;
    border-radius: 3px;
  }
  .bar-val {
    width: 12%;
    text-align: right;
    font-weight: bold;
  }

  /* Footer */
  .footer {
    border-top: 1px solid #cbd5e1;
    padding-top: 6px;
    margin-top: 14px;
    display: flex;
    justify-content: space-between;
    font-size: 8.5px;
    color: #94a3b8;
  }
</style>
</head>
<body>
  <!-- Header -->
  <div class="header">
    <div>
      <div class="org-title">★ আস্-সুন্নাহ ফাউন্ডেশন</div>
      <div class="report-title">${escapeHtml(title)}</div>
    </div>
    <div class="report-meta">
      <div>সময়সীমা: <strong>${escapeHtml(data.metadata.periodLabelBn)}</strong></div>
      <div>রিপোর্ট তৈরির তারিখ: ${this.bn(new Date().toLocaleDateString("bn-BD"))}</div>
      <div>স্বত্বাধিকার: কেন্দ্রীয় কার্যালয়, ঢাকা</div>
    </div>
  </div>

  <!-- 1. Executive KPI Summary -->
  <div class="section-title">১. কৌশলগত কেপিআই ও অর্জনের সারসংক্ষেপ</div>
  <div class="kpi-row">
    <div class="kpi-card">
      <div class="kpi-lbl">সক্রিয়তার হার (KPI ৬০%)</div>
      <div class="kpi-val">${this.bn(data.kpiSummary.activePercentage)}%</div>
      <span class="kpi-badge ${data.kpiSummary.activePercentage >= 60 ? "badge-pass" : "badge-warn"}">
        ${data.kpiSummary.activePercentage >= 60 ? "লক্ষ্যমাত্রা অর্জিত" : "লক্ষ্যমাত্রার নিচে"}
      </span>
    </div>
    <div class="kpi-card">
      <div class="kpi-lbl">খুতবা প্রদান হার (KPI ৫০%)</div>
      <div class="kpi-val">${this.bn(data.kpiSummary.khutbaDeliveryRate)}%</div>
      <span class="kpi-badge ${data.kpiSummary.khutbaDeliveryRate >= 50 ? "badge-pass" : "badge-warn"}">
        ${data.kpiSummary.khutbaDeliveryRate >= 50 ? "সন্তোষজনক" : "উন্নয়ন প্রয়োজন"}
      </span>
    </div>
    <div class="kpi-card">
      <div class="kpi-lbl">অনলাইন ক্লাস উপস্থিতি</div>
      <div class="kpi-val">${this.bn(data.kpiSummary.onlineClassAttendanceRate)}%</div>
      <div class="kpi-lbl">গড় উপস্থিতি হার</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-lbl">মেসেজিং স্বাস্থ্য ও ডেলিভারি</div>
      <div class="kpi-val">${this.bn(data.kpiSummary.messageDeliveryRate)}%</div>
      <div class="kpi-lbl">সারাদেশে সফল প্রেরণ</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-lbl">মোট সক্রিয় সদস্য</div>
      <div class="kpi-val">${this.bn(data.kpiSummary.activeProfiles)} জন</div>
      <div class="kpi-lbl">মোট: ${this.bn(data.kpiSummary.totalProfiles)} জন</div>
    </div>
  </div>

  <!-- 2. Activity Breakdown & Charts -->
  <div class="section-title">২. কার্যক্রমের ধরণ ও পয়েন্ট বিতরণ (Activity Distribution)</div>
  <div class="grid-2">
    <div class="col-2">
      <table>
        <thead>
          <tr>
            <th>কার্যক্রমের নাম</th>
            <th class="text-right">জমা সংখ্যা</th>
            <th class="text-right">অর্জিত পয়েন্ট</th>
          </tr>
        </thead>
        <tbody>
          ${data.activityCounts
            .map(
              (a) => `<tr>
                <td>${escapeHtml(a.titleBn)}</td>
                <td class="text-right font-bold">${this.bn(a.submissionCount)} টি</td>
                <td class="text-right font-bold" style="color: #059669;">${this.bn(a.totalPointsAwarded)}</td>
              </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>

    <div class="col-2">
      <div class="chart-box">
        <div style="font-weight: bold; margin-bottom: 6px; font-size: 10px; color: #334155;">
          কার্যক্রমের তুলনামূলক চিত্র
        </div>
        ${data.activityCounts
          .map((a) => {
            const pct = Math.round((a.submissionCount / maxSubCount) * 100);
            return `<div class="bar-row">
              <span class="bar-lbl" title="${escapeHtml(a.titleBn)}">${escapeHtml(a.titleBn.slice(0, 18))}</span>
              <div class="bar-container">
                <div class="bar-fill" style="width: ${pct}%;"></div>
              </div>
              <span class="bar-val">${this.bn(a.submissionCount)}</span>
            </div>`;
          })
          .join("")}
      </div>
    </div>
  </div>

  <!-- 3. Top Performers -->
  <div class="section-title">৩. শীর্ষস্থানীয় পারফর্মারদের তালিকা (Top Performers)</div>
  <table>
    <thead>
      <tr>
        <th class="text-center" style="width: 40px;">র্যাঙ্ক</th>
        <th>নাম</th>
        <th>জেলা ও বিভাগ</th>
        <th>ক্যাটাগরি</th>
        <th class="text-right">কার্যক্রম সংখ্যা</th>
        <th class="text-right">মোট পয়েন্ট</th>
      </tr>
    </thead>
    <tbody>
      ${data.topPerformers
        .slice(0, 8)
        .map(
          (p) => `<tr>
            <td class="text-center font-bold">#${this.bn(p.rank)}</td>
            <td class="font-bold">${escapeHtml(p.name)}</td>
            <td>${escapeHtml(p.district)}, ${escapeHtml(p.division)}</td>
            <td>${escapeHtml(p.category)}</td>
            <td class="text-right">${this.bn(p.submissionCount)} টি</td>
            <td class="text-right font-bold" style="color: #059669;">${this.bn(p.points)}</td>
          </tr>`,
        )
        .join("")}
    </tbody>
  </table>

  <!-- 4. District Breakdown & Red Flags -->
  <div class="grid-2">
    <div class="col-2">
      <div class="section-title">৪. জেলাওয়ারী অগ্রগতি (শীর্ষ জেলাসমূহ)</div>
      <table>
        <thead>
          <tr>
            <th>জেলা</th>
            <th>বিভাগ</th>
            <th class="text-right">সাবমিশন</th>
            <th class="text-right">পয়েন্ট</th>
          </tr>
        </thead>
        <tbody>
          ${data.districtBreakdown
            .slice(0, 6)
            .map(
              (d) => `<tr>
                <td class="font-bold">${escapeHtml(d.district)}</td>
                <td>${escapeHtml(d.division)}</td>
                <td class="text-right">${this.bn(d.submissionCount)}</td>
                <td class="text-right font-bold" style="color: #059669;">${this.bn(d.totalPoints)}</td>
              </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>

    <div class="col-2">
      <div class="section-title">৫. রেড ফ্ল্যাগ ও নিষ্ক্রিয় ইমাম ফলো-আপ ফলাফল</div>
      <div class="chart-box">
        <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
          <span>মোট ফ্ল্যাগপ্রাপ্ত: <strong>${this.bn(data.redFlagOutcomes.totalFlagged)} জন</strong></span>
          <span>সম্পন্ন কল: <strong>${this.bn(data.redFlagOutcomes.totalCallsLogged)} টি</strong></span>
        </div>
        <table>
          <tbody>
            <tr>
              <td>কথা হয়েছে - পুনরায় সক্রিয় হবেন</td>
              <td class="text-right font-bold" style="color: #059669;">${this.bn(data.redFlagOutcomes.outcomes["reached-will resume"] || 0)}</td>
            </tr>
            <tr>
              <td>ভুল নম্বর / নম্বর বন্ধ</td>
              <td class="text-right font-bold" style="color: #dc2626;">${this.bn(data.redFlagOutcomes.outcomes["wrong number"] || 0)}</td>
            </tr>
            <tr>
              <td>স্থানান্তরিত / অন্য মসজিদে দায়িত্ব গ্রহণ</td>
              <td class="text-right font-bold">${this.bn(data.redFlagOutcomes.outcomes["relocated"] || 0)}</td>
            </tr>
            <tr>
              <td>অসুস্থ / শারীরিক সমস্যা</td>
              <td class="text-right font-bold">${this.bn(data.redFlagOutcomes.outcomes["unwell"] || 0)}</td>
            </tr>
            <tr>
              <td>আগ্রহী নন / সময় স্বল্পতা</td>
              <td class="text-right font-bold">${this.bn(data.redFlagOutcomes.outcomes["not interested"] || 0)}</td>
            </tr>
            <tr>
              <td>ঊর্ধ্বতন কর্মকর্তার হস্তক্ষেপ (Escalate)</td>
              <td class="text-right font-bold" style="color: #7c3aed;">${this.bn(data.redFlagOutcomes.outcomes["escalate"] || 0)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- Footer -->
  <div class="footer">
    <div>আস্-সুন্নাহ ফাউন্ডেশন • প্রশিক্ষণ ও মাঠপর্যায় মনিটরিং বিভাগ</div>
    <div>গোপনীয় ও দাপ্তরিক ব্যবহারের জন্য নির্ধারিত</div>
  </div>
</body>
</html>`;
  }

  /**
   * Generates PDF binary Buffer from ReportDataDto using headless Chrome
   */
  async generateReportPdf(data: ReportDataDto): Promise<Buffer> {
    const html = this.buildReportHtml(data);
    const tempHtml = path.join(
      os.tmpdir(),
      `rep_${data.metadata.type}_${Date.now()}.html`,
    );
    const tempPdf = path.join(
      os.tmpdir(),
      `rep_${data.metadata.type}_${Date.now()}.pdf`,
    );

    fs.writeFileSync(tempHtml, html, "utf8");

    try {
      const startTime = Date.now();
      await execFileAsync(this.chromePath, [
        "--headless",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        `--print-to-pdf=${tempPdf}`,
        tempHtml,
      ]);

      const buffer = fs.readFileSync(tempPdf);
      const durationMs = Date.now() - startTime;
      this.logger.log(
        `Generated ${data.metadata.type} PDF for period ${data.metadata.period} in ${durationMs}ms (${buffer.length} bytes)`,
      );

      return buffer;
    } catch (err: any) {
      this.logger.error(
        `Failed to generate report PDF via Chrome: ${err.message}`,
      );
      throw err;
    } finally {
      try {
        if (fs.existsSync(tempHtml)) fs.unlinkSync(tempHtml);
        if (fs.existsSync(tempPdf)) fs.unlinkSync(tempPdf);
      } catch {}
    }
  }
}
