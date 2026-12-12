// Module: Magic Link Code Resolver Route
// Purpose: Server-side resolver for /magic/:code and /bn/magic/:code URLs
// Key Features: Inspects link validity, enforces rate limits, redirects to contextual action/session or Bangla status page

import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function MagicCodePage({
  params,
}: {
  params: Promise<{ code: string; locale: string }>;
}) {
  const { code, locale } = await params;
  const apiUrl =
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:3005";

  try {
    const res = await fetch(
      `${apiUrl}/magic-link/inspect/${encodeURIComponent(code)}`,
      {
        cache: "no-store",
        headers: { Accept: "application/json" },
      },
    );

    const encodedCode = encodeURIComponent(code);

    if (res.status === 429) {
      redirect(
        `/${locale}/magic/status?status=rate_limited#token=${encodedCode}`,
      );
    }

    const data = await res.json();

    if (!data.valid) {
      const mobileParam = data.mobile
        ? `&mobile=${encodeURIComponent(data.mobile)}`
        : "";
      const scopeParam = data.scope
        ? `&scope=${encodeURIComponent(data.scope)}`
        : "";
      redirect(
        `/${locale}/magic/status?status=${data.status || "invalid"}${mobileParam}${scopeParam}#token=${encodedCode}`,
      );
    }

    if (data.purpose === "SESSION" || data.scope === "PORTAL_LOGIN") {
      redirect(`/${locale}/magic/session#token=${encodedCode}`);
    }

    switch (data.scope) {
      case "REPORT_UPLOAD":
        redirect(`/${locale}/magic/report-upload#token=${encodedCode}`);
      case "KHUTBA_CONFIRMATION":
        redirect(`/${locale}/magic/khutba-confirmation#token=${encodedCode}`);
      case "POLL_RESPONSE":
        redirect(`/${locale}/magic/poll#token=${encodedCode}`);
      case "CLASS_JOIN":
        redirect(`/${locale}/magic/class-join#token=${encodedCode}`);
      default:
        redirect(`/${locale}/magic/session#token=${encodedCode}`);
    }
  } catch (err: unknown) {
    const redirectErr = err as { digest?: unknown };
    if (
      redirectErr &&
      typeof redirectErr === "object" &&
      typeof redirectErr.digest === "string" &&
      redirectErr.digest.startsWith("NEXT_REDIRECT")
    ) {
      throw err;
    }
    redirect(
      `/${locale}/magic/status?status=invalid#token=${encodeURIComponent(code)}`,
    );
  }
}
