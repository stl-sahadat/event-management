import { getTranslations } from "next-intl/server";
import { Event } from "@as-sunnah/shared";
import Link from "next/link";
import EventsArchiveClient from "@/components/events/EventsArchiveClient";
import EventSubNav from "@/components/events/EventSubNav";
import { PageHeaderBanner } from "@/components/ui/PageHeaderBanner";
import { localizeEvent } from "@/lib/localize-content";

export const revalidate = 60;

async function getPastEvents(): Promise<Event[]> {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";
  try {
    const res = await fetch(`${apiUrl}/events`, { next: { revalidate: 60 } });
    if (!res.ok) return [];
    const events: Event[] = await res.json();
    return events.filter(
      (event: Event) =>
        event.state === "COMPLETED" || event.state === "ARCHIVED",
    );
  } catch {
    return [];
  }
}

export default async function ArchivePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Events" });
  const rawPastEvents = await getPastEvents();
  const pastEvents = rawPastEvents.map((ev) => localizeEvent(ev, locale));

  return (
    <div className="bg-off-white min-h-[calc(100vh-140px)]">
      <PageHeaderBanner
        title={t("pastEvents")}
        subtitle={t("archiveSubtitle")}
        imageSrc="/images/events/imam-training-closing-ceremony.jpg"
        imageAlt={t("pastEvents")}
        actions={
          <Link
            href={`${locale === "bn" ? "" : `/${locale}`}/events`}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/25 min-h-[44px] py-2.5 px-4 rounded-xl backdrop-blur-xs transition-colors"
          >
            <span>←</span>
            <span>{t("backToEvents")}</span>
          </Link>
        }
      />

      <EventSubNav locale={locale} />

      <div className="section-padding">
        <div className="container-site">
          {/* Client Interactive Archive View */}
          <EventsArchiveClient events={pastEvents} locale={locale} />
        </div>
      </div>
    </div>
  );
}
