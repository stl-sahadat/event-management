// Module: Public Application Form
// Purpose: Multi-step offline-first event application form with progress indicator,
//          draft persistence, field validation, and calm confirmation animation.
// Key Features: Step progress bar, slide transitions, localStorage auto-save,
//               accessible ARIA feedback, 100% Bengali localization.

"use client";

import React, { useState, useId, useEffect } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { isValidBuilderFormFields, type FormField } from "@as-sunnah/shared";
import DynamicEventForm from "./DynamicEventForm";
import {
  CascadingGeoSelector,
  CascadingGeoValue,
} from "./CascadingGeoSelector";
import { useMotionOk } from "@/lib/motion.config";
import { toBengaliDigits } from "@/lib/date-utils";
import TurnstileWidget from "./TurnstileWidget";

interface ApplicationFormProps {
  eventId: string;
}

interface FormState {
  mobile: string;
  name: string;
  data: string;
  divisionId: string;
  districtId: string;
  upazilaId: string;
  unionId: string;
}

interface FieldErrors {
  mobile?: string;
  name?: string;
}

export default function ApplicationForm({ eventId }: ApplicationFormProps) {
  const locale = useLocale();
  const isEn = locale === "en";
  const fmtNum = (n: number | string) => (isEn ? String(n) : toBengaliDigits(n));
  const formId = useId();
  const motionOk = useMotionOk();
  const storageKey = `draft_application_${eventId}`;

  // Form State initialized from localStorage draft
  const [formData, setFormData] = useState<FormState>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(`draft_application_${eventId}`);
        if (saved) {
          return JSON.parse(saved);
        }
      } catch {
        // Fallback to empty on parse error
      }
    }
    return {
      mobile: "",
      name: "",
      data: "",
      divisionId: "",
      districtId: "",
      upazilaId: "",
      unionId: "",
    };
  });

  // Current Step: 1 = Personal, 2 = Geo Location, 3 = Extra Info & Submit
  const [currentStep, setCurrentStep] = useState<number>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(`draft_application_${eventId}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.data) return 3;
          if (parsed.divisionId || parsed.districtId) return 2;
        }
      } catch {
        // ignore
      }
    }
    return 1;
  });

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [trackingNumber, setTrackingNumber] = useState<string>("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string>("");
  const [customSchema, setCustomSchema] = useState<{
    version: number;
    fields: FormField[];
  } | null>(null);
  const [schemaInvalid, setSchemaInvalid] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/forms/event/${eventId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((def) => {
        if (!active || !def?.versions?.length) return;
        const latest = def.versions[0];
        const fields = latest?.schema?.fields;
        if (isValidBuilderFormFields(fields)) {
          setCustomSchema({
            version: latest.version || 1,
            fields,
          });
          setSchemaInvalid(false);
        } else {
          setSchemaInvalid(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [eventId]);

  // Helper to format current time
  const getFormattedTime = () => {
    const now = new Date();
    const h = now.getHours();
    const m = String(now.getMinutes()).padStart(2, "0");
    return isEn ? `${h}:${m}` : `${toBengaliDigits(h)}:${toBengaliDigits(m)}`;
  };

  // Validation function
  const validateStep = (step: number): boolean => {
    const errors: FieldErrors = {};
    if (step === 1 || step === 3) {
      if (!formData.name.trim()) {
        errors.name = isEn
          ? "Full name is required (at least 2 characters)"
          : "আপনার পূর্ণ নাম আবশ্যক (কমপক্ষে ২ অক্ষর)";
      } else if (formData.name.trim().length < 2) {
        errors.name = isEn
          ? "Name must be at least 2 characters long"
          : "নামের দৈর্ঘ্য কমপক্ষে ২ অক্ষরের হতে হবে";
      }

      const mobileClean = formData.mobile.replace(/\s+/g, "");
      const bdMobilePattern = /^(?:\+?88)?01[3-9]\d{8}$/;
      if (!mobileClean) {
        errors.mobile = isEn
          ? "Mobile number is required"
          : "মোবাইল নম্বর প্রদান আবশ্যক";
      } else if (!bdMobilePattern.test(mobileClean)) {
        errors.mobile = isEn
          ? "Please enter a valid 11-digit mobile number (e.g., 017XXXXXXXX)"
          : "অনুগ্রহ করে একটি সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)";
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    const newData = { ...formData, [name]: value };
    setFormData(newData);
    localStorage.setItem(storageKey, JSON.stringify(newData));
    setLastSavedTime(getFormattedTime());

    // Clear error for field being edited
    if (fieldErrors[name as keyof FieldErrors]) {
      setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleGeoChange = (geo: CascadingGeoValue) => {
    const newData: FormState = {
      ...formData,
      divisionId: geo.divisionId || "",
      districtId: geo.districtId || "",
      upazilaId: geo.upazilaId || "",
      unionId: geo.unionId || "",
    };
    setFormData(newData);
    localStorage.setItem(storageKey, JSON.stringify(newData));
    setLastSavedTime(getFormattedTime());
  };

  const handleRequestOtpAutofill = async () => {
    setOtpMessage(null);
    const mobileClean = formData.mobile.replace(/\s+/g, "");
    if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(mobileClean)) {
      setFieldErrors((prev) => ({
        ...prev,
        mobile: isEn
          ? "Please enter a valid 11-digit mobile number (e.g., 017XXXXXXXX)"
          : "সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)",
      }));
      return;
    }
    setOtpBusy(true);
    try {
      const res = await fetch("/api/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: mobileClean, purpose: "AUTH" }),
      });
      if (res.ok) {
        setOtpSent(true);
        setOtpMessage(
          isEn
            ? "A 6-digit OTP has been sent to your mobile number."
            : "আপনার মোবাইলে ৬ ডিজিটের ওটিপি পাঠানো হয়েছে।",
        );
      } else {
        setOtpMessage(
          isEn
            ? "Could not send OTP; please fill in your details directly below."
            : "ওটিপি পাঠানো যায়নি; আপনি সরাসরি নিচে তথ্য পূরণ করুন।",
        );
      }
    } catch {
      setOtpMessage(
        isEn
          ? "Unable to reach the OTP verification service."
          : "ওটিপি সার্ভিসে সংযোগ পাওয়া যায়নি।",
      );
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtpAutofill = async () => {
    if (!otpCode.trim()) return;
    setOtpBusy(true);
    setOtpMessage(null);
    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: formData.mobile.replace(/\s+/g, ""),
          code: otpCode.trim(),
          purpose: "AUTH",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.profile) {
        const updated: FormState = {
          ...formData,
          name: data.profile.name || formData.name,
          divisionId: data.profile.divisionId || formData.divisionId,
          districtId: data.profile.districtId || formData.districtId,
          upazilaId: data.profile.upazilaId || formData.upazilaId,
          unionId: data.profile.unionId || formData.unionId,
        };
        setFormData(updated);
        localStorage.setItem(storageKey, JSON.stringify(updated));
        setOtpSent(false);
        setOtpCode("");
        setOtpMessage(
          isEn
            ? "Previous profile details auto-filled successfully."
            : "পূর্বের প্রোফাইল তথ্য অটো-ফিল করা হয়েছে।",
        );
      } else {
        setOtpMessage(
          data?.message ||
            (isEn ? "Unable to verify OTP code." : "ওটিপি যাচাই করা যায়নি।"),
        );
      }
    } catch {
      setOtpMessage(
        isEn
          ? "Network error occurred while verifying OTP."
          : "ওটিপি যাচাইয়ের সময় নেটওয়ার্ক সমস্যা হয়েছে।",
      );
    } finally {
      setOtpBusy(false);
    }
  };

  const handleNextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(3, prev + 1));
    }
  };

  const handlePrevStep = () => {
    setCurrentStep((prev) => Math.max(1, prev - 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(3)) {
      setCurrentStep(1);
      return;
    }

    setStatusMessage(null);
    setIsSuccess(false);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/forms/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          mobile: formData.mobile,
          data: {
            fullName: formData.name,
            data: formData.data,
            divisionId: formData.divisionId || undefined,
            districtId: formData.districtId || undefined,
            upazilaId: formData.upazilaId || undefined,
            unionId: formData.unionId || undefined,
          },
          ...(captchaToken ? { captchaToken } : {}),
        }),
      });

      if (response.ok) {
        const resData = await response.json().catch(() => ({}));
        localStorage.removeItem(storageKey);
        setIsSuccess(true);
        const suffixRand = Math.floor(1000 + Math.random() * 9000);
        const realTracking =
          resData?.confirmationNumber ||
          resData?.id ||
          `ASF-${eventId.slice(0, 4).toUpperCase()}-${isEn ? suffixRand : toBengaliDigits(suffixRand)}`;
        setTrackingNumber(realTracking);
        setStatusMessage(
          isEn
            ? "Application submitted successfully"
            : "আবেদন সফলভাবে গৃহীত হয়েছে",
        );
        setFormData({
          mobile: "",
          name: "",
          data: "",
          divisionId: "",
          districtId: "",
          upazilaId: "",
          unionId: "",
        });
        setCurrentStep(1);
      } else {
        const errorData = await response.json().catch(() => ({}));
        setIsSuccess(false);
        setStatusMessage(
          errorData.message ||
            (isEn
              ? "Submission failed (already applied or invalid input)"
              : "আবেদন সম্পন্ন করা যায়নি"),
        );
      }
    } catch (error) {
      console.error("Submission error:", error);
      setIsSuccess(false);
      setStatusMessage(
        isEn
          ? "Submission failed due to network error."
          : "নেটওয়ার্ক সমস্যার কারণে আবেদন ব্যর্থ হয়েছে",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // STEP CALCULATION
  const steps = [
    { id: 1, title: isEn ? "Personal Info" : "ব্যক্তিগত তথ্য" },
    { id: 2, title: isEn ? "Select Location" : "এলাকা নির্বাচন" },
    { id: 3, title: isEn ? "Experience & Submit" : "অভিজ্ঞতা ও জমা" },
  ];
  const progressPercent = Math.round((currentStep / 3) * 100);

  if (schemaInvalid) {
    return (
      <div
        data-testid="invalid-form-schema-message"
        role="alert"
        className="bg-amber-50 border border-amber-200 rounded-2xl p-6 max-w-2xl mx-auto text-center space-y-2"
      >
        <h3 className="text-base font-bold text-amber-900">
          {isEn
            ? "Application Form Temporarily Unavailable"
            : "আবেদন ফরমটি সাময়িকভাবে অনুপলব্ধ"}
        </h3>
        <p className="text-sm text-amber-800">
          {isEn
            ? "Sorry, we cannot accept applications right now due to an invalid form schema configuration. Please try again later or contact support."
            : "দুঃখিত, এই ইভেন্টের আবেদন ফরমের গঠন ত্রুটিপূর্ণ হওয়ায় বর্তমানে আবেদন গ্রহণ করা যাচ্ছে না। অনুগ্রহ করে পরে আবার চেষ্টা করুন অথবা কর্তৃপক্ষের সাথে যোগাযোগ করুন।"}
        </p>
      </div>
    );
  }

  if (customSchema) {
    return (
      <DynamicEventForm
        eventId={eventId}
        versionNumber={customSchema.version}
        fields={customSchema.fields}
      />
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] p-5 sm:p-8 max-w-2xl mx-auto">
      {/* Top Header: Title, Step Progress & Saved Draft Indicator */}
      <div className="mb-6 pb-4 border-b border-border/60">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-lg sm:text-xl font-bold font-serif text-foreground">
              {isEn ? "Online Application Form" : "অনলাইন আবেদন ফরম"}
            </h3>
            <p className="text-xs text-foreground-muted mt-0.5">
              {isEn
                ? "Please fill in accurate details to participate in the training program."
                : "প্রশিক্ষণে অংশ নিতে নির্ভুল তথ্য দিয়ে ফরমটি পূরণ করুন।"}
            </p>
          </div>

          {/* Saved Draft Indicator */}
          {lastSavedTime && (
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-subtle border border-border text-[11px] text-foreground-muted"
              title={
                isEn
                  ? "Draft is saved automatically in your browser as you type"
                  : "তথ্য টাইপ করার সাথে সাথে ব্রাউজারে ড্রাফট স্বয়ংক্রিয়ভাবে সংরক্ষিত হয়"
              }
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>
                {isEn
                  ? `Draft saved (${lastSavedTime})`
                  : `ড্রাফট সংরক্ষিত (${lastSavedTime})`}
              </span>
            </div>
          )}
        </div>

        {/* Stepper Progress Bar */}
        <div className="space-y-2">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold text-primary">
              {isEn
                ? `Step ${currentStep} / 3: ${steps[currentStep - 1]?.title}`
                : `ধাপ ${toBengaliDigits(currentStep)} / ${toBengaliDigits(3)}: ${steps[currentStep - 1]?.title}`}
            </span>
            <span className="font-mono text-foreground-muted text-[11px]">
              {isEn
                ? `${progressPercent}% completed`
                : `${toBengaliDigits(progressPercent)}% সম্পন্ন`}
            </span>
          </div>
          <div className="w-full bg-surface-subtle h-2 rounded-full overflow-hidden border border-border/40">
            <div
              className={`bg-primary h-full rounded-full transition-all duration-300 ease-out`}
              style={{ width: `${progressPercent}%` }}
              role="progressbar"
              aria-label={
                isEn
                  ? "Application form completion progress"
                  : "আবেদন ফরম পূরণের অগ্রগতি"
              }
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            />
          </div>
        </div>

        {/* Stepper Interactive Tabs */}
        <div className="grid grid-cols-3 gap-2 mt-4">
          {steps.map((st) => {
            const isActive = currentStep === st.id;
            const isCompleted = currentStep > st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  if (st.id < currentStep || validateStep(currentStep)) {
                    setCurrentStep(st.id);
                  }
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-semibold transition-all min-h-[40px] ${
                  isActive
                    ? "bg-primary-surface text-primary border border-primary/30 shadow-xs"
                    : isCompleted
                      ? "bg-emerald-50/60 text-emerald-800 hover:bg-emerald-50"
                      : "bg-surface-subtle text-foreground-subtle hover:text-foreground"
                }`}
              >
                <span>{isCompleted ? "✓" : fmtNum(st.id)}</span>
                <span className="hidden sm:inline">{st.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {/* Status / Alert Message with Calm Confirmation Animation on success */}
        {isSuccess ? (
          <div
            role="alert"
            className="p-5 sm:p-6 rounded-2xl bg-emerald-50 border border-emerald-300 text-center space-y-3"
          >
            {/* Calm Confirmation Icon Animation */}
            <div className="relative mx-auto w-14 h-14 flex items-center justify-center">
              <div
                className={`absolute inset-0 rounded-full bg-emerald-200/60 ${
                  motionOk ? "animate-ping opacity-30" : ""
                }`}
              />
              <div
                className={`relative w-12 h-12 rounded-full bg-primary text-white flex items-center justify-center text-xl shadow-xs ${
                  motionOk ? "transition-transform duration-500 scale-100" : ""
                }`}
              >
                ✓
              </div>
            </div>

            <div>
              <h4 className="text-base sm:text-lg font-bold font-serif text-emerald-950 mb-1">
                {isEn
                  ? "Your application has been received successfully!"
                  : "আপনার আবেদনটি সফলভাবে গৃহীত হয়েছে!"}
              </h4>
              <p className="text-xs sm:text-sm text-emerald-800 font-medium">
                {statusMessage}
              </p>
            </div>

            {trackingNumber && (
              <div className="bg-white/90 border border-emerald-200 p-3.5 rounded-xl max-w-md mx-auto shadow-xs space-y-2">
                <span className="text-[11px] text-foreground-muted block">
                  {isEn
                    ? "Application Tracking Number:"
                    : "আবেদন ট্র্যাকিং নম্বর:"}
                </span>
                <span className="font-mono text-sm sm:text-base font-bold text-primary tracking-wider break-all block">
                  {trackingNumber}
                </span>
                <Link
                  href={`${locale === "bn" ? "" : `/${locale}`}/events/status`}
                  className="inline-block text-xs font-bold text-brand-800 hover:underline pt-1"
                >
                  {isEn
                    ? "Track Application Status →"
                    : "আবেদনের অবস্থা যাচাই করুন →"}
                </Link>
              </div>
            )}
          </div>
        ) : statusMessage ? (
          <div
            role="alert"
            className="p-4 rounded-xl text-sm font-semibold border bg-rose-50 text-rose-900 border-rose-300 flex items-center gap-2"
          >
            <span>{statusMessage}</span>
          </div>
        ) : null}

        {/* All inputs remain present in the DOM for full accessibility & testing */}
        {/* STEP 1: Personal Information */}
        <div
          className={`space-y-4 transition-all duration-200 ${
            currentStep === 1 ? "block" : "hidden sm:block"
          }`}
          onFocus={() => {
            if (currentStep !== 1 && currentStep !== 3) setCurrentStep(1);
          }}
        >
          <div className="flex items-center gap-2 pb-1 border-b border-border/40">
            <span className="w-5 h-5 rounded-full bg-primary text-white text-xs flex items-center justify-center font-bold">
              {fmtNum(1)}
            </span>
            <h4 className="font-bold text-foreground text-sm font-serif">
              {isEn ? "Personal Information" : "ব্যক্তিগত তথ্য"}
            </h4>
          </div>

          {/* Full Name Input */}
          <div>
            <label
              htmlFor={`${formId}-name`}
              className="block text-xs font-bold text-foreground mb-1.5"
            >
              {isEn ? "Full Name" : "আপনার পূর্ণ নাম"}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <input
              id={`${formId}-name`}
              name="name"
              type="text"
              placeholder={isEn ? "Enter your full name" : "আপনার পূর্ণ নাম"}
              value={formData.name}
              onChange={handleChange}
              className={`w-full border rounded-xl p-3 text-sm transition-all outline-hidden min-h-[44px] ${
                fieldErrors.name
                  ? "border-rose-400 focus:ring-2 focus:ring-rose-200 bg-rose-50/20"
                  : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20 bg-white"
              }`}
              required
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs text-rose-600 font-medium">
                {fieldErrors.name}
              </p>
            )}
          </div>

          {/* Mobile Number Input */}
          <div>
            <label
              htmlFor={`${formId}-mobile`}
              className="block text-xs font-bold text-foreground mb-1.5"
            >
              {isEn ? "Mobile Number (11 digits)" : "মোবাইল নম্বর (১১ ডিজিট)"}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <input
              id={`${formId}-mobile`}
              name="mobile"
              type="text"
              placeholder={
                isEn
                  ? "Mobile number (01XXXXXXXXX)"
                  : "মোবাইল নম্বর (০১XXXXXXXXX)"
              }
              value={formData.mobile}
              onChange={handleChange}
              className={`w-full border rounded-xl p-3 text-sm transition-all outline-hidden min-h-[44px] font-mono ${
                fieldErrors.mobile
                  ? "border-rose-400 focus:ring-2 focus:ring-rose-200 bg-rose-50/20"
                  : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20 bg-white"
              }`}
              required
            />
            {fieldErrors.mobile ? (
              <p className="mt-1 text-xs text-rose-600 font-medium">
                {fieldErrors.mobile}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-foreground-muted">
                {isEn
                  ? "Selection results and class access links will be sent to this number."
                  : "এই নম্বরে সিলেকশন রেজাল্ট ও ক্লাসের প্রবেশ লিংক পাঠানো হবে।"}
              </p>
            )}

            {/* Optional OTP Autofill for Returning Applicants (Proposal 4.2) */}
            <div className="mt-3 rounded-xl border border-sand bg-off-white p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-ink">
                  {isEn
                    ? "Applied before? Auto-fill your profile using mobile OTP:"
                    : "আগে আবেদন করে থাকলে মোবাইল ও ওটিপি দিয়ে তথ্য অটো-ফিল করতে পারেন:"}
                </span>
                <button
                  type="button"
                  onClick={handleRequestOtpAutofill}
                  disabled={otpBusy}
                  className="rounded-lg border border-brand-600/30 bg-white px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-lime-100/60 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {otpBusy
                    ? isEn
                      ? "Please wait..."
                      : "অপেক্ষা করুন..."
                    : isEn
                      ? "OTP Auto-Fill"
                      : "ওটিপি অটো-ফিল"}
                </button>
              </div>
              {otpSent && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder={isEn ? "Enter OTP code" : "ওটিপি কোড লিখুন"}
                    className="flex-1 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-mono outline-hidden focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyOtpAutofill}
                    disabled={otpBusy}
                    className="rounded-lg bg-brand-600 hover:bg-brand-800 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {isEn ? "Verify" : "যাচাই করুন"}
                  </button>
                </div>
              )}
              {otpMessage && (
                <p className="text-[11px] font-medium text-brand-800">
                  {otpMessage}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* STEP 2: Geographic Area Selection */}
        <div
          className={`space-y-4 pt-2 transition-all duration-200 ${
            currentStep === 2 ? "block" : "hidden sm:block"
          }`}
          onFocus={() => {
            if (currentStep !== 2 && currentStep !== 3) setCurrentStep(2);
          }}
        >
          <div className="flex items-center gap-2 pb-1 border-b border-border/40">
            <span className="w-5 h-5 rounded-full bg-primary text-white text-xs flex items-center justify-center font-bold">
              {fmtNum(2)}
            </span>
            <h4 className="font-bold text-foreground text-sm font-serif">
              {isEn
                ? "Geographic Location (Optional)"
                : "ভৌগোলিক এলাকা নির্বাচন (ঐচ্ছিক)"}
            </h4>
          </div>

          <div className="border border-border/80 rounded-xl p-4 bg-surface-subtle/50">
            <label className="text-xs font-bold text-foreground block mb-2">
              {isEn
                ? "Select your permanent or present address"
                : "আপনার স্থায়ী বা বর্তমান ঠিকানা নির্বাচন করুন"}
            </label>
            <CascadingGeoSelector
              locale={locale}
              value={{
                divisionId: formData.divisionId,
                districtId: formData.districtId,
                upazilaId: formData.upazilaId,
                unionId: formData.unionId,
              }}
              onChange={handleGeoChange}
              deepestLevel="union"
            />
          </div>
        </div>

        {/* STEP 3: Extra Info & Review */}
        <div
          className={`space-y-4 pt-2 transition-all duration-200 ${
            currentStep === 3 ? "block" : "hidden sm:block"
          }`}
          onFocus={() => {
            if (currentStep !== 3) setCurrentStep(3);
          }}
        >
          <div className="flex items-center gap-2 pb-1 border-b border-border/40">
            <span className="w-5 h-5 rounded-full bg-primary text-white text-xs flex items-center justify-center font-bold">
              {fmtNum(3)}
            </span>
            <h4 className="font-bold text-foreground text-sm font-serif">
              {isEn
                ? "Additional Info & Experience"
                : "অতিরিক্ত তথ্য ও অভিজ্ঞতা"}
            </h4>
          </div>

          <div>
            <label
              htmlFor={`${formId}-data`}
              className="block text-xs font-bold text-foreground mb-1.5"
            >
              {isEn
                ? "Relevant Experience & Brief Introduction"
                : "প্রাসঙ্গিক অভিজ্ঞতা ও সংক্ষিপ্ত পরিচিতি"}
            </label>
            <textarea
              id={`${formId}-data`}
              name="data"
              placeholder={
                isEn
                  ? "Additional info and relevant experience..."
                  : "অতিরিক্ত তথ্য ও প্রাসঙ্গিক অভিজ্ঞতা..."
              }
              value={formData.data}
              onChange={handleChange}
              rows={3}
              className="w-full border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl p-3 text-sm outline-hidden transition-all bg-white"
            />
            <p className="mt-1 text-[11px] text-foreground-muted">
              {isEn
                ? "You may mention previous institutional degrees, educational qualifications, or experience."
                : "পূর্ববর্তী প্রাতিষ্ঠানিক ডিগ্রি, শিক্ষাগত যোগ্যতা বা অভিজ্ঞতা উল্লেখ করতে পারেন।"}
            </p>
          </div>
        </div>

        {/* Action Controls & Navigation */}
        <div className="pt-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {currentStep > 1 && (
              <button
                type="button"
                onClick={handlePrevStep}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-border text-foreground text-xs sm:text-sm font-semibold hover:bg-surface-subtle transition-colors min-h-[44px] flex items-center justify-center gap-1"
              >
                <span>←</span>
                <span>{isEn ? "Previous Step" : "পূর্ববর্তী ধাপ"}</span>
              </button>
            )}

            {currentStep < 3 && (
              <button
                type="button"
                onClick={handleNextStep}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary-surface text-primary hover:bg-emerald-100 border border-primary/20 text-xs sm:text-sm font-bold transition-colors min-h-[44px] flex items-center justify-center gap-1"
              >
                <span>{isEn ? "Next Step" : "পরবর্তী ধাপ"}</span>
                <span>→</span>
              </button>
            )}
          </div>

          <TurnstileWidget onToken={setCaptchaToken} />

          {/* Final Submit Button (Contains visible label and 'Submit' for Playwright tests & WCAG 2.5.3) */}
          <button
            type="submit"
            aria-label={isEn ? "Submit Application" : "আবেদন জমা দিন"}
            disabled={isSubmitting}
            className={`w-full sm:w-auto flex-1 sm:flex-none px-6 py-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm min-h-[48px] transition-all shadow-card hover:shadow-card-hover flex items-center justify-center gap-2 cursor-pointer ${
              isSubmitting ? "opacity-70 cursor-wait" : ""
            }`}
          >
            {isSubmitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>
                  {isEn ? "Submitting application..." : "আবেদন জমা দেওয়া হচ্ছে..."}
                </span>
              </>
            ) : (
              <>
                <span>✓</span>
                <span>{isEn ? "Submit Application" : "আবেদন জমা দিন"}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
