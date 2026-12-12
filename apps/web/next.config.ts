import "./config/env";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { getCspHeaderString } from "./lib/csp";

const withNextIntl = createNextIntlPlugin();
// eslint-disable-next-line @typescript-eslint/no-require-imports
const withPWA = require("@ducanh2912/next-pwa").default({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  cacheOnFrontEndNav: false,
  register: true,
  workboxOptions: {
    skipWaiting: true,
    clientsClaim: true,
    cleanupOutdatedCaches: true,
  },
});

const nextConfig: NextConfig = {
  /* config options here */
  poweredByHeader: false,
  devIndicators: false,
  allowedDevOrigins: ["10.13.130.119", "localhost", "127.0.0.1"],
  transpilePackages: ["@as-sunnah/shared"],
  images: {
    unoptimized: process.env.CLOUDFLARE_DEPLOY === "1",
    formats: ["image/avif", "image/webp"],
    qualities: [75, 90, 95],
  },
  cacheComponents: false,
  partialPrefetching: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const cspHeaderValue = getCspHeaderString();
    const commonSecurityHeaders = [
      {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      },
      {
        key: "X-Content-Type-Options",
        value: "nosniff",
      },
      {
        key: "Referrer-Policy",
        value: "strict-origin-when-cross-origin",
      },
      {
        key: "Permissions-Policy",
        value:
          "camera=(), microphone=(), geolocation=(self), browsing-topics=()",
      },
      {
        key: "X-Frame-Options",
        value: "DENY",
      },
    ];

    return [
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: cspHeaderValue,
          },
          ...commonSecurityHeaders,
        ],
      },
      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
          ...commonSecurityHeaders,
        ],
      },
      {
        source: "/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
          ...commonSecurityHeaders,
        ],
      },
      {
        source: "/manifest.json",
        headers: [
          {
            key: "Content-Security-Policy",
            value: cspHeaderValue,
          },
          ...commonSecurityHeaders,
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Security-Policy",
            value: cspHeaderValue,
          },
          ...commonSecurityHeaders,
        ],
      },
      {
        source: "/:path*",
        headers: commonSecurityHeaders,
      },
    ];
  },
  async rewrites() {
    const apiBase = (
      process.env.API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      `http://localhost:${process.env.API_PORT || process.env.PORT || "3001"}`
    ).replace(/\/$/, "");
    return [
      {
        source: "/api/:path*",
        destination: `${apiBase}/:path*`,
      },
      {
        source: "/l/:path*",
        destination: `${apiBase}/l/:path*`,
      },
      {
        source: "/magic/:path*",
        destination: "/bn/magic/:path*",
      },
      {
        source: "/verify/:path*",
        destination: "/bn/verify/:path*",
      },
      {
        source: "/about",
        destination: "/bn/about",
      },
      {
        source: "/notice",
        destination: "/bn/notice",
      },
      {
        source: "/notice/:path*",
        destination: "/bn/notice/:path*",
      },
      {
        source: "/blog",
        destination: "/bn/blog",
      },
      {
        source: "/blog/:path*",
        destination: "/bn/blog/:path*",
      },
      {
        source: "/contact",
        destination: "/bn/contact",
      },
      {
        source: "/terms",
        destination: "/bn/terms",
      },
      {
        source: "/privacy",
        destination: "/bn/privacy",
      },
      {
        source: "/gallery",
        destination: "/bn/gallery",
      },
      {
        source: "/gallery/:path*",
        destination: "/bn/gallery/:path*",
      },
      {
        source: "/events",
        destination: "/bn/events",
      },
      {
        source: "/events/status",
        destination: "/bn/events/status",
      },
      {
        source: "/events/:path*",
        destination: "/bn/events/:path*",
      },
    ];
  },
};

export default withPWA(withNextIntl(nextConfig));
