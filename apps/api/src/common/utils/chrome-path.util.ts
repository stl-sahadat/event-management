import * as fs from "node:fs";

/**
 * Resolves the local Chrome or Chromium binary path across Linux, macOS, and CHROME_BIN.
 */
export function resolveChromeExecutablePath(): string {
  const candidates = [
    process.env.CHROME_BIN,
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
  ].filter(Boolean) as string[];

  return candidates.find((p) => fs.existsSync(p)) || "google-chrome";
}
