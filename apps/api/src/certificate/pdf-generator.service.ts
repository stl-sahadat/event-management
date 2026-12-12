// Module: PDF Generator Service
// Purpose: Renders high-fidelity Bangla PDF certificates with complex Bengali conjunct shaping and QR verification
// Key Features: Embedded Noto Sans Bengali font, base64 QR generation, headless Chrome vector printing

import { Injectable, Logger, Optional } from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import * as QRCode from "qrcode";
import { StorageService } from "../common/storage/storage.service";
import { toPublicStoragePath } from "../common/storage/storage.types";
import { resolveChromeExecutablePath } from "../common/utils/chrome-path.util";

const execFileAsync = promisify(execFile);

export class Semaphore {
  private current = 0;
  private readonly queue: (() => void)[] = [];

  constructor(private readonly maxConcurrency: number = 2) {}

  async acquire(): Promise<void> {
    if (this.current < this.maxConcurrency) {
      this.current++;
      return;
    }
    return new Promise<void>((resolve) => {
      this.queue.push(() => {
        this.current++;
        resolve();
      });
    });
  }

  release(): void {
    this.current--;
    const next = this.queue.shift();
    if (next) {
      next();
    }
  }

  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  get activeCount(): number {
    return this.current;
  }

  get waitingCount(): number {
    return this.queue.length;
  }
}

export interface CertificateRenderData {
  certificateId?: string;
  certificateNumber: string;
  traineeName: string;
  eventTitle: string;
  completionDateBn: string;
  grade: string;
  wording: string;
  signatoryName: string;
  signatoryTitle: string;
  signatureUrl?: string | null;
  logoUrl?: string | null;
  verificationUrl: string;
  status: "VALID" | "REVOKED";
  version: number;
}

export function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function sanitizeWording(wording: string): string {
  if (!wording) return "";
  let clean = wording.replace(
    /<\s*(script|iframe|object|embed|applet|form|input|button|link|meta|base)[^>]*>.*?<\s*\/\s*\1\s*>/gis,
    "",
  );
  clean = clean.replace(
    /<\s*(script|iframe|object|embed|applet|form|input|button|link|meta|base)[^>]*\/?>/gis,
    "",
  );
  clean = clean.replace(/on\w+\s*=\s*(['"][^'"]*['"]|[^\s>]+)/gis, "");
  clean = clean.replace(/javascript\s*:/gis, "");
  return clean;
}

@Injectable()
export class PdfGeneratorService {
  private readonly logger = new Logger(PdfGeneratorService.name);
  private readonly renderSemaphore = new Semaphore(2);
  private regularFontBase64: string = "";
  private boldFontBase64: string = "";
  private readonly chromePath: string;
  private readonly uploadDir: string;

  constructor(@Optional() private readonly storageService?: StorageService) {
    const localBaseDir = this.storageService?.getLocalBaseDir();
    this.uploadDir = localBaseDir
      ? path.join(localBaseDir, "certificates")
      : path.resolve(
          process.cwd(),
          process.env.STORAGE_DIR || "uploads",
          "certificates",
        );
    if (!this.storageService?.isS3Active() && !fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }

    this.chromePath = resolveChromeExecutablePath();
    this.loadFonts();
  }

  private loadFonts() {
    try {
      const regularCandidates = [
        path.resolve(
          __dirname,
          "../../assets/fonts/NotoSansBengali-Regular.ttf",
        ),
        path.resolve(
          process.cwd(),
          "apps/api/assets/fonts/NotoSansBengali-Regular.ttf",
        ),
        path.resolve(process.cwd(), "assets/fonts/NotoSansBengali-Regular.ttf"),
        "/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf",
      ];
      const boldCandidates = [
        path.resolve(__dirname, "../../assets/fonts/NotoSansBengali-Bold.ttf"),
        path.resolve(
          process.cwd(),
          "apps/api/assets/fonts/NotoSansBengali-Bold.ttf",
        ),
        path.resolve(process.cwd(), "assets/fonts/NotoSansBengali-Bold.ttf"),
        "/usr/share/fonts/truetype/noto/NotoSansBengali-Bold.ttf",
      ];

      const regPath = regularCandidates.find((p) => fs.existsSync(p));
      const boldPath = boldCandidates.find((p) => fs.existsSync(p));

      if (regPath && fs.existsSync(regPath)) {
        this.regularFontBase64 = fs.readFileSync(regPath).toString("base64");
      }
      if (boldPath && fs.existsSync(boldPath)) {
        this.boldFontBase64 = fs.readFileSync(boldPath).toString("base64");
      }
    } catch (err: any) {
      this.logger.warn(`Could not load local Bengali fonts: ${err?.message}`);
    }
  }

