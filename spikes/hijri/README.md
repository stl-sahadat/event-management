# Bangladesh Hijri Calendar & Lunar Milestones Spike

This spike implements and validates the Islamic (Hijri) date calculation engine for Bangladesh, accounting for Asia/Dhaka time, integer sighting offsets (-1, 0, +1), sunset/Maghrib day transitions, and critical lunar milestones.

## Key Artifacts

- `hijri.ts`: Core module supporting tentative Hijri date computation, integer offset handling, Maghrib transitions, 12th of lunar month, first 10 days of Dhul-Hijjah, Ashura, and Ramadan preparation window.
- `hijri.spec.ts`: 12 thorough unit tests verifying offset shifting, Maghrib transitions, month boundaries, year rollovers, and event milestone intervals.
- `FINDINGS.md`: One-page technical note outlining library evaluation, regional sighting realities, and the recommended hybrid architecture for Phase 5 automation.

## Running Tests

```bash
npx vitest run spikes/hijri/hijri.spec.ts
```
