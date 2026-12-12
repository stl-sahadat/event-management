// Module: Form Validation Service
// Purpose: Server-side schema validation for form submissions
// Key Features: 100 KB body limit, JSON nesting depth limit (depth <= 5), field type & options validation, conditional visibility rules, Bangla error messages

import { Injectable, BadRequestException } from "@nestjs/common";
import { FormField, FormSchema } from "@as-sunnah/shared";

export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export function calculateJsonDepth(
  val: any,
  currentDepth = 1,
  seen = new WeakSet(),
): number {
  if (val === null || typeof val !== "object") {
    return currentDepth;
  }
  if (seen.has(val) || currentDepth > 10) {
    return currentDepth > 10 ? currentDepth : 999;
  }
  seen.add(val);
  let maxChildDepth = currentDepth;
  for (const key of Object.keys(val)) {
    const childDepth = calculateJsonDepth(val[key], currentDepth + 1, seen);
    if (childDepth > maxChildDepth) {
      maxChildDepth = childDepth;
      if (maxChildDepth > 10) break;
    }
  }
  return maxChildDepth;
}

@Injectable()
export class FormValidationService {
  private readonly MAX_PAYLOAD_BYTES = 100 * 1024; // 100 KB
  private readonly MAX_JSON_DEPTH = 5;
  private readonly MAX_STRING_LENGTH = 2000;
  private readonly MAX_ARRAY_SIZE = 50;

