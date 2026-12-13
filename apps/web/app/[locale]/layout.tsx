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
  preload: true,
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
  await headers(); // Opt into per-request x-nonce propagation for Next.js CSP nonces
  const t = await getTranslations({ locale, namespace: "Home" });

  return {
    metadataBase: new URL("https://as-sunnah-foundation.org"),
    title: t("header"),
    description: t("subHeader"),
    alternates: {
      canonical: `https://as-sunnah-foundation.org/${locale}`,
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
      title: t("header"),
      description: t("subHeader"),
      url: `https://as-sunnah-foundation.org/${locale}`,
      siteName: "As-Sunnah Foundation Event Management",
      images: [
        {
          url: "/og-image.jpg",
          width: 1200,
          height: 630,
        },
      ],
      locale: locale === "bn" ? "bn_BD" : locale === "ar" ? "ar_SA" : "en_US",
      type: "website",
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
  const [bnMessages, enMessages, arMessages] = await Promise.all([
    import("../../messages/bn.json").then((m) => m.default),
    import("../../messages/en.json").then((m) => m.default),
    import("../../messages/ar.json").then((m) => m.default),
  ]);
  const messagesByLocale = {
    bn: bnMessages as AbstractIntlMessages,
    en: { ...bnMessages, ...enMessages } as AbstractIntlMessages,
    ar: { ...bnMessages, ...enMessages, ...arMessages } as AbstractIntlMessages,
  };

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
        <link
          rel="preload"
          href="/fonts/Bornomala-Bold.woff2"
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
