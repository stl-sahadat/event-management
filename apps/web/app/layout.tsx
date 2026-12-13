import type { Metadata } from "next";

export const metadata: Metadata = {
  metadataBase: new URL("https://as-sunnah-event-management.pages.dev"),
  title: "As-Sunnah Event Management",
  description:
    "আস্-সুন্নাহ ফাউন্ডেশন অডিটোরিয়ামে আয়োজিত প্রশিক্ষণ, কর্মশালা, সেমিনার এবং অন্যান্য ইভেন্টের ওয়েবসাইট",
  openGraph: {
    title: "As-Sunnah Event Management",
    description:
      "আস্-সুন্নাহ ফাউন্ডেশন অডিটোরিয়ামে আয়োজিত প্রশিক্ষণ, কর্মশালা, সেমিনার এবং অন্যান্য ইভেন্টের ওয়েবসাইট",
    siteName: "As-Sunnah Event Management",
    images: [{ url: "/og-image.png", width: 1200, height: 630, type: "image/png" }],
    type: "website",
  },
  icons: {
    icon: [
      { url: "/favicon.png", type: "image/png", sizes: "192x192" },
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.png",
    apple: "/apple-icon.png",
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return children;
}
