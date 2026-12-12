// Module: Screening Criteria Service
// Purpose: Evaluates applicant form data against defined AND/OR group logic rules,
//          past-participation policies (exclude or prefer), and district quota limits.
// Key Features: Recursive rule traversal, numeric/string/set operators, bilingual reason codes,
//               central profile history inspection, district quota overflow to waitlist.

import { Injectable } from "@nestjs/common";
import { ScreeningCriteria } from "@prisma/client";

export interface ReasonDetail {
  code: string;
  en: string;
  bn: string;
}

export interface EvaluationResult {
  eligible: boolean;
  reasonCode?: string;
  reasonEn?: string;
  reasonBn?: string;
  points: number;
}

export interface DistrictQuotaConfig {
  [district: string]: number | undefined;
  default?: number;
  maxPerDistrict?: number;
}

export const STANDARD_REASONS: Record<string, { en: string; bn: string }> = {
  FAILED_EXPERIENCE: {
    en: "Insufficient experience to meet criteria",
    bn: "নির্ধারিত অভিজ্ঞতার শর্ত পূরণ হয়নি",
  },
  FAILED_EDUCATION: {
    en: "Educational qualification does not meet criteria",
    bn: "শিক্ষাগত যোগ্যতা নির্ধারিত মানদণ্ড পূরণ করে না",
  },
  FAILED_AGE: {
    en: "Age is outside the eligible range",
    bn: "বয়স অনুমোদিত সীমার মধ্যে নেই",
  },
  FAILED_DISTRICT: {
    en: "District does not match eligible locations",
    bn: "জেলা যোগ্য এলাকার তালিকার অন্তর্ভুক্ত নয়",
  },
  DISTRICT_QUOTA_EXCEEDED: {
    en: "District quota full; placed on waitlist",
    bn: "জেলার আসন কোটা পূর্ণ হওয়ায় অপেক্ষমাণ তালিকায় রাখা হয়েছে",
  },
  PREVIOUS_ATTENDEE_EXCLUDED: {
    en: "Previous attendees of this course are excluded by policy",
    bn: "পূর্বে এই কোর্সে অংশগ্রহণকারীদের পুনরায় ভর্তির সুযোগ নেই",
  },
  NOT_ELIGIBLE_OR_FAILED: {
    en: "Failed to meet any alternative eligibility conditions",
    bn: "বিকল্প যোগ্যতার কোনো শর্তই পূরণ হয়নি",
  },
  INVALID_RULE_TYPE: {
    en: "Invalid rule configuration type",
    bn: "অনুপযুক্ত নিয়ম বিন্যাস ধরণ",
  },
  INVALID_OPERATOR: {
    en: "Invalid comparison operator in criteria rule",
    bn: "মানদণ্ডে অবৈধ তুলনা অপারেটর প্রয়োগ করা হয়েছে",
  },
  ADMIN_OVERRIDE: {
    en: "Screening outcome overridden by administrator",
    bn: "অ্যাডমিনিস্ট্রেটর কর্তৃক ফলাফল পরিবর্তন করা হয়েছে",
  },
  PROMOTED_FROM_WAITLIST: {
    en: "Promoted from waitlist to eligible",
    bn: "অপেক্ষমাণ তালিকা থেকে উত্তীর্ণ করা হয়েছে",
  },
};

export function resolveReason(
  code: string,
  customEn?: string,
  customBn?: string,
): ReasonDetail {
  if (STANDARD_REASONS[code]) {
    return {
      code,
      en: customEn || STANDARD_REASONS[code].en,
      bn: customBn || STANDARD_REASONS[code].bn,
    };
  }
  if (code.startsWith("FAILED_")) {
    const field = code.replace("FAILED_", "");
    return {
      code,
      en: customEn || `Failed requirement for ${field}`,
      bn: customBn || `${field} এর প্রয়োজনীয় শর্ত পূরণ হয়নি`,
    };
  }
  return {
    code,
    en: customEn || code,
    bn: customBn || code,
  };
}

