import { NextRequest, NextResponse } from "next/server";
import { getCspHeaderString } from "./lib/csp";
import { isDistrictCircularsEnabled } from "./lib/circular-flag";

const BYPASS_LOCALE_RE =
  /^\/(?:admin|api|l|_next|verify|design-system|assets|images|fonts)(?:\/|$)|\.[a-zA-Z0-9]{1,8}$/;

export function middleware(request: NextRequest) {
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = btoa(String.fromCharCode(...nonceBytes));

  const cspHeaderValue = getCspHeaderString({
    nodeEnv: process.env.NODE_ENV,
    apiOrigin: process.env.API_URL || process.env.NEXT_PUBLIC_API_URL,
    nonce,
  });

  const { pathname, search } = request.nextUrl;

  if (
    !isDistrictCircularsEnabled() &&
    (pathname === "/admin/circulars" ||
      pathname.startsWith("/admin/circulars/") ||
      pathname === "/circulars" ||
      pathname.startsWith("/circulars/") ||
      /^\/(bn|en|ar)\/circulars(\/|$)/.test(pathname))
  ) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "Content-Security-Policy": cspHeaderValue },
    });
  }

  // Normalize /home aliases cleanly to "/" or "/en" / "/ar"
  if (pathname === "/home" || pathname === "/bn/home") {
    const res = NextResponse.redirect(new URL(`/${search}`, request.url));
    res.headers.set("Content-Security-Policy", cspHeaderValue);
    return res;
  }
  const localizedHomeMatch = pathname.match(/^\/(en|ar)\/home$/);
  if (localizedHomeMatch) {
    const res = NextResponse.redirect(
      new URL(`/${localizedHomeMatch[1]}${search}`, request.url),
    );
    res.headers.set("Content-Security-Policy", cspHeaderValue);
    return res;
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeaderValue);

  if (BYPASS_LOCALE_RE.test(pathname)) {
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    response.headers.set("Content-Security-Policy", cspHeaderValue);
    return response;
  }

  const localeMatch = pathname.match(/^\/(bn|en|ar)(?:\/(.*))?$/);
  const locale = localeMatch ? localeMatch[1] : "bn";
  requestHeaders.set("x-next-intl-locale", locale);

  // Trainee session protection for both clean ("/trainee") and prefixed ("/en/trainee") URLs
  const traineeMatch = pathname.match(/^\/(?:(bn|en|ar)\/)?trainee(?:\/(.*))?$/);
  if (traineeMatch) {
    const explicitLocale = traineeMatch[1];
    const subPath = traineeMatch[2] || "";
    const isLoginRoute = subPath === "login" || subPath.startsWith("login/");
    const traineeSession = request.cookies
      .get("trainee_session")
      ?.value?.trim();
    if (!isLoginRoute && !traineeSession) {
      const loginPath =
        explicitLocale && explicitLocale !== "bn"
          ? `/${explicitLocale}/trainee/login`
          : "/trainee/login";
      const loginUrl = new URL(loginPath, request.url);
      loginUrl.searchParams.set("next", pathname);
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.headers.set("Content-Security-Policy", cspHeaderValue);
      return redirectResponse;
    }
  }

  if (localeMatch) {
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    response.headers.set("Content-Security-Policy", cspHeaderValue);
    return response;
  }

  // Root Bangla routes ("/", "/events", "/gallery", etc.) rewrite silently to "/bn..."
  const rewritePath = pathname === "/" ? "/bn" : `/bn${pathname}`;
  const rewriteUrl = new URL(`${rewritePath}${search}`, request.url);
  const response = NextResponse.rewrite(rewriteUrl, {
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", cspHeaderValue);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicon.png|icon.png|apple-icon.png|sw.js|manifest.json).*)",
  ],
};
