"use client";

import React, {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { usePathname, useRouter } from "next/navigation";

export type SupportedLocale = "bn" | "en" | "ar";

interface LocaleSwitchContextValue {
  locale: SupportedLocale;
  switchLocale: (target: SupportedLocale) => void;
}

const LocaleSwitchContext = createContext<LocaleSwitchContextValue | null>(
  null,
);

export function useLocaleSwitch(): LocaleSwitchContextValue {
  const ctx = useContext(LocaleSwitchContext);
  if (!ctx) {
    throw new Error("useLocaleSwitch must be used within LocaleSwitchProvider");
  }
  return ctx;
}

interface LocaleSwitchProviderProps {
  initialLocale: SupportedLocale;
  messagesByLocale: Record<SupportedLocale, AbstractIntlMessages>;
  children: React.ReactNode;
}

export function LocaleSwitchProvider({
  initialLocale,
  messagesByLocale,
  children,
}: LocaleSwitchProviderProps) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const [overrideLocale, setOverrideLocale] = useState<{
    forInitial: SupportedLocale;
    value: SupportedLocale;
  } | null>(null);

  const activeLocale =
    overrideLocale && overrideLocale.forInitial === initialLocale
      ? overrideLocale.value
      : initialLocale;

  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname;
      const next: SupportedLocale =
        p === "/en" || p.startsWith("/en/")
          ? "en"
          : p === "/ar" || p.startsWith("/ar/")
            ? "ar"
            : "bn";
      setOverrideLocale({ forInitial: initialLocale, value: next });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [initialLocale]);

  const switchLocale = useCallback(
    (target: SupportedLocale) => {
      if (target === activeLocale) return;

      setOverrideLocale({ forInitial: initialLocale, value: target });

      if (typeof document !== "undefined") {
        document.documentElement.lang = target;
        document.documentElement.dir = target === "ar" ? "rtl" : "ltr";
        document.cookie = `NEXT_LOCALE=${target}; path=/; max-age=31536000; SameSite=Lax`;
        const homeHeader = (
          messagesByLocale[target]?.Home as Record<string, unknown> | undefined
        )?.header;
        if (typeof homeHeader === "string" && homeHeader) {
          document.title = homeHeader;
        }
      }

      if (typeof window === "undefined") return;

      const currentPath = window.location.pathname || pathname;
      const stripped = currentPath.replace(/^\/(bn|en|ar)(?=\/|$)/, "") || "/";
      const targetPath =
        target === "bn"
          ? stripped
          : stripped === "/"
            ? `/${target}`
            : `/${target}${stripped}`;
      const targetHref = `${targetPath}${window.location.search}${window.location.hash}`;

      startTransition(() => {
        router.replace(targetHref, { scroll: false });
      });
    },
    [activeLocale, initialLocale, messagesByLocale, pathname, router],
  );

  return (
    <LocaleSwitchContext.Provider
      value={{ locale: activeLocale, switchLocale }}
    >
      <NextIntlClientProvider
        locale={activeLocale}
        timeZone="Asia/Dhaka"
        messages={
          messagesByLocale[activeLocale] ?? messagesByLocale[initialLocale]
        }
      >
        {children}
      </NextIntlClientProvider>
    </LocaleSwitchContext.Provider>
  );
}
