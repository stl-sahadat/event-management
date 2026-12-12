"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useSyncExternalStore,
} from "react";
import { useMotionOk } from "@/lib/motion.config";
import { IconButton } from "../ui/IconButton";

export interface SlideItem {
  id: string | number;
  content: React.ReactNode;
}

export interface SliderProps {
  slides: SlideItem[];
  autoplayInterval?: number; // default 6000ms
  className?: string;
  "data-testid"?: string;
}

function toBengaliDigits(num: number): string {
  const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return num
    .toString()
    .split("")
    .map((d) => bnDigits[parseInt(d, 10)] || d)
    .join("");
}

const emptySubscribe = () => () => {};

export function Slider({
  slides,
  autoplayInterval = 6000,
  className = "",
  "data-testid": testId = "motion-slider",
}: SliderProps) {
  const motionOk = useMotionOk();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const hasMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const nextSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  // Autoplay with tab visibility check and pause-on-hover/focus
  useEffect(() => {
    if (!motionOk || isPaused || slides.length <= 1) return;

    const handleVisibilityChange = () => {
      setIsPaused(document.visibilityState === "hidden");
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    const timer = setInterval(() => {
      nextSlide();
    }, autoplayInterval);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [motionOk, isPaused, autoplayInterval, slides.length, nextSlide]);

  // Touch Swipe Handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const diff = touchStartX.current - touchEndX.current;
    if (diff > 50) {
      nextSlide();
    } else if (diff < -50) {
      prevSlide();
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  if (slides.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="ইভেন্ট হিরো স্লাইডার"
      aria-roledescription="carousel"
      data-testid={testId}
      className={`relative w-full overflow-hidden rounded-3xl bg-[var(--color-surface-subtle)] select-none ${className}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Slides Container */}
      <div className="relative w-full min-h-[360px] sm:min-h-[460px] lg:min-h-[520px]">
        {slides.map((slide, idx) => {
          const isActive = idx === currentIndex;
          const isFirstSlide = idx === 0 && !hasMounted;

          const slideStyles: React.CSSProperties = {
            opacity: isActive ? 1 : 0,
            transform:
              motionOk && hasMounted
                ? isActive
                  ? "scale(1.02)"
                  : "scale(1.0)"
                : "none",
            transition:
              isFirstSlide || !motionOk
                ? "none"
                : "opacity 600ms cubic-bezier(0.16, 1, 0.3, 1), transform 5000ms ease-out",
            pointerEvents: isActive ? "auto" : "none",
            zIndex: isActive ? 1 : 0,
          };

          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`স্লাইড ${toBengaliDigits(idx + 1)} / ${toBengaliDigits(slides.length)}`}
              aria-hidden={!isActive}
              inert={!isActive ? true : undefined}
              className="absolute inset-0 w-full h-full"
              style={slideStyles}
            >
              {slide.content}
            </div>
          );
        })}
      </div>

      {/* Navigation Arrows */}
      {slides.length > 1 && (
        <>
          <div className="absolute left-4 top-1/2 -translate-y-1/2 z-10 hidden sm:block">
            <IconButton
              aria-label="পূর্ববর্তী স্লাইড"
              variant="outline"
              size="md"
              onClick={prevSlide}
              className="bg-white/80 backdrop-blur-xs hover:bg-white shadow-sm"
            >
              <svg
                className="w-5 h-5 text-[var(--color-foreground)]"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z"
                  clipRule="evenodd"
                />
              </svg>
            </IconButton>
          </div>

          <div className="absolute right-4 top-1/2 -translate-y-1/2 z-10 hidden sm:block">
            <IconButton
              aria-label="পরবর্তী স্লাইড"
              variant="outline"
              size="md"
              onClick={nextSlide}
              className="bg-white/80 backdrop-blur-xs hover:bg-white shadow-sm"
            >
              <svg
                className="w-5 h-5 text-[var(--color-foreground)]"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                  clipRule="evenodd"
                />
              </svg>
            </IconButton>
          </div>
        </>
      )}

      {/* Navigation Dots */}
      {slides.length > 1 && (
        <div className="absolute bottom-4 inset-x-0 z-10 flex items-center justify-center gap-2">
          {slides.map((_, idx) => {
            const isActive = idx === currentIndex;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`স্লাইড ${toBengaliDigits(idx + 1)} এ যান`}
                aria-current={isActive ? "true" : undefined}
                onClick={() => setCurrentIndex(idx)}
                className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
                  isActive
                    ? "w-8 bg-[var(--color-primary)]"
                    : "w-2.5 bg-black/20 hover:bg-black/40"
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
