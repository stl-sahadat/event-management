import React from "react";
import Image from "next/image";

export interface PageHeaderBannerProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  imageSrc: string;
  imageAlt?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeaderBanner({
  title,
  subtitle,
  imageSrc,
  imageAlt = "",
  actions,
  className = "",
}: PageHeaderBannerProps) {
  return (
    <section
      className={`group relative w-full overflow-hidden bg-[#08241C] text-white min-h-[270px] sm:min-h-[320px] lg:min-h-[360px] flex items-center ${className}`}
    >
      <Image
        src={imageSrc}
        alt={imageAlt}
        fill
        priority
        quality={90}
        sizes="100vw"
        className="object-cover object-center pointer-events-none select-none photo-zoom-subtle"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[#0B261E]/70 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#061D17]/70 via-[#0A2920]/55 to-[#051812]/80 pointer-events-none"
      />

      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-28 pb-12 sm:pt-32 sm:pb-16 text-center">
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold font-serif !text-white tracking-tight drop-shadow-sm">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-3 mx-auto max-w-2xl text-sm sm:text-base lg:text-lg text-white/85 leading-relaxed font-sans">
            {subtitle}
          </p>
        )}
        {actions && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
}