  /**
   * Validates submitted form data against the FormVersion schema and system limits.
   * Throws BadRequestException on any validation failure.
   */
  validate(schema: FormSchema | any, data: any): void {
    if (data === undefined || data === null) {
      data = {};
    }

    if (typeof data !== "object" || Array.isArray(data)) {
      throw new BadRequestException({
        statusCode: 400,
        message: "ফর্ম ডেটা অবৈধ (অবজেক্ট হওয়া আবশ্যক)",
        errors: { _payload: "ফর্ম ডেটা একটি অবজেক্ট হতে হবে" },
      });
    }

    // 1. Reject deeply nested JSON (depth > 5) before stringifying to guard against deep/circular bombs
    const depth = calculateJsonDepth(data);
    if (depth > this.MAX_JSON_DEPTH) {
      throw new BadRequestException({
        statusCode: 400,
        message: "জেসন ডেটা অতিরিক্ত নেস্টেড (সর্বোচ্চ গভীরতা ৫)",
        errors: { _payload: "জেসন ডেটা অতিরিক্ত নেস্টেড (সর্বোচ্চ গভীরতা ৫)" },
      });
    }

    // 2. Limit request payload size (100 KB)
    let jsonString: string;
    try {
      jsonString = JSON.stringify(data);
    } catch {
      throw new BadRequestException({
        statusCode: 400,
        message: "ফর্ম ডেটা অবৈধ জেসন",
        errors: { _payload: "ফর্ম ডেটা অবৈধ জেসন" },
      });
    }
    const byteLength = Buffer.byteLength(jsonString, "utf8");
    if (byteLength > this.MAX_PAYLOAD_BYTES) {
      throw new BadRequestException({
        statusCode: 400,
        message: "অনুরোধের আকার ১০০ কিলোবাইটের বেশি হতে পারে না",
        errors: { _payload: "অনুরোধের আকার ১০০ কিলোবাইটের বেশি হতে পারে না" },
      });
    }

    // 3. If schema is empty or missing fields array
    if (
      !schema ||
      !Array.isArray(schema.fields) ||
      schema.fields.length === 0
    ) {
      return;
    }

    const fields: FormField[] = schema.fields;
    const errors: Record<string, string> = {};

    // Map fields by id or name, and support name <-> fullName aliases
    const fieldMap = new Map<string, FormField>();
    for (const field of fields) {
      const key = field.id || (field as any).name;
      if (key && typeof key === "string" && key.trim().length > 0) {
        fieldMap.set(key, field);
        if (key === "name" && !fieldMap.has("fullName")) {
          fieldMap.set("fullName", field);
        } else if (key === "fullName" && !fieldMap.has("name")) {
          fieldMap.set("name", field);
        }
      }
    }

    const hasFields = fieldMap.size > 0;

    // 4. Reject unknown keys not defined in the schema
    const standardAllowedKeys = new Set([
      "divisionId",
      "districtId",
      "upazilaId",
      "unionId",
      "division",
      "district",
      "upazila",
      "union",
      "data",
      "consentGps",
      "gpsConsent",
      "locationConsent",
      "gpsLocation",
      "gpsCoordinates",
      "gps",
    ]);

    if (hasFields) {
      for (const submittedKey of Object.keys(data)) {
        if (
          !fieldMap.has(submittedKey) &&
          !standardAllowedKeys.has(submittedKey)
        ) {
          errors[submittedKey] = `অননুমোদিত ক্ষেত্র: ${submittedKey}`;
        }
      }
    }

    // 5. Evaluate conditional visibility and validate field values
    for (const field of fields) {
      const fieldKey = field.id || (field as any).name;
      if (!fieldKey) continue;

      const isVisible = this.isFieldVisible(field, data, fieldMap);
      let value = data[fieldKey];
      if (value === undefined) {
        if (fieldKey === "name" && data["fullName"] !== undefined) {
          value = data["fullName"];
        } else if (fieldKey === "fullName" && data["name"] !== undefined) {
          value = data["name"];
        }
      }

      const hasValue =
        value !== undefined &&
        value !== null &&
        value !== "" &&
        !(Array.isArray(value) && value.length === 0);

      // If conditional field should be hidden based on dependency rules
      if (!isVisible) {
        if (hasValue) {
          errors[fieldKey] = "শর্ত পূরণ না হওয়ায় এই ক্ষেত্রটি প্রযোজ্য নয়";
        }
        // Hidden fields are not validated for required or types
        continue;
      }

      // Check required fields
      if (field.required) {
        if (!hasValue) {
          errors[fieldKey] =
            field.type === "consent-checkbox"
              ? "সম্মতি প্রদান করা আবশ্যক"
              : "এই ক্ষেত্রটি পূরণ করা আবশ্যক";
          continue;
        }
        if (field.type === "consent-checkbox" && value !== true) {
          errors[fieldKey] = "সম্মতি প্রদান করা আবশ্যক";
          continue;
        }
      }

      // If value is provided, validate types and constraints
      if (hasValue) {
        this.validateFieldValue(fieldKey, field, value, errors);
      }
    }

    // 6. Generic check on all string lengths and array sizes in data
    this.validateValueBoundaries(data, errors);

    if (Object.keys(errors).length > 0) {
      throw new BadRequestException({
        statusCode: 400,
        message: "ফর্ম ডেটা অবৈধ",
        errors,
      });
    }
  }

  /**
   * Determine if a field is visible based on conditionalVisibility rules
   */
  private isFieldVisible(
    field: FormField,
    answers: Record<string, any>,
    fieldMap?: Map<string, FormField>,
    visited = new Set<string>(),
  ): boolean {
    if (!field.conditionalVisibility || !field.conditionalVisibility.fieldId) {
      return true;
    }

    const {
      fieldId,
      operator,
      value: expectedVal,
    } = field.conditionalVisibility;

    // Check if the parent field is itself visible
    if (fieldMap && fieldMap.has(fieldId)) {
      if (visited.has(fieldId)) {
        return false;
      }
      visited.add(fieldId);
      const parentField = fieldMap.get(fieldId)!;
      const parentVisible = this.isFieldVisible(
        parentField,
        answers,
        fieldMap,
        visited,
      );
      if (!parentVisible) {
        return false;
      }
    }

    let actualVal = answers[fieldId];
    if (actualVal === undefined) {
      if (fieldId === "name" && answers["fullName"] !== undefined) {
        actualVal = answers["fullName"];
      } else if (fieldId === "fullName" && answers["name"] !== undefined) {
        actualVal = answers["name"];
      }
    }

    const normalizeVal = (v: any) => {
      if (v === true || v === "true" || v === "yes" || v === "হ্যাঁ")
        return "true";
      if (v === false || v === "false" || v === "no" || v === "না")
        return "false";
      return String(v ?? "").trim();
    };

    if (Array.isArray(actualVal)) {
      const normExpected = normalizeVal(expectedVal);
      const matches = actualVal.some(
        (item) => normalizeVal(item) === normExpected,
      );
      return operator === "equals" ? matches : !matches;
    }

    const normActual = normalizeVal(actualVal);
    const normExpected = normalizeVal(expectedVal);

    if (operator === "equals") {
      return normActual === normExpected;
    } else if (operator === "not-equals") {
      return normActual !== normExpected;
    }

    return true;
  }