  /**
   * Generates a QR Code as a base64 Data URL
   */
  async generateQrCodeDataUrl(url: string): Promise<string> {
    try {
      return await QRCode.toDataURL(url, {
        errorCorrectionLevel: "H",
        margin: 1,
        width: 140,
        color: {
          dark: "#1B4D20",
          light: "#FFFFFF",
        },
      });
    } catch (err: any) {
      this.logger.error(`Failed to generate QR code: ${err?.message}`);
      return "";
    }
  }

  /**
   * Builds the complete HTML document for the certificate
   */
  buildCertificateHtml(data: CertificateRenderData, qrDataUrl: string): string {
    const isRevoked = data.status === "REVOKED";

    return `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8">
<title>সনদপত্র - ${escapeHtml(data.certificateNumber)}</title>
<style>
  @page {
    size: A4 landscape;
    margin: 0;
  }
  ${
    this.regularFontBase64
      ? `@font-face {
    font-family: 'Noto Sans Bengali';
    src: url('data:font/truetype;charset=utf-8;base64,${this.regularFontBase64}') format('truetype');
    font-weight: normal;
    font-style: normal;
  }`
      : ""
  }
  ${
    this.boldFontBase64
      ? `@font-face {
    font-family: 'Noto Sans Bengali';
    src: url('data:font/truetype;charset=utf-8;base64,${this.boldFontBase64}') format('truetype');
    font-weight: bold;
    font-style: normal;
  }`
      : ""
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    width: 297mm;
    height: 210mm;
    font-family: 'Noto Sans Bengali', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background-color: #F8F5EE;
    display: flex;
    justify-content: center;
    align-items: center;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .cert-outer-border {
    width: 283mm;
    height: 196mm;
    border: 3px solid #C5A059;
    padding: 5px;
    background: #FFFDF9;
    box-shadow: inset 0 0 100px rgba(197, 160, 89, 0.05);
  }
  .cert-inner-border {
    width: 100%;
    height: 100%;
    border: 5px double #2D5A27;
    padding: 24px 36px;
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    text-align: center;
    background: radial-gradient(circle at center, #FFFDF8 0%, #FAF6EE 100%);
  }
  ${
    isRevoked
      ? `.watermark {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%) rotate(-30deg);
    font-size: 80px;
    font-weight: bold;
    color: rgba(220, 38, 38, 0.18);
    border: 8px solid rgba(220, 38, 38, 0.25);
    padding: 10px 40px;
    border-radius: 12px;
    pointer-events: none;
    text-transform: uppercase;
  }`
      : ""
  }
  .header-badge {
    display: inline-block;
    color: #2D5A27;
    font-size: 14px;
    font-weight: bold;
    letter-spacing: 2px;
    text-transform: uppercase;
    margin-bottom: 4px;
  }
  .org-title {
    font-size: 26px;
    font-weight: bold;
    color: #2D5A27;
    margin: 0;
    line-height: 1.2;
  }
  .cert-type {
    font-size: 22px;
    font-weight: bold;
    color: #1a1a1a;
    margin-top: 6px;
    margin-bottom: 2px;
  }
  .cert-subtitle {
    font-size: 12px;
    color: #777;
    letter-spacing: 1px;
    text-transform: uppercase;
  }
  .cert-body {
    margin: 12px 0;
  }
  .recipient-intro {
    font-size: 14px;
    color: #555;
    margin-bottom: 4px;
  }
  .recipient-name {
    font-size: 28px;
    font-weight: bold;
    color: #1B4D20;
    margin: 6px 0 10px 0;
    padding-bottom: 4px;
    display: inline-block;
    border-bottom: 2px solid #C5A059;
  }
  .wording-text {
    font-size: 15px;
    line-height: 1.85;
    color: #333333;
    max-width: 86%;
    margin: 0 auto;
    word-break: break-word;
  }
  .footer-section {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    padding-top: 14px;
    border-top: 1px solid #E8E2D5;
  }
  .signatory-col {
    text-align: left;
    width: 28%;
  }
  .signature-box {
    height: 44px;
    display: flex;
    align-items: flex-end;
    font-family: 'Brush Script MT', cursive, serif;
    font-size: 22px;
    color: #2D5A27;
    margin-bottom: 4px;
  }
  .signatory-name {
    font-size: 14px;
    font-weight: bold;
    color: #111;
  }
  .signatory-title {
    font-size: 11px;
    color: #666;
  }
  .qr-col {
    text-align: center;
    width: 36%;
  }
  .qr-image {
    width: 76px;
    height: 76px;
    padding: 3px;
    background: #fff;
    border: 1px solid #d4af37;
    border-radius: 6px;
    margin: 0 auto 4px auto;
    display: block;
  }
  .qr-caption {
    font-size: 9px;
    color: #555;
  }
  .meta-col {
    text-align: right;
    width: 28%;
    font-size: 11px;
    color: #555;
    line-height: 1.6;
  }
  .cert-num {
    font-weight: bold;
    color: #2D5A27;
    font-family: monospace;
    font-size: 12px;
  }
  .status-tag {
    font-weight: bold;
    padding: 2px 6px;
    border-radius: 4px;
    display: inline-block;
  }
  .status-valid {
    color: #2D5A27;
    background: #E8F5E9;
  }
  .status-revoked {
    color: #C62828;
    background: #FFEBEE;
  }
</style>
</head>
<body>
  <div class="cert-outer-border">
    <div class="cert-inner-border">
      ${isRevoked ? `<div class="watermark">বাতিলকৃত / REVOKED</div>` : ""}

      <!-- Top Header -->
      <div>
        <div class="header-badge">★ আস্-সুন্নাহ ফাউন্ডেশন • AS-SUNNAH FOUNDATION ★</div>
        <h1 class="org-title">প্রশিক্ষণ বিভাগ (Training & Dawah Division)</h1>
        <div class="cert-type">প্রশংসাপত্র ও প্রশিক্ষণ সনদপত্র</div>
        <div class="cert-subtitle">Certificate of Training Completion & Merit</div>
      </div>

      <!-- Recipient & Text -->
      <div class="cert-body">
        <div class="recipient-intro">এই মর্মে সগৌরবে প্রত্যয়ন করা যাচ্ছে যে,</div>
        <div class="recipient-name">${escapeHtml(data.traineeName)}</div>
        <div class="wording-text">
          ${sanitizeWording(data.wording)}
        </div>
      </div>

      <!-- Signatures, QR and Meta -->
      <div class="footer-section">
        <div class="signatory-col">
          <div class="signature-box">
            ${
              data.signatureUrl
                ? `<img src="${escapeHtml(data.signatureUrl)}" style="max-height: 40px; max-width: 150px;" alt="Signature" />`
                : `<span>M. Ahmadullah</span>`
            }
          </div>
          <div class="signatory-name">${escapeHtml(data.signatoryName)}</div>
          <div class="signatory-title">${escapeHtml(data.signatoryTitle)}</div>
        </div>

        <div class="qr-col">
          <img src="${qrDataUrl}" class="qr-image" alt="Verification QR" />
          <div class="qr-caption">স্ক্যান করে সনদের সত্যতা যাচাই করুন</div>
          <div class="qr-caption" style="font-family: monospace; font-size: 8px; color: #888;">${escapeHtml(data.verificationUrl)}</div>
        </div>

        <div class="meta-col">
          <div>ইস্যু তারিখ: <strong>${escapeHtml(data.completionDateBn)}</strong></div>
          <div>সনদ নং: <span class="cert-num">${escapeHtml(data.certificateNumber)}</span></div>
          <div>ভার্সন: v${data.version}</div>
          <div>
            বৈধতা: 
            <span class="status-tag ${isRevoked ? "status-revoked" : "status-valid"}">
              ${isRevoked ? "বাতিলকৃত (REVOKED)" : "বৈধ (VALID)"}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
  }

  /**
   * Concurrency semaphore protecting headless Chrome from unbounded parallel invocations
   */
  get semaphore(): Semaphore {
    return this.renderSemaphore;
  }

  /**
   * Generates a PDF file from CertificateRenderData using headless Chrome with bounded concurrency
   */
  async generateCertificatePdf(
    data: CertificateRenderData,
  ): Promise<{ pdfPath: string; pdfBuffer: Buffer }> {
    return this.renderSemaphore.runExclusive(async () => {
      const qrDataUrl = await this.generateQrCodeDataUrl(data.verificationUrl);
      const html = this.buildCertificateHtml(data, qrDataUrl);

      const tempHtmlFile = path.join(
        os.tmpdir(),
        `cert_${data.certificateNumber}_${Date.now()}.html`,
      );
      const tempPdfFile = path.join(
        os.tmpdir(),
        `cert_${data.certificateNumber}_${Date.now()}.pdf`,
      );

      // Cache keys: primary keyed by id & version, secondary by certificate number
      const versionKey = data.certificateId
        ? `cert_${data.certificateId}_v${data.version}`
        : `cert_${data.certificateNumber}_v${data.version}`;
      const versionPdfPath = path.join(this.uploadDir, `${versionKey}.pdf`);
      const legacyPdfPath = path.join(
        this.uploadDir,
        `${data.certificateNumber}.pdf`,
      );

      fs.writeFileSync(tempHtmlFile, html, "utf8");

      try {
        // Execute headless Chrome
        await execFileAsync(this.chromePath, [
          "--headless",
          "--disable-gpu",
          "--no-sandbox",
          "--no-pdf-header-footer",
          "--run-all-compositor-stages-before-draw",
          `--print-to-pdf=${tempPdfFile}`,
          tempHtmlFile,
        ]);

        const pdfBuffer = fs.readFileSync(tempPdfFile);
        const versionObjectKey = `certificates/${versionKey}.pdf`;
        const legacyObjectKey = `certificates/${data.certificateNumber}.pdf`;

        if (this.storageService?.isS3Active()) {
          await this.storageService.putObject(
            versionObjectKey,
            pdfBuffer,
            "application/pdf",
          );
          try {
            await this.storageService.putObject(
              legacyObjectKey,
              pdfBuffer,
              "application/pdf",
            );
          } catch {}
        } else {
          // Persist keyed by certificate id + version in storage
          fs.writeFileSync(versionPdfPath, pdfBuffer);
          // Also persist legacy certificate number path for backward compatibility
          try {
            fs.writeFileSync(legacyPdfPath, pdfBuffer);
          } catch {}
        }

        return {
          pdfPath: `/uploads/${versionObjectKey}`,
          pdfBuffer,
        };
      } catch (err: any) {
        this.logger.error(`Failed to generate PDF via Chrome: ${err?.message}`);
        throw err;
      } finally {
        // Clean up temporary files
        try {
          if (fs.existsSync(tempHtmlFile)) fs.unlinkSync(tempHtmlFile);
          if (fs.existsSync(tempPdfFile)) fs.unlinkSync(tempPdfFile);
        } catch {}
      }
    });
  }

  /**
   * Reads existing generated PDF keyed by storage key (e.g. cert_${id}_v${version} or certificateNumber)
   */
  getStoredPdfBufferByKey(cacheKey: string): Buffer | null {
    const cleanKey = cacheKey?.replace(/\.pdf$/i, "").trim();
    if (!cleanKey) return null;
    const filePath = path.join(this.uploadDir, `${cleanKey}.pdf`);
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath);
    }
    return null;
  }

  /**
   * Persists PDF buffer in storage keyed by arbitrary cache key
   */
  savePdfBufferByKey(cacheKey: string, buffer: Buffer): string {
    const cleanKey = cacheKey?.replace(/\.pdf$/i, "").trim();
    const filePath = path.join(this.uploadDir, `${cleanKey}.pdf`);
    fs.writeFileSync(filePath, buffer);
    return `/uploads/certificates/${cleanKey}.pdf`;
  }

  /**
   * Reads existing generated PDF from StorageService (local or S3) or local disk fallback
   */
  async getStoredPdfBufferByKeyAsync(cacheKey: string): Promise<Buffer | null> {
    const cleanKey = cacheKey?.replace(/\.pdf$/i, "").trim();
    if (!cleanKey) return null;
    if (this.storageService) {
      const objectKey = `certificates/${cleanKey}.pdf`;
      if (!(await this.storageService.exists(objectKey))) {
        return null;
      }
      return this.storageService.getObject(objectKey);
    }
    return this.getStoredPdfBufferByKey(cleanKey);
  }

  /**
   * Persists PDF buffer in StorageService (local or S3) or local disk fallback
   */
  async savePdfBufferByKeyAsync(
    cacheKey: string,
    buffer: Buffer,
  ): Promise<string> {
    const cleanKey = cacheKey?.replace(/\.pdf$/i, "").trim();
    if (this.storageService) {
      const stored = await this.storageService.putObject(
        `certificates/${cleanKey}.pdf`,
        buffer,
        "application/pdf",
      );
      return toPublicStoragePath(stored.key);
    }
    return this.savePdfBufferByKey(cleanKey, buffer);
  }

  /**
   * Reads existing generated PDF or returns null
   */
  getStoredPdfBuffer(certificateNumber: string): Buffer | null {
    return this.getStoredPdfBufferByKey(certificateNumber);
  }
}
