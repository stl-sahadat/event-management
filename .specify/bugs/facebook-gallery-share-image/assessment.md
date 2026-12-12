# Bug Assessment: Facebook Share URLs Break Gallery Images in Admin and Frontend

- **Slug**: `facebook-gallery-share-image`
- **Assessed**: 2026-11-25T10:05:00+06:00
- **Verdict**: confirmed

## Root Cause

Gallery album photos in PostgreSQL store raw URLs entered by admins (e.g., `https://www.facebook.com/share/p/1EK5gVgSSx/`). Facebook share/post URLs return `text/html` instead of `image/*` bytes, and the `og:image` endpoint (`https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=...`) also returns `text/html` to standard browser User-Agents, only serving `image/jpeg` when fetched with a social crawler User-Agent (`facebookexternalhit/1.1`). Passing these URLs directly to `<Image src={...} unoptimized />` causes broken images in both `/admin/gallery` and `/[locale]/gallery`.

## Proposed Remediation

1. Add a strict SSRF-safe server proxy route `apps/web/app/api/gallery/image-proxy/route.ts` that resolves Facebook share URLs (`og:image` extraction) and streams the underlying `image/*` bytes with caching.
2. Add `resolveGalleryImageSrc` in `apps/web/lib/gallery-image.ts` to route only Facebook/Meta share & lookaside URLs through `/api/gallery/image-proxy`, leaving direct image URLs and local paths untouched.
3. Apply `resolveGalleryImageSrc` in `apps/web/app/admin/gallery/page.tsx` and `apps/web/app/[locale]/gallery/page.tsx`.
