"use client";

import React, { forwardRef, useId } from "react";

export interface RadioOption {
  label: React.ReactNode;
  value: string;
  description?: string;
  disabled?: boolean;
}

export interface RadioProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type"
> {
  label?: React.ReactNode;
  description?: string;
  "data-testid"?: string;
}

export const Radio = forwardRef<HTMLInputElement, RadioProps>(
  (
    {
      label,
      description,
      id,
      disabled,
      className = "",
      "data-testid": testId = "radio",
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const radioId = id || generatedId;

    return (
      <div className="flex items-start gap-3 select-none">
        <div className="relative flex items-center justify-center min-w-[24px] min-h-[24px] pt-0.5">
          <input
            ref={ref}
            type="radio"
            id={radioId}
            disabled={disabled}
            data-testid={testId}
            className={`peer h-5 w-5 appearance-none rounded-full border border-[var(--color-border)] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 checked:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
            {...props}
          />
          <div className="pointer-events-none absolute w-2.5 h-2.5 rounded-full bg-[var(--color-primary)] opacity-0 peer-checked:opacity-100 transition-opacity duration-150" />
        </div>

        {(label || description) && (
          <label htmlFor={radioId} className="cursor-pointer text-left">
            {label && (
              <span className="block text-sm font-medium text-[var(--color-foreground)] leading-tight">
                {label}
              </span>
            )}
            {description && (
              <span className="block text-xs text-[var(--color-foreground-muted)] mt-0.5">
                {description}
              </span>
            )}
          </label>
        )}
      </div>
    );
  },
);

Radio.displayName = "Radio";

export interface RadioGroupProps {
  label?: string;
  name: string;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  options: RadioOption[];
  error?: string;
  className?: string;
  "data-testid"?: string;
}

export function RadioGroup({
  label,
  name,
  value,
  onChange,
  options,
  error,
  className = "",
  "data-testid": testId = "radio-group",
}: RadioGroupProps) {
  return (
    <fieldset className={`space-y-2.5 ${className}`} data-testid={testId}>
      {label && (
        <legend className="text-sm font-medium text-[var(--color-foreground)] mb-2 select-none">
          {label}
        </legend>
      )}
      <div className="space-y-2">
        {options.map((opt) => (
          <Radio
            key={opt.value}
            name={name}
            value={opt.value}
            checked={value === opt.value}
            onChange={onChange}
            disabled={opt.disabled}
            label={opt.label}
            description={opt.description}
          />
        ))}
      </div>
      {error && (
        <p
          role="alert"
          className="text-xs text-[var(--color-error)] mt-1 font-medium"
        >
          {error}
        </p>
      )}
    </fieldset>
  );
}
