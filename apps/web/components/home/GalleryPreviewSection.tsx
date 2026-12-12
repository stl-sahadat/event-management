"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { SectionHeader } from "../ui/SectionHeader";
import { resolveGalleryImageSrc } from "../../lib/gallery-image";
import { localizeAlbum, localizeText } from "../../lib/localize-content";
import { ArrowRightIcon } from "./IslamicMotifs";

export interface GalleryPhotoItem {
  id: string;
  url?: string;
  imageUrl?: string;
  title?: string | null;
}

export interface GalleryPhoto {
  id: string;
  title: string;
  category?: string;
  aspect?: "tall" | "wide" | "normal";
  url?: string;
  imageUrl?: string;
  coverUrl?: string;
  photos?: GalleryPhotoItem[];
}

interface GalleryPreviewSectionProps {
  photos?: GalleryPhoto[] | { data?: GalleryPhoto[]; items?: GalleryPhoto[] };
}

function getAlbumCoverUrl(item: GalleryPhoto): string | null {
  const raw =
    item.photos?.[0]?.url ||
    item.photos?.[0]?.imageUrl ||
    item.coverUrl ||
    item.imageUrl ||
    item.url;
  if (!raw) return null;
  const resolved = resolveGalleryImageSrc(raw);
  return resolved === "/file.svg" ? null : resolved;
}

export default function GalleryPreviewSection({
  photos,
}: GalleryPreviewSectionProps) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const isEn = locale === "en";
  const isAr = locale === "ar";
  const prefix = locale === "bn" ? "" : `/${locale}`;
  const rawItems: GalleryPhoto[] = Array.isArray(photos)
    ? photos
    : photos?.data || photos?.items || [];
  const items: GalleryPhoto[] = rawItems.map((gal) => {
    const localized = localizeAlbum(
      gal as unknown as Record<string, unknown>,
      locale,
    ) as unknown as GalleryPhoto;
    return {
      ...localized,
      category: localized.category
        ? localizeText(localized.category, locale)
        : localized.category,
    };
  });

  const [lightboxItem, setLightboxItem] = useState<{
    src: string;
    title: string;
    category?: string;
  } | null>(null);
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxItem]);

  return (
    <section
      className="section-padding bg-white border-b border-sand"
    >
      <div className="container-site">
        <SectionHeader
          title={t("galleryTitle")}
          subtitle={t("gallerySubtitle")}
          badge={isEn ? "Photo Gallery" : isAr ? "معرض الصور" : "ছবি গ্যালারি"}
          className="mb-10 sm:mb-12"
        />

        {/* Clean 3-Column Photo Grid (Zero Text Clutter, Soft Black Shadow) */}
        {items.length === 0 ? (
          <div className="p-10 rounded-2xl bg-off-white text-center text-sm text-muted">
            {isEn
              ? "No gallery albums have been added yet."
              : "এখনো কোনো গ্যালারি অ্যালবাম যুক্ত করা হয়নি।"}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {items.slice(0, 6).map((item, index) => {
              const coverSrc = !failedIds[item.id]
                ? getAlbumCoverUrl(item)
                : null;

              return (
                <div
                  key={item.id}
                  className="group relative overflow-hidden rounded-3xl bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (coverSrc) {
                        setLightboxItem({
                          src: coverSrc,
                          title: item.title,
                          category: item.category,
                        });
                      }
                    }}
                    aria-label={item.title}
                    className={`relative block w-full overflow-hidden aspect-[16/10] focus-visible:outline-2 focus-visible:outline-brand-600 ${
                      coverSrc ? "cursor-pointer" : "cursor-default"
                    }`}
                  >
                    {coverSrc ? (
                      <img
                        src={coverSrc}
                        alt={item.title}
                        loading={index === 0 ? "eager" : "lazy"}
                        onError={() =>
                          setFailedIds((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="w-full h-full object-cover photo-zoom"
                      />
                    ) : (
                      <div
                        className="absolute inset-0 bg-gradient-to-br from-brand-700 to-brand-900 opacity-90"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* View Full Gallery Link */}
        <div className="mt-8 sm:mt-10 text-center">
          <Link
            href={`${prefix}/gallery`}
            prefetch={false}
            className="btn-glint-primary inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#008E48] to-[#006648] hover:from-[#007A3D] hover:to-[#005C2E] text-white text-sm font-semibold min-h-[44px] px-6 py-2.5 shadow-[0_6px_18px_-4px_rgba(0,142,72,0.4)] hover:shadow-[0_10px_24px_-4px_rgba(0,142,72,0.5)] transition-all duration-200 focus-visible:outline-2 focus-visible:outline-brand-600"
          >
            <span>{t("viewFullGallery")}</span>
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Responsive Lightbox Modal for Full-Screen Photo Inspection */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 bg-[#051E14]/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-[#005C2E] border border-[#F2B84B]/40 rounded-2xl overflow-hidden shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label={isEn ? "Close" : isAr ? "إغلاق" : "বন্ধ করুন"}
              className="absolute top-3 right-3 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
            >
              ✕
            </button>

            <div className="bg-black/40 flex items-center justify-center max-h-[72vh] overflow-hidden">
              <img
                src={lightboxItem.src}
                alt={lightboxItem.title}
                className="w-full h-auto max-h-[72vh] object-contain"
              />
            </div>

            <div className="p-4 sm:p-5 bg-[#005C2E] border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                {lightboxItem.category && (
                  <span className="text-xs font-semibold text-[#FEF08A] block mb-1">
                    {lightboxItem.category}
                  </span>
                )}
                <p className="text-sm sm:text-base font-bold text-white leading-snug">
                  {lightboxItem.title}
                </p>
              </div>
              <Link
                href={`${prefix}/gallery`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg bg-[#007A3D] hover:bg-[#005C2E] text-white shrink-0 self-start sm:self-center"
              >
                <span>{isEn ? "View All Photos" : "সব ছবি দেখুন"}</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