@Injectable()
export class CriteriaService {
  /**
   * Evaluates application data against screening criteria.
   * Supports AND/OR groups, conditions, past-participation rules, and context.
   */
  evaluate(
    applicationData: any,
    criteria: ScreeningCriteria | { rules: any; event?: any },
    context?: { event?: any },
  ): EvaluationResult {
    const rules = (criteria as any)?.rules as any;
    const eventContext =
      context?.event || (criteria as any)?.event || applicationData?.event;

    if (!rules) {
      return { eligible: true, points: 0 };
    }

    // Evaluate top-level past participation if explicitly defined in criteria/rules root
    const pastParticipationRule =
      rules?.pastParticipation || (criteria as any)?.pastParticipation;
    if (pastParticipationRule) {
      const pastRes = this.evaluatePastParticipation(
        applicationData,
        pastParticipationRule,
        eventContext,
      );
      if (!pastRes.eligible) return pastRes;
      const baseResult = this.evaluateRules(
        applicationData,
        rules,
        eventContext,
      );
      if (!baseResult.eligible) return baseResult;
      return {
        ...baseResult,
        points: baseResult.points + pastRes.points,
      };
    }

    return this.evaluateRules(applicationData, rules, eventContext);
  }

  /**
   * Helper to resolve bilingual reason code details.
   */
  getReason(code: string): ReasonDetail {
    return resolveReason(code);
  }

  /**
   * Recursively evaluates rules tree (AND, OR, CONDITION, PAST_PARTICIPATION).
   */
  private evaluateRules(
    data: any,
    rules: any,
    context?: any,
  ): EvaluationResult {
    if (!rules) {
      return { eligible: true, points: 0 };
    }

    if (rules.type === "PAST_PARTICIPATION") {
      return this.evaluatePastParticipation(data, rules, context);
    }

    if (rules.type === "CONDITION") {
      return this.evaluateCondition(data, rules, context);
    }

    if (rules.type === "AND") {
      let totalPoints = 0;
      for (const condition of rules.conditions || []) {
        const res = this.evaluateRules(data, condition, context);
        if (!res.eligible) return res;
        totalPoints += res.points;
      }
      return { eligible: true, points: totalPoints };
    }

    if (rules.type === "OR") {
      let maxEligiblePoints = -1;
      let anyPassed = false;
      for (const condition of rules.conditions || []) {
        const res = this.evaluateRules(data, condition, context);
        if (res.eligible) {
          anyPassed = true;
          if (res.points > maxEligiblePoints) {
            maxEligiblePoints = res.points;
          }
        }
      }
      if (anyPassed) {
        return { eligible: true, points: Math.max(0, maxEligiblePoints) };
      }
      return this.createFailure("NOT_ELIGIBLE_OR_FAILED");
    }

    return this.createFailure("INVALID_RULE_TYPE");
  }

  /**
   * Evaluates past-participation rules against central profile history.
   * Modes:
   *  - EXCLUDE: Previous attendees of the same course are marked NOT_ELIGIBLE.
   *  - PREFER: Previous attendees of the same course receive bonus points.
   */
  evaluatePastParticipation(
    data: any,
    rule: {
      mode?: "EXCLUDE" | "PREFER" | string;
      course?: string;
      courseType?: string;
      points?: number;
    },
    context?: any,
  ): EvaluationResult {
    const mode = (rule.mode || "EXCLUDE").toUpperCase();
    const bonusPoints = Number(rule.points) || 50;
    const attended = this.hasAttendedSameCourse(
      data,
      rule.course || rule.courseType,
      context,
    );

    if (mode === "EXCLUDE") {
      if (attended) {
        return this.createFailure("PREVIOUS_ATTENDEE_EXCLUDED");
      }
      return { eligible: true, points: 0 };
    }

    if (mode === "PREFER") {
      if (attended) {
        return { eligible: true, points: bonusPoints };
      }
      return { eligible: true, points: 0 };
    }

    return this.createFailure("INVALID_RULE_TYPE");
  }

