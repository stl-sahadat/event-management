// Module: Events Management
// Purpose: Export service for CSV and print-ready PDF/HTML format with full Bangla font support
// Key Features: UTF-8 BOM encoding for Excel, print-friendly styling, robust CSV escaping

import { Injectable } from "@nestjs/common";
import {
  escapeCsvCell,
  escapeHtml,
  rawSafeHtml,
  safeHtml,
} from "../common/security/html-escape.util";

@Injectable()
export class ExportService {
  /**
   * Generates a UTF-8 CSV string with BOM prefix for Bengali character support in Excel.
   */
  generateCsv(
    headers: string[],
    rows: (string | number | null | undefined)[][],
  ): string {
    const BOM = "\uFEFF";

    const headerLine = headers.map(escapeCsvCell).join(",");
    const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","));

    return BOM + [headerLine, ...dataLines].join("\r\n");
  }

  /**
   * Generates a print-friendly HTML document with Bangla font support for direct PDF printing.
   */
  generatePrintableHtml(
    title: string,
    headers: string[],
    rows: (string | number | null | undefined)[][],
    metadata?: Record<string, string>,
  ): string {
    const metaHtml = metadata
      ? Object.entries(metadata)
          .map(([k, v]) => safeHtml`<div><strong>${k}:</strong> ${v}</div>`)
          .join("")
      : "";

    const headerCells = headers.map((h) => safeHtml`<th>${h}</th>`).join("");
    const tableRows = rows
      .map(
        (row, idx) =>
          safeHtml`<tr><td class="text-center">${idx + 1}</td>${rawSafeHtml(
            row
              .map(
                (cell) =>
                  safeHtml`<td>${cell !== null && cell !== undefined ? cell : "-"}</td>`,
              )
              .join(""),
          )}</tr>`,
      )
      .join("");

    return safeHtml`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;600;700&display=swap');
    
    @page {
      size: A4;
      margin: 15mm;
    }
    
    body {
      font-family: 'Noto Sans Bengali', 'Kalpurush', 'SolaimanLipi', system-ui, sans-serif;
      color: #111827;
      margin: 0;
      padding: 20px;
      font-size: 13px;
      line-height: 1.5;
    }
    
    .header {
      border-bottom: 2px solid #0284c7;
      padding-bottom: 12px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    
    .title {
      font-size: 20px;
      font-weight: 700;
      color: #0369a1;
      margin: 0 0 6px 0;
    }
    
    .meta-box {
      font-size: 12px;
      color: #4b5563;
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      margin-top: 8px;
    }
    
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 16px;
    }
    
    th, td {
      border: 1px solid #d1d5db;
      padding: 8px 10px;
      text-align: left;
    }
    
    th {
      background-color: #f0f9ff;
      color: #0369a1;
      font-weight: 600;
      font-size: 12px;
      text-transform: uppercase;
    }
    
    tr:nth-child(even) {
      background-color: #f9fafb;
    }
    
    .text-center {
      text-align: center;
    }
    
    .footer {
      margin-top: 24px;
      font-size: 11px;
      color: #6b7280;
      text-align: right;
      border-top: 1px solid #e5e7eb;
      padding-top: 8px;
    }
    
    @media print {
      body {
        padding: 0;
      }
      .no-print {
        display: none;
      }
      table {
        page-break-inside: auto;
      }
      tr {
        page-break-inside: avoid;
        page-break-after: auto;
      }
      thead {
        display: table-header-group;
      }
      tfoot {
        display: table-footer-group;
      }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">${title}</h1>
      <div class="meta-box">
        ${rawSafeHtml(metaHtml)}
      </div>
    </div>
    <div style="text-align: right; font-size: 12px; color: #6b7280;">
      <div>Generated: ${new Date().toLocaleString("en-GB")}</div>
      <div>Total Records: ${rows.length}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="text-center" style="width: 40px;">#</th>
        ${rawSafeHtml(headerCells)}
      </tr>
    </thead>
    <tbody>
      ${rawSafeHtml(tableRows)}
    </tbody>
  </table>

  <div class="footer">
    Event Management Portal • Confirmed System Export
  </div>
</body>
</html>`;
  }
}
