import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/Badge";
import PrintButton from "@/components/notice/PrintButton";
import { toBengaliDigits } from "@/lib/date-utils";
import { localizeNotice } from "@/lib/localize-content";

interface NoticeDetail {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  isPublished: boolean;
  expiresAt: string | null;
  eventId: string | null;
  link: string | null;
  createdAt: string;
}

interface NoticeDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

export const revalidate = 30;

export default async function NoticeDetailPage({
  params,
}: NoticeDetailPageProps) {
  const { locale, id } = await params;
  const isEn = locale === "en";
  const t = await getTranslations({ locale, namespace: "Notice" });

  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";
  let rawNotice: NoticeDetail | null = null;

  try {
    const res = await fetch(`${apiUrl}/notices/${id}`, {
      next: { revalidate: 30 },
    });
    if (res.ok) {
      rawNotice = (await res.json()) as NoticeDetail;
    }
  } catch {
    // fallback or fail
  }

  if (!rawNotice) {
    notFound();
  }

  const notice = localizeNotice(
    rawNotice as unknown as Record<string, unknown>,
    locale,
  ) as unknown as NoticeDetail;

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      if (isEn) {
        return d.toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
      }
      const day = toBengaliDigits(d.getDate());
      const monthNames = [
        "জানুয়ারি",
        "ফেব্রুয়ারি",
        "মার্চ",
        "এপ্রিল",
        "মে",
        "জুন",
        "জুলাই",
        "আগস্ট",
        "সেপ্টেম্বর",
        "অক্টোবর",
        "নভেম্বর",
        "ডিসেম্বর",
      ];
      const month = monthNames[d.getMonth()];
      const year = toBengaliDigits(d.getFullYear());
      return `${day} ${month}, ${year}`;
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="section-padding bg-off-white min-h-[calc(100vh-140px)]">
      <div className="container-site max-w-4xl">
        {/* Navigation & Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-4 mb-8 pb-4 border-b border-border/60">
          <Link
            href={`${locale === "bn" ? "" : `/${locale}`}/notice`}
            className="inline-flex items-center gap-2 text-xs sm:text-sm text-primary hover:text-primary-dark font-bold transition-colors min-h-[44px]"
          >
            <span>←</span>
            <span>{t("backToList")}</span>
          </Link>

          <div className="flex items-center gap-3">
            <PrintButton />
          </div>
        </div>

        {/* Printable Notice Paper */}
        <article className="bg-white rounded-3xl border border-slate-200/45 p-6 sm:p-12 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-8">
          {/* Official Foundation Letterhead (Always visible, looks official in print) */}
          <div className="border-b-2 border-primary/20 pb-6 text-center space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-surface text-primary text-xs font-bold mb-1 border border-primary/20">
              <span>{t("printFriendlyTitle")}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold font-serif text-foreground">
              {isEn
                ? "As-Sunnah Foundation Auditorium"
                : "আস্-সুন্নাহ ফাউন্ডেশন মিলনায়তন"}
            </h2>
            <p className="text-xs text-foreground-muted">
              {isEn
                ? "Plot 62 & 64, Road 03, Block A, Aftabnagar, Dhaka-1212 | Email: info@assunnahfoundation.org"
                : "প্লট-৬২ ও ৬৪, রোড-০৩, ব্লক-এ, আফতাবনগর, ঢাকা-১২১২ | ইমেইল: info@assunnahfoundation.org"}
            </p>
          </div>

          {/* Notice Metadata Header */}
          <header className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-primary text-white">
                  {t("officialNotice")}
                </span>
                {notice.isPinned && (
                  <Badge variant="warning" size="md">
                    {t("pinned")}
                  </Badge>
                )}
              </div>

              <div className="text-xs text-foreground-muted font-medium bg-surface-subtle px-3 py-1.5 rounded-lg border border-border/60 font-mono">
                {t("publishedOn")} {formatDate(notice.createdAt)}
              </div>
            </div>

            {/* Preserves Playwright Test Requirement: h1 containing notice.title */}
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold font-serif text-foreground leading-tight">
              {notice.title}
            </h1>

            {notice.eventId && (
              <div className="no-print pt-2">
                <Link
                  href={`${locale === "bn" ? "" : `/${locale}`}/events/${notice.eventId}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-surface text-primary rounded-xl text-xs sm:text-sm font-bold hover:bg-emerald-100 transition-colors border border-primary/20 min-h-[44px]"
                >
                  <span>{t("eventLink")}</span>
                  <span>→</span>
                </Link>
              </div>
            )}
          </header>

          {/* Notice Content / Editorial Body */}
          <div
            className="prose prose-emerald max-w-none text-foreground leading-relaxed text-sm sm:text-base pt-4 border-t border-border/40 min-h-[200px]"
            dangerouslySetInnerHTML={{ __html: notice.content }}
          />

          {/* Official Sign-off Footer */}
          <footer className="pt-8 border-t border-border/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-foreground-muted">
            <div>
              <span className="block font-bold text-foreground">
                {isEn ? "By Order of the Authority" : "আদেশক্রমে কর্তৃপক্ষ"}
              </span>
              <span>
                {isEn
                  ? "Events & Education Programs Management Committee"
                  : "ইভেন্ট ও শিক্ষা কার্যক্রম পরিচালনা পরিষদ"}
              </span>
            </div>
            <div className="font-mono text-foreground-subtle text-[11px]">
              {isEn ? "Reference ID:" : "রেফারেন্স আইডি:"} ASF-NT-
              {notice.id.slice(0, 10).toUpperCase()}
            </div>
          </footer>
        </article>
      </div>
    </div>
  );
}
