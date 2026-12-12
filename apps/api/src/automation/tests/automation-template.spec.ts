// Test Suite: Automation Template & Privacy Redaction
// Purpose: Verify template variable substitution, zero leak of internal stars/red_flag, and SMS cost estimation

import { describe, it, expect } from "vitest";
import { AutomationTemplateService } from "../automation-template.service";

describe("AutomationTemplateService", () => {
  const service = new AutomationTemplateService();

  describe("resolveTemplate", () => {
    it("should substitute standard profile placeholders {name}, {mobile}, {district}", () => {
      const template =
        "আসসালামু আলাইকুম {name}, আপনার মোবাইল {mobile} এবং জেলা {district}।";
      const profile = {
        name: "মুহাম্মদ আব্দুল্লাহ",
        mobile: "+8801700000001",
        districtId: "ঢাকা",
      } as any;

      const resolved = service.resolveTemplate(template, profile);
      expect(resolved).toContain("মুহাম্মদ আব্দুল্লাহ");
      expect(resolved).toContain("+8801700000001");
      expect(resolved).toContain("ঢাকা");
    });

    it("should fallback to 'সম্মানিত ভাই/বোন' when recipient name is missing or blank", () => {
      const template = "প্রিয় {name}, আপনাকে স্বাগতম।";
      const resolved = service.resolveTemplate(template, { name: "" } as any);
      expect(resolved).toBe("প্রিয় সম্মানিত ভাই/বোন, আপনাকে স্বাগতম।");
    });

    it("CRITICAL PRIVACY TEST: should strictly strip and NEVER leak {stars} or {red_flag}", () => {
      const template =
        "আসসালামু আলাইকুম {name}, রেটিং: {stars}, ফ্ল্যাগ: {red_flag}!";
      const profile = {
        name: "আহমদ",
        mobile: "+8801700000002",
        stars: 5,
        red_flag: true,
      } as any;

      // Even if attacker tries passing them in extraVariables
      const extraVariables = {
        stars: "5",
        red_flag: "FLAGGED",
        rating: "HIGH",
        internalNotes: "CONFIDENTIAL",
      };

      const resolved = service.resolveTemplate(
        template,
        profile,
        extraVariables,
      );
      expect(resolved).not.toContain("5");
      expect(resolved).not.toContain("FLAGGED");
      expect(resolved).not.toContain("CONFIDENTIAL");
      expect(resolved).not.toContain("{stars}");
      expect(resolved).not.toContain("{red_flag}");
      expect(resolved).toBe("আসসালামু আলাইকুম আহমদ, রেটিং: , ফ্ল্যাগ: !");
    });

    it("should resolve human-readable geo names from relations (district, division, upazila, union)", () => {
      const template = "ঠিকানা: {division} > {district} > {upazila} > {union}।";
      const profile = {
        name: "সালেহ",
        division: { nameBn: "চট্টগ্রাম বিভাগ", name: "Chittagong" },
        district: { nameBn: "কক্সবাজার", name: "Cox's Bazar" },
        upazila: { nameBn: "চকোরিয়া", name: "Chakaria" },
        union: { nameBn: "হারবাং", name: "Harbang" },
      } as any;

      const resolved = service.resolveTemplate(template, profile);
      expect(resolved).toBe(
        "ঠিকানা: চট্টগ্রাম বিভাগ > কক্সবাজার > চকোরিয়া > হারবাং।",
      );
    });

    it("should redact Bangla privacy tokens {রেটিং}, {স্টার}, {রেড_ফ্ল্যাগ}, {পয়েন্ট}", () => {
      const template = "তথ্য: {রেটিং} / {স্টার} / {রেড_ফ্ল্যাগ} / {পয়েন্ট}!";
      const profile = { name: "তারিক" } as any;
      const resolved = service.resolveTemplate(template, profile);
      expect(resolved).toBe("তথ্য:  /  /  / !");
    });

    it("should substitute Bengali placeholders {নাম}, {মোবাইল}, {জেলা}, {বিভাগ}, {উপজেলা}, {ইউনিয়ন}", () => {
      const template =
        "আসসালামু আলাইকুম {নাম}, মোবাইল: {মোবাইল}, জেলা: {জেলা}, বিভাগ: {বিভাগ}, উপজেলা: {উপজেলা}, ইউনিয়ন: {ইউনিয়ন}।";
      const profile = {
        name: "মুহাম্মদ",
        mobile: "+8801700000001",
        district: { nameBn: "ঢাকা" },
        division: { nameBn: "ঢাকা বিভাগ" },
        upazila: { nameBn: "মিরপুর" },
        union: { nameBn: "ইউনিয়ন ১" },
      } as any;

      const resolved = service.resolveTemplate(template, profile);
      expect(resolved).toBe(
        "আসসালামু আলাইকুম মুহাম্মদ, মোবাইল: +8801700000001, জেলা: ঢাকা, বিভাগ: ঢাকা বিভাগ, উপজেলা: মিরপুর, ইউনিয়ন: ইউনিয়ন ১।",
      );
    });
  });

  describe("renderPreview & estimateTotalCampaignCost", () => {
    it("should correctly identify Unicode (Bangla) text and compute multi-part segmentation", () => {
      const banglaText =
        "আস-সুন্নাহ ফাউন্ডেশন এর উদ্যোগে আয়োজিত বিশেষ প্রশিক্ষণ কর্মসূচিতে অংশগ্রহণের জন্য আপনাকে আন্তরিক ধন্যবাদ।";
      const preview = service.renderPreview(banglaText);

      expect(preview.isUnicode).toBe(true);
      expect(preview.segments).toBeGreaterThanOrEqual(1);
      expect(preview.costEstimate).toBeGreaterThan(0);
    });

    it("should accurately estimate total campaign cost across large audience", () => {
      const sampleText = "Notice: Test SMS message.";
      const audienceSize = 1000;
      const estimate = service.estimateTotalCampaignCost(
        sampleText,
        audienceSize,
      );

      expect(estimate.recipientCount).toBe(1000);
      expect(estimate.segmentsPerMessage).toBe(1);
      expect(estimate.totalSegments).toBe(1000);
      expect(estimate.totalEstimatedCost).toBe(350); // 1000 * 0.35 BDT
      expect(estimate.currency).toBe("BDT");
    });
  });
});
