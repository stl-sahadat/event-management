const SOCIAL_PROXY_HOSTS = new Set([
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "mbasic.facebook.com",
  "l.facebook.com",
  "fb.com",
  "www.fb.com",
  "fb.watch",
  "lookaside.fbsbx.com",
]);

/**
 * Resolves a gallery photo URL into a browser-renderable image source.
 * Facebook share/post URLs and lookaside URLs return HTML to browsers, so they
 * are routed through `/api/gallery/image-proxy` to extract and stream the image.
 * Direct image URLs and local paths are returned unchanged.
 */
export function resolveGalleryImageSrc(url?: string | null): string {
  if (!url) return "/file.svg";
  const trimmed = url.trim();
  if (!trimmed) return "/file.svg";

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      SOCIAL_PROXY_HOSTS.has(host) ||
      host.endsWith(".facebook.com") ||
      host.endsWith(".fbsbx.com")
    ) {
      const apiBase = process.env.NEXT_PUBLIC_API_URL;
      if (
        apiBase &&
        apiBase.startsWith("https://") &&
        !apiBase.includes(".invalid")
      ) {
        return `${apiBase.replace(/\/$/, "")}/gallery/image-proxy?url=${encodeURIComponent(trimmed)}`;
      }
      return `/api/gallery/image-proxy?url=${encodeURIComponent(trimmed)}`;
    }
  } catch {
    // Relative path (e.g. /uploads/...) — return as-is
  }

  return trimmed;
}
