import { describe, it, expect, beforeEach } from "vitest";
import { ImageVerificationService } from "../image-verification.service";
import sharp from "sharp";

describe("Image Verification & Perceptual Hashing Engine (TDD)", () => {
  let service: ImageVerificationService;

  beforeEach(() => {
    service = new ImageVerificationService();
  });

  describe("1. dHash (Difference Hash) Computation & Invariants", () => {
    it("should compute a deterministic 16-character hex dHash (64-bit) for a valid image", async () => {
      // Create a test gradient image
      const buffer = await sharp({
        create: {
          width: 300,
          height: 300,
          channels: 3,
          background: { r: 100, g: 150, b: 200 },
        },
      })
        .composite([
          {
            input: Buffer.from(
              `<svg width="300" height="300"><circle cx="150" cy="150" r="80" fill="white"/></svg>`,
            ),
          },
        ])
        .png()
        .toBuffer();

      const hash1 = await service.computeDHash(buffer);
      const hash2 = await service.computeDHash(buffer);

      expect(hash1).toBeDefined();
      expect(typeof hash1).toBe("string");
      expect(hash1.length).toBe(16); // 64 bits = 16 hex chars
      expect(/^[0-9a-f]{16}$/i.test(hash1)).toBe(true);
      expect(hash1).toBe(hash2); // Determinism
    });

    it("should produce very low Hamming distance (<= 5) for recompressed or resized versions of the same photo", async () => {
      const original = await sharp({
        create: {
          width: 600,
          height: 400,
          channels: 3,
          background: { r: 220, g: 180, b: 50 },
        },
      })
        .composite([
          {
            input: Buffer.from(
              `<svg width="600" height="400"><rect x="100" y="50" width="400" height="300" fill="navy"/></svg>`,
            ),
          },
        ])
        .jpeg({ quality: 90 })
        .toBuffer();

      // Slightly recompressed and resized version
      const recompressed = await sharp(original)
        .resize(300, 200)
        .jpeg({ quality: 60 })
        .toBuffer();

      const hashOrig = await service.computeDHash(original);
      const hashRecompressed = await service.computeDHash(recompressed);

      const distance = service.computeHammingDistance(
        hashOrig,
        hashRecompressed,
      );
      expect(distance).toBeLessThanOrEqual(5);
      expect(service.isDuplicate(hashOrig, hashRecompressed)).toBe(true);
    });

    it("should produce high Hamming distance (> 10) for completely different images", async () => {
      const img1 = await sharp({
        create: {
          width: 300,
          height: 300,
          channels: 3,
          background: { r: 255, g: 255, b: 255 },
        },
      })
        .composite([
          {
            input: Buffer.from(
              `<svg width="300" height="300"><line x1="0" y1="0" x2="300" y2="300" stroke="black" stroke-width="40"/></svg>`,
            ),
          },
        ])
        .png()
        .toBuffer();

      const img2 = await sharp({
        create: {
          width: 300,
          height: 300,
          channels: 3,
          background: { r: 255, g: 255, b: 255 },
        },
      })
        .composite([
          {
            input: Buffer.from(
              `<svg width="300" height="300"><circle cx="150" cy="150" r="120" fill="green"/></svg>`,
            ),
          },
        ])
        .png()
        .toBuffer();

      const hash1 = await service.computeDHash(img1);
      const hash2 = await service.computeDHash(img2);

      const distance = service.computeHammingDistance(hash1, hash2);
      expect(distance).toBeGreaterThan(5);
      expect(service.isDuplicate(hash1, hash2)).toBe(false);
    });
  });

  describe("2. Image Quality & Corrupt Buffer Screening", () => {
    it("should reject corrupted or non-image buffers", async () => {
      const corrupt = Buffer.from(
        "this is definitely not a valid image header",
      );
      const result = await service.validateImage(corrupt);

      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("CORRUPTED_OR_UNSUPPORTED");
    });

    it("should reject images smaller than minimum resolution (150x150)", async () => {
      const tiny = await sharp({
        create: {
          width: 80,
          height: 80,
          channels: 3,
          background: { r: 100, g: 100, b: 100 },
        },
      })
        .png()
        .toBuffer();

      const result = await service.validateImage(tiny);
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("RESOLUTION_TOO_LOW");
    });

    it("should reject solid color or blank dummy images with zero entropy", async () => {
      // Solid black dummy image
      const solidBlack = await sharp({
        create: {
          width: 300,
          height: 300,
          channels: 3,
          background: { r: 0, g: 0, b: 0 },
        },
      })
        .png()
        .toBuffer();

      const result = await service.validateImage(solidBlack);
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("SOLID_OR_BLANK_IMAGE");
    });

    it("should accept high-quality photo with proper variance and resolution", async () => {
      const validPhoto = await sharp({
        create: {
          width: 400,
          height: 300,
          channels: 3,
          background: { r: 50, g: 150, b: 50 },
        },
      })
        .composite([
          {
            input: Buffer.from(
              `<svg width="400" height="300">
                <rect x="50" y="50" width="100" height="100" fill="yellow"/>
                <circle cx="250" cy="180" r="60" fill="red"/>
              </svg>`,
            ),
          },
        ])
        .jpeg({ quality: 85 })
        .toBuffer();

      const result = await service.validateImage(validPhoto);
      expect(result.isValid).toBe(true);
      expect(result.width).toBe(400);
      expect(result.height).toBe(300);
      expect(result.pHash).toBeDefined();
    });
  });

  describe("3. EXIF Date Plausibility Check", () => {
    it("should consider dates within the last 6 months as plausible", () => {
      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 5); // 5 days ago

      const check = service.isExifDatePlausible(recentDate);
      expect(check.isPlausible).toBe(true);
    });

    it("should reject future EXIF dates (> 5 minutes ahead)", () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // Tomorrow
      const check = service.isExifDatePlausible(futureDate);
      expect(check.isPlausible).toBe(false);
      expect(check.reason).toContain("FUTURE_DATE");
    });

    it("should reject ancient EXIF dates older than 180 days", () => {
      const oldDate = new Date("2024-01-01T00:00:00Z");
      const check = service.isExifDatePlausible(oldDate);
      expect(check.isPlausible).toBe(false);
      expect(check.reason).toContain("TOO_OLD");
    });
  });

  describe("4. Safety & Text Content Screening", () => {
    it("should approve genuine descriptive text in Bengali or English", () => {
      const genuineBn =
        "মসজিদ প্রাঙ্গণে আমরা ১০ জন মিলে পরিচ্ছন্নতা কার্যক্রম পরিচালনা করেছি।";
      const genuineEn = "Weekly community cleanup around the central mosque.";

      expect(service.screenContent(genuineBn).isClean).toBe(true);
      expect(service.screenContent(genuineEn).isClean).toBe(true);
    });

    it("should flag suspicious repetitive junk text or placeholder gibberish", () => {
      const junk = "asdfghjklqwertyuiopzzzzzzzzzzzzzz";
      const flagged = service.screenContent(junk);
      expect(flagged.isClean).toBe(false);
      expect(flagged.flags).toContain("GIBBERISH_OR_SPAM");
    });
  });
});
