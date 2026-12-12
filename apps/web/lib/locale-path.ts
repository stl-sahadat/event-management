/**
 * Clean URL path helpers using root paths ("/", "/events") for default Bangla
 * and explicit prefixes ("/en", "/ar") for secondary locales.
 */
export function getLocalePrefix(locale: string): string {
  return locale === "bn" ? "" : `/${locale}`;
}

export function getHomeHref(locale: string): string {
  return locale === "bn" ? "/" : `/${locale}`;
}
