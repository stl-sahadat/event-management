import Link from "next/link";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";

type LegalSection = {
  heading: string;
  body: string;
};

type PrivacyCopy = {
  title: string;
  subtitle: string;
  updatedAt: string;
  backHome: string;
  sections: LegalSection[];
};

const PRIVACY_COPY: Record<"bn" | "en" | "ar", PrivacyCopy> = {
  bn: {
    title: "গোপনীয়তা নীতি",
    subtitle: "আস-সুন্নাহ অডিটোরিয়াম ইভেন্ট ম্যানেজমেন্ট ও প্রশিক্ষণ প্ল্যাটফর্মের তথ্য সুরক্ষা নীতিমালা",
    updatedAt: "সর্বশেষ হালনাগাদ: ২০২৬",
    backHome: "হোম পেজে ফিরে যান",
    sections: [
      {
        heading: "১. তথ্য সংগ্রহ ও ব্যবহার",
        body: "আস-সুন্নাহ ফাউন্ডেশনের প্রশিক্ষণ, কর্মশালা এবং অডিটোরিয়াম ইভেন্টে অংশগ্রহণের নিবন্ধনের জন্য আপনার নাম, মোবাইল নম্বর, মসজিদ বা প্রতিষ্ঠানের তথ্য এবং প্রয়োজনীয় শিক্ষাগত বিবরণ সংগ্রহ করা হয়। এই তথ্য শুধুমাত্র যাচাইকরণ, আসন বরাদ্দ, উপস্থিতি ট্র্যাকিং এবং প্রশিক্ষণ-পরবর্তী ফলো-আপের কাজে ব্যবহৃত হয়।",
      },
      {
        heading: "২. তথ্যের নিরাপত্তা ও গোপনীয়তা",
        body: "অংশগ্রহণকারীদের ব্যক্তিগত তথ্য ও জাতীয় পরিচয়পত্র সংক্রান্ত উপাত্ত সুরক্ষিত এনক্রিপ্টেড ডেটাবেসে সংরক্ষণ করা হয়। আইনি বাধ্যবাধকতা ব্যতীত কোনো তৃতীয় পক্ষের সাথে আপনার ব্যক্তিগত তথ্য বিক্রি বা বিনিময় করা হয় না।",
      },
      {
        heading: "৩. প্রবেশাধিকার ও যোগাযোগ",
        body: "অংশগ্রহণকারী ইমাম, খতীব ও প্রশিক্ষণার্থীরা নিজ প্রোফাইল তথ্য সংশোধন বা আপডেটের জন্য আস-সুন্নাহ ফাউন্ডেশনের অফিসিয়াল ইভেন্ট কো-অর্ডিনেশন ডেস্কের সাথে যোগাযোগ করতে পারবেন।",
      },
    ],
  },
  en: {
    title: "Privacy Policy",
    subtitle: "Data protection policy for the As-Sunnah Auditorium Event Management and Training Platform",
    updatedAt: "Last updated: 2026",
    backHome: "Back to Home",
    sections: [
      {
        heading: "1. Information Collection and Use",
        body: "When registering for trainings, workshops, and auditorium events hosted by As-Sunnah Foundation, we collect your name, mobile number, mosque or institution details, and relevant qualifications. This information is strictly used for verification, seat allocation, attendance tracking, and post-training follow-up.",
      },
      {
        heading: "2. Data Security and Confidentiality",
        body: "All participant records and identity verification details are stored securely in protected systems. We never sell, rent, or trade your personal information with third parties except where required by applicable law.",
      },
      {
        heading: "3. Data Access and Inquiries",
        body: "Registered imams, khateebs, and trainees may contact the official As-Sunnah Foundation Event Coordination Desk to request updates or corrections to their profile records.",
      },
    ],
  },
  ar: {
    title: "سياسة الخصوصية",
    subtitle: "سياسة حماية البيانات لمنصة إدارة فعاليات وتدريب قاعة السنة",
    updatedAt: "آخر تحديث: ٢٠٢٦",
    backHome: "العودة إلى الرئيسية",
    sections: [
      {
        heading: "١. جمع المعلومات واستخدامها",
        body: "عند التسجيل في الدورات التدريبية وورش العمل والفعاليات التي تنظمها مؤسسة السنة، نقوم بجمع الاسم ورقم الهاتف وبيانات المسجد أو المؤسسة والمؤهلات اللازمة. تُستخدم هذه البيانات حصرياً للتحقق وتخصيص المقاعد ومتابعة الحضور والتواصل بعد التدريب.",
      },
      {
        heading: "٢. أمن البيانات والسرية",
        body: "يتم حفظ جميع بيانات المشاركين ووثائق التحقق في أنظمة مؤمنة ومشفرة. لا نقوم ببيع أو تأجير أو تبادل بياناتكم الشخصية مع أي طرف ثالث إلا وفق ما يقتضيه النظام.",
      },
      {
        heading: "٣. الوصول إلى البيانات والتواصل",
        body: "يمكن للأئمة والخطباء والمتدربين المسجلين التواصل مع مكتب تنسيق الفعاليات الرسمي بمؤسسة السنة لطلب تحديث بياناتهم الشخصية أو تصحيحها.",
      },
    ],
  },
};

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safeLocale: "bn" | "en" | "ar" =
    locale === "en" || locale === "ar" ? locale : "bn";
  const copy = PRIVACY_COPY[safeLocale];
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
