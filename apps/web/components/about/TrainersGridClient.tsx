"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Card } from "@/components/ui/Card";
import { Stagger } from "@/components/motion/Stagger";

export interface TrainerEventSummary {
  id: string;
  title: string;
  state: string;
  scheduleStart: string;
  venue?: string;
}

export interface TrainerGridItem {
  id: string;
  name: string;
  bio: string | null;
  photoUrl: string | null;
  events: TrainerEventSummary[];
}

export function TrainersGridClient({
  trainers,
  locale,
  associatedEventsLabel,
  noEventsLabel,
}: {
  trainers: TrainerGridItem[];
  locale: string;
  associatedEventsLabel: string;
  noEventsLabel: string;
}) {
  const [selected, setSelected] = useState<TrainerGridItem | null>(null);
  const isEn = locale === "en";

  const sortedTrainers = [...trainers].sort((a, b) => {
    const aIsShaykh = /আহমাদুল্লাহ|ahmadullah|أحمد الله/i.test(a.name || "");
    const bIsShaykh = /আহমাদুল্লাহ|ahmadullah|أحمد الله/i.test(b.name || "");
    if (aIsShaykh && !bIsShaykh) return -1;
    if (!aIsShaykh && bIsShaykh) return 1;
    return 0;
  });

  return (
    <>
      <Stagger
        delayStep={60}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch"
      >
        {sortedTrainers.map((trainer, idx) => {
          const displayPhoto =
            trainer.photoUrl ||
            (idx % 2 === 0
              ? "/images/official/trainer-scholar-1.jpg"
              : "/images/official/trainer-scholar-2.jpg");
          return (
          <Card
            key={trainer.id}
            variant="elevated"
            onClick={() => setSelected(trainer)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setSelected(trainer);
              }
            }}
            className="group relative overflow-hidden h-full p-6 bg-white border border-slate-200/45 shadow-[0_0_26px_rgba(0,122,61,0.085)] rounded-3xl flex flex-col justify-between cursor-pointer text-left"
          >
            <div className="pointer-events-none absolute inset-0 pattern-islamic opacity-[0.035]" aria-hidden="true" />
            <div className="relative z-10 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#008E48] to-[#005C2E] text-white flex items-center justify-center font-bold text-2xl overflow-hidden shrink-0 border border-slate-200/70 shadow-xs">
                  <Image
                    src={displayPhoto}
                    alt={trainer.name}
                    width={64}
                    height={64}
                    sizes="64px"
                    unoptimized={displayPhoto.startsWith("/api/")}
                    className="w-full h-full object-cover photo-zoom"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-lg font-bold font-serif text-[#0F2920] leading-snug line-clamp-1">
                    {trainer.name}
                  </h3>
                  {trainer.bio && (
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed min-h-[2.4rem]">
                      {trainer.bio}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <span className="text-xs font-bold text-[#0F2920] block mb-2">
                  {associatedEventsLabel}
                </span>
                {trainer.events && trainer.events.length > 0 ? (
                  <div className="space-y-2">
                    {trainer.events.slice(0, 1).map((event) => (
                      <Link
                        key={event.id}
                        href={`${locale === "bn" ? "" : `/${locale}`}/events/${event.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="p-3 rounded-xl bg-[#F8FAF9] hover:bg-emerald-50 text-xs font-bold text-[#0F2920] hover:text-[#007A3D] border border-slate-200/80 transition-colors min-h-[44px] flex items-center"
                      >
                        <span className="line-clamp-1">{event.title}</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic min-h-[44px] flex items-center">
                    {noEventsLabel}
                  </p>
                )}
              </div>
            </div>

            <div className="relative z-10 pt-4 mt-4 border-t border-slate-100">
              <span className="btn-sweep-emerald w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5">
                <span>{isEn ? "View Full Profile" : "বিস্তারিত দেখুন"}</span>
                <span>→</span>
              </span>
            </div>
          </Card>
          );
        })}
      </Stagger>

      {/* Trainer Full Details Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selected.name}
        >
          <div
            className="relative w-full max-w-lg rounded-3xl bg-white p-6 sm:p-8 shadow-2xl border border-gray-200 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label={isEn ? "Close" : "বন্ধ করুন"}
              className="absolute top-4 right-4 size-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700 font-bold cursor-pointer"
            >
              ✕
            </button>

            <div className="flex items-center gap-4 pr-8">
              <div className="w-20 h-20 rounded-2xl bg-primary-surface text-primary flex items-center justify-center font-bold text-3xl overflow-hidden shrink-0 border border-primary/20">
                {selected.photoUrl ? (
                  <Image
                    src={selected.photoUrl}
                    alt={selected.name}
                    width={80}
                    height={80}
                    unoptimized={selected.photoUrl.startsWith("/api/")}
                    className="w-full h-full object-cover photo-zoom"
                  />
                ) : (
                  <span>{selected.name.charAt(0)}</span>
                )}
              </div>
              <div>
                <h3 className="text-xl font-extrabold font-serif text-foreground">
                  {selected.name}
                </h3>
                <p className="text-xs font-semibold text-primary mt-0.5">
                  {isEn ? "As-Sunnah Foundation Instructor" : "আস-সুন্নাহ ফাউন্ডেশন প্রশিক্ষক"}
                </p>
              </div>
            </div>

            {selected.bio && (
              <div className="rounded-2xl bg-gray-50 p-4 border border-gray-100">
                <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                  {selected.bio}
                </p>
              </div>
            )}

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-foreground-muted uppercase tracking-wide">
                {associatedEventsLabel}
              </h4>
              {selected.events && selected.events.length > 0 ? (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {selected.events.map((ev) => (
                    <Link
                      key={ev.id}
                      href={`${locale === "bn" ? "" : `/${locale}`}/events/${ev.id}`}
                      onClick={() => setSelected(null)}
                      className="block p-3 rounded-xl bg-surface-subtle hover:bg-primary-surface text-xs font-bold text-foreground hover:text-primary border border-border/60 transition-all"
                    >
                      {ev.title}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-foreground-subtle italic">
                  {noEventsLabel}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
