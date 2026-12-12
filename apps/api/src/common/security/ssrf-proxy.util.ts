// Module: SSRF-Safe Image Proxy Helper
// Purpose: Validate hosts, resolve & pin DNS IPs, enforce https-only, manual redirects (max 3), 5s timeout, 5MB cap, and strict image MIME allow-list

import * as dns from "node:dns";
import * as https from "node:https";
import * as net from "node:net";

export const MAX_PROXY_REDIRECTS = 3;
export const PROXY_TIMEOUT_MS = 5000;
export const MAX_PROXY_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const ALLOWED_IMAGE_HOSTS = [
  "facebook.com",
  "fb.com",
  "fb.watch",
  "lookaside.fbsbx.com",
  "fbsbx.com",
  "fbcdn.net",
];

export function isAllowedImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return false;
  return ALLOWED_IMAGE_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
}

export function isBlockedIpAddress(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!normalized) return true;

  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b, c] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24
    if (a === 192 && b === 88 && c === 99) return true; // 192.88.99.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
    if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24
    if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24
    if (a >= 224) return true; // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    // Strip zone ID if present
    const clean = normalized.split("%")[0];
    if (clean === "::" || clean === "::1") return true;

    // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (clean.startsWith("::ffff:")) {
      const rest = clean.slice(7);
      if (net.isIPv4(rest)) {
        return isBlockedIpAddress(rest);
      }
      const hexParts = rest.split(":");
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!isNaN(hi) && !isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isBlockedIpAddress(ipv4);
        }
      }
      return true;
    }

    // Extract first 16-bit group
    const firstGroupHex = clean.split(":")[0] || "0";
    const firstGroup = parseInt(firstGroupHex, 16);
    if (isNaN(firstGroup)) return true;

    // fc00::/7 unique-local (fc00..fdff)
    if ((firstGroup & 0xfe00) === 0xfc00) return true;
    // fe80::/10 link-local (fe80..febf)
    if ((firstGroup & 0xffc0) === 0xfe80) return true;
    // ff00::/8 multicast (ff00..ffff)
    if ((firstGroup & 0xff00) === 0xff00) return true;

    return false;
  }

  return true;
}

export type DnsLookupFn = (
  hostname: string,
) => Promise<Array<{ address: string; family: number }>>;

export const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  return dns.promises.lookup(hostname, { all: true });
};

export async function validateAndPinTarget(
  rawUrl: string,
  lookupFn: DnsLookupFn = defaultDnsLookup,
): Promise<{ url: URL; pinnedIp: string; pinnedFamily: number }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS URLs are allowed");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Credentials in URL are not allowed");
  }
  if (parsed.port && parsed.port !== "443") {
    throw new Error("Non-standard ports are not allowed");
  }
  if (!isAllowedImageHost(parsed.hostname)) {
    throw new Error("Disallowed image host");
  }

  // If hostname itself is an IP literal, reject immediately (must be an allowlisted hostname)
  if (net.isIP(parsed.hostname)) {
    throw new Error("Direct IP addresses are not allowed");
  }

  const records = await lookupFn(parsed.hostname);
  if (!records || records.length === 0) {
    throw new Error("DNS resolution returned no addresses");
  }

  for (const rec of records) {
    if (isBlockedIpAddress(rec.address)) {
      throw new Error(`Blocked resolved IP address: ${rec.address}`);
    }
  }

  return {
    url: parsed,
    pinnedIp: records[0].address,
    pinnedFamily: records[0].family || (net.isIPv6(records[0].address) ? 6 : 4),
  };
}

export interface PinnedResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

export type PinnedTransportFn = (
  url: URL,
  pinnedIp: string,
  pinnedFamily: number,
  headers: Record<string, string>,
  timeoutMs: number,
  maxBytes: number,
) => Promise<PinnedResponse>;

export const defaultPinnedTransport: PinnedTransportFn = (
  url,
  pinnedIp,
  pinnedFamily,
  headers,
  timeoutMs,
  maxBytes,
) => {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: "https:",
        hostname: url.hostname,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: {
          ...headers,
          Host: url.hostname,
        },
        servername: url.hostname,
        lookup: (_host, _opts, cb) => {
          cb(null, pinnedIp, pinnedFamily);
        },
        timeout: timeoutMs,
      },
      (res) => {
        const contentLength = parseInt(
          String(res.headers["content-length"] || "0"),
          10,
        );
        if (!isNaN(contentLength) && contentLength > maxBytes) {
          req.destroy();
          reject(new Error("Upstream response exceeds 5 MB limit"));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on("data", (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > maxBytes) {
            req.destroy();
            reject(new Error("Upstream response exceeds 5 MB limit"));
            return;
          }
          chunks.push(chunk);
        });

        res.on("end", () => {
          resolve({
            status: res.statusCode || 502,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });

        res.on("error", (err) => reject(err));
      },
    );

    req.on("timeout", () => {
      req.destroy(new Error("Upstream request timed out"));
    });
    req.on("error", (err) => reject(err));
    req.end();
  });
};

export async function fetchWithSsrfGuard(
  initialUrl: string,
  headers: Record<string, string>,
  lookupFn: DnsLookupFn = defaultDnsLookup,
  transportFn: PinnedTransportFn = defaultPinnedTransport,
): Promise<PinnedResponse> {
  // Redirect handling is strictly manual (redirect: "manual") with max 3 hops
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_PROXY_REDIRECTS; hop++) {
    const { url, pinnedIp, pinnedFamily } = await validateAndPinTarget(
      currentUrl,
      lookupFn,
    );

    const response = await transportFn(
      url,
      pinnedIp,
      pinnedFamily,
      headers,
      PROXY_TIMEOUT_MS,
      MAX_PROXY_BYTES,
    );

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.location
    ) {
      if (hop === MAX_PROXY_REDIRECTS) {
        throw new Error("Too many redirects");
      }
      const loc = Array.isArray(response.headers.location)
        ? response.headers.location[0]
        : response.headers.location;
      currentUrl = new URL(loc, url.toString()).toString();
      continue;
    }

    return response;
  }

  throw new Error("Redirect loop exceeded");
}
