// Module: Form Components
// Purpose: Reusable form components with dense calm styling and clear validation.

import React from "react";

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  helperText?: string;
}

export function InputField({
  label,
  error,
  helperText,
  id,
  ...props
}: FieldProps) {
  const inputId = id || `field-${label.replace(/\s+/g, "-").toLowerCase()}`;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-xs font-semibold text-[#0F2920]">
        {label}
      </label>
      <input
        id={inputId}
        {...props}
        className={`border rounded-lg px-3 py-2 text-xs text-[#0F2920] placeholder-[#3F564C]/70 bg-white focus:outline-none focus:ring-2 transition ${
          error
            ? "border-[#B91C1C] focus:ring-[#B91C1C]/20 focus:border-[#B91C1C]"
            : "border-[#0F2920]/20 focus:ring-[#007A3D]/20 focus:border-[#007A3D]"
        }`}
      />
      {error && (
        <span className="text-[11px] font-medium text-[#991B1B]">{error}</span>
      )}
      {helperText && !error && (
        <span className="text-[11px] text-[#3F564C]">{helperText}</span>
      )}
    </div>
  );
}

export { CascadingGeoSelector as CascadingGeoField } from "../CascadingGeoSelector";
export type { CascadingGeoValue } from "../CascadingGeoSelector";
