"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { toBengaliDigits } from "@/lib/date-utils";

export interface LightboxPhoto {
  url: string;
  title?: string | null;
}

interface LightboxProps {
  photos: LightboxPhoto[];
  initialIndex?: number;
  isOpen: boolean;
  onClose: () => void;
}

export default function Lightbox({
  photos,
  initialIndex = 0,
  isOpen,
  onClose,
}: LightboxProps) {
  const t = useTranslations("Gallery");
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [prevInitial, setPrevInitial] = useState(initialIndex);

  // Swipe detection refs
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  if (prevInitial !== initialIndex) {
    setPrevInitial(initialIndex);
    setCurrentIndex(initialIndex);
  }

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : photos.length - 1));
  }, [photos.length]);

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev < photos.length - 1 ? prev + 1 : 0));
  }, [photos.length]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") handleNext();
      if (e.key === "ArrowLeft") handlePrev();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleNext, handlePrev, onClose]);

  // Touch swipe handling
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const distance = touchStartX.current - touchEndX.current;
    const isLeftSwipe = distance > 50;
    const isRightSwipe = distance < -50;

    if (isLeftSwipe) {
      handleNext();
    } else if (isRightSwipe) {
      handlePrev();
    }

    touchStartX.current = null;
    touchEndX.current = null;
  };

  if (!isOpen || photos.length === 0) return null;

  const currentPhoto = photos[currentIndex];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ছবি প্রদর্শক"
      className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4 backdrop-blur-md select-none"
      onClick={onClose}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Close Button */}
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 z-50 p-3 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
        aria-label={t("closeLightbox")}
        title={t("closeLightbox")}
      >
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>

      {/* Main Image Container */}
      <div
        className="relative max-w-5xl max-h-[85vh] w-full flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Previous Button */}
        {photos.length > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            className="absolute left-2 sm:left-4 z-20 p-3 text-white/90 hover:text-white bg-black/60 hover:bg-black/80 rounded-full transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center shadow-lg hover:scale-105"
            aria-label={t("prevPhoto")}
            title={t("prevPhoto")}
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
        )}

        {/* Center Display */}
        <div className="flex flex-col items-center max-w-full">
          <div className="relative max-h-[72vh] w-auto overflow-hidden rounded-2xl shadow-2xl border border-white/10 bg-neutral-900">
            <Image
              src={currentPhoto.url}
              alt={
                currentPhoto.title || `ছবি ${toBengaliDigits(currentIndex + 1)}`
              }
              width={1200}
              height={800}
              sizes="(max-width: 768px) 95vw, 1200px"
              unoptimized
              className="max-h-[72vh] max-w-full object-contain transition-opacity duration-300"
            />
          </div>

          {/* Caption & Counter */}
          <div className="mt-4 flex flex-col items-center gap-1.5 text-center">
            {currentPhoto.title && (
              <p className="text-sm sm:text-base text-white font-medium bg-black/50 backdrop-blur-sm px-5 py-1.5 rounded-full border border-white/10">
                {currentPhoto.title}
              </p>
            )}
            <div className="flex items-center gap-2 text-xs text-white/70 font-mono">
              <span>{toBengaliDigits(currentIndex + 1)}</span>
              <span>/</span>
              <span>{toBengaliDigits(photos.length)}</span>
            </div>
            <span className="text-[11px] text-white/40 sm:hidden">
              {t("swipeHint")}
            </span>
          </div>
        </div>

        {/* Next Button */}
        {photos.length > 1 && (
          <button
            type="button"
            onClick={handleNext}
            className="absolute right-2 sm:right-4 z-20 p-3 text-white/90 hover:text-white bg-black/60 hover:bg-black/80 rounded-full transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center shadow-lg hover:scale-105"
            aria-label={t("nextPhoto")}
            title={t("nextPhoto")}
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
