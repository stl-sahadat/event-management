# Bangladesh Prayer Times Spike

This spike explores and validates sources for **Asr** and **Maghrib** prayer times across Bangladesh for Phase 5 automation.

## Key Artifacts

- `prayer-times.ts`: Core calculation module integrating `adhan` library with Karachi method, Hanafi Asr, Asia/Dhaka timezone, and Ihtiyat buffer.
- `districts.ts`: Authoritative 64-district coordinates and Islamic Foundation Bangladesh (IFB) table minute-offset dataset.
- `prayer-times.spec.ts`: 13 comprehensive unit tests validating baseline calculations, Hanafi vs Shafi'i shadow factors, 64-district lookups, seasonal solstice shifts, and IFB parity.
- `FINDINGS.md`: One-page architectural evaluation, comparison matrix, and production recommendation.

## Running Tests

```bash
npx vitest run spikes/prayer-times/prayer-times.spec.ts
```
