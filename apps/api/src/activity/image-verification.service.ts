// Module: Image Verification & Perceptual Hashing Service
// Purpose: Automated photo verification for trainee activity submissions
// Key Features: 64-bit dHash perceptual hashing, Hamming distance comparison, image quality/entropy screening, EXIF date extraction, content safety

import { Injectable, Logger } from "@nestjs/common";
import sharp, { Metadata } from "sharp";
import exifReader from "exif-reader";

export interface ImageValidationResult {
  isValid: boolean;
  reason?: string;
  width?: number;
  height?: number;
  format?: string;
  mimeType?: string;
  sizeBytes?: number;
  pHash?: string;
  exifDate?: Date;
  isExifPlausible?: boolean;
}

@Injectable()
export class ImageVerificationService {
  private readonly logger = new Logger(ImageVerificationService.name);

  // Maximum allowed raw upload size (10 MB)
  private readonly MAX_FILE_SIZE = 10 * 1024 * 1024;
  private readonly MIN_DIMENSION = 150;
  private readonly MIN_STANDARD_DEVIATION = 2.0;

  /**
   * Computes a 64-bit difference hash (dHash) represented as a 16-character hexadecimal string.
   * Algorithm:
   * 1. Resize image to 9 columns x 8 rows (72 pixels) in grayscale.
   * 2. For each row, compare 8 adjacent pixel pairs: if P(x, y) > P(x+1, y), set bit to 1, else 0.
   * 3. 8 rows * 8 comparisons = 64 bits = 16 hex characters.
   */
  async computeDHash(buffer: Buffer): Promise<string> {
    try {
      const raw = await sharp(buffer, { failOn: "none" })
        .resize(9, 8, { fit: "fill" })
        .grayscale()
        .raw()
        .toBuffer();

      let hexResult = "";

      // 8 rows of 9 pixels each
      for (let row = 0; row < 8; row++) {
        let rowByte = 0;
        for (let col = 0; col < 8; col++) {
          const leftPixel = raw[row * 9 + col];
          const rightPixel = raw[row * 9 + col + 1];

          if (leftPixel > rightPixel) {
            rowByte |= 1 << (7 - col);
          }
        }
        hexResult += rowByte.toString(16).padStart(2, "0");
      }

      return hexResult;
    } catch {
      return "0000000000000000";
    }
  }

  /**
   * Computes the Hamming distance (number of bit positions where bits differ) between two 64-bit hex strings.
   */
  computeHammingDistance(hex1: string, hex2: string): number {
    if (!hex1 || !hex2 || hex1.length !== 16 || hex2.length !== 16) {
      return 64; // Maximum distance for invalid/missing hashes
    }

    const b1 = BigInt(`0x${hex1}`);
    const b2 = BigInt(`0x${hex2}`);
    let xor = b1 ^ b2;

    let count = 0;
    while (xor > 0n) {
      count += Number(xor & 1n);
      xor >>= 1n;
    }

    return count;
  }

  /**
   * Returns true if the Hamming distance between two perceptual hashes is <= threshold (default 5 bits).
   * 5 bits threshold reliably catches recompressed, cropped, or slightly resized photo duplicates.
   */
  isDuplicate(hex1: string, hex2: string, threshold = 5): boolean {
    return this.computeHammingDistance(hex1, hex2) <= threshold;
  }

  /**
   * Validates image buffer integrity, resolution, variance (blank/dummy screen), format, and computes dHash.
   */
  async validateImage(buffer: Buffer): Promise<ImageValidationResult> {
    if (!buffer || !Buffer.isBuffer(buffer)) {
      return { isValid: false, reason: "CORRUPTED_OR_UNSUPPORTED_BUFFER" };
    }

    if (buffer.length > this.MAX_FILE_SIZE) {
      return { isValid: false, reason: "FILE_SIZE_EXCEEDS_10MB" };
    }

    let metadata: Metadata;
    try {
      metadata = await sharp(buffer, { failOn: "none" }).metadata();
    } catch (err: any) {
      return {
        isValid: false,
        reason: `CORRUPTED_OR_UNSUPPORTED: ${err.message}`,
      };
    }

    const validFormats = ["jpeg", "jpg", "png", "webp"];
    if (
      !metadata.format ||
      !validFormats.includes(metadata.format.toLowerCase())
    ) {
      return {
        isValid: false,
        reason: `CORRUPTED_OR_UNSUPPORTED_FORMAT: ${metadata.format || "unknown"}`,
      };
    }

    const width = metadata.width || 0;
    const height = metadata.height || 0;

    if (width < this.MIN_DIMENSION || height < this.MIN_DIMENSION) {
      return {
        isValid: false,
        reason: `RESOLUTION_TOO_LOW: ${width}x${height} (minimum is ${this.MIN_DIMENSION}x${this.MIN_DIMENSION})`,
        width,
        height,
      };
    }

    // Quality / Entropy check: Verify the image is not a blank, solid-color dummy block
    const isBlank = await this.isSolidOrBlankImage(buffer);
    if (isBlank) {
      return {
        isValid: false,
        reason:
          "SOLID_OR_BLANK_IMAGE: Near-zero variance detected in image content",
        width,
        height,
      };
    }

    // Extract EXIF date if available
    const exifDate = this.extractExifDate(metadata);
    const exifCheck = exifDate
      ? this.isExifDatePlausible(exifDate)
      : { isPlausible: true };

    const pHash = await this.computeDHash(buffer);

    return {
      isValid: true,
      width,
      height,
      format: metadata.format,
      mimeType: `image/${metadata.format}`,
      sizeBytes: buffer.length,
      pHash,
      exifDate: exifDate || undefined,
      isExifPlausible: exifCheck.isPlausible,
    };
  }

