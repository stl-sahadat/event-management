import { describe, it, expect } from "vitest";
import {
  escapeCsvCell,
  escapeHtml,
  escapeHtmlAttr,
  rawSafeHtml,
  safeHtml,
} from "./html-escape.util";

describe("NEW-03: Central HTML & CSV Escaping Utility", () => {
  it("escapes XSS payloads in HTML and attribute contexts", () => {
    expect(escapeHtml("<script>alert(1)</script>")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
    expect(escapeHtmlAttr('"><img src=x onerror=alert(1)>')).toBe(
      "&quot;&gt;&lt;img src=x onerror=alert(1)&gt;",
    );
    expect(escapeHtmlAttr("https://evil.example/a")).toContain("&#x2F;");
  });

  it("escapes interpolated values by default in safeHtml template literal", () => {
    const userName = '<img src=x onerror="alert(1)">';
    const row = safeHtml`<td>${userName}</td>`;
    const doc = safeHtml`<table>${rawSafeHtml(row)}</table>`;
    expect(doc).toBe(
      "<table><td>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</td></table>",
    );
  });

  it("neutralizes CSV formula injection for =, +, -, @, tab, and CR", () => {
    expect(escapeCsvCell("=CMD|'/C calc'!A0")).toBe(`"'=CMD|'/C calc'!A0"`);
    expect(escapeCsvCell("+1+1")).toBe(`"'+1+1"`);
    expect(escapeCsvCell("-1+1")).toBe(`"'-1+1"`);
    expect(escapeCsvCell("@SUM(1+1)")).toBe(`"'@SUM(1+1)"`);
    expect(escapeCsvCell("\t=1")).toBe(`"'\t=1"`);
    expect(escapeCsvCell("\r=1")).toBe(`"'\r=1"`);
    expect(escapeCsvCell('Normal "Text"')).toBe(`"Normal ""Text"""`);
  });
});
