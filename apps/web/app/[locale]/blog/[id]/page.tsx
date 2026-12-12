import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ScrollProgress } from "@/components/motion/ScrollProgress";
import ShareButtons from "@/components/blog/ShareButtons";
import { Card } from "@/components/ui/Card";
import { toBengaliDigits } from "@/lib/date-utils";
import { localizeArticle } from "@/lib/localize-content";

interface ArticleDetail {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  status: string;
  publishedAt: string | null;
  createdAt: string;
}

interface BlogDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

export const revalidate = 60;

async function getArticle(
  apiUrl: string,
  id: string,
): Promise<ArticleDetail | null> {
  try {
    const res = await fetch(`${apiUrl}/articles/${id}`, { next: { revalidate: 60 } });
    if (res.ok) return await res.json();
  } catch {
    // fallback
  }
  return null;
}

async function getRelatedArticles(
  apiUrl: string,
  category: string,
  currentId: string,
): Promise<ArticleDetail[]> {
  try {
    const res = await fetch(
      `${apiUrl}/articles?category=${encodeURIComponent(category)}&limit=4`,
      { next: { revalidate: 60 } },
    );
    if (res.ok) {
      const json = await res.json();
      return (json.data || [])
        .filter((a: ArticleDetail) => a.id !== currentId)
        .slice(0, 3);
    }
  } catch {
    // fallback
  }
  return [];
}

export default async function BlogDetailPage({ params }: BlogDetailPageProps) {
  const { locale, id } = await params;
  const isEn = locale === "en";
  const t = await getTranslations({ locale, namespace: "Blog" });

  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";

  const rawArticle = await getArticle(apiUrl, id);

  if (!rawArticle) {
    notFound();
  }

  const article = localizeArticle(
    rawArticle as unknown as Record<string, unknown>,
    locale,
  ) as unknown as ArticleDetail;

  const rawRelatedArticles = await getRelatedArticles(
    apiUrl,
    rawArticle.category,
    id,
  );
  const relatedArticles = rawRelatedArticles.map(
    (rel) =>
      localizeArticle(
        rel as unknown as Record<string, unknown>,
        locale,
      ) as unknown as ArticleDetail,
  );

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

  // Approximate reading time (roughly 180 words per minute for Bangla)
  const wordCount = article.content
    ? article.content.replace(/<[^>]*>/g, " ").split(/\s+/).length
    : 200;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 180));

  return (
    <div className="section-padding bg-off-white min-h-[calc(100vh-140px)]">
      {/* Scroll Progress Bar at the top of viewport */}
      <ScrollProgress className="h-1 bg-primary z-50" />

      <div className="container-site max-w-4xl">
        {/* Top Back Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8 pb-4 border-b border-border/60">
          <Link
            href={`${locale === "bn" ? "" : `/${locale}`}/blog`}
            className="inline-flex items-center gap-2 text-xs sm:text-sm text-primary hover:text-primary-dark font-bold transition-colors min-h-[44px]"
          >
            <span>←</span>
            <span>{t("backToList")}</span>
          </Link>

          <div className="flex items-center gap-2 text-xs text-foreground-muted">
            <span>
              {t("readingTime", {
                min: isEn ? String(readMinutes) : toBengaliDigits(readMinutes),
              })}
            </span>
          </div>
        </div>

        {/* Main Editorial Article Container */}
        <article className="bg-white rounded-3xl border border-slate-200/45 p-6 sm:p-12 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-8">
          {/* Article Header */}
          <header className="space-y-4 pb-6 border-b border-border/60">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="px-3.5 py-1 bg-primary-surface text-primary font-bold rounded-full border border-primary/20">
                {article.category}
              </span>
              <span className="text-foreground-muted font-mono">
                {t("publishedOn")}{" "}
                {formatDate(article.publishedAt || article.createdAt)}
              </span>
            </div>

            {/* Preserves Playwright Test Requirement: h1 containing article.title */}
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold font-serif text-foreground leading-[1.3] tracking-tight">
              {article.title}
            </h1>

            {/* Author Attribution */}
            <div className="flex items-center gap-3 pt-2">
              <div className="w-10 h-10 rounded-full bg-primary-surface text-primary font-serif font-bold flex items-center justify-center text-sm border border-primary/20">
                {isEn ? "A" : "আ"}
              </div>
              <div>
                <span className="block text-xs font-bold text-foreground">
                  {t("editorialTeam")}
                </span>
                <span className="text-[11px] text-foreground-muted">
                  {isEn
                    ? "Da'wah & Social Welfare Division"
                    : "দাওয়াহ ও সমাজকল্যাণ বিভাগ"}
                </span>
              </div>
            </div>

            {/* Tags Bar */}
            {article.tags && article.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <span className="text-xs text-foreground-muted font-medium">
                  {t("tags")}
                </span>
                {article.tags.map((tag: string, idx: number) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 bg-surface-subtle text-foreground-muted text-xs font-medium rounded-lg border border-border/60"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </header>

          {/* Editorial Reading Body (Comfortable width and typography) */}
          <div
            className="prose prose-emerald max-w-3xl mx-auto text-foreground text-base sm:text-lg leading-[1.8] font-sans space-y-6 pt-2"
            dangerouslySetInnerHTML={{ __html: article.content }}
          />

          {/* Share Buttons Section */}
          <div className="pt-8 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-4">
            <ShareButtons title={article.title} />

            <Link
              href={`${locale === "bn" ? "" : `/${locale}`}/blog`}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-primary hover:text-primary-dark transition-colors min-h-[44px]"
            >
              <span>{t("backToList")}</span>
              <span>→</span>
            </Link>
          </div>
        </article>

        {/* Related Articles Section */}
        {relatedArticles.length > 0 && (
          <div className="mt-16 space-y-6">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <h3 className="text-xl font-bold font-serif text-foreground">
                {t("relatedPosts")}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {relatedArticles.map((rel) => (
                <Card
                  key={rel.id}
                  variant="elevated"
                  className="p-5 bg-white border border-border/80 hover:border-primary/40 transition-colors duration-300 flex flex-col justify-between group"
                >
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-primary bg-primary-surface px-2.5 py-0.5 rounded-full border border-primary/20">
                      {rel.category}
                    </span>
                    <h4 className="text-sm sm:text-base font-bold font-serif text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-2">
                      <Link href={`${locale === "bn" ? "" : `/${locale}`}/blog/${rel.id}`}>
                        {rel.title}
                      </Link>
                    </h4>
                    <span className="text-xs text-foreground-muted line-clamp-2 leading-relaxed block">
                      {rel.content ? rel.content.replace(/<[^>]*>/g, "") : ""}
                    </span>
                  </div>

                  <div className="pt-3 mt-3 border-t border-slate-100">
                    <Link
                      href={`${locale === "bn" ? "" : `/${locale}`}/blog/${rel.id}`}
                      className="btn-sweep-emerald !w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-bold min-h-[44px]"
                    >
                      <span>{t("readMore")}</span>
                      <span>→</span>
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
