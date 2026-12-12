// Test: SMS Segmentation & Campaign Cost Estimation Tests
// Purpose: Verify accurate GSM-7 vs Unicode detection, multi-part segment counting (70/67 and 160/153),
//          and campaign cost estimation for uniform and variable campaigns.

import { describe, it, expect } from "vitest";
import {
  calculateSegments,
  isUnicodeText,
  countUtf16CodeUnits,
  getSmsSegmentDetails,
  estimateCampaignCost,
  estimateCampaignCostForMessages,
  DEFAULT_SMS_COST_PER_SEGMENT_BDT,
} from "@as-sunnah/shared";

describe("SMS Segmentation (calculateSegments)", () => {
  describe("Unicode (Bangla) Segmentation", () => {
    // Helper to generate a repeating Bangla string of exact UTF-16 code unit length
    function createBanglaString(length: number): string {
      const baseChar = "ক"; // U+0995 is 1 UTF-16 code unit
      return baseChar.repeat(length);
    }

    it("should return 0 segments for empty text", () => {
      expect(calculateSegments("")).toBe(0);
    });

    it("should return 1 segment for exactly 70 Unicode characters", () => {
      const text70 = createBanglaString(70);
      expect(countUtf16CodeUnits(text70)).toBe(70);
      expect(isUnicodeText(text70)).toBe(true);
      expect(calculateSegments(text70)).toBe(1);
    });

    it("should return 2 segments for 71 Unicode characters (multi-part 67 chars/part)", () => {
      const text71 = createBanglaString(71);
      expect(countUtf16CodeUnits(text71)).toBe(71);
      expect(isUnicodeText(text71)).toBe(true);
      // Single message limit is 70; at 71 it switches to concatenated multi-part (67 chars/part)
      // Math.ceil(71 / 67) = 2
      expect(calculateSegments(text71)).toBe(2);
    });

    it("should return 2 segments for exactly 134 Unicode characters (67 * 2 = 134)", () => {
      const text134 = createBanglaString(134);
      expect(countUtf16CodeUnits(text134)).toBe(134);
      expect(isUnicodeText(text134)).toBe(true);
      // Math.ceil(134 / 67) = 2
      expect(calculateSegments(text134)).toBe(2);
    });

    it("should return 3 segments for 135 Unicode characters (67 * 2 + 1)", () => {
      const text135 = createBanglaString(135);
      expect(countUtf16CodeUnits(text135)).toBe(135);
      expect(isUnicodeText(text135)).toBe(true);
      // Math.ceil(135 / 67) = 3
      expect(calculateSegments(text135)).toBe(3);
    });

    it("should correctly segment a long authentic Bangla text", () => {
      // Authentic Bangla message announcing an As-Sunnah Foundation event
      const longBanglaText =
        "আস-সালামু আলাইকুম ওয়া রাহমাতুল্লাহ। আস-সুন্নাহ ফাউন্ডেশনের জাতীয় ইমাম ও খতিব প্রশিক্ষণ কর্মশালা ২০২৬ আগামী শুক্রবার সকাল ৯ ঘটিকায় অডিটোরিয়ামে অনুষ্ঠিত হইবে। আপনার উপস্থিতি কাম্য। রেজিষ্ট্রেশন নম্বর: ASF-2026-9921। বিস্তারিত তথ্যের জন্য আমাদের হেল্পলাইনে যোগাযোগ করুন। জাযাকুমুল্লাহু খাইরান।";

      const codeUnits = countUtf16CodeUnits(longBanglaText);
      expect(codeUnits).toBeGreaterThan(200); // 278 chars
      expect(isUnicodeText(longBanglaText)).toBe(true);

      const expectedSegments = Math.ceil(codeUnits / 67);
      expect(calculateSegments(longBanglaText)).toBe(expectedSegments);

      const details = getSmsSegmentDetails(longBanglaText);
      expect(details.segments).toBe(expectedSegments);
      expect(details.isUnicode).toBe(true);
      expect(details.encoding).toBe("UCS-2");
      expect(details.maxCharsPerSegment).toBe(67);
    });

    it("should handle boundary values for 1, 67, 201, and 202 Unicode characters", () => {
      expect(calculateSegments(createBanglaString(1))).toBe(1);
      expect(calculateSegments(createBanglaString(67))).toBe(1);
      expect(calculateSegments(createBanglaString(201))).toBe(3); // 67 * 3 = 201
      expect(calculateSegments(createBanglaString(202))).toBe(4); // 67 * 3 + 1 = 202
    });

    it("should handle surrogate pairs (emojis) as 2 UTF-16 code units", () => {
      const emojiText = "স্বাগতম 🕌"; // 'স্বাগতম ' (8 code units) + '🕌' (2 code units) = 10
      expect(countUtf16CodeUnits(emojiText)).toBe(10);
      expect(isUnicodeText(emojiText)).toBe(true);
      expect(calculateSegments(emojiText)).toBe(1);
    });
  });

  describe("GSM-7 vs Unicode Detection", () => {
    it("should identify standard English ASCII as GSM-7", () => {
      const text =
        "Hello world, your OTP code is 123456. Valid for 10 minutes.";
      expect(isUnicodeText(text)).toBe(false);
      expect(calculateSegments(text)).toBe(1);
    });

    it("should identify GSM-7 extended characters and count them as 2 units", () => {
      // Extended characters: ^ { } \ [ ~ ] | €
      const textWithBrackets = "Code: {123456}"; // '{' and '}' are in extension table
      expect(isUnicodeText(textWithBrackets)).toBe(false);

      // 160 basic characters + 1 extended character = 162 GSM units -> 2 segments
      const base159 = "A".repeat(159);
      const text161Units = base159 + "{"; // 159 + 2 = 161 units
      expect(calculateSegments(text161Units)).toBe(2);
    });

    it("should switch to Unicode immediately upon detecting any non-GSM-7 character", () => {
      const mixedText = "Hello world! আপনার কোড ১২৩৪৫৬";
      expect(isUnicodeText(mixedText)).toBe(true);

      const details = getSmsSegmentDetails(mixedText);
      expect(details.isUnicode).toBe(true);
      expect(details.encoding).toBe("UCS-2");
    });

    it("should accurately calculate GSM-7 multi-part segments (160 single, 153 multi-part)", () => {
      const text160 = "A".repeat(160);
      expect(calculateSegments(text160)).toBe(1);

      const text161 = "A".repeat(161);
      expect(calculateSegments(text161)).toBe(2); // Math.ceil(161 / 153) = 2

      const text306 = "A".repeat(306); // 153 * 2 = 306
      expect(calculateSegments(text306)).toBe(2);

      const text307 = "A".repeat(307); // 153 * 2 + 1
      expect(calculateSegments(text307)).toBe(3);
    });
  });
});

