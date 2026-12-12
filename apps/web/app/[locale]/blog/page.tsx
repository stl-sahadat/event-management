import BlogListClient, { ArticleItem } from "@/components/blog/BlogListClient";
import { localizeArticle, localizeText } from "@/lib/localize-content";

export const revalidate = 60;

async function getInitialBlogData(locale: string): Promise<{
  articles: ArticleItem[];
  categories: string[];
  totalPages: number;
}> {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";
  try {
    const [articlesRes, categoriesRes] = await Promise.all([
      fetch(`${apiUrl}/articles?page=1&limit=9`, { next: { revalidate: 60 } }),
      fetch(`${apiUrl}/articles/categories`, { next: { revalidate: 60 } }),
    ]);

    const articlesJson = articlesRes.ok ? await articlesRes.json() : {};
    const categoriesJson = categoriesRes.ok ? await categoriesRes.json() : [];

    const rawArticles: ArticleItem[] = articlesJson.data || [];
    const articles = rawArticles.map(
      (a) =>
        localizeArticle(
          a as unknown as Record<string, unknown>,
          locale,
        ) as unknown as ArticleItem,
    );
    const categories: string[] = Array.isArray(categoriesJson)
      ? categoriesJson.map((c: string) => localizeText(c, locale))
      : [];

    return {
      articles,
      categories,
      totalPages: articlesJson.totalPages || 1,
    };
  } catch {
    return { articles: [], categories: [], totalPages: 1 };
  }
}

export default async function BlogPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const initialData = await getInitialBlogData(locale);
  return (
    <BlogListClient
      locale={locale}
      initialArticles={initialData.articles}
      initialCategories={initialData.categories}
      initialTotalPages={initialData.totalPages}
    />
  );
}
