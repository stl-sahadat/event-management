import { NextRequest, NextResponse } from "next/server";

const CRAWLER_UA =
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB safety cap
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_CACHE_ENTRIES = 60;

interface CachedImage {
  body: ArrayBuffer;
  contentType: string;
  expiresAt: number;
}

const imageCache = new Map<string, CachedImage>();

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
  ) {
    return false;
  }

  return (
    host === "facebook.com" ||
    host.endsWith(".facebook.com") ||
    host === "fb.com" ||
    host.endsWith(".fb.com") ||
    host === "fb.watch" ||
    host === "lookaside.fbsbx.com" ||
    host.endsWith(".fbsbx.com") ||
    host.endsWith(".fbcdn.net")
  );
}

function validatePublicUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (!isAllowedHost(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractOgImage(html: string): string | null {
  const headEnd = html.indexOf("</head>");
  const head = headEnd > 0 ? html.slice(0, headEnd) : html.slice(0, 32768);
  const idx = head.toLowerCase().search(/["']og:image["']/);
  if (idx === -1) return null;
  const tagStart = head.lastIndexOf("<meta", idx);
  const tagEnd = head.indexOf(">", idx);
  if (tagStart === -1 || tagEnd === -1) return null;
  const tag = head.slice(tagStart, tagEnd + 1);
  const contentMatch = tag.match(/content=["']([^"']+)["']/i);
  if (contentMatch?.[1]) {
    return contentMatch[1].replace(/&amp;/g, "&").trim();
  }
  return null;
}

async function fetchWithCrawler(url: string): Promise<Response> {
  return fetch(url, {
    headers: {
      "User-Agent": CRAWLER_UA,
      Accept: "image/*,text/html;q=0.9,*/*;q=0.8",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(10000),
  });
}

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url");
  if (!rawUrl) {
    return NextResponse.json(
      { error: "Missing url parameter" },
      { status: 400 },
    );
  }

  const targetUrl = validatePublicUrl(rawUrl);
  if (!targetUrl) {
    return NextResponse.json(
      { error: "Unsupported or invalid URL" },
      { status: 400 },
    );
  }

  const cacheKey = targetUrl.toString();
  const cached = imageCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return new NextResponse(cached.body, {
      status: 200,
      headers: {
        "Content-Type": cached.contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  try {
    let response = await fetchWithCrawler(cacheKey);
    if (!response.ok) {
      return NextResponse.json(
        { error: "Upstream fetch failed" },
        { status: 502 },
      );
    }

    let contentType = (
      response.headers.get("content-type") || ""
    ).toLowerCase();

    if (!contentType.startsWith("image/")) {
      const html = await response.text();
      const ogImageRaw = extractOgImage(html);
      const ogImageUrl = ogImageRaw ? validatePublicUrl(ogImageRaw) : null;
      if (!ogImageUrl) {
        return NextResponse.json(
          { error: "No image found at target URL" },
          { status: 422 },
        );
      }

      response = await fetchWithCrawler(ogImageUrl.toString());
      if (!response.ok) {
        return NextResponse.json(
          { error: "Resolved image fetch failed" },
          { status: 502 },
        );
      }
      contentType = (response.headers.get("content-type") || "").toLowerCase();
      if (!contentType.startsWith("image/")) {
        return NextResponse.json(
          { error: "Resolved target did not return an image" },
          { status: 422 },
        );
      }
    }

    const cleanType = contentType.split(";")[0] || "image/jpeg";
    if (!response.body) {
      return NextResponse.json(
        { error: "Empty upstream image stream" },
        { status: 502 },
      );
    }

    return new NextResponse(response.body, {
      status: 200,
      headers: {
        "Content-Type": cleanType,
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to resolve gallery image" },
      { status: 504 },
    );
  }
}
