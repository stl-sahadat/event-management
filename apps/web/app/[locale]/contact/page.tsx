import { useLocale, useTranslations } from "next-intl";
import ContactForm from "@/components/ContactForm";
import LazyMap from "@/components/contact/LazyMap";
import { Card } from "@/components/ui/Card";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";

export default function ContactPage() {
  const t = useTranslations("Contact");
  const isEn = useLocale() === "en";

  return (
    <div className="min-h-screen bg-off-white">
      <PageHeaderBanner
        title={t("title")}
        subtitle={t("subtitle")}
        imageSrc="/assets/images/mosque-courtyard.jpg"
        imageAlt={t("title")}
      />

      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-14 space-y-12">

        {/* 1. Contact Information Cards & Form Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Contact Details Cards (5 Cols) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Main Institutional Address Card (Strictly preserves 'যোগাযোগের ঠিকানা' & 'info@assunnahfoundation.org') */}
            <Card
              variant="elevated"
              className="p-6 sm:p-8 bg-gradient-to-br from-emerald-900 to-primary-dark text-white rounded-3xl shadow-card space-y-6"
            >
              <div>
                <span className="text-xs text-accent-gold uppercase font-bold tracking-wider block mb-1">
                  {isEn ? "Headquarters" : "কেন্দ্রীয় দপ্তর"}
                </span>
                <h2 className="text-xl sm:text-2xl font-bold font-serif text-white">
                  {t("contactInfo")}
                </h2>
              </div>

              <div className="space-y-4 text-xs sm:text-sm text-emerald-100">
                {/* Physical Address */}
                <div className="flex items-start gap-3 bg-white/10 p-3.5 rounded-2xl border border-white/10">
                  <span className="leading-relaxed">{t("address")}</span>
                </div>

                {/* Hotline & Office Hours */}
                <div className="flex items-start gap-3 bg-white/10 p-3.5 rounded-2xl border border-white/10">
                  <div>
                    <span
                      className="block font-bold text-white text-sm"
                      dir="ltr"
                    >
                      {t("phone")}
                    </span>
                    <span className="text-[11px] text-accent-gold block mt-0.5 font-medium">
                      {t("hoursLabel")} {t("workingHours")}
                    </span>
                  </div>
                </div>

                {/* Email Address */}
                <div className="flex items-center gap-3 bg-white/10 px-3.5 py-1 rounded-2xl border border-white/10">
                  <a
                    href={`mailto:${t("emailAddress")}`}
                    className="font-mono text-emerald-100 hover:text-white hover:underline truncate inline-flex items-center min-h-[44px]"
                  >
                    {t("emailAddress")}
                  </a>
                </div>
              </div>

              <div className="pt-4 border-t border-white/10 text-xs text-emerald-200/80 leading-relaxed">
                {t("department")}
              </div>
            </Card>

            {/* Venue & Branch Cards */}
            <div className="space-y-3">
              <span className="text-xs font-bold text-foreground-muted px-1 block">
                {t("branchesTitle")}
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Card
                  variant="outline"
                  className="relative overflow-hidden p-4 bg-white border border-slate-200/45 rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-1"
                >
                  <span className="text-xs font-bold text-[#007A3D] block">
                    {t("mainBranch")}
                  </span>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {t("mainBranchAddress")}
                  </p>
                </Card>

                <Card
                  variant="outline"
                  className="relative overflow-hidden p-4 bg-white border border-slate-200/45 rounded-3xl shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-1"
                >
                  <span className="text-xs font-bold text-[#007A3D] block">
                    {t("trainingBranch")}
                  </span>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {t("trainingBranchAddress")}
                  </p>
                </Card>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Inquiry Form (7 Cols) */}
          <div className="lg:col-span-7">
            <ContactForm />
          </div>
        </div>

        {/* 2. Embedded Map Section (Lazy Loaded on click) */}
        <LazyMap />
      </div>
    </div>
  );
}