  /**
   * Tests whether an image buffer is solid black, white, or single-color with near-zero pixel variance.
   */
  private async isSolidOrBlankImage(buffer: Buffer): Promise<boolean> {
    try {
      // Resize to 32x32 grayscale to measure variance cheaply
      const stats = await sharp(buffer, { failOn: "none" })
        .resize(32, 32, { fit: "fill" })
        .grayscale()
        .raw()
        .toBuffer();

      let sum = 0;
      for (let i = 0; i < stats.length; i++) {
        sum += stats[i];
      }
      const mean = sum / stats.length;

      let varianceSum = 0;
      for (let i = 0; i < stats.length; i++) {
        varianceSum += (stats[i] - mean) ** 2;
      }
      const stdDev = Math.sqrt(varianceSum / stats.length);

      return stdDev < this.MIN_STANDARD_DEVIATION;
    } catch {
      return false;
    }
  }

  /**
   * Safely extracts DateTimeOriginal or CreateDate from Sharp EXIF buffer.
   */
  private extractExifDate(metadata: Metadata): Date | null {
    if (!metadata.exif) return null;

    try {
      const parsed = exifReader(metadata.exif) as any;
      const exifObj =
        parsed?.exif || parsed?.Photo || parsed?.image || parsed?.Image;
      const dateVal =
        exifObj?.DateTimeOriginal || exifObj?.CreateDate || exifObj?.ModifyDate;

      if (dateVal instanceof Date && !isNaN(dateVal.getTime())) {
        return dateVal;
      }
      if (typeof dateVal === "string") {
        // EXIF dates often format as "YYYY:MM:DD HH:MM:SS"
        const normalized = dateVal.replace(
          /^(\d{4}):(\d{2}):(\d{2})/,
          "$1-$2-$3",
        );
        const parsedDate = new Date(normalized);
        if (!isNaN(parsedDate.getTime())) return parsedDate;
      }
    } catch {
      // EXIF reader failure ignored gracefully
    }

    return null;
  }

  /**
   * Verifies EXIF date plausibility:
   * 1. Cannot be in the future (> now + 5 minutes).
   * 2. Cannot be older than maxAgeDays (default 180 days).
   */
  isExifDatePlausible(
    date: Date,
    maxAgeDays = 180,
  ): { isPlausible: boolean; reason?: string } {
    if (!date || isNaN(date.getTime())) {
      return { isPlausible: true };
    }

    const now = Date.now();
    const dateTime = date.getTime();

    // 5 minutes clock skew tolerance
    if (dateTime > now + 5 * 60 * 1000) {
      return {
        isPlausible: false,
        reason: "FUTURE_DATE: EXIF capture time is in the future",
      };
    }

    const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
    if (dateTime < now - maxAgeMs) {
      return {
        isPlausible: false,
        reason: `TOO_OLD: EXIF capture time is older than ${maxAgeDays} days`,
      };
    }

    return { isPlausible: true };
  }

  /**
   * Lightweight safety & junk text screener.
   */
  screenContent(text?: string): { isClean: boolean; flags: string[] } {
    if (!text || text.trim().length === 0) {
      return { isClean: true, flags: [] };
    }

    const trimmed = text.trim();
    const flags: string[] = [];

    // Check for extreme repetition of identical characters (e.g. "zzzzzzzzzzzzzz")
    if (/(.)\1{9,}/.test(trimmed)) {
      flags.push("GIBBERISH_OR_SPAM");
    }

    // Check for keyboard mashing patterns with no whitespace and high length without vowels in ASCII
    if (
      trimmed.length > 20 &&
      !trimmed.includes(" ") &&
      /^[^aeiou\s]{15,}$/i.test(trimmed)
    ) {
      flags.push("GIBBERISH_OR_SPAM");
    }

    return {
      isClean: flags.length === 0,
      flags,
    };
  }

  /**
   * Re-encodes an image via Sharp with auto-rotation and NO .withMetadata(),
   * stripping all EXIF, GPS, IPTC, and XMP metadata before persistence.
   */
  async sanitizeImage(buffer: Buffer, format?: string): Promise<Buffer> {
    const pipeline = sharp(buffer, { failOn: "error" }).rotate();
    const fmt = (format || "jpeg").toLowerCase();
    if (fmt === "png") {
      return pipeline.png().toBuffer();
    }
    if (fmt === "webp") {
      return pipeline.webp({ quality: 85 }).toBuffer();
    }
    return pipeline.jpeg({ quality: 85 }).toBuffer();
  }
}
