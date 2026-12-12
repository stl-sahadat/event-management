// Module: HTML Sanitizer Service
// Purpose: Server-side rich text allow-list sanitization to neutralize XSS payloads
// Key Features: Strict tag and attribute allow-list, scheme validation, no scripts or event handlers

import { Injectable } from "@nestjs/common";
import sanitizeHtml from "sanitize-html";

@Injectable()
export class HtmlSanitizerService {
  private readonly defaultOptions: sanitizeHtml.IOptions = {
    allowedTags: [
      "p",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "strong",
      "b",
      "i",
      "em",
      "u",
      "s",
      "strike",
      "ul",
      "ol",
      "li",
      "blockquote",
      "pre",
      "code",
      "a",
      "img",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "br",
      "hr",
      "span",
      "div",
    ],
    allowedAttributes: {
      a: ["href", "name", "target", "title", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      "*": ["class"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      img: ["http", "https"],
    },
    transformTags: {
      a: (tagName, attribs) => {
        if (attribs.target === "_blank") {
          attribs.rel = "noopener noreferrer";
        }
        return {
          tagName,
          attribs,
        };
      },
    },
  };

  /**
   * Sanitizes rich text HTML using a strict allow-list.
   * Discards all script tags, style tags, event handlers, and javascript: URIs.
   */
  sanitize(dirtyHtml?: string | null): string {
    if (!dirtyHtml || typeof dirtyHtml !== "string") {
      return "";
    }
    return sanitizeHtml(dirtyHtml, this.defaultOptions);
  }
}
