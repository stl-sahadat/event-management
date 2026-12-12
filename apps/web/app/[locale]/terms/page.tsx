import Link from "next/link";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";

type LegalSection = {
  heading: string;
  body: string;
};

type TermsCopy = {
  title: string;
  subtitle: string;
  updatedAt: string;
  backHome: string;
  sections: LegalSection[];
};

const TERMS_COPY: Record<"bn" | "en" | "ar", TermsCopy> = {
  bn: {
    title: "শর্তাবলী ও নীতিমালা",
    subtitle: "আস-সুন্নাহ অডিটোরিয়াম ও প্রশিক্ষণ পোর্টাল ব্যবহারের নিয়মাবলী",
    updatedAt: "কার্যকর: ২০২৬",
    backHome: "হোম পেজে ফিরে যান",
    sections: [
      {
        heading: "১. নিবন্ধন ও যোগ্যতা",
        body: "ইমাম, খতীব, মাদ্রাসা শিক্ষক এবং দাওয়াহ কর্মীদের জন্য নির্ধারিত প্রশিক্ষণ কর্মশালায় নিবন্ধনের সময় সঠিক ও যাচাইযোগ্য তথ্য প্রদান করা বাধ্যতামূলক। অসম্পূর্ণ বা অসত্য তথ্য প্রদানে নিবন্ধন বাতিল বলে গণ্য হতে পারে।",
      },
      {
        heading: "২. উপস্থিতি ও অডিটোরিয়াম শৃঙ্খলা",
        body: "নির্বাচিত অংশগ্রহণকারীদের নির্ধারিত সময়ে অডিটোরিয়াম গেটে ডিজিটাল QR পাস যাচাই করে প্রবেশ করতে হবে। প্রশিক্ষণ চলাকালীন শৃঙ্খলা বজায় রাখা এবং ফাউন্ডেশনের নির্দেশিকা অনুসরণ করা সকল অংশগ্রহণকারীর জন্য আবশ্যক।",
      },
      {
        heading: "৩. রিসোর্স ও সনদ ব্যবহারের নিয়ম",
        body: "প্ল্যাটফর্মে প্রদত্ত খুতবা, বই, স্লাইড ও গবেষণাপত্র শুধুমাত্র দাওয়াহ ও শিক্ষামূলক কল্যাণে ব্যবহারযোগ্য। ইস্যুকৃত ডিজিটাল সনদ অনলাইনে যাচাইযোগ্য এবং কোনো ধরনের বিকৃতি বা অপব্যবহার সম্পূর্ণ নিষিদ্ধ।",
      },
    ],
  },
  en: {
    title: "Terms & Conditions",
    subtitle: "Guidelines for using the As-Sunnah Auditorium and Training Portal",
    updatedAt: "Effective: 2026",
    backHome: "Back to Home",
    sections: [
      {
        heading: "1. Registration and Eligibility",
        body: "Applicants registering for imam, khateeb, madrasa, or da'wah workshops must provide accurate and verifiable details. Incomplete or inaccurate submissions may result in cancellation of seat allocation.",
      },
      {
        heading: "2. Attendance and Auditorium Conduct",
        body: "Selected participants must present their digital QR pass at the designated entrance gate on time and adhere to auditorium discipline and foundation guidelines throughout all sessions.",
      },
      {
        heading: "3. Use of Resources and Certificates",
        body: "All khutbahs, books, slides, and research materials distributed on the platform are intended for educational and da'wah benefit. Issued digital certificates can be verified online and must not be altered or misused.",
      },
    ],
  },
  ar: {
    title: "الشروط والأحكام",
    subtitle: "ضوابط استخدام بوابة قاعة السنة والتدريب",
    updatedAt: "سارية المفعول: ٢٠٢٦",
    backHome: "العودة إلى الرئيسية",
    sections: [
      {
        heading: "١. التسجيل والأهلية",
        body: "يجب على المتقدمين لدورات الأئمة والخطباء والمعلمين والدعاة تقديم بيانات صحيحة وقابلة للتحقق عند التسجيل، وقد يؤدي تقديم معلومات غير دقيقة إلى إلغاء المقعد المخصص.",
      },
      {
        heading: "٢. الحضور والانضباط داخل القاعة",
        body: "يلتزم المشاركون المقبولون بإبراز بطاقة QR الرقمية عند بوابة الدخول في الموعد المحدد، والالتزام بالهدوء والانضباط وإرشادات المؤسسة طوال فترة التدريب.",
      },
      {
        heading: "٣. استخدام الموارد والشهادات",
        body: "تُخصص الخطب والكتب والشرائح والمواد العلمية المتاحة عبر المنصة لأغراض الدعوة والتعليم فقط، كما تخضع الشهادات الرقمية الصادرة للتحقق الإلكتروني ويُحظر تعديلها أو إساءة استخدامها.",
      },
    ],
  },
};

export default async function TermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safeLocale: "bn" | "en" | "ar" =
    locale === "en" || locale === "ar" ? locale : "bn";
  const copy = TERMS_COPY[safeLocale];
  const homeHref = safeLocale === "bn" ? "/" : `/${safeLocale}`;

  return (
    <div className="min-h-screen bg-off-white">
      <PageHeaderBanner
        title={copy.title}
        subtitle={copy.subtitle}
        imageSrc="/images/events/imam-training-closing-ceremony.jpg"
        imageAlt={copy.title}
      />

      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
        <div className="bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] p-6 sm:p-10 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#E8F6EE] text-[#006648] text-xs font-bold border border-[#008E48]/20">
              {copy.updatedAt}
            </span>
            <Link
              href={homeHref}
              className="btn-sweep-emerald !px-4 !py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
            >
              <svg
                className="w-3.5 h-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 19.5L8.25 12l7.5-7.5"
                />
              </svg>
              <span>{copy.backHome}</span>
            </Link>
          </div>

          <div className="space-y-6">
            {copy.sections.map((section) => (
              <section
                key={section.heading}
                className="p-5 sm:p-6 rounded-2xl bg-[#F7FAF8] border border-slate-200/60 space-y-2"
              >
                <h2 className="text-base sm:text-lg font-bold text-[#0F2920]">
                  {section.heading}
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  {section.body}
                </p>
              </section>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
