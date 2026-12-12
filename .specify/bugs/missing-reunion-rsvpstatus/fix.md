# Bug Fix: Missing `Admin.recognition.reunion.rsvpStatus` Translation Key

- **Slug**: missing-reunion-rsvpstatus
- **Fixed**: 2026-11-25T08:03:00+06:00
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Added the missing `"rsvpStatus"` translation key under `Admin.recognition.reunion` in both Bengali (`bn.json`) and English (`en.json`) message catalogs so `AdminRecognitionPage` (`reunionColumns`) resolves cleanly without `next-intl` `MISSING_MESSAGE` console errors or Next.js Dev Overlay `2 Issues` popups.

## Changes

| File                        | Change   | Notes                                                                           |
| --------------------------- | -------- | ------------------------------------------------------------------------------- |
| `apps/web/messages/bn.json` | modified | Added `"rsvpStatus": "অংশগ্রহণ অবস্থান (RSVP)"` under `Admin.recognition.reunion` |
| `apps/web/messages/en.json` | modified | Added `"rsvpStatus": "RSVP Status"` under `Admin.recognition.reunion`           |

## Diff Highlights (optional)

```json
        "imamNameMobile": "ইমামের নাম ও মোবাইল",
+       "rsvpStatus": "অংশগ্রহণ অবস্থান (RSVP)",
        "gateEntry": "গেট প্রবেশ",
```

## Tests Added or Updated

- Verified static `useTranslations` key completeness across `apps/web` (`MISSING_COUNT=0`).
- Ran `apps/web/tests/recognition-workflows.spec.ts` (`4/4` passed).
- Verified live browser navigation to `/admin/recognition` (J-11 Reunion tab) with `CONSOLE_ERRORS: []` and zero Dev Overlay `Issues` badges.

## Local Verification

- Commands run:
  - `useTranslations` static key scan → `MISSING_COUNT=0`
  - `npm --workspace=apps/web run typecheck && npm --workspace=apps/web run lint` → exit `0`
  - `NO_SERVER=1 npx playwright test --config apps/web/playwright.config.ts tests/recognition-workflows.spec.ts --reporter=list` → `4 passed (3.5s)`
  - Playwright live browser check on `/admin/recognition` → `CONSOLE_ERRORS: []`, clean UI screenshot verified (`after-recognition-fixed.png`)

## Deviations from Assessment

- No `.specify/bugs/missing-reunion-rsvpstatus/assessment.md` existed beforehand, so the root-cause assessment was recorded alongside applying the requested fix.

## Follow-ups

- Suggest running `/speckit-bug-test slug=missing-reunion-rsvpstatus` if formal Spec Kit validation is desired.
