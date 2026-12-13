import type { Metadata, Viewport } from "next";
import { Noto_Serif, Hind_Siliguri, Noto_Sans_Bengali, Amiri } from "next/font/google";
import type { AbstractIntlMessages } from "next-intl";
import { LocaleSwitchProvider } from "../../components/LocaleSwitchProvider";
import {
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import "../globals.css";
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import { ScrollToTopButton } from "../../components/ui/ScrollToTopButton";
import { isDistrictCircularsEnabled } from "@/lib/circular-flag";
import Analytics from "../../components/Analytics";

const notoSerif = Noto_Serif({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-serif",
  display: "swap",
  preload: true,
});

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-siliguri",
  display: "swap",
  preload: false,
});

const notoSansBengali = Noto_Sans_Bengali({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-bengali",
  display: "swap",
  preload: false,
});

const amiriArabic = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
  preload: false,
});

export const viewport: Viewport = {
  themeColor: "#008E48",
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const hdrs = await headers(); // Opt into per-request x-nonce propagation and resolve live host
  const t = await getTranslations({ locale, namespace: "Home" });

  const rawHost = hdrs.get("x-forwarded-host") || hdrs.get("host") || "";
  const cleanHost = rawHost.split(",")[0].trim();
  const rawProto = hdrs.get("x-forwarded-proto") || (cleanHost.startsWith("localhost") || cleanHost.startsWith("10.") || cleanHost.startsWith("127.") ? "http" : "https");
  const cleanProto = rawProto.split(",")[0].trim();
  const siteOrigin = cleanHost
    ? `${cleanProto}://${cleanHost}`
    : process.env.NEXT_PUBLIC_SITE_URL || "https://as-sunnah-event-management.pages.dev";

  const canonicalUrl = locale === "bn" ? siteOrigin : `${siteOrigin}/${locale}`;
  const ogTitle = "As-Sunnah Event Management";
  const pageTitle =
    locale === "en"
      ? "As-Sunnah Event Management"
      : locale === "ar"
        ? "As-Sunnah Event Management | إدارة فعاليات مؤسسة السنة"
        : "As-Sunnah Event Management | আস্-সুন্নাহ ইভেন্ট ম্যানেজমেন্ট";
  const ogImageUrl = `${siteOrigin}/og-image.png`;

  return {
    metadataBase: new URL(siteOrigin),
    title: pageTitle,
    description: t("subHeader"),
    alternates: {
      canonical: canonicalUrl,
    },
    manifest: "/manifest.json",
    icons: {
      icon: [
        { url: "/favicon.png", type: "image/png", sizes: "192x192" },
        { url: "/icon.png", type: "image/png", sizes: "192x192" },
      ],
      shortcut: "/favicon.png",
      apple: "/apple-icon.png",
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: "আস্-সুন্নাহ ট্রেইনি পোর্টাল",
    },
    openGraph: {
      title: ogTitle,
      description: t("subHeader"),
      url: canonicalUrl,
      siteName: "As-Sunnah Event Management",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          type: "image/png",
          alt: "As-Sunnah Event Management",
        },
      ],
      locale: locale === "bn" ? "bn_BD" : locale === "ar" ? "ar_SA" : "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: t("subHeader"),
      images: [ogImageUrl],
    },
  };
}

export function generateStaticParams() {
  return [{ locale: "bn" }, { locale: "en" }, { locale: "ar" }];
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await headers(); // Opt into per-request x-nonce propagation for Next.js CSP nonces

  if (!["bn", "en", "ar"].includes(locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const bnMessages = await import("../../messages/bn.json").then((m) => m.default);
  let activeMessages: AbstractIntlMessages = bnMessages as AbstractIntlMessages;
  if (locale === "en") {
    const enMessages = await import("../../messages/en.json").then((m) => m.default);
    activeMessages = { ...bnMessages, ...enMessages } as AbstractIntlMessages;
  } else if (locale === "ar") {
    const [enMessages, arMessages] = await Promise.all([
      import("../../messages/en.json").then((m) => m.default),
      import("../../messages/ar.json").then((m) => m.default),
    ]);
    activeMessages = {
      ...bnMessages,
      ...enMessages,
      ...arMessages,
    } as AbstractIntlMessages;
  }
  const messagesByLocale = {
    [locale]: activeMessages,
  } as Record<"bn" | "en" | "ar", AbstractIntlMessages>;

  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      data-scroll-behavior="smooth"
      className={`${notoSerif.variable} ${hindSiliguri.variable} ${notoSansBengali.variable} ${amiriArabic.variable} h-full`}
    >
      <head>
        <link
          rel="preload"
          href="/fonts/UbuntuSans.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/NotoSansBengali.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/Bornomala-Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta
          name="apple-mobile-web-app-title"
          content="আস্-সুন্নাহ ট্রেইনি পোর্টাল"
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col font-sans overflow-x-clip"
      >
        <LocaleSwitchProvider
          initialLocale={locale as "bn" | "en" | "ar"}
          messagesByLocale={messagesByLocale}
        >
          <Analytics />
          <Header districtCircularsEnabled={isDistrictCircularsEnabled()} />
          <main className="flex-grow">{children}</main>
          <Footer districtCircularsEnabled={isDistrictCircularsEnabled()} />
          <ScrollToTopButton
            ariaLabel={locale === "en" ? "Back to top" : locale === "ar" ? "العودة للأعلى" : "উপরে যান"}
          />
        </LocaleSwitchProvider>
      </body>
    </html>
  );
}
