// Module: PDF Preview Service
// Purpose: Generates document preview metadata and visual card representations for PDF and presentation resources
// Key Features: Fast PDF header/page analysis, lightweight SVG preview rendering, safe preview streaming

import { Injectable } from "@nestjs/common";
import * as fs from "fs";

export interface PdfMetadata {
  isPdf: boolean;
  version?: string;
  estimatedPages: number;
  hasTitle: boolean;
}

@Injectable()
export class PdfPreviewService {
  /**
   * Inspects a PDF file on disk and extracts metadata
   */
  async extractPdfMetadata(filePath: string): Promise<PdfMetadata> {
    if (!fs.existsSync(filePath)) {
      return { isPdf: false, estimatedPages: 0, hasTitle: false };
    }

    try {
      const buffer = await fs.promises.readFile(filePath);
      const header = buffer.toString("utf-8", 0, Math.min(buffer.length, 1024));
      const isPdf = header.startsWith("%PDF-");

      if (!isPdf) {
        return { isPdf: false, estimatedPages: 0, hasTitle: false };
      }

      const versionMatch = header.match(/%PDF-([0-9.]+)/);
      const version = versionMatch ? versionMatch[1] : "1.4";

      // Count occurrences of /Type\s*/Page (excluding /Pages)
      const content = buffer.toString("utf-8");
      const pageMatches = content.match(/\/Type\s*\/Page\b/g);
      const estimatedPages = pageMatches ? pageMatches.length : 1;

      return {
        isPdf: true,
        version,
        estimatedPages: Math.max(1, estimatedPages),
        hasTitle: content.includes("/Title"),
      };
    } catch {
      return { isPdf: false, estimatedPages: 1, hasTitle: false };
    }
  }

  /**
   * Generates a preview SVG card for document resources
   */
  generatePreviewSvg(
    title: string,
    topic: string,
    type: string,
    pages: number = 1,
  ): string {
    const safeTitle = this.escapeXml(title);
    const safeTopic = this.escapeXml(topic);
    const safeType = this.escapeXml(type);

    return `<svg width="400" height="260" viewBox="0 0 400 260" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="260" rx="12" fill="#0F172A"/>
  <rect x="16" y="16" width="368" height="228" rx="8" fill="#1E293B" stroke="#334155" stroke-width="2"/>
  <circle cx="50" cy="50" r="18" fill="#0284C7"/>
  <path d="M44 42H56M44 48H56M44 54H52" stroke="white" stroke-width="2" stroke-linecap="round"/>
  <text x="80" y="46" fill="#38BDF8" font-family="sans-serif" font-size="12" font-weight="bold" letter-spacing="1">${safeType}</text>
  <text x="80" y="62" fill="#94A3B8" font-family="sans-serif" font-size="11">${safeTopic}</text>
  <text x="32" y="115" fill="#F8FAFC" font-family="sans-serif" font-size="16" font-weight="600" width="336">
    ${safeTitle.length > 32 ? safeTitle.substring(0, 32) + "..." : safeTitle}
  </text>
  <line x1="32" y1="140" x2="368" y2="140" stroke="#334155" stroke-width="1"/>
  <rect x="32" y="160" width="100" height="28" rx="4" fill="#0369A1"/>
  <text x="44" y="178" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="500">${pages} Pages</text>
  <rect x="140" y="160" width="80" height="28" rx="4" fill="#15803D"/>
  <text x="152" y="178" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="500">✓ Verified</text>
  <text x="32" y="222" fill="#64748B" font-family="sans-serif" font-size="10">Foundation Khutba &amp; Learning Portal</text>
</svg>`;
  }

  private escapeXml(unsafe: string): string {
    return unsafe.replace(/[<>&'"]/g, (c) => {
      switch (c) {
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case "&":
          return "&amp;";
        case "'":
          return "&apos;";
        case '"':
          return "&quot;";
        default:
          return c;
      }
    });
  }
}
