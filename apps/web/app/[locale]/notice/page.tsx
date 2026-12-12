import NoticeListClient, {
  NoticeItem,
} from "@/components/notice/NoticeListClient";
import { localizeNotice } from "@/lib/localize-content";

export const revalidate = 30;

async function getInitialNotices(locale: string): Promise<{
  data: NoticeItem[];
  totalPages: number;
}> {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";
  try {
    const res = await fetch(`${apiUrl}/notices?page=1&limit=12`, {
      next: { revalidate: 30 },
    });
    if (!res.ok) return { data: [], totalPages: 1 };
    const json = await res.json();
    const rawData: NoticeItem[] = json.data || [];
    return {
      data: rawData.map(
        (n) =>
          localizeNotice(
            n as unknown as Record<string, unknown>,
            locale,
          ) as unknown as NoticeItem,
      ),
      totalPages: json.totalPages || 1,
    };
  } catch {
    return { data: [], totalPages: 1 };
  }
}

export default async function NoticePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { locale } = await params;
  const { category } = await searchParams;
  const normalizedCategory =
    category && ["ALL", "URGENT", "EXAM", "GENERAL"].includes(category.toUpperCase())
      ? category.toUpperCase()
      : "ALL";
  const initialData = await getInitialNotices(locale);
  return (
    <NoticeListClient
      key={normalizedCategory}
      locale={locale}
      initialNotices={initialData.data}
      initialTotalPages={initialData.totalPages}
      initialCategory={normalizedCategory}
    />
  );
}
