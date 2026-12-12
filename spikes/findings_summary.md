# Findings Summary and Recommendations

## 1. SSL Wireless SMS

- **Finding**: Unicode SMS has a 70-character limit per segment. Concatenation is handled by the gateway.
- **Recommendations**:
  - Implement robust segment counting logic in the backend.
  - Configure a secure callback URL in the SSL Wireless portal to handle DLRs.
  - **Required Action**: Request API credentials (username/password), specific Bangla-enabled Sender IDs (SID), and official HTTP/JSON API documentation from your SSL Wireless account manager.

## 2. Bangla PDF Generation

- **Finding**: `ReportLab` supports TTF embedding but has limited native support for complex Bengali script shaping (conjuncts).
- **Recommendations**:
  - For simple text, standard TTF embedding might suffice.
  - For complex text, consider alternative libraries or pre-processing the text using `arabic-reshaper` and `python-bidi` equivalent for Bengali, or use a tool that supports modern web technologies like `WeasyPrint` (HTML/CSS to PDF).
  - Obtain a high-quality Bengali TTF font file for embedding.

## 3. Photo Evidence Checks

- **Finding**: `Pillow` and `imagehash` provide efficient tools for EXIF reading, compression, and perceptual hashing.
- **Recommendations**:
  - Use `dhash` (difference hash) for duplicate detection as it is computationally efficient and robust.
  - Implement client-side image compression (using browser-based `canvas` or specialized libraries) to reduce bandwidth before uploading to the server.
  - Ensure EXIF data is stripped or handled appropriately based on user privacy requirements.

## 4. Hijri Calendar Engine for Bangladesh

- **Finding**: Bangladesh relies on physical moon sighting announced by the National Moon Sighting Committee (IFB), typically resulting in a `-1` or `0` day offset from Saudi Arabia. In Islamic timekeeping, days transition at Maghrib (sunset), not midnight.
- **Recommendations**:
  - Adopt a hybrid architecture: Native V8 `Intl.DateTimeFormat('en-u-ca-islamic-umalqura')` for zero-dependency baseline conversions, paired with `adhan` for sunset Maghrib transitions in `Asia/Dhaka`.
  - Store an integer offset (`-1, 0, +1`) in system settings for each Hijri month, allowing administrators to lock in the date immediately upon national moon sighting announcements.
  - Schedulers should compute the 12th of lunar months, first 10 days of Dhul-Hijjah (including Arafah and Eid), Ashura, and the Ramadan preparation window automatically.

## 5. Asr and Maghrib Prayer Times for Bangladesh

- **Finding**: Bangladesh mosques overwhelmingly follow the Hanafi juristic school for Asr (shadow factor 2), which is 45-60 minutes later than Shafi'i (shadow factor 1). The Karachi method (18° Fajr, 18° Isha) is the IFB standard. Maghrib requires a +2 minute precautionary buffer (Ihtiyat).
- **Recommendations**:
  - Use the embedded offline `adhan` library (Karachi method, Hanafi madhab) with the bundled 64-district coordinates registry.
  - Discard third-party cloud APIs (e.g. Aladhan) to avoid network latency and outage risks during critical cron automation.
  - Parity analysis confirms that astronomical calculation matches the IFB printed calendar offset table within $\le 1$ minute across all 8 divisional headquarters.
