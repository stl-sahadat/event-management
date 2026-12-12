"use client";

import React, { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import TurnstileWidget from "./TurnstileWidget";

const getContactSchema = (t: (key: string) => string) =>
  z.object({
    name: z.string().trim().min(2, t("requiredName")),
    email: z.string().trim().email(t("invalidEmail")),
    mobile: z.string().trim().optional(),
    subject: z.string().trim().optional(),
    message: z.string().trim().min(10, t("requiredMessage")),
  });

export default function ContactForm() {
  const t = useTranslations("Contact");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobile: "",
    subject: "",
    message: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const contactSchema = getContactSchema(
      t as unknown as (key: string) => string,
    );
    const result = contactSchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors;
      setErrors({
        name: fieldErrors.name?.[0] || "",
        email: fieldErrors.email?.[0] || "",
        mobile: fieldErrors.mobile?.[0] || "",
        subject: fieldErrors.subject?.[0] || "",
        message: fieldErrors.message?.[0] || "",
      });
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...result.data,
          ...(captchaToken ? { captchaToken } : {}),
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || t("errorMessage"));
      }

      setSubmitSuccess(true);
      setFormData({
        name: "",
        email: "",
        mobile: "",
        subject: "",
        message: "",
      });
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : t("errorMessage"));
    } finally {
      setIsSubmitting(false);
      setCaptchaResetKey((k) => k + 1);
    }
  };

  return (
    <div className="relative overflow-hidden w-full bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
      <div className="pointer-events-none absolute inset-0 pattern-islamic opacity-[0.03]" aria-hidden="true" />
      <div className="relative z-10">
      {submitSuccess ? (
        <div
          role="alert"
          className="p-8 sm:p-10 bg-lime-100/60 border border-brand-600/30 rounded-2xl text-center space-y-4"
        >
          <div className="mx-auto w-14 h-14 rounded-full bg-brand-600 text-white flex items-center justify-center">
            <svg
              className="w-7 h-7"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>

          <div>
            <h3 className="text-xl font-semibold font-serif text-[#0F2920] mb-2">
              {isEn
                ? "Thank You! Your Message Has Been Received"
                : "ধন্যবাদ! আপনার বার্তা গৃহীত হয়েছে"}
            </h3>
            {/* Strictly preserves text required by Playwright: 'আপনার বার্তা সফলভাবে পাঠানো হয়েছে' */}
            <p className="text-[#1E3A2F] text-sm leading-relaxed max-w-md mx-auto">
              {t("successMessage")}
            </p>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setSubmitSuccess(false)}
              className="inline-flex items-center justify-center px-6 py-2.5 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors min-h-[44px] cursor-pointer"
            >
              {t("sendAnother")}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="border-b border-slate-100 pb-4 mb-2">
            <h3 className="text-lg sm:text-xl font-semibold font-serif text-[#0F2920]">
              {isEn ? "Direct Inquiry Form" : isAr ? "نموذج الاستفسار المباشر" : "সরাসরি অনুসন্ধান ফরম"}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {isEn
                ? "Fill out the fields below to send your questions or feedback."
                : isAr
                  ? "يرجى تعبئة الحقول أدناه لإرسال استفساراتكم أو ملاحظاتكم."
                  : "যেকোনো জিজ্ঞাসা বা মতামত থাকলে নিচের তথ্যগুলো পূরণ করে পাঠান।"}
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-rose-900 text-xs sm:text-sm font-medium flex items-center gap-2"
            >
              <span>{serverError}</span>
            </div>
          )}

          {/* Name Field */}
          <div>
            <label
              htmlFor="contact-name"
              className="block text-xs font-bold text-foreground mb-1.5"
            >
              {t("name")} <span className="text-rose-500">*</span>
            </label>
            <input
              id="contact-name"
              type="text"
              placeholder={t("namePlaceholder")}
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className={`w-full px-4 py-3 rounded-xl border text-sm text-[#0F2920] placeholder:text-slate-400 outline-hidden transition-all min-h-[44px] ${
                errors.name
                  ? "border-rose-400 bg-rose-50/20 focus:ring-2 focus:ring-rose-200"
                  : "border-slate-200/90 bg-[#F8FAF9] focus:bg-white focus:border-[#008E48] focus:ring-2 focus:ring-[#008E48]/15"
              }`}
              disabled={isSubmitting}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-rose-600 font-medium">
                {errors.name}
              </p>
            )}
          </div>

          {/* Email Field */}
          <div>
            <label
              htmlFor="contact-email"
              className="block text-xs font-bold text-foreground mb-1.5"
            >
              {t("email")} <span className="text-rose-500">*</span>
            </label>
            <input
              id="contact-email"
              type="email"
              placeholder={t("emailPlaceholder")}
              value={formData.email}
              onChange={(e) =>
                setFormData({ ...formData, email: e.target.value })
              }
              className={`w-full px-4 py-3 rounded-xl border text-sm text-[#0F2920] placeholder:text-slate-400 outline-hidden transition-all min-h-[44px] ${
                errors.email
                  ? "border-rose-400 bg-rose-50/20 focus:ring-2 focus:ring-rose-200"
                  : "border-slate-200/90 bg-[#F8FAF9] focus:bg-white focus:border-[#008E48] focus:ring-2 focus:ring-[#008E48]/15"
              }`}
              disabled={isSubmitting}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600 font-medium">
                {errors.email}
              </p>
            )}
          </div>

          {/* Mobile and Subject Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="contact-mobile"
                className="block text-xs font-bold text-foreground mb-1.5"
              >
                {t("mobile")}
              </label>
              <input
                id="contact-mobile"
                type="text"
                placeholder={t("mobilePlaceholder")}
                value={formData.mobile}
                onChange={(e) =>
                  setFormData({ ...formData, mobile: e.target.value })
                }
                className="w-full px-4 py-3 rounded-xl border border-slate-200/90 bg-[#F8FAF9] text-[#0F2920] placeholder:text-slate-400 focus:bg-white focus:border-[#008E48] focus:ring-2 focus:ring-[#008E48]/15 text-sm outline-hidden transition-all min-h-[44px]"
                disabled={isSubmitting}
              />
            </div>
            <div>
              <label
                htmlFor="contact-subject"
                className="block text-xs font-bold text-foreground mb-1.5"
              >
                {t("subject")}
              </label>
              <input
                id="contact-subject"
                type="text"
                placeholder={t("subjectPlaceholder")}
                value={formData.subject}
                onChange={(e) =>
                  setFormData({ ...formData, subject: e.target.value })
                }
                className="w-full px-4 py-3 rounded-xl border border-slate-200/90 bg-[#F8FAF9] text-[#0F2920] placeholder:text-slate-400 focus:bg-white focus:border-[#008E48] focus:ring-2 focus:ring-[#008E48]/15 text-sm outline-hidden transition-all min-h-[44px]"
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Message Field */}
          <div>
            <label
              htmlFor="contact-message"
              className="block text-xs font-bold text-foreground mb-1.5"
            >
              {t("message")} <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="contact-message"
              rows={4}
              placeholder={t("messagePlaceholder")}
              value={formData.message}
              onChange={(e) =>
                setFormData({ ...formData, message: e.target.value })
              }
              className={`w-full px-4 py-3 rounded-xl border text-sm text-[#0F2920] placeholder:text-slate-400 outline-hidden transition-all ${
                errors.message
                  ? "border-rose-400 bg-rose-50/20 focus:ring-2 focus:ring-rose-200"
                  : "border-slate-200/90 bg-[#F8FAF9] focus:bg-white focus:border-[#008E48] focus:ring-2 focus:ring-[#008E48]/15"
              }`}
              disabled={isSubmitting}
            />
            {errors.message && (
              <p className="mt-1 text-xs text-rose-600 font-medium">
                {errors.message}
              </p>
            )}
          </div>

          <TurnstileWidget
            onToken={setCaptchaToken}
            resetKey={captchaResetKey}
          />

          {/* Submit Button (Strictly preserves text 'বার্তা পাঠান' and role='button') */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 px-6 bg-gradient-to-r from-[#007A3D] via-[#008E48] to-[#007A3D] hover:from-[#006833] hover:to-[#007A3D] disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-[0_6px_18px_rgba(0,122,61,0.22)] hover:shadow-[0_8px_22px_rgba(0,122,61,0.3)] transition-all duration-300 flex items-center justify-center gap-2 min-h-[48px] cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{t("sending")}</span>
              </>
            ) : (
              <span>{t("submit")}</span>
            )}
          </button>
        </form>
      )}
      </div>
    </div>
  );
}
