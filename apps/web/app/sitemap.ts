import { MetadataRoute } from "next";
import { Event } from "@as-sunnah/shared";
import { isDistrictCircularsEnabled } from "@/lib/circular-flag";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:3000";
  let events: Event[] = [];
  try {
    const res = await fetch(`${apiUrl}/events`, { next: { revalidate: 3600 } });
    if (res.ok) {
      events = await res.json();
    }
  } catch (e) {
    console.error("Failed to fetch events for sitemap", e);
  }

  let circularUrls: MetadataRoute.Sitemap = [];
  if (isDistrictCircularsEnabled()) {
    try {
      const cRes = await fetch(`${apiUrl}/circulars`, {
        next: { revalidate: 300 },
      });
      if (cRes.ok) {
        const cJson = await cRes.json();
        const rows = Array.isArray(cJson?.data) ? cJson.data : [];
        circularUrls = rows.map((c: { slug: string; issuedAt?: string }) => ({
          url: `https://as-sunnah-event-management.pages.dev/bn/circulars/${c.slug}`,
          lastModified: c.issuedAt ? new Date(c.issuedAt) : new Date(),
          changeFrequency: "daily" as const,
          priority: 0.9,
        }));
      }
    } catch {
      // Ignore sitemap fetch failure
    }
  }

  const eventUrls = events.map((event: Event) => ({
    url: `https://as-sunnah-event-management.pages.dev/events/${event.id}`,
    lastModified: event.updatedAt
      ? new Date(event.updatedAt)
      : event.createdAt
        ? new Date(event.createdAt)
        : new Date(),
    changeFrequency: "daily" as const,
    priority: 0.8,
  }));

  return [
    {
      url: "https://as-sunnah-event-management.pages.dev",
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: "https://as-sunnah-event-management.pages.dev/events",
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...eventUrls,
    ...circularUrls,
  ];
}
