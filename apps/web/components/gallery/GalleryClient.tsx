"use client";

import React, { useState, useEffect, useId } from "react";
import Link from "next/link";
import Image from "next/image";
import { useTranslations } from "next-intl";
import Lightbox, { LightboxPhoto } from "@/components/Lightbox";
import { Card } from "@/components/ui/Card";
import { FilterSelector } from "@/components/ui/FilterSelector";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import { Skeleton } from "@/components/ui/Skeleton";
import { Stagger } from "@/components/motion/Stagger";
import { toBengaliDigits } from "@/lib/date-utils";
import { resolveGalleryImageSrc } from "@/lib/gallery-image";
import { localizeAlbum, localizeText } from "@/lib/localize-content";

function buildAutoPlayYouTubeUrl(url: string): string {
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  );
  if (match) {
    return `https://www.youtube.com/embed/${match[1]}?autoplay=1&rel=0&playsinline=1`;
  }
  const sep = url.includes("?") ? "&" : "?";
  return `${url.replace("watch?v=", "embed/").replace("youtu.be/", "www.youtube.com/embed/")}${sep}autoplay=1&rel=0&playsinline=1`;
}

/**
 * Translucent 3D liquid-glass play orb tailored to As-Sunnah Emerald & Pearl palette.
 */
function ThreeDPlayIcon() {
  const uid = useId().replace(/:/g, "");
  const triGrad = `play-glass-tri-${uid}`;
  const triShadow = `play-glass-shadow-${uid}`;

  return (
    <div className="relative flex items-center justify-center">
      {/* Subtle outward emerald-pearl pulse aura */}
      <span
        aria-hidden="true"
        className="absolute inset-0 rounded-full bg-emerald-300/25 blur-[2px] [animation:gallery-play-aura_2.8s_cubic-bezier(0,0,0.2,1)_infinite]"
      />
      {/* 3D Frosted Crystal Glass Orb */}
      <span
        aria-hidden="true"
        className="relative w-14 h-14 sm:w-[60px] sm:h-[60px] rounded-full bg-[#042419]/35 backdrop-blur-md border border-white/55 flex items-center justify-center shadow-[0_10px_28px_rgba(0,22,16,0.45),inset_0_1.5px_2px_rgba(255,255,255,0.7),inset_0_-3px_7px_rgba(0,142,72,0.45)] group-hover:scale-110 group-hover:bg-[#006648]/48 group-hover:border-white/80 group-hover:shadow-[0_14px_34px_rgba(0,142,72,0.45),inset_0_2px_3px_rgba(255,255,255,0.85),inset_0_-3px_8px_rgba(240,146,43,0.35)] transition-all duration-300 ease-out"
      >
        {/* Top specular glass glint arc */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[2px] rounded-full bg-gradient-to-b from-white/30 via-transparent to-emerald-950/20"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="relative w-7 h-7 sm:w-[30px] sm:h-[30px]"
        >
          <defs>
            <linearGradient id={triGrad} x1="15%" y1="10%" x2="85%" y2="90%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="70%" stopColor="#F2FAF5" />
              <stop offset="100%" stopColor="#D6EAE0" />
            </linearGradient>
            <filter id={triShadow} x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow
                dx="0"
                dy="2.5"
                stdDeviation="2.6"
                floodColor="#001F18"
                floodOpacity="0.45"
              />
            </filter>
          </defs>
          <path
            filter={`url(#${triShadow})`}
            d="M 32.5 22.8 C 32.5 18.6 37.1 16.0 40.8 18.2 L 77.6 41.3 C 81.0 43.4 81.0 48.4 77.6 50.5 L 40.8 73.6 C 37.1 75.8 32.5 73.2 32.5 69.0 Z"
            fill={`url(#${triGrad})`}
          />
        </svg>
      </span>
    </div>
  );
}

export interface GalleryPhotoItem {
  id: string;
  url: string;
  title?: string | null;
}

export interface GalleryAlbumItem {
  id: string;
  title: string;
  eventId: string | null;
  createdAt: string;
  photos: GalleryPhotoItem[];
  event?: {
    id: string;
    title: string;
  } | null;
}

export interface GalleryVideoClip {
  id: string;
  title: string;
  duration: string;
  thumbnailUrl: string;
  videoUrl?: string;
  date: string;
}

interface GalleryClientProps {
  locale: string;
  initialAlbums?: GalleryAlbumItem[];
  initialVideoClips?: GalleryVideoClip[];
  initialTab?: "photos" | "videos";
}

export default function GalleryClient({
  locale,
  initialAlbums,
  initialVideoClips,
  initialTab = "photos",
}: GalleryClientProps) {
  const t = useTranslations("Gallery");
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const fmtNum = (n: number | string) =>
    isEn || isAr ? String(n) : toBengaliDigits(n);
  const PAGE_BATCH_SIZE = 10;
  const [activeTab, setActiveTab] = useState<"photos" | "videos">(initialTab);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedYear, setSelectedYear] = useState<string>("ALL");
  const [visiblePhotoCount, setVisiblePhotoCount] = useState<number>(PAGE_BATCH_SIZE);
  const [visibleVideoCount, setVisibleVideoCount] = useState<number>(PAGE_BATCH_SIZE);
  const [albums, setAlbums] = useState<GalleryAlbumItem[]>(initialAlbums || []);
  const [loading, setLoading] = useState(!initialAlbums);
  const [selectedAlbum, setSelectedAlbum] = useState<GalleryAlbumItem | null>(
    null,
  );

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setVisiblePhotoCount(PAGE_BATCH_SIZE);
  };

  const handleYearSelect = (yearId: string) => {
    setSelectedYear(yearId);
    setVisibleVideoCount(PAGE_BATCH_SIZE);
  };

  const renderSeeMoreButton = (
    totalCount: number,
    visibleCount: number,
    onMore: () => void,
  ) => {
    if (totalCount <= visibleCount) return null;
    const remaining = totalCount - visibleCount;
    const nextBatch = Math.min(PAGE_BATCH_SIZE, remaining);
    return (
      <div className="pt-4 flex justify-center">
        <button
          type="button"
          onClick={onMore}
          className="btn-sweep-emerald !w-auto !rounded-full !px-7 !py-3 !bg-white !border-[#008E48]/25 shadow-[0_0_26px_rgba(0,122,61,0.085)] hover:shadow-[0_0_32px_rgba(0,122,61,0.16)] text-sm sm:text-base font-bold cursor-pointer min-h-[48px]"
        >
          <span>
            {isEn
              ? `See More (${nextBatch} of ${remaining})`
              : isAr
                ? `عرض المزيد (${nextBatch})`
                : `আরও দেখুন (+${fmtNum(nextBatch)}টি)`}
          </span>
          <svg
            aria-hidden="true"
            className="w-4 h-4 text-[#008E48]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.4}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 8.25l-7.5 7.5-7.5-7.5"
            />
          </svg>
        </button>
      </div>
    );
  };

  // Lightbox state
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxPhotos, setLightboxPhotos] = useState<LightboxPhoto[]>([]);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  // Inline video playback state
  const [inlinePlayingId, setInlinePlayingId] = useState<string | null>(null);
  const [videoClips, setVideoClips] = useState<GalleryVideoClip[]>(
    initialVideoClips || [],
  );

  const isEmbeddableYouTubeUrl = (url?: string) =>
    Boolean(
      url &&
        /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i.test(
          url,
        ),
    );

  const renderVideoPlayer = (video: GalleryVideoClip) => {
    if (video.videoUrl && isEmbeddableYouTubeUrl(video.videoUrl)) {
      return (
        <iframe
          src={buildAutoPlayYouTubeUrl(video.videoUrl)}
          title={video.title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      );
    }
    if (video.videoUrl && /\.(mp4|webm|ogg)(\?.*)?$/i.test(video.videoUrl)) {
      return (
        <video
          src={video.videoUrl}
          controls
          autoPlay
          playsInline
          className="w-full h-full object-contain bg-black"
        />
      );
    }
    if (video.videoUrl) {
      return (
        <div className="p-6 space-y-3 text-center">
          <p className="text-sm font-medium text-white/90">{video.title}</p>
          <a
            href={video.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-800 px-5 py-2.5 text-sm font-bold text-white"
          >
            {isEn ? "Open Video Link →" : "ভিডিও লিংক ওপেন করুন →"}
          </a>
        </div>
      );
    }
    return (
      <div className="p-6 space-y-2 text-center">
        <p className="text-sm font-medium text-white/90">{video.title}</p>
        <p className="text-xs text-white/60">
          {isEn ? "Video link has not been attached yet." : "ভিডিও লিংক এখনো যুক্ত করা হয়নি।"}
        </p>
      </div>
    );
  };

  useEffect(() => {
    if (initialAlbums !== undefined && initialVideoClips !== undefined) {
      return;
    }
    let ignore = false;
    const fetchMedia = async () => {
      setLoading(true);
      try {
        const [albumsRes, eventsRes] = await Promise.all([
          fetch("/api/gallery/albums?limit=24"),
          fetch("/api/events"),
        ]);
        if (!ignore && albumsRes.ok) {
          const json = await albumsRes.json();
          const rawAlbums: GalleryAlbumItem[] = json.data || [];
          setAlbums(
            rawAlbums.map(
              (al) =>
                localizeAlbum(
                  al as unknown as Record<string, unknown>,
                  locale,
                ) as unknown as GalleryAlbumItem,
            ),
          );
        }
        if (!ignore && eventsRes.ok) {
          const rawEvents = await eventsRes.json();
          const eventsList = Array.isArray(rawEvents)
            ? rawEvents
            : rawEvents?.data || [];
          const extractedVideos: GalleryVideoClip[] = [];
          for (const ev of eventsList) {
            const evTitle = localizeText(ev.title, locale);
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
                        evTitle ||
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
                title: `${evTitle || (isEn ? "Event" : "ইভেন্ট")} — ${isEn ? "Recording" : "রেকর্ডিং"}`,
                duration: isEn ? "Session" : "সেশন",
                thumbnailUrl: "",
                videoUrl: String(ev.recordingUrl),
                date: dateLabel,
              });
            }
          }
          setVideoClips(extractedVideos);
        }
      } catch {
        // ignore
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchMedia();
    return () => {
      ignore = true;
    };
  }, [initialAlbums, initialVideoClips, isEn, locale]);

  const openAlbumInLightbox = (album: GalleryAlbumItem, photoIndex = 0) => {
    if (album.photos && album.photos.length > 0) {
      setLightboxPhotos(
        album.photos.map((p) => ({
          url: resolveGalleryImageSrc(p.url),
          title: p.title || album.title,
        })),
      );
      setActivePhotoIndex(photoIndex);
      setLightboxOpen(true);
    }
  };

  return (
    <div className="min-h-screen bg-off-white">
      <PageHeaderBanner
        title={t("title")}
        subtitle={t("subtitle")}
        imageSrc="/images/events/trainee-interactive-workshop.jpg"
        imageAlt={t("title")}
        className="mb-10"
      />

      <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10 pb-20">
        {/* Gallery Tabs (Picture vs Video — Scaled cleanly to match As-Sunnah Official) */}
        {!selectedAlbum && (
          <div className="flex justify-center mb-10 sm:mb-12">
            <div className="inline-flex p-1.5 bg-white rounded-2xl gap-1.5 border border-slate-200/45 shadow-[0_6px_24px_rgba(0,122,61,0.08),0_2px_10px_rgba(0,0,0,0.04)]">
              <button
                type="button"
                onClick={() => setActiveTab("photos")}
                className={`px-9 sm:px-12 py-3 rounded-xl text-sm sm:text-base font-bold transition-all min-h-[48px] flex items-center gap-2 cursor-pointer ${
                  activeTab === "photos"
                    ? "bg-[#E2F5EB] text-[#006648] shadow-2xs"
                    : "text-foreground-muted hover:text-foreground"
                }`}
              >
                <span>{isEn ? "Photos" : isAr ? "الصور" : "ছবি"}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("videos")}
                className={`px-9 sm:px-12 py-3 rounded-xl text-sm sm:text-base font-bold transition-all min-h-[48px] flex items-center gap-2 cursor-pointer ${
                  activeTab === "videos"
                    ? "bg-[#E2F5EB] text-[#006648] shadow-2xs"
                    : "text-foreground-muted hover:text-foreground"
                }`}
              >
                <span>{isEn ? "Videos" : isAr ? "الفيديو" : "ভিডিও"}</span>
              </button>
            </div>
          </div>
        )}

        {/* 1. PHOTO ALBUM DETAIL VIEW */}
        {selectedAlbum ? (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-border/60">
              <button
                type="button"
                onClick={() => setSelectedAlbum(null)}
                className="inline-flex items-center gap-2 text-xs sm:text-sm text-primary hover:text-primary-dark font-bold transition-colors min-h-[44px] cursor-pointer"
              >
                <span>←</span>
                <span>{t("backToGallery")}</span>
              </button>

              <span className="text-xs text-foreground-muted bg-surface-subtle px-3 py-1.5 rounded-full border border-border/60 font-mono">
                {isEn ? "Total Photos:" : "মোট ছবি:"}{" "}
                {fmtNum(selectedAlbum.photos?.length || 0)}
                {isEn ? "" : " টি"}
              </span>
            </div>

            <Card
              variant="elevated"
              className="p-6 sm:p-8 bg-white border border-border/80 shadow-card rounded-2xl"
            >
              <h2 className="text-xl sm:text-2xl font-bold font-serif text-foreground mb-2">
                {selectedAlbum.title}
              </h2>
              {selectedAlbum.event && (
                <p className="text-xs sm:text-sm text-primary font-semibold">
                  <span>{t("eventLabel")} </span>
                  <Link
                    href={`${locale === "bn" ? "" : `/${locale}`}/events/${selectedAlbum.event.id}`}
                    className="underline hover:text-primary-dark"
                  >
                    {selectedAlbum.event.title}
                  </Link>
                </p>
              )}
            </Card>

            {selectedAlbum.photos.length === 0 ? (
              <Card
                variant="outline"
                className="p-12 text-center max-w-md mx-auto bg-surface-elevated"
              >
                <h3 className="text-lg font-bold font-serif text-foreground mb-1">
                  {t("noPhotos")}
                </h3>
              </Card>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {selectedAlbum.photos.map((photo, index) => (
                  <div
                    key={photo.id}
                    onClick={() => openAlbumInLightbox(selectedAlbum, index)}
                    className="group relative aspect-square bg-surface-subtle rounded-2xl overflow-hidden cursor-pointer shadow-xs hover:shadow-card transition-all border border-border/80"
                  >
                    <Image
                      src={resolveGalleryImageSrc(photo.url)}
                      alt={photo.title || selectedAlbum.title}
                      width={400}
                      height={400}
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                      unoptimized
                      className="w-full h-full object-cover photo-zoom"
                    />
                    <div className="absolute inset-0 bg-black/15 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* 2. UNIFIED PHOTO & VIDEO GALLERY: Same 12-Col Layout (Zero Jitter on Tab Switch) */
          <div>
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="p-4 rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] space-y-3"
                  >
                    <Skeleton className="aspect-video w-full rounded-xl" />
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-start">
                {/* Mobile Category Filter Dropdown Popup (< lg) */}
                <div className="lg:hidden flex items-center justify-between gap-3 bg-white rounded-3xl p-4 border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
                  <span className="text-sm font-bold text-slate-600 shrink-0">
                    {isEn ? "Album Category" : isAr ? "التصنيف" : "অ্যালবাম ক্যাটাগরি"}
                  </span>
                  <FilterSelector
                    mobileBreakpoint="lg"
                    className="min-w-0 max-w-full"
                    mobileClassName="max-w-full"
                    options={[
                      { id: "ALL", label: isEn ? "All" : isAr ? "الكل" : "সকল" },
                      ...albums.map((al) => ({ id: al.id, label: al.title })),
                    ]}
                    value={selectedCategory}
                    onChange={handleCategorySelect}
                    isRtl={isAr}
                    ariaLabel={isEn ? "Filter gallery category" : isAr ? "تصفية الألبوم" : "গ্যালারি ক্যাটাগরি ফিল্টার"}
                  />
                </div>

                {/* Desktop Left Sidebar Categories (Scrolls smoothly in lockstep with photos & videos from top) */}
                <aside className="hidden lg:block lg:col-span-3 bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]">
                  <ul className="divide-y divide-slate-100">
                    <li className="py-1 first:pt-0">
                      <button
                        type="button"
                        onClick={() => handleCategorySelect("ALL")}
                        className={`w-full ${isAr ? "text-right" : "text-left"} px-4 py-3 rounded-xl text-[15px] sm:text-base transition-colors cursor-pointer ${
                          selectedCategory === "ALL"
                            ? "border-l-[3px] border-[#008E48] bg-[#EBF7F0]/80 text-[#006648] font-bold"
                            : "text-ink/85 hover:bg-gray-50 hover:text-brand-800 font-medium"
                        }`}
                      >
                        {isEn ? "All" : isAr ? "الكل" : "সকল"}
                      </button>
                    </li>
                    {albums.map((al) => (
                      <li key={al.id} className="py-1 last:pb-0">
                        <button
                          type="button"
                          onClick={() => handleCategorySelect(al.id)}
                          className={`w-full ${isAr ? "text-right" : "text-left"} px-4 py-3 rounded-xl text-[15px] sm:text-base leading-snug transition-colors cursor-pointer line-clamp-2 ${
                            selectedCategory === al.id
                              ? "border-l-[3px] border-[#008E48] bg-[#EBF7F0]/80 text-[#006648] font-bold"
                              : "text-ink/85 hover:bg-gray-50 hover:text-brand-800 font-medium"
                          }`}
                        >
                          {al.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </aside>

                {/* Right Content Area */}
                <div className="lg:col-span-9 space-y-6">
                  {activeTab === "photos" ? (
                    albums.length === 0 ? (
                      <Card
                        variant="outline"
                        className="p-12 text-center bg-surface-elevated"
                      >
                        <h3 className="text-lg font-bold font-serif text-foreground mb-1">
                          {t("noAlbums")}
                        </h3>
                      </Card>
                    ) : (
                      (() => {
                        const filteredPhotos = albums
                          .filter(
                            (al) =>
                              selectedCategory === "ALL" ||
                              al.id === selectedCategory,
                          )
                          .flatMap((album) =>
                            album.photos && album.photos.length > 0
                              ? album.photos.map((photo, idx) => ({
                                  key: `${album.id}-${photo.id}`,
                                  src: resolveGalleryImageSrc(photo.url),
                                  alt: photo.title || album.title,
                                  album,
                                  photoIdx: idx,
                                }))
                              : [
                                  {
                                    key: album.id,
                                    src: "/images/events/imam-training-closing-ceremony.jpg",
                                    alt: album.title,
                                    album,
                                    photoIdx: 0,
                                  },
                                ],
                          );
                        const displayedPhotos = filteredPhotos.slice(
                          0,
                          visiblePhotoCount,
                        );
                        return (
                          <div className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-7">
                              {displayedPhotos.map((item) => (
                                <button
                                  key={item.key}
                                  type="button"
                                  onClick={() =>
                                    item.album.photos &&
                                    item.album.photos.length > 0
                                      ? openAlbumInLightbox(
                                          item.album,
                                          item.photoIdx,
                                        )
                                      : setSelectedAlbum(item.album)
                                  }
                                  aria-label={item.alt}
                                  className="group relative aspect-[16/10] w-full overflow-hidden rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] cursor-pointer"
                                >
                                  <Image
                                    src={item.src}
                                    alt={item.alt}
                                    width={700}
                                    height={440}
                                    sizes="(max-width: 640px) 100vw, 50vw"
                                    unoptimized
                                    className="w-full h-full object-cover photo-zoom group-hover:brightness-95"
                                  />
                                </button>
                              ))}
                            </div>
                            {renderSeeMoreButton(
                              filteredPhotos.length,
                              visiblePhotoCount,
                              () =>
                                setVisiblePhotoCount(
                                  (prev) => prev + PAGE_BATCH_SIZE,
                                ),
                            )}
                          </div>
                        );
                      })()
                    )
                  ) : (
                    /* VIDEO TAB: Direct Borderless Swipeable Year Tabs (All devices) + Clean 2-Column Video Cards */
                    <div className="space-y-6">
                      <div
                        role="tablist"
                        aria-label={
                          isEn
                            ? "Filter videos by year"
                            : isAr
                              ? "تصفية حسب السنة"
                              : "সাল অনুযায়ী ভিডিও ফিল্টার"
                        }
                        className="flex items-center gap-2 sm:gap-3 overflow-x-auto flex-nowrap py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden touch-pan-x"
                      >
                        {["ALL", "2026", "2025", "2024", "2023"].map((yr) => {
                          const isActive = selectedYear === yr;
                          const label =
                            yr === "ALL"
                              ? isEn
                                ? "All"
                                : isAr
                                  ? "الكل"
                                  : "সবগুলো"
                              : fmtNum(yr);
                          return (
                            <button
                              key={yr}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => handleYearSelect(yr)}
                              className={`shrink-0 whitespace-nowrap px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl text-[15px] sm:text-[17px] font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008E48] ${
                                isActive
                                  ? "bg-[#E2F5EB] text-[#006648] border-b-2 border-[#008E48]"
                                  : "bg-transparent text-[#0F2920]/70 hover:text-[#006648] hover:bg-white/80"
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>

                      {videoClips.length === 0 ? (
                        <Card
                          variant="outline"
                          className="p-12 text-center bg-surface-elevated"
                        >
                          <h3 className="text-lg font-bold font-serif text-foreground mb-1">
                            {isEn
                              ? "No video clips added yet"
                              : isAr
                                ? "لم تتم إضافة مقاطع فيديو بعد"
                                : "এখনো কোনো ভিডিও ক্লিপ যুক্ত করা হয়নি"}
                          </h3>
                        </Card>
                      ) : (
                        (() => {
                          const filteredVideos = videoClips.filter(
                            (v) =>
                              selectedYear === "ALL" ||
                              v.date.includes(selectedYear) ||
                              v.date.includes(toBengaliDigits(selectedYear)),
                          );
                          const displayedVideos = filteredVideos.slice(
                            0,
                            visibleVideoCount,
                          );
                          return (
                            <div className="space-y-6">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-7">
                                {displayedVideos.map((video, vIdx) => {
                                  const ytMatch = video.videoUrl?.match(
                                    /(?:watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/,
                                  );
                                  const thumb =
                                    video.thumbnailUrl ||
                                    (ytMatch
                                      ? `https://img.youtube.com/vi/${ytMatch[1]}/hqdefault.jpg`
                                      : vIdx % 2 === 0
                                        ? "/images/official/asdri-4.jpg"
                                        : "/images/official/asdri-6.jpg");
                                  const isPlayingInline = inlinePlayingId === video.id;
                                  return (
                                    <div
                                      key={video.id}
                                      className="group text-left bg-white rounded-3xl border border-slate-200/45 shadow-[0_0_28px_rgba(0,122,61,0.095)] hover:shadow-[0_0_38px_rgba(0,122,61,0.16)] hover:-translate-y-0.5 overflow-hidden flex flex-col hover:border-[#008E48]/30 transition-all duration-300"
                                    >
                                      {isPlayingInline ? (
                                        <>
                                          <div className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-950 flex items-center justify-center">
                                            {renderVideoPlayer(video)}
                                          </div>
                                          <div className="p-5">
                                            <h3 className="font-bold text-[#006648] text-base sm:text-lg leading-snug line-clamp-2">
                                              {video.title}
                                            </h3>
                                          </div>
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setInlinePlayingId(video.id)}
                                          className="text-left cursor-pointer flex flex-col flex-1 w-full"
                                        >
                                          <div className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-900">
                                            <img
                                              src={thumb}
                                              alt={video.title}
                                              className="w-full h-full object-cover photo-zoom group-hover:brightness-95"
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-[#041C14]/45 via-black/10 to-transparent flex items-center justify-center">
                                              <ThreeDPlayIcon />
                                            </div>
                                          </div>
                                          <div className="p-5">
                                            <h3 className="font-bold text-ink text-base sm:text-lg leading-snug group-hover:text-[#008E48] transition-colors line-clamp-2">
                                              {video.title}
                                            </h3>
                                          </div>
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                              {renderSeeMoreButton(
                                filteredVideos.length,
                                visibleVideoCount,
                                () =>
                                  setVisibleVideoCount(
                                    (prev) => prev + PAGE_BATCH_SIZE,
                                  ),
                              )}
                            </div>
                          );
                        })()
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Full-Screen Lightbox */}
        <Lightbox
          photos={lightboxPhotos}
          initialIndex={activePhotoIndex}
          isOpen={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
        />
      </div>
    </div>
  );
}