describe("Campaign Cost Estimation", () => {
  it("should estimate cost for 70 characters Unicode text across 1,000 recipients", () => {
    const text70 = "ক".repeat(70);
    const estimate = estimateCampaignCost(text70, 1000);

    expect(estimate.recipientCount).toBe(1000);
    expect(estimate.segmentsPerMessage).toBe(1);
    expect(estimate.totalSegments).toBe(1000);
    expect(estimate.isUnicode).toBe(true);
    expect(estimate.encoding).toBe("UCS-2");
    expect(estimate.characterCount).toBe(70);
    expect(estimate.costPerSegment).toBe(DEFAULT_SMS_COST_PER_SEGMENT_BDT); // 0.35
    expect(estimate.totalEstimatedCost).toBe(350); // 1000 * 1 * 0.35 = 350.00
    expect(estimate.currency).toBe("BDT");
  });

  it("should estimate cost for 71 characters Unicode text across 1,000 recipients", () => {
    const text71 = "ক".repeat(71);
    const estimate = estimateCampaignCost(text71, 1000);

    expect(estimate.recipientCount).toBe(1000);
    expect(estimate.segmentsPerMessage).toBe(2); // 71 / 67 -> 2 segments
    expect(estimate.totalSegments).toBe(2000);
    expect(estimate.totalEstimatedCost).toBe(700); // 2000 * 0.35 = 700.00
  });

  it("should estimate cost for 134 characters Unicode text across 1,000 recipients", () => {
    const text134 = "ক".repeat(134);
    const estimate = estimateCampaignCost(text134, 1000);

    expect(estimate.recipientCount).toBe(1000);
    expect(estimate.segmentsPerMessage).toBe(2); // 134 / 67 = 2
    expect(estimate.totalSegments).toBe(2000);
    expect(estimate.totalEstimatedCost).toBe(700); // 2000 * 0.35 = 700.00
  });

  it("should estimate cost for 135 characters Unicode text across 1,000 recipients", () => {
    const text135 = "ক".repeat(135);
    const estimate = estimateCampaignCost(text135, 1000);

    expect(estimate.recipientCount).toBe(1000);
    expect(estimate.segmentsPerMessage).toBe(3); // 135 / 67 -> 3 segments
    expect(estimate.totalSegments).toBe(3000);
    expect(estimate.totalEstimatedCost).toBe(1050); // 3000 * 0.35 = 1050.00
  });

  it("should support custom cost per segment", () => {
    const text70 = "ক".repeat(70);
    const customRate = 0.45;
    const estimate = estimateCampaignCost(text70, 500, customRate);

    expect(estimate.recipientCount).toBe(500);
    expect(estimate.costPerSegment).toBe(0.45);
    expect(estimate.totalEstimatedCost).toBe(225); // 500 * 1 * 0.45 = 225.00
  });

  it("should estimate cost for campaigns with variable / personalized messages", () => {
    const messages = [
      { to: "+8801700000001", text: "ক".repeat(60) }, // 1 segment
      { to: "+8801700000002", text: "ক".repeat(75) }, // 2 segments
      { to: "+8801700000003", text: "ক".repeat(140) }, // 3 segments
    ];

    const estimate = estimateCampaignCostForMessages(messages, 0.35);

    expect(estimate.recipientCount).toBe(3);
    expect(estimate.totalSegments).toBe(6); // 1 + 2 + 3 = 6
    expect(estimate.totalEstimatedCost).toBe(2.1); // 6 * 0.35 = 2.10
    expect(estimate.messageBreakdown).toHaveLength(3);
    expect(estimate.messageBreakdown[0].segments).toBe(1);
    expect(estimate.messageBreakdown[1].segments).toBe(2);
    expect(estimate.messageBreakdown[2].segments).toBe(3);
  });

  it("should handle null, undefined, and empty inputs gracefully", () => {
    expect(countUtf16CodeUnits(null as any)).toBe(0);
    expect(countUtf16CodeUnits(undefined as any)).toBe(0);
    expect(countUtf16CodeUnits("")).toBe(0);
    expect(calculateSegments(null as any)).toBe(0);
    expect(calculateSegments(undefined as any)).toBe(0);
    expect(calculateSegments("")).toBe(0);

    const emptyEstimate = estimateCampaignCost("", 100);
    expect(emptyEstimate.totalSegments).toBe(0);
    expect(emptyEstimate.totalEstimatedCost).toBe(0);
  });

  it("should fallback to default rate when NaN or negative rate is provided", () => {
    const text = "ক".repeat(70);
    const nanEstimate = estimateCampaignCost(text, 100, NaN);
    expect(nanEstimate.costPerSegment).toBe(DEFAULT_SMS_COST_PER_SEGMENT_BDT);
    expect(nanEstimate.totalEstimatedCost).toBe(35);

    const negEstimate = estimateCampaignCost(text, 100, -0.5);
    expect(negEstimate.costPerSegment).toBe(DEFAULT_SMS_COST_PER_SEGMENT_BDT);
    expect(negEstimate.totalEstimatedCost).toBe(35);
  });
});
