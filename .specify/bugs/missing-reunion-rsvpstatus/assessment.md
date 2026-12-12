# Bug Assessment: Missing `Admin.recognition.reunion.rsvpStatus` Translation Key

- **Slug**: missing-reunion-rsvpstatus
- **Created**: 2026-11-25T08:01:30+06:00
- **Source**: user screenshot `media_1795571819691_9b92a448.png` and pasted query
- **Verdict**: valid
- **Severity**: medium

## Report (verbatim or summarized)

The user reported a recurring red Next.js Dev Overlay error pill (`2 Issues`) appearing across admin panel navigation, specifically showing:
`Console Error - MISSING_MESSAGE: Could not resolve 'Admin.recognition.reunion.rsvpStatus' in messages for locale 'bn'.` at `app/admin/recognition/page.tsx (588:17) @ AdminRecognitionPage.useMemo[reunionColumns]`.

## Symptom

1. Visiting `/admin/recognition` triggers two React 19 Strict Mode `console.error` calls from `next-intl` because `reunionColumns` calls `r("rsvpStatus")` during component mount before switching tabs.
2. In Next.js Dev Mode, the client-side error overlay collects those two `console.error` events into a sticky `2 Issues` badge at the bottom-left, which stays visible even after navigating to other admin routes (such as `/admin/layer3`) until a full page reload.

## Reproduction

1. Open `http://localhost:3000/admin/recognition`.
2. Observe the Next.js Dev Overlay badge at the bottom-left displaying `2 Issues` with `MISSING_MESSAGE: Could not resolve 'Admin.recognition.reunion.rsvpStatus' in messages for locale 'bn'`.
3. Click any sidebar link (e.g., `/admin/layer3`); the `2 Issues` badge remains visible in the dev overlay.

## Root Cause Analysis

In `apps/web/app/admin/recognition/page.tsx`, line 97 binds `const r = useTranslations("Admin.recognition.reunion");`, and line 588 defines a `reunionColumns` table header via `header: r("rsvpStatus")`. However, the `"rsvpStatus"` key was omitted from `Admin.recognition.reunion` in both `apps/web/messages/bn.json` and `apps/web/messages/en.json`.

A codebase-wide static check across all `useTranslations(...)` calls in `apps/web/` confirmed `Admin.recognition.reunion.rsvpStatus` was the only missing translation key in both locales.

## Proposed Remediation

1. Add `"rsvpStatus": "অংশগ্রহণ অবস্থান (RSVP)"` under `Admin.recognition.reunion` in `apps/web/messages/bn.json`.
2. Add `"rsvpStatus": "RSVP Status"` under `Admin.recognition.reunion` in `apps/web/messages/en.json`.

## Files likely to change

- `apps/web/messages/bn.json`
- `apps/web/messages/en.json`

## Tests to add or update

- Run static translation-key completeness scan comparing all `useTranslations` usages against `bn.json` and `en.json`.
- Run `apps/web/tests/recognition-workflows.spec.ts` and verify zero `console.error` / `MISSING_MESSAGE` logs on `/admin/recognition` across all 3 tabs.
