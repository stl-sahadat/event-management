import { MetadataRoute } from 'next'
 
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
    },
    sitemap: "https://as-sunnah-event-management.pages.dev/sitemap.xml",
  }
}
