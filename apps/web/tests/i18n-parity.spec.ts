import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, "..");

function flattenKeys(
  obj: Record<string, unknown>,
  prefix = "",
  res: Record<string, string> = {},
): Record<string, string> {
  for (const key of Object.keys(obj)) {
    const next = prefix ? `${prefix}.${key}` : key;
    const val = obj[key];
    if (typeof val === "string") {
      res[next] = val;
    } else if (val && typeof val === "object") {
      flattenKeys(val as Record<string, unknown>, next, res);
    }
  }
  return res;
}

test.describe("I18N-001 & PERF-001: Locale Parity & Image Optimization", () => {
  test("en.json has 100% key and placeholder parity with bn.json", () => {
    const bn = JSON.parse(
      fs.readFileSync(path.join(webRoot, "messages/bn.json"), "utf-8"),
    );
    const en = JSON.parse(
      fs.readFileSync(path.join(webRoot, "messages/en.json"), "utf-8"),
    );

    const bnFlat = flattenKeys(bn);
    const enFlat = flattenKeys(en);

    expect(Object.keys(enFlat)).toEqual(Object.keys(bnFlat));

    for (const key of Object.keys(bnFlat)) {
      const bnPlaceholders = [...bnFlat[key].matchAll(/\{(\w+)\}/g)]
        .map((m) => m[1])
        .sort();
      const enPlaceholders = [...enFlat[key].matchAll(/\{(\w+)\}/g)]
        .map((m) => m[1])
        .sort();
      expect(enPlaceholders, `Placeholder mismatch at ${key}`).toEqual(
        bnPlaceholders,
      );
      expect(
        enFlat[key].trim().length,
        `Empty translation at ${key}`,
      ).toBeGreaterThan(0);
    }
  });

  test("PERF-001: next.config.ts enables AVIF/WebP and public logo assets have WebP/AVIF variants", () => {
    const nextConfigSrc = fs.readFileSync(
      path.join(webRoot, "next.config.ts"),
      "utf-8",
    );
    expect(nextConfigSrc).toContain("image/avif");
    expect(nextConfigSrc).toContain("image/webp");

    expect(fs.existsSync(path.join(webRoot, "public/assets/logo.webp"))).toBe(
      true,
    );
    expect(fs.existsSync(path.join(webRoot, "public/assets/logo.avif"))).toBe(
      true,
    );

    const footerSrc = fs.readFileSync(
      path.join(webRoot, "components/Footer.tsx"),
      "utf-8",
    );
    expect(footerSrc).toContain('src="/assets/logo.webp"');
    expect(footerSrc).toContain('src="/assets/footer-mosque-far.webp"');
    expect(footerSrc).toContain('src="/assets/footer-mosque-near.webp"');
    expect(footerSrc).toContain("sizes=");
  });
});
