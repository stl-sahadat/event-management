# Bug Fix: Facebook Share URLs in Gallery Images

- **Slug**: `facebook-gallery-share-image`
- **Fixed**: 2026-11-25T10:05:00+06:00
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Added a dedicated, SSRF-safe Next.js API route (`/api/gallery/image-proxy`) and `resolveGalleryImageSrc` helper so Facebook share/post URLs and lookaside URLs resolve their `og:image` and stream valid `image/*` bytes to both the Admin Gallery and Frontend Gallery pages without modifying any other features or direct image URLs.

## Changes

| File                                            | Change   | Notes                                                                                                      |
| ----------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| `apps/web/app/api/gallery/image-proxy/route.ts` | added    | Allowlisted Facebook/Meta host validation, `og:image` resolution, `image/*` validation, 1h in-memory cache |
| `apps/web/lib/gallery-image.ts`                 | added    | Routes Facebook/Meta share & lookaside URLs to `/api/gallery/image-proxy`, passes direct URLs unchanged    |
| `apps/web/app/admin/gallery/page.tsx`           | modified | Uses `resolveGalleryImageSrc` on album cover and thumbnail previews                                        |
| `apps/web/app/[locale]/gallery/page.tsx`        | modified | Uses `resolveGalleryImageSrc` on album cards, album detail grid, and lightbox photos                       |

## Local Verification

- `npm --workspace=apps/web run typecheck && npm --workspace=apps/web run lint`
- Live Playwright check on `/bn/gallery` and `/admin/gallery` confirming `naturalWidth > 0` and visual screenshot verification.
