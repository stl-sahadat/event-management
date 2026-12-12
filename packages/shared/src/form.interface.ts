export type FieldType =
  | "short-text"
  | "long-text"
  | "number"
  | "dropdown"
  | "multi-select"
  | "radio"
  | "checkbox"
  | "date"
  | "yes-no"
  | "district-selector"
  | "geo-selector"
  | "file-upload"
  | "consent-checkbox";

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  labelBn?: string;
  helperText?: string;
  required: boolean;
  options?: string[]; // For dropdown, radio, multi-select
  geoLevel?: "division" | "district" | "upazila" | "union"; // For geo-selector or district-selector
  maxFileSizeMb?: number; // For file-upload
  allowedFileTypes?: string[]; // For file-upload e.g. ["image/jpeg", "image/png", "application/pdf"]
  conditionalVisibility?: {
    fieldId: string;
    operator: "equals" | "not-equals";
    value: any;
  };
}

export interface FormSchema {
  fields: FormField[];
}

export const BUILDER_FIELD_TYPES: ReadonlySet<FieldType> = new Set<FieldType>([
  "short-text",
  "long-text",
  "number",
  "dropdown",
  "multi-select",
  "radio",
  "checkbox",
  "date",
  "yes-no",
  "district-selector",
  "geo-selector",
  "file-upload",
  "consent-checkbox",
]);

export function isValidBuilderFormFields(
  fields: unknown,
): fields is FormField[] {
  return (
    Array.isArray(fields) &&
    fields.length > 0 &&
    fields.every(
      (f: unknown) =>
        Boolean(f) &&
        typeof f === "object" &&
        typeof (f as Record<string, unknown>).id === "string" &&
        ((f as Record<string, unknown>).id as string).length > 0 &&
        typeof (f as Record<string, unknown>).type === "string" &&
        BUILDER_FIELD_TYPES.has(
          (f as Record<string, unknown>).type as FieldType,
        ),
    )
  );
}
