"use client";

import React from "react";
import { useLocale, useTranslations } from "next-intl";
import { SectionHeader } from "../ui/SectionHeader";
import ContactForm from "../ContactForm";
import { MailIcon, MapPinIcon, PhoneIcon } from "./IslamicMotifs";

export default function ContactCtaSection() {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";

  return (
    <section
      className="section-padding bg-white"
    >
      <div className="container-site">
        <SectionHeader
          title={t("contactHeading")}
          subtitle={t("contactCtaSubtitle")}
          badge={isEn ? "Contact" : isAr ? "تواصل معنا" : "যোগাযোগ"}
          className="mb-12"
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left: Institutional Directory (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="relative overflow-hidden p-6 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
              <div className="pointer-events-none absolute inset-0 pattern-islamic opacity-[0.035]" aria-hidden="true" />
              <div className="relative z-10">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-3.5 mb-3.5">
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white shadow-xs flex items-center justify-center shrink-0">
                    <MapPinIcon className="w-4 h-4" />
                  </span>
                  <h3 className="font-semibold font-sans text-lg text-[#0F2920]">
                    {t("addressLabel")}
                  </h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {isEn
                    ? "Plot 62 & 64, Road 3, Block A, Aftabnagar, Dhaka-1212"
                    : isAr
                      ? "قطعة ٦٢ و٦٤، طريق ٣، بلوك أ، أفتاب نجار، دكا-١٢١٢"
                      : "প্লট-৬২ ও ৬৪, রোড-০৩, ব্লক-এ, আফতাবনগর, ঢাকা-১২১২"}
                </p>
                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-[#007A3D] font-semibold">
                  {isEn
                    ? "Auditorium: Satarkul, Badda, Dhaka"
                    : isAr
                      ? "القاعة: ساتاركول، بادا، دكا"
                      : "অডিটোরিয়াম: সাতারকুল, বাড্ডা, ঢাকা"}
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden p-6 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
              <div className="pointer-events-none absolute inset-0 pattern-islamic opacity-[0.035]" aria-hidden="true" />
              <div className="relative z-10">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-3.5 mb-3.5">
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white shadow-xs flex items-center justify-center shrink-0">
                    <PhoneIcon className="w-4 h-4" />
                  </span>
                  <h3 className="font-semibold font-sans text-lg text-[#0F2920]">
                    {t("hotlineLabel")}
                  </h3>
                </div>
                <p className="text-lg font-semibold font-sans text-[#007A3D]">
                  {isEn || isAr ? "+880 9610-001089" : "+৮৮০ ৯৬১০-০০১০৮৯"}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {isEn ? "08:00 AM – 10:00 PM (Daily)" : isAr ? "٨:٠٠ صباحاً – ١٠:٠٠ مساءً (يومياً)" : "সকাল ০৮:০০ – রাত ১০:০০ (প্রতিদিন)"}
                </p>
              </div>
            </div>

            <div className="relative overflow-hidden p-6 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
              <div className="pointer-events-none absolute inset-0 pattern-islamic opacity-[0.035]" aria-hidden="true" />
              <div className="relative z-10">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-3.5 mb-3.5">
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white shadow-xs flex items-center justify-center shrink-0">
                    <MailIcon className="w-4 h-4" />
                  </span>
                  <h3 className="font-semibold font-sans text-lg text-[#0F2920]">
                    {t("emailLabel")}
                  </h3>
                </div>
                <a
                  href="mailto:info@assunnahfoundation.org"
                  className="text-sm font-semibold text-[#007A3D] hover:text-[#005C2E] hover:underline"
                >
                  info@assunnahfoundation.org
                </a>
                <p className="text-xs text-slate-500 mt-1">
                  {isEn
                    ? "General inquiries & auditorium booking information"
                    : isAr
                      ? "الاستفسارات العامة ومعلومات حجز القاعة"
                      : "সাধারণ জিজ্ঞাসা ও মিলনায়তন বুকিং অনুসন্ধান"}
                </p>
              </div>
            </div>
          </div>

          {/* Right: Direct Inquiry Form Surface (7 cols) */}
          <div className="lg:col-span-7">
            <ContactForm />
          </div>
        </div>
      </div>
    </section>
  );
}
