# Spikes Project

This directory contains throwaway proofs for the following tasks:

1.  **sms/**: Mock implementation of SSL Wireless SMS sending, demonstrating Unicode segment counting (70 chars/part).
2.  **pdf/**: Proof-of-concept for Bangla PDF generation using `reportlab`. Note: Complex script shaping (conjuncts) requires careful font handling.
3.  **photos/**: Photo evidence checks, including EXIF reading, perceptual hashing for duplicate detection, and image compression.
4.  **hijri/**: Tentative Hijri date computation for Bangladesh with integer offset (-1, 0, +1), Asia/Dhaka timezone, Maghrib sunset boundaries, 12th of lunar month, first 10 days of Dhul-Hijjah, Ashura, and Ramadan preparation window.
5.  **prayer-times/**: Authoritative Asr (Hanafi) and Maghrib calculations for Bangladesh using `adhan`, 64-district coordinates, and IFB table parity comparisons.

## Running Tests

Run the TypeScript spike test suites with Vitest:

```bash
# Run both spikes
npx vitest run spikes/hijri spikes/prayer-times

# Run individually
npx vitest run spikes/hijri/hijri.spec.ts
npx vitest run spikes/prayer-times/prayer-times.spec.ts
```

## Python Prerequisites (for sms, pdf, photos)

These scripts require external Python libraries:

- `reportlab` (for PDF)
- `Pillow` (for EXIF/Compression)
- `imagehash` (for perceptual hashing)

Ensure these are installed in your environment:

```bash
pip install reportlab Pillow imagehash
```
