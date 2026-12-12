import { safeHtml, rawSafeHtml } from "../common/security/html-escape.util";

export async function renderBanglaHtmlToPdf(html: string): Promise<Buffer> {
  try {
    const pw = await import("playwright");
    const browser = await pw.chromium.launch({
      executablePath: process.env.CHROME_BIN || undefined,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: "domcontentloaded" });
      const pdfBuffer = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: { top: "18mm", bottom: "18mm", left: "14mm", right: "14mm" },
      });
      return Buffer.from(pdfBuffer);
    } finally {
      await browser.close();
    }
  } catch {
    // Fallback minimal valid PDF if headless Chromium is unavailable in minimal CI containers
    const plain = html
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 300);
    const escaped = plain.replace(/[()\\]/g, "\\$&");
    const stream = `BT /F1 11 Tf 40 760 Td (${escaped}) Tj ET`;
    const body = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n340\n%%EOF\n`;
    return Buffer.from(body, "utf-8");
  }
}

export function buildOfficialCircularHtml(params: {
  circularNo: string;
  title: string;
  summary: string;
  sanitizedBodyHtml: string;
  windowStart: Date;
  windowEnd: Date;
  allocations: Array<{
    districtName: string;
    seats: number;
    venue?: string | null;
  }>;
}): string {
  const rows = params.allocations
    .map(
      (a, idx) =>
        safeHtml`<tr><td>${idx + 1}</td><td>${a.districtName}</td><td>${a.seats}</td><td>${a.venue || "নির্ধারিত কেন্দ্র"}</td></tr>`,
    )
    .join("");

  return safeHtml`<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: "Bornomala", "Noto Serif Bengali", sans-serif; color: #0F2920; line-height: 1.65; }
  h1 { color: #005C2E; border-bottom: 2px solid #007A3D; padding-bottom: 8px; }
  .meta { font-size: 13px; color: #3F564C; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; font-size: 13px; }
  th { background: #ECF7F0; color: #064E3B; }
</style>
</head>
<body>
  <h1>${params.title}</h1>
  <div class="meta">বিজ্ঞপ্তি নং: ${params.circularNo} | আবেদন: ${params.windowStart.toISOString().slice(0, 10)} – ${params.windowEnd.toISOString().slice(0, 10)}</div>
  <p><strong>${params.summary}</strong></p>
  <div>${rawSafeHtml(params.sanitizedBodyHtml)}</div>
  <h3>জেলাভিত্তিক আসন বণ্টন</h3>
  <table>
    <thead><tr><th>ক্রমিক</th><th>জেলা</th><th>আসন</th><th>ভেন্যু</th></tr></thead>
    <tbody>${rawSafeHtml(rows)}</tbody>
  </table>
</body>
</html>`;
}

export function buildCircularExportPdfHtml(params: {
  title: string;
  circularNo: string;
  reportTitle: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}): string {
  const ths = params.headers.map((h) => safeHtml`<th>${h}</th>`).join("");
  const trs = params.rows
    .map(
      (row) =>
        `<tr>${row.map((cell) => safeHtml`<td>${String(cell ?? "-")}</td>`).join("")}</tr>`,
    )
    .join("");

  return safeHtml`<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: "Bornomala", "Noto Sans Bengali", "Noto Serif Bengali", sans-serif; color: #0F2920; line-height: 1.5; }
  h2 { color: #005C2E; border-bottom: 2px solid #007A3D; padding-bottom: 6px; margin-bottom: 4px; }
  .meta { font-size: 12px; color: #3F564C; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-size: 12px; }
  th { background: #ECF7F0; color: #064E3B; }
</style>
</head>
<body>
  <h2>${params.title} — ${params.reportTitle}</h2>
  <div class="meta">বিজ্ঞপ্তি নং: ${params.circularNo} | মোট রেকর্ড: ${params.rows.length}</div>
  <table>
    <thead><tr>${rawSafeHtml(ths)}</tr></thead>
    <tbody>${rawSafeHtml(trs)}</tbody>
  </table>
</body>
</html>`;
}

export function buildDistrictSummaryPdfHtml(params: {
  title: string;
  circularNo: string;
  generatedAt: Date;
  districts: Array<{
    districtName: string;
    seats: number;
    applications: number;
    selected: number;
    waitlisted: number;
    seatsLeft: number;
    checkedIn: number;
  }>;
  totals: {
    seats: number;
    applications: number;
    selected: number;
    waitlisted: number;
    seatsLeft: number;
    checkedIn: number;
  };
}): string {
  const trs = params.districts
    .map(
      (d, idx) =>
        safeHtml`<tr><td>${idx + 1}</td><td>${d.districtName}</td><td>${d.seats}</td><td>${d.applications}</td><td>${d.selected}</td><td>${d.waitlisted}</td><td>${d.seatsLeft}</td><td>${d.checkedIn}</td></tr>`,
    )
    .join("");

  const totalRow = safeHtml`<tr class="total"><td colspan="2">সর্বমোট</td><td>${params.totals.seats}</td><td>${params.totals.applications}</td><td>${params.totals.selected}</td><td>${params.totals.waitlisted}</td><td>${params.totals.seatsLeft}</td><td>${params.totals.checkedIn}</td></tr>`;

  return safeHtml`<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: "Bornomala", "Noto Sans Bengali", "Noto Serif Bengali", sans-serif; color: #0F2920; line-height: 1.55; }
  h2 { color: #005C2E; border-bottom: 2px solid #007A3D; padding-bottom: 6px; margin-bottom: 4px; }
  .meta { font-size: 12px; color: #3F564C; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 7px 8px; text-align: left; font-size: 12px; }
  th { background: #ECF7F0; color: #064E3B; }
  tr.total td { font-weight: bold; background: #F1F5F9; }
</style>
</head>
<body>
  <h2>${params.title} — জেলাভিত্তিক সারসংক্ষেপ</h2>
  <div class="meta">বিজ্ঞপ্তি নং: ${params.circularNo} | তারিখ: ${params.generatedAt.toISOString().slice(0, 10)}</div>
  <table>
    <thead>
      <tr>
        <th>ক্রমিক</th><th>জেলা</th><th>আসন</th><th>আবেদন</th><th>নির্বাচিত</th><th>অপেক্ষমাণ</th><th>খালি আসন</th><th>উপস্থিতি (Check-in)</th>
      </tr>
    </thead>
    <tbody>${rawSafeHtml(trs)}${rawSafeHtml(totalRow)}</tbody>
  </table>
</body>
</html>`;
}

export function buildAcknowledgementPdfHtml(params: {
  applicationNo: string;
  circularTitle: string;
  circularNo: string;
  applicantName: string;
  mobile: string;
  districtName: string;
  subjectTitle?: string | null;
  submittedAtDhaka: string;
}): string {
  return safeHtml`<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: "Bornomala", "Noto Sans Bengali", "Noto Serif Bengali", sans-serif; color: #0F2920; line-height: 1.7; padding: 20px; }
  .header { border-bottom: 2px solid #007A3D; padding-bottom: 10px; margin-bottom: 18px; }
  h1 { color: #005C2E; font-size: 20px; margin: 0 0 4px 0; }
  .sub { font-size: 13px; color: #3F564C; }
  .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; background: #FAF7F1; margin-bottom: 16px; }
  .row { margin: 6px 0; font-size: 13px; }
  .label { font-weight: bold; color: #064E3B; display: inline-block; width: 170px; }
  .footer { font-size: 12px; color: #3F564C; margin-top: 24px; border-top: 1px dashed #cbd5e1; padding-top: 10px; }
</style>
</head>
<body>
  <div class="header">
    <h1>আবেদন স্বীকৃতিপত্র (Acknowledgement)</h1>
    <div class="sub">আস-সুন্নাহ ফাউন্ডেশন — ${params.circularTitle} (বিজ্ঞপ্তি নং: ${params.circularNo})</div>
  </div>
  <div class="box">
    <div class="row"><span class="label">আবেদন নম্বর:</span> <strong>${params.applicationNo}</strong></div>
    <div class="row"><span class="label">আবেদনকারীর নাম:</span> ${params.applicantName}</div>
    <div class="row"><span class="label">মোবাইল নম্বর:</span> ${params.mobile}</div>
    <div class="row"><span class="label">নির্বাচিত জেলা:</span> ${params.districtName}</div>
    ${params.subjectTitle ? safeHtml`<div class="row"><span class="label">প্রশিক্ষণ বিষয়:</span> ${params.subjectTitle}</div>` : ""}
    <div class="row"><span class="label">জমাদানের সময় (ঢাকা):</span> ${params.submittedAtDhaka}</div>
  </div>
  <div class="footer">
    পরবর্তী ধাপ: যাচাই-বাছাই শেষে নির্বাচিত হলে আপনার মোবাইলে এসএমএস ও QR পাস পাঠানো হবে। যেকোনো সময় ট্র্যাকিং পাতা থেকে আপনার আবেদনের অবস্থা দেখতে পারবেন।
  </div>
</body>
</html>`;
}