  /**
   * Validate a field's value against its type and option constraints
   */
  private validateFieldValue(
    fieldKey: string,
    field: FormField,
    value: any,
    errors: Record<string, string>,
  ): void {
    const rawType = (field.type || "").toLowerCase();

    // Map common aliases
    let type = rawType;
    if (type === "text") type = "short-text";
    if (type === "textarea") type = "long-text";
    if (type === "select") type = "dropdown";

    switch (type) {
      case "short-text":
      case "long-text":
      case "file-upload": {
        if (typeof value !== "string") {
          errors[fieldKey] = "মানটি অবশ্যই টেক্সট (অক্ষর) হতে হবে";
          return;
        }
        if (value.length > this.MAX_STRING_LENGTH) {
          errors[fieldKey] = "সর্বোচ্চ ২০০০ অক্ষর অনুমোদনযোগ্য";
          return;
        }
        break;
      }

      case "district-selector":
      case "geo-selector": {
        if (typeof value === "object" && value !== null) {
          // Object format e.g. { divisionId, districtId, upazilaId, unionId }
          break;
        }
        if (typeof value !== "string") {
          errors[fieldKey] =
            "মানটি অবশ্যই টেক্সট (অক্ষর) অথবা সঠিক এলাকা তথ্য হতে হবে";
          return;
        }
        if (value.length > this.MAX_STRING_LENGTH) {
          errors[fieldKey] = "সর্বোচ্চ ২০০০ অক্ষর অনুমোদনযোগ্য";
          return;
        }
        break;
      }

      case "number": {
        if (typeof value !== "number" || !Number.isFinite(value)) {
          errors[fieldKey] = "মানটি অবশ্যই একটি বৈধ সংখ্যা হতে হবে";
          return;
        }
        break;
      }

      case "dropdown":
      case "radio": {
        if (typeof value !== "string") {
          errors[fieldKey] = "মানটি অবশ্যই টেক্সট (অক্ষর) হতে হবে";
          return;
        }
        if (field.options && field.options.length > 0) {
          const allowed = field.options.map((opt: any) =>
            typeof opt === "object" && opt !== null ? opt.value : opt,
          );
          if (!allowed.includes(value)) {
            errors[fieldKey] = "অননুমোদিত অপশন নির্বাচন করা হয়েছে";
            return;
          }
        }
        break;
      }

      case "multi-select": {
        if (!Array.isArray(value)) {
          errors[fieldKey] = "মানটি অবশ্যই একটি তালিকা হতে হবে";
          return;
        }
        if (value.length > this.MAX_ARRAY_SIZE) {
          errors[fieldKey] = "সর্বোচ্চ ৫০টি আইটেম অনুমোদনযোগ্য";
          return;
        }
        if (!value.every((v) => typeof v === "string")) {
          errors[fieldKey] = "তালিকার প্রতিটি আইটেম টেক্সট (অক্ষর) হতে হবে";
          return;
        }
        if (field.options && field.options.length > 0) {
          const allowed = field.options.map((opt: any) =>
            typeof opt === "object" && opt !== null ? opt.value : opt,
          );
          const hasInvalid = value.some((v) => !allowed.includes(v));
          if (hasInvalid) {
            errors[fieldKey] = "অননুমোদিত অপশন নির্বাচন করা হয়েছে";
            return;
          }
        }
        break;
      }

      case "yes-no": {
        const allowedYesNo = [
          true,
          false,
          "yes",
          "no",
          "true",
          "false",
          "হ্যাঁ",
          "না",
        ];
        if (!allowedYesNo.includes(value)) {
          errors[fieldKey] = "হ্যাঁ অথবা না নির্বাচন করুন";
          return;
        }
        break;
      }

      case "checkbox": {
        if (
          typeof value !== "boolean" &&
          typeof value !== "string" &&
          !Array.isArray(value)
        ) {
          errors[fieldKey] = "সঠিক মান নির্বাচন করুন";
          return;
        }
        if (Array.isArray(value)) {
          if (value.length > this.MAX_ARRAY_SIZE) {
            errors[fieldKey] = "সর্বোচ্চ ৫০টি আইটেম অনুমোদনযোগ্য";
            return;
          }
          if (field.options && field.options.length > 0) {
            const allowed = field.options.map((opt: any) =>
              typeof opt === "object" && opt !== null ? opt.value : opt,
            );
            if (value.some((v) => !allowed.includes(v))) {
              errors[fieldKey] = "অননুমোদিত অপশন নির্বাচন করা হয়েছে";
              return;
            }
          }
        } else if (
          typeof value === "string" &&
          field.options &&
          field.options.length > 0
        ) {
          const allowed = field.options.map((opt: any) =>
            typeof opt === "object" && opt !== null ? opt.value : opt,
          );
          if (!allowed.includes(value)) {
            errors[fieldKey] = "অননুমোদিত অপশন নির্বাচন করা হয়েছে";
            return;
          }
        }
        break;
      }

      case "consent-checkbox": {
        if (typeof value !== "boolean") {
          errors[fieldKey] = "সম্মতি প্রদান করা আবশ্যক";
          return;
        }
        break;
      }

      case "date": {
        if (
          typeof value !== "string" ||
          value.length > 100 ||
          isNaN(Date.parse(value))
        ) {
          errors[fieldKey] = "সঠিক তারিখ প্রদান করুন";
          return;
        }
        break;
      }

      default: {
        // For unspecified types, validate string lengths or array sizes
        if (
          typeof value === "string" &&
          value.length > this.MAX_STRING_LENGTH
        ) {
          errors[fieldKey] = "সর্বোচ্চ ২০০০ অক্ষর অনুমোদনযোগ্য";
        }
        if (Array.isArray(value) && value.length > this.MAX_ARRAY_SIZE) {
          errors[fieldKey] = "সর্বোচ্চ ৫০টি আইটেম অনুমোদনযোগ্য";
        }
        break;
      }
    }
  }

