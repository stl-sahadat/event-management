// Module: Central HTML & CSV Escaping Utility
// Purpose: Prevent Stored XSS in HTML builders and Formula Injection (CWE-1236) in CSV exports

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
};

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"'`]/g, (ch) => HTML_ESCAPE_MAP[ch] || ch);
}

export function escapeHtmlAttr(value: unknown): string {
  return escapeHtml(value).replace(/\//g, "&#x2F;");
}

export class RawSafeHtml {
  constructor(public readonly value: string) {}
}

export function rawSafeHtml(html: string): RawSafeHtml {
  return new RawSafeHtml(html);
}

/**
 * Tagged template literal that HTML-escapes all interpolated values by default
 * unless explicitly wrapped with rawSafeHtml(...).
 */
export function safeHtml(
  strings: TemplateStringsArray,
  ...values: unknown[]
): string {
  let out = "";
  for (let i = 0; i < strings.length; i++) {
    out += strings[i];
    if (i < values.length) {
      const v = values[i];
      if (v instanceof RawSafeHtml) {
        out += v.value;
      } else if (Array.isArray(v)) {
        out += v
          .map((item) =>
            item instanceof RawSafeHtml ? item.value : escapeHtml(item),
          )
          .join("");
      } else {
        out += escapeHtml(v);
      }
    }
  }
  return out;
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  let str = String(value).replace(/"/g, '""');
  // Neutralize CSV formula injection (CWE-1236): leading =, +, -, @, tab, CR (or whitespace before formula)
  if (/^[=+\-@\t\r]/.test(str) || /^\s+[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str}"`;
}
