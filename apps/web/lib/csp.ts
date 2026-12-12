// Module: CSP Builder
// Purpose: Deterministically builds CSP directives hardened for production (SEC-003)
// Key Features: Strips localhost, 127.0.0.1, wildcard schemes, and unsafe-eval in production

export interface CspOptions {
  nodeEnv?: string;
  apiOrigin?: string;
  nonce?: string;
}

export function buildCspDirectives(options: CspOptions = {}): string[] {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const isProd = nodeEnv === "production";
  const apiOrigin =
    options.apiOrigin ??
    process.env.API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    `http://localhost:${process.env.API_PORT || process.env.PORT || "3001"}`;

  // Build connect-src: in production strictly strip localhost, 127.0.0.1 and wildcard schemes (https:, ws:, wss:)
  const connectSources = ["'self'"];
  if (!isProd) {
    connectSources.push(
      "http://localhost:3001",
      "http://127.0.0.1:3001",
      "http://localhost:3005",
      "http://10.13.130.119:3005",
      apiOrigin,
      process.env.NEXT_PUBLIC_API_URL || "http://10.13.130.119:3005",
      "http:",
      "https:",
      "ws:",
      "wss:",
    );
  } else {
    // In production, only allow real API origin if not localhost/127.0.0.1
    if (
      apiOrigin &&
      !apiOrigin.includes("localhost") &&
      !apiOrigin.includes("127.0.0.1")
    ) {
      connectSources.push(apiOrigin);
    }
    // Specific third-party origins actually used (Google Fonts)
    connectSources.push(
      "https://fonts.googleapis.com",
      "https://fonts.gstatic.com",
    );
  }

  // Strict script-src: never allow 'unsafe-inline'; use per-request nonce + fixed Next.js inline script hash
  const scriptSources = [
    "'self'",
    "'sha256-d/K02GRzihPrNLPO7b/srz5yg1w39S9kZfD4sT7q+HI='",
  ];
  if (options.nonce) {
    scriptSources.push(`'nonce-${options.nonce}'`);
  }
  if (nodeEnv === "development") {
    scriptSources.push("'unsafe-eval'");
  }

  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    `img-src 'self' data: blob: https:${!isProd ? " http:" : ""}`,
    `connect-src ${Array.from(new Set(connectSources)).join(" ")}`,
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "manifest-src 'self'",
    "media-src 'self' blob: data:",
    "frame-src 'self' https://www.google.com https://www.youtube.com https://www.youtube-nocookie.com",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ];
}

export function getCspHeaderString(options?: CspOptions): string {
  return buildCspDirectives(options).join("; ");
}