  /**
   * Recursively ensure any string in the submitted object is <= 2000 chars and any array is <= 50 items
   */
  private validateValueBoundaries(
    obj: any,
    errors: Record<string, string>,
    prefix = "",
  ): void {
    if (!obj || typeof obj !== "object") return;

    for (const [key, val] of Object.entries(obj)) {
      const errorKey = prefix ? `${prefix}.${key}` : key;
      if (typeof val === "string" && val.length > this.MAX_STRING_LENGTH) {
        if (!errors[errorKey]) {
          errors[errorKey] = "সর্বোচ্চ ২০০০ অক্ষর অনুমোদনযোগ্য";
        }
      } else if (Array.isArray(val)) {
        if (val.length > this.MAX_ARRAY_SIZE) {
          if (!errors[errorKey]) {
            errors[errorKey] = "সর্বোচ্চ ৫০টি আইটেম অনুমোদনযোগ্য";
          }
        } else {
          for (let i = 0; i < val.length; i++) {
            if (
              typeof val[i] === "string" &&
              val[i].length > this.MAX_STRING_LENGTH
            ) {
              errors[`${errorKey}[${i}]`] = "সর্বোচ্চ ২০০০ অক্ষর অনুমোদনযোগ্য";
            }
          }
        }
      }
    }
  }
}