  /**
   * Checks whether the applicant attended the same course based on central profile history
   * (check-ins, certificates, attendances, or profile metadata).
   */
  hasAttendedSameCourse(
    data: any,
    targetCourse?: string,
    context?: any,
  ): boolean {
    if (!data) return false;

    // Explicit override flags
    if (data.hasAttendedSameCourse !== undefined)
      return Boolean(data.hasAttendedSameCourse);
    if (data.isPastAttendee !== undefined) return Boolean(data.isPastAttendee);
    if (
      data.pastParticipation !== undefined &&
      typeof data.pastParticipation === "boolean"
    ) {
      return data.pastParticipation;
    }

    const courseToMatch = (
      targetCourse ||
      context?.type ||
      context?.title ||
      data?.course ||
      data?.courseTitle ||
      data?.eventType
    )?.toLowerCase();
    const currentEventId = context?.id || data?.eventId;

    const profile = data.profile || data;

    // 1. Inspect profile checkIns
    const checkIns = profile.checkIns || data.checkIns;
    if (Array.isArray(checkIns)) {
      for (const ci of checkIns) {
        if (currentEventId && ci.eventId === currentEventId) continue;
        if (!courseToMatch) return true; // Any past check-in qualifies if no course specified
        const eventTitle = ci.event?.title?.toLowerCase();
        const eventType = ci.event?.type?.toLowerCase();
        if (
          ci.eventId === targetCourse ||
          (eventTitle &&
            (eventTitle.includes(courseToMatch) ||
              courseToMatch.includes(eventTitle))) ||
          (eventType &&
            (eventType === courseToMatch || courseToMatch.includes(eventType)))
        ) {
          return true;
        }
      }
    }

    // 2. Inspect profile certificates
    const certificates = profile.certificates || data.certificates;
    if (Array.isArray(certificates)) {
      for (const cert of certificates) {
        if (currentEventId && cert.eventId === currentEventId) continue;
        if (!courseToMatch) return true;
        const certTitle = (
          cert.trainingTitle ||
          cert.courseTitle ||
          ""
        )?.toLowerCase();
        if (
          certTitle &&
          (certTitle.includes(courseToMatch) ||
            courseToMatch.includes(certTitle))
        ) {
          return true;
        }
      }
    }

    // 3. Inspect profile attendances
    const attendances = profile.attendances || data.attendances;
    if (Array.isArray(attendances)) {
      for (const att of attendances) {
        const event = att.classSession?.event;
        if (
          currentEventId &&
          (att.eventId === currentEventId ||
            att.classSession?.eventId === currentEventId)
        )
          continue;
        if (!courseToMatch) return true;
        const eventTitle = event?.title?.toLowerCase();
        const eventType = event?.type?.toLowerCase();
        if (
          (eventTitle &&
            (eventTitle.includes(courseToMatch) ||
              courseToMatch.includes(eventTitle))) ||
          (eventType &&
            (eventType === courseToMatch || courseToMatch.includes(eventType)))
        ) {
          return true;
        }
      }
    }

    // 4. Inspect past courses string/array in profile or data
    const pastCourses =
      profile.pastCourses ||
      data.pastCourses ||
      profile.attendedCourses ||
      data.attendedCourses ||
      profile.metadata?.pastCourses ||
      data.metadata?.pastCourses;
    if (Array.isArray(pastCourses)) {
      if (!courseToMatch && pastCourses.length > 0) return true;
      if (
        courseToMatch &&
        pastCourses.some((c: string) => {
          if (!c || typeof c !== "string") return false;
          const lower = c.toLowerCase();
          return lower.includes(courseToMatch) || courseToMatch.includes(lower);
        })
      ) {
        return true;
      }
    } else if (typeof pastCourses === "string") {
      const lower = pastCourses.toLowerCase();
      if (!courseToMatch && lower.trim().length > 0) return true;
      if (
        courseToMatch &&
        (lower.includes(courseToMatch) || courseToMatch.includes(lower))
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Evaluates an atomic rule condition.
   */
  private evaluateCondition(
    data: any,
    rule: any,
    context?: any,
  ): EvaluationResult {
    // Check if this condition is an embedded past-participation rule
    if (
      rule.field === "pastParticipation" ||
      rule.field === "past_participation"
    ) {
      return this.evaluatePastParticipation(
        data,
        {
          mode: rule.value || rule.mode,
          course: rule.course,
          points: rule.points,
        },
        context,
      );
    }

    let fieldValue = this.extractFieldValue(data, rule.field);
    const targetValue = rule.value;
    const points = Number(rule.points) || 10;

    switch (rule.operator) {
      case "==":
        if (fieldValue == targetValue) return { eligible: true, points };
        if (
          typeof fieldValue === "string" &&
          typeof targetValue === "string" &&
          fieldValue.trim().toLowerCase() === targetValue.trim().toLowerCase()
        ) {
          return { eligible: true, points };
        }
        return this.createFailure(`FAILED_${rule.field}`);

      case "!=":
        if (
          typeof fieldValue === "string" &&
          typeof targetValue === "string" &&
          fieldValue.trim().toLowerCase() === targetValue.trim().toLowerCase()
        ) {
          return this.createFailure(`FAILED_${rule.field}`);
        }
        return fieldValue != targetValue
          ? { eligible: true, points }
          : this.createFailure(`FAILED_${rule.field}`);

      case ">=":
        if (
          fieldValue === null ||
          fieldValue === undefined ||
          isNaN(Number(fieldValue))
        ) {
          return this.createFailure(`FAILED_${rule.field}`);
        }
        return Number(fieldValue) >= Number(targetValue)
          ? { eligible: true, points }
          : this.createFailure(`FAILED_${rule.field}`);

      case "<=":
        if (
          fieldValue === null ||
          fieldValue === undefined ||
          isNaN(Number(fieldValue))
        ) {
          return this.createFailure(`FAILED_${rule.field}`);
        }
        return Number(fieldValue) <= Number(targetValue)
          ? { eligible: true, points }
          : this.createFailure(`FAILED_${rule.field}`);

      case ">":
        if (
          fieldValue === null ||
          fieldValue === undefined ||
          isNaN(Number(fieldValue))
        ) {
          return this.createFailure(`FAILED_${rule.field}`);
        }
        return Number(fieldValue) > Number(targetValue)
          ? { eligible: true, points }
          : this.createFailure(`FAILED_${rule.field}`);

      case "<":
        if (
          fieldValue === null ||
          fieldValue === undefined ||
          isNaN(Number(fieldValue))
        ) {
          return this.createFailure(`FAILED_${rule.field}`);
        }
        return Number(fieldValue) < Number(targetValue)
          ? { eligible: true, points }
          : this.createFailure(`FAILED_${rule.field}`);

      case "in":
        if (!Array.isArray(targetValue)) {
          return this.createFailure(`FAILED_${rule.field}`);
        }
        const matchesIn = targetValue.some((v: any) => {
          if (v == fieldValue) return true;
          if (
            typeof v === "string" &&
            typeof fieldValue === "string" &&
            v.trim().toLowerCase() === fieldValue.trim().toLowerCase()
          ) {
            return true;
          }
          return false;
        });
        return matchesIn
          ? { eligible: true, points }
          : this.createFailure(`FAILED_${rule.field}`);

      case "not_in":
        if (!Array.isArray(targetValue)) {
          return this.createFailure(`FAILED_${rule.field}`);
        }
        const matchesNotIn = targetValue.some((v: any) => {
          if (v == fieldValue) return true;
          if (
            typeof v === "string" &&
            typeof fieldValue === "string" &&
            v.trim().toLowerCase() === fieldValue.trim().toLowerCase()
          ) {
            return true;
          }
          return false;
        });
        return !matchesNotIn
          ? { eligible: true, points }
          : this.createFailure(`FAILED_${rule.field}`);

      case "contains":
        return typeof fieldValue === "string" &&
          typeof targetValue === "string" &&
          fieldValue.toLowerCase().includes(targetValue.toLowerCase())
          ? { eligible: true, points }
          : this.createFailure(`FAILED_${rule.field}`);

      default:
        return this.createFailure("INVALID_OPERATOR");
    }
  }

  /**
   * Helper to extract field value with multi-level fallback across data, metadata, profile, and geo units.
   */
  private extractFieldValue(data: any, field: string): any {
    if (!data) return undefined;
    if (data[field] !== undefined) return data[field];
    if (data.metadata && data.metadata[field] !== undefined)
      return data.metadata[field];
    if (data.profile && data.profile[field] !== undefined)
      return data.profile[field];

    // Geo unit entity fallback (e.g. field "district" matches profile.district.name)
    if (
      field === "district" &&
      (data.profile?.district?.name || data.profile?.district?.nameBn)
    ) {
      return data.profile.district.name || data.profile.district.nameBn;
    }
    if (
      field === "division" &&
      (data.profile?.division?.name || data.profile?.division?.nameBn)
    ) {
      return data.profile.division.name || data.profile.division.nameBn;
    }
    if (
      field === "upazila" &&
      (data.profile?.upazila?.name || data.profile?.upazila?.nameBn)
    ) {
      return data.profile.upazila.name || data.profile.upazila.nameBn;
    }
    if (
      field === "union" &&
      (data.profile?.union?.name || data.profile?.union?.nameBn)
    ) {
      return data.profile.union.name || data.profile.union.nameBn;
    }

    // Try `fieldId` suffix
    const idField = `${field}Id`;
    if (data[idField] !== undefined) return data[idField];
    if (data.metadata?.[idField] !== undefined) return data.metadata[idField];
    if (data.profile?.[idField] !== undefined) return data.profile[idField];

    return undefined;
  }

  /**
   * Applies district quota limits to a collection of evaluated candidates.
   * If quota is full for a district, subsequent eligible applicants become WAITLIST in rank order.
   */
  applyDistrictQuotas<
    T extends {
      outcome: string;
      points: number;
      rank?: number | null;
      reasonCode?: string | null;
      reasonEn?: string | null;
      reasonBn?: string | null;
      district?: string;
      data?: any;
      profile?: any;
    },
  >(candidates: T[], quotaConfig?: DistrictQuotaConfig | number): T[] {
    if (!quotaConfig) return candidates;

    const normalizedConfig: Record<string, number> = {};
    let defaultQuota: number | undefined;

    if (typeof quotaConfig === "number") {
      defaultQuota = quotaConfig;
    } else if (typeof quotaConfig === "object" && quotaConfig !== null) {
      defaultQuota =
        quotaConfig.default !== undefined
          ? Number(quotaConfig.default)
          : quotaConfig.maxPerDistrict !== undefined
            ? Number(quotaConfig.maxPerDistrict)
            : undefined;
      for (const [key, val] of Object.entries(quotaConfig)) {
        if (
          key !== "default" &&
          key !== "maxPerDistrict" &&
          val !== undefined &&
          val !== null &&
          !isNaN(Number(val))
        ) {
          normalizedConfig[key.toLowerCase()] = Number(val);
        }
      }
    }

    // Process only eligible candidates in points descending rank order
    const eligibleList = candidates
      .filter((c) => c.outcome === "ELIGIBLE")
      .sort((a, b) => (b.points || 0) - (a.points || 0));

    const districtCounts: Record<string, number> = {};

    for (const candidate of eligibleList) {
      // If candidate was manually overridden to ELIGIBLE by an admin, do not demote to WAITLIST
      if ((candidate as any).isOverridden && candidate.outcome === "ELIGIBLE") {
        continue;
      }

      const rawDistrict =
        candidate.district ||
        candidate.data?.district ||
        candidate.profile?.district?.name ||
        candidate.profile?.district?.nameBn ||
        candidate.profile?.districtId ||
        "general";

      const districtKey = String(rawDistrict).toLowerCase();
      const altDistrictKey = (
        candidate.profile?.district?.nameBn ||
        candidate.profile?.district?.name ||
        ""
      )?.toLowerCase();

      const quota =
        normalizedConfig[districtKey] ??
        (altDistrictKey ? normalizedConfig[altDistrictKey] : undefined) ??
        defaultQuota;

      if (quota !== undefined) {
        const currentCount = districtCounts[districtKey] || 0;
        if (currentCount >= quota) {
          // Quota exceeded: transition to WAITLIST
          candidate.outcome = "WAITLIST";
          const reason = resolveReason("DISTRICT_QUOTA_EXCEEDED");
          candidate.reasonCode = reason.code;
          candidate.reasonEn = reason.en;
          candidate.reasonBn = reason.bn;
        } else {
          districtCounts[districtKey] = currentCount + 1;
        }
      }
    }

    // Re-rank remaining ELIGIBLE candidates descending strictly by points (preserving stable input order on tie)
    const remainingEligible = candidates
      .filter((c) => c.outcome === "ELIGIBLE")
      .sort((a, b) => (b.points || 0) - (a.points || 0));

    remainingEligible.forEach((c, idx) => {
      c.rank = idx + 1;
    });

    // Re-rank WAITLIST candidates descending strictly by points (preserving stable input order on tie)
    const waitlistCandidates = candidates
      .filter((c) => c.outcome === "WAITLIST")
      .sort((a, b) => (b.points || 0) - (a.points || 0));

    waitlistCandidates.forEach((c, idx) => {
      c.rank = idx + 1;
    });

    // Ensure ineligible candidates have rank null
    for (const c of candidates) {
      if (c.outcome !== "ELIGIBLE" && c.outcome !== "WAITLIST") {
        c.rank = null;
      }
    }

    return candidates;
  }

  /**
   * Helper to construct a standard failure result with bilingual reason codes.
   */
  private createFailure(reasonCode: string): EvaluationResult {
    const reason = resolveReason(reasonCode);
    return {
      eligible: false,
      reasonCode: reason.code,
      reasonEn: reason.en,
      reasonBn: reason.bn,
      points: 0,
    };
  }
}
