// Module: Automation Template & Campaign Cost Service
// Purpose: Resolve template variables, enforce strict privacy redaction, and compute accurate GSM-7 / Unicode SMS segment costs
// Key Features: Zero leak of internal stars/red_flag, fallback variable defaults, BDT cost calculations

import { Injectable } from "@nestjs/common";
import { Profile } from "@prisma/client";
import {
  calculateSegments,
  estimateCampaignCost,
  isUnicodeText,
  getSmsSegmentDetails,
  CampaignCostEstimate,
  DEFAULT_SMS_COST_PER_SEGMENT_BDT,
} from "@as-sunnah/shared";

export interface RenderedTemplate {
  subject?: string;
  body: string;
  characterCount: number;
  segments: number;
  isUnicode: boolean;
  costEstimate: number;
}

@Injectable()
export class AutomationTemplateService {
  /**
   * Resolves template variables for a given recipient profile.
   * STRICT PRIVACY GUARANTEE: Internal staff rating ('stars') and 'red_flag'
   * are strictly blocked from template substitution into recipient payloads.
   */
  resolveTemplate(
    templateBody: string,
    profile?: Partial<Profile> | null,
    extraVariables: Record<string, string> = {},
  ): string {
    if (!templateBody) return "";

    const name =
      profile?.name?.trim() || extraVariables.name || "সম্মানিত ভাই/বোন";
    const mobile = profile?.mobile || extraVariables.mobile || "";
    const email = profile?.email || extraVariables.email || "";

    const districtName =
      (profile as any)?.district?.nameBn ||
      (profile as any)?.district?.name ||
      extraVariables.district ||
      profile?.districtId ||
      "";
    const divisionName =
      (profile as any)?.division?.nameBn ||
      (profile as any)?.division?.name ||
      extraVariables.division ||
      profile?.divisionId ||
      "";
    const upazilaName =
      (profile as any)?.upazila?.nameBn ||
      (profile as any)?.upazila?.name ||
      extraVariables.upazila ||
      profile?.upazilaId ||
      "";
    const unionName =
      (profile as any)?.union?.nameBn ||
      (profile as any)?.union?.name ||
      extraVariables.union ||
      profile?.unionId ||
      "";

    let resolved = templateBody
      .replace(/{(?:name|নাম)}/g, name)
      .replace(/{(?:mobile|মোবাইল)}/g, mobile)
      .replace(/{(?:email|ইমেইল)}/g, email)
      .replace(/{(?:district|জেলা)}/g, districtName)
      .replace(/{(?:division|বিভাগ)}/g, divisionName)
      .replace(/{(?:upazila|উপজেলা)}/g, upazilaName)
      .replace(/{(?:union|ইউনিয়ন)}/g, unionName);

    // Replace any extra passed variables (excluding forbidden keys)
    for (const [key, val] of Object.entries(extraVariables)) {
      if (
        /^(stars?|ratings?|red_?flags?|internal_?notes?|call_?logs?|points?|total_?points?)$/i.test(
          key,
        )
      ) {
        continue; // Never allow injecting forbidden evaluation fields
      }
      resolved = resolved.replace(new RegExp(`{${key}}`, "g"), val ?? "");
    }

    // Strip any unresolved or forbidden tokens ({stars}, {red_flag}, {points}, Bangla variants)
    resolved = resolved
      .replace(
        /{(?:stars?|ratings?|red_?flags?|internal_?notes?|call_?logs?|points?|total_?points?)}/gi,
        "",
      )
      .replace(/{(?:রেটিং|স্টার|রেড_?ফ্ল্যাগ|পয়েন্ট|পয়েন্টস)}/gi, "");

    return resolved;
  }

  /**
   * Renders and calculates segmentation metrics for a sample recipient or preview.
   */
  renderPreview(
    templateBody: string,
    sampleProfile?: Partial<Profile> | null,
    subject?: string,
  ): RenderedTemplate {
    const renderedBody = this.resolveTemplate(templateBody, sampleProfile);
    const renderedSubject = subject
      ? this.resolveTemplate(subject, sampleProfile)
      : undefined;

    const details = getSmsSegmentDetails(renderedBody);
    const costPerSegment =
      Number(process.env.SMS_COST_PER_SEGMENT) ||
      DEFAULT_SMS_COST_PER_SEGMENT_BDT;
    const costEstimate =
      Math.round(details.segments * costPerSegment * 100) / 100;

    return {
      subject: renderedSubject,
      body: renderedBody,
      characterCount: details.characterCount,
      segments: details.segments,
      isUnicode: details.isUnicode,
      costEstimate,
    };
  }

  /**
   * Calculates total campaign cost estimate in BDT across the given audience size.
   */
  estimateTotalCampaignCost(
    templateBody: string,
    audienceSize: number,
    costPerSegment: number = Number(process.env.SMS_COST_PER_SEGMENT) ||
      DEFAULT_SMS_COST_PER_SEGMENT_BDT,
  ): CampaignCostEstimate {
    return estimateCampaignCost(templateBody, audienceSize, costPerSegment);
  }
}
