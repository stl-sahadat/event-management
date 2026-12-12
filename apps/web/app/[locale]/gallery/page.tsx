import GalleryClient, {
  GalleryAlbumItem,
  GalleryVideoClip,
} from "@/components/gallery/GalleryClient";
import { localizeAlbum, localizeText } from "@/lib/localize-content";

export const revalidate = 60;

async function getInitialGalleryData(locale: string): Promise<{
  albums: GalleryAlbumItem[];
  videoClips: GalleryVideoClip[];
}> {
  const isEn = locale === "en";
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";

  try {
    const [albumsRes, eventsRes] = await Promise.all([
      fetch(`${apiUrl}/gallery/albums?limit=24`, {
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`${apiUrl}/events`, {
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    const albumsJson = albumsRes.ok ? await albumsRes.json() : {};
    const rawAlbums: GalleryAlbumItem[] = albumsJson.data || [];
    const albums: GalleryAlbumItem[] = rawAlbums.map(
      (al) =>
        localizeAlbum(
          al as unknown as Record<string, unknown>,
          locale,
        ) as unknown as GalleryAlbumItem,
    );

    const extractedVideos: GalleryVideoClip[] = [];
    if (eventsRes.ok) {
      const rawEvents = await eventsRes.json();
      const eventsList = Array.isArray(rawEvents)
        ? rawEvents
        : rawEvents?.data || [];
      for (const ev of eventsList) {
        const localizedTitle = localizeText(ev.title, locale);
        const dateLabel = ev.scheduleStart
          ? new Date(ev.scheduleStart).toLocaleDateString(
              isEn ? "en-US" : "bn-BD",
              {
                year: "numeric",
                month: "long",
                day: "numeric",
              },
            )
          : "";
        if (Array.isArray(ev.videos)) {
          for (const v of ev.videos) {
            if (v?.url) {
              extractedVideos.push({
                id: String(v.id || `${ev.id}-${extractedVideos.length}`),
                title: String(
                  localizeText(v.title, locale) ||
                    localizedTitle ||
                    (isEn ? "Event Video" : "ইভেন্ট ভিডিও"),
                ),
                duration: isEn ? "Video" : "ভিডিও",
                thumbnailUrl: "",
                videoUrl: String(v.url),
                date: dateLabel,
              });
            }
          }
        }
        if (ev.recordingUrl) {
          extractedVideos.push({
            id: `${ev.id}-recording`,
            title: `${localizedTitle || (isEn ? "Event" : "ইভেন্ট")} — ${isEn ? "Recording" : "রেকর্ডিং"}`,
            duration: isEn ? "Session" : "সেশন",
            thumbnailUrl: "",
            videoUrl: String(ev.recordingUrl),
            date: dateLabel,
          });
        }
      }
    }

    const officialYoutubeVideos: GalleryVideoClip[] = [
      {
        id: "yt-ze8lyg",
        title: isEn
          ? "Important Talk on Family at As-Sunnah Auditorium — Shaykh Abdul Qayyum"
          : locale === "ar"
            ? "محاضرة مهمة حول الأسرة في قاعة السنة — الشيخ عبد القيوم"
            : "আস-সুন্নাহ অডিটোরিয়ামে পরিবার নিয়ে শায়খ আব্দুল কাইয়ুমের গুরুত্বপূর্ণ আলোচনা",
        duration: isEn ? "Video" : locale === "ar" ? "فيديو" : "ভিডিও",
        thumbnailUrl: "https://img.youtube.com/vi/Ze8Lyg_A2ZY/hqdefault.jpg",
        videoUrl: "https://www.youtube.com/watch?v=Ze8Lyg_A2ZY",
        date: isEn ? "2026" : "২০২৬",
      },
      {
        id: "yt-odwpay",
        title: isEn
          ? "Skills Development & Entrepreneurship Training — As-Sunnah Foundation"
          : locale === "ar"
            ? "تدريب تنمية المهارات وريادة الأعمال — مؤسسة السنة"
            : "মিষ্টান্ন শিল্পে দক্ষতা উন্নয়ন ও উদ্যোক্তা তৈরি প্রশিক্ষণ",
        duration: isEn ? "Video" : locale === "ar" ? "فيديو" : "ভিডিও",
        thumbnailUrl: "https://img.youtube.com/vi/O_dwpayqLz0/hqdefault.jpg",
        videoUrl: "https://www.youtube.com/watch?v=O_dwpayqLz0",
        date: isEn ? "2026" : "২০২৬",
      },
      {
        id: "yt-lcpvnv",
        title: isEn
          ? "Their Tears of Joy Are Our Inspiration — As-Sunnah Foundation"
          : locale === "ar"
            ? "دموع فرحهم مصدر إلهامنا — مؤسسة السنة"
            : "তাদের এই আনন্দ অশ্রু আমাদের অনুপ্রেরণা | আস-সুন্নাহ ফাউন্ডেশন",
        duration: isEn ? "Video" : locale === "ar" ? "فيديو" : "ভিডিও",
        thumbnailUrl: "https://img.youtube.com/vi/lcpvNVtoqGw/hqdefault.jpg",
        videoUrl: "https://www.youtube.com/watch?v=lcpvNVtoqGw",
        date: isEn ? "2026" : "২০২৬",
      },
      {
        id: "yt-lbkwgj",
        title: isEn
          ? "Invitation to Dawat Vatghor — As-Sunnah Foundation"
          : locale === "ar"
            ? "دعوة إلى مبادرة الإطعام — مؤسسة السنة"
            : "দাওয়াত ভাতঘরে আপনাকে দাওয়াত | আস-সুন্নাহ ফাউন্ডেশন",
        duration: isEn ? "Video" : locale === "ar" ? "فيديو" : "ভিডিও",
        thumbnailUrl: "https://img.youtube.com/vi/LbkWgJo-K3A/hqdefault.jpg",
        videoUrl: "https://www.youtube.com/watch?v=LbkWgJo-K3A",
        date: isEn ? "2026" : "২০২৬",
      },
    ];

    const seenUrls = new Set(extractedVideos.map((v) => v.videoUrl));
    for (const yt of officialYoutubeVideos) {
      if (!seenUrls.has(yt.videoUrl)) {
        extractedVideos.push(yt);
      }
    }

    return { albums, videoClips: extractedVideos };
  } catch {
    return { albums: [], videoClips: [] };
  }
}

export default async function GalleryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { locale } = await params;
  const { tab } = await searchParams;
  const initialTab = tab === "videos" ? "videos" : "photos";
  const { albums, videoClips } = await getInitialGalleryData(locale);
  return (
    <GalleryClient
      key={initialTab}
      locale={locale}
      initialAlbums={albums}
      initialVideoClips={videoClips}
      initialTab={initialTab}
    />
  );
}
