import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import { Reveal } from "@/components/motion/Reveal";
import { TrainersGridClient } from "@/components/about/TrainersGridClient";
import { localizeTrainer } from "@/lib/localize-content";

interface EventSummary {
  id: string;
  title: string;
  state: string;
  scheduleStart: string;
  venue?: string;
}

interface TrainerItem {
  id: string;
  name: string;
  bio: string | null;
  photoUrl: string | null;
  events: EventSummary[];
}

export const revalidate = 60;

export default async function AboutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const isEn = locale === "en";
  const t = await getTranslations({ locale, namespace: "About" });
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";

  let trainers: TrainerItem[] = [];
  try {
    const res = await fetch(`${apiUrl}/trainers?limit=50`, {
      next: { revalidate: 60 },
    });
    if (res.ok) {
      const json = await res.json();
      const rawTrainers: TrainerItem[] = json.data || [];
      trainers = rawTrainers.map(
        (tr) =>
          localizeTrainer(
            tr as unknown as Record<string, unknown>,
            locale,
          ) as unknown as TrainerItem,
      );
    }
  } catch {
    // fallback
  }

  return (
    <div className="min-h-screen bg-off-white">
      <PageHeaderBanner
        title={t("title")}
        subtitle={t("description")}
        imageSrc="/assets/images/mosque-complex.jpg"
        imageAlt={t("title")}
      />

      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-14 space-y-16">

        {/* 2. Sheikh / Chairman Message Section with Portrait */}
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-800 via-brand-900 to-brand-950 text-white shadow-sm border border-brand-800/40 grid grid-cols-1 md:grid-cols-12">
            {/* Full-Bleed Left Portrait */}
            <div className="md:col-span-4 relative min-h-[300px] sm:min-h-[340px] overflow-hidden bg-brand-950 group border-b md:border-b-0 md:border-r border-accent-500/35">
              <Image
                src="/assets/images/shaykh-ahmadullah.jpg"
                alt={t("chairmanName")}
                fill
                quality={95}
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover object-top photo-zoom"
              />
              <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-brand-950/95 via-brand-950/45 to-transparent pointer-events-none" />
              <div className="absolute inset-x-0 bottom-0 z-10 p-6">
                <h3 className="text-xl font-bold font-serif !text-white mb-0.5">
                  {t("chairmanName")}
                </h3>
                <span className="text-xs text-accent-300 font-medium">
                  {t("chairmanRole")}
                </span>
              </div>
            </div>

            {/* Chairman Inspiring Message */}
            <div className="md:col-span-8 p-8 sm:p-12 flex flex-col justify-center space-y-4 relative">
              <div className="absolute right-0 top-0 w-96 h-96 bg-[radial-gradient(#8DC63F_1px,transparent_1px)] [background-size:16px_16px] opacity-10 pointer-events-none" />
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-accent-300 text-xs font-bold border border-white/15 w-fit">
                <span>{t("chairmanSectionTitle")}</span>
              </div>

              <div className="relative">
                <span className="text-5xl font-serif text-accent-300/40 absolute -top-4 -left-2 select-none">
                  “
                </span>
                <p className="text-base sm:text-xl font-serif text-ivory leading-relaxed italic pl-6">
                  {t("chairmanQuote")}
                </p>
              </div>

              <div className="pt-4 border-t border-white/15 text-xs text-ivory/80 leading-relaxed">
                {isEn
                  ? "As-Sunnah Foundation is a non-political, non-profit Islamic charitable and educational organization working tirelessly toward building an exemplary family, conscious community, and skilled human capital guided by the Sunnah."
                  : "আস-সুন্নাহ ফাউন্ডেশন একটি অরাজনৈতিক, অলাভজনক ইসলামী সেবা ও শিক্ষা প্রতিষ্ঠান। সুন্নাহসম্মত আদর্শ পরিবার, সচেতন সমাজ এবং দক্ষ মানবসম্পদ তৈরিতে নিরবচ্ছিন্নভাবে কাজ করে যাচ্ছে ফাউন্ডেশনের প্রতিটি অঙ্গসংগঠন।"}
              </div>
            </div>
          </div>
        </Reveal>

        {/* 3. Aims and Objectives (Strictly preserves text 'আমাদের লক্ষ্য ও উদ্দেশ্য') */}
        <section id="aims" className="space-y-8 scroll-mt-28">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-extrabold font-serif text-foreground">
              {t("aimsTitle")}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            <Card
              variant="elevated"
              className="relative overflow-hidden h-full p-7 bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] rounded-3xl"
            >
              <div className="pointer-events-none absolute inset-0 pattern-islamic opacity-[0.035]" aria-hidden="true" />
              <div className="relative z-10 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(0,122,61,0.22)]">
                    <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
                      <path d="M8 7h8" />
                      <path d="M8 11h6" />
                    </svg>
                  </div>
                  <span className="text-2xl font-bold font-serif text-[#008E48]/15 select-none">
                    {isEn ? "01" : "০১"}
                  </span>
                </div>
                <h3 className="text-lg font-bold font-serif text-[#0F2920]">
                  {isEn
                    ? "Authentic Islamic Knowledge & Education"
                    : "বিশুদ্ধ ইসলামী জ্ঞান ও শিক্ষা"}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t("aim1")}
                </p>
              </div>
            </Card>

            <Card
              variant="elevated"
              className="relative overflow-hidden h-full p-7 bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] rounded-3xl"
            >
              <div className="pointer-events-none absolute inset-0 pattern-islamic opacity-[0.035]" aria-hidden="true" />
              <div className="relative z-10 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(0,122,61,0.22)]">
                    <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="4" width="18" height="12" rx="2" />
                      <path d="M7 20h10" />
                      <path d="M9 16v4" />
                      <path d="M15 16v4" />
                    </svg>
                  </div>
                  <span className="text-2xl font-bold font-serif text-[#008E48]/15 select-none">
                    {isEn ? "02" : "০২"}
                  </span>
                </div>
                <h3 className="text-lg font-bold font-serif text-[#0F2920]">
                  {isEn
                    ? "Technology & Modern Administration"
                    : "প্রযুক্তি ও আধুনিক ব্যবস্থাপনা"}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t("aim2")}
                </p>
              </div>
            </Card>

            <Card
              variant="elevated"
              className="relative overflow-hidden h-full p-7 bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] rounded-3xl"
            >
              <div className="pointer-events-none absolute inset-0 pattern-islamic opacity-[0.035]" aria-hidden="true" />
              <div className="relative z-10 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(0,122,61,0.22)]">
                    <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 2 15.09 8.26 22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  </div>
                  <span className="text-2xl font-bold font-serif text-[#008E48]/15 select-none">
                    {isEn ? "03" : "০৩"}
                  </span>
                </div>
                <h3 className="text-lg font-bold font-serif text-[#0F2920]">
                  {isEn
                    ? "Skilled & Ethical Citizenship"
                    : "সুদক্ষ ও আদর্শ নাগরিক গঠন"}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t("aim3")}
                </p>
              </div>
            </Card>
          </div>
        </section>

        {/* 4. Trainers Section (Strictly preserves text 'প্রশিক্ষকবৃন্দ') */}
        <section id="trainers" className="space-y-8 pt-4 scroll-mt-28">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-extrabold font-serif text-foreground">
              {t("trainers")}
            </h2>
          </div>

          {trainers.length === 0 ? (
            <Card
              variant="outline"
              className="p-12 text-center max-w-md mx-auto bg-surface-elevated"
            >
              <h3 className="text-base font-bold font-serif text-foreground mb-1">
                {t("noTrainers")}
              </h3>
            </Card>
          ) : (
            <TrainersGridClient
              trainers={trainers}
              locale={locale}
              associatedEventsLabel={t("associatedEvents")}
              noEventsLabel={t("noEvents")}
            />
          )}
        </section>
      </div>
    </div>
  );
}
