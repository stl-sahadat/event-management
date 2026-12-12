import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const noHardcodedEnglishRule = {
  meta: {
    type: "problem",
    docs: {
      description: "Prevent hardcoded English text in localized Bengali pages (archive, contact, trainee portal, events)",
    },
    schema: [],
  },
  create(context) {
    const allowedWords = new Set([
      "PDF", "URL", "SVG", "PWA", "PNG", "JPG", "JPEG", "MP4", "HTML", "CSS",
      "API", "KB", "MB", "GB", "ID", "QR", "OTP", "Certificate", "of", "Completion"
    ]);

    function checkText(text, node) {
      if (!text) return;
      const matches = text.match(/[A-Za-z]{2,}/g);
      if (matches) {
        const disallowed = matches.filter((w) => !allowedWords.has(w));
        if (disallowed.length > 0) {
          context.report({
            node,
            message: `Hard-coded English visible text "${disallowed.join(", ")}" found in localized page. Visible strings must be localized in bn.json.`,
          });
        }
      }
    }

    return {
      JSXText(node) {
        checkText(node.value.trim(), node);
      },
      JSXExpressionContainer(node) {
        if (
          node.parent?.type !== "JSXAttribute" &&
          node.expression?.type === "Literal" &&
          typeof node.expression.value === "string"
        ) {
          checkText(node.expression.value.trim(), node);
        }
      },
    };
  },
};

const customI18nPlugin = {
  rules: {
    "no-hardcoded-english": noHardcodedEnglishRule,
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".open-next/**",
    ".wrangler/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    files: [
      "app/\\[locale\\]/events/archive/**/*.{ts,tsx}",
      "app/\\[locale\\]/contact/**/*.{ts,tsx}",
      "app/\\[locale\\]/trainee/**/*.{ts,tsx}",
      "app/\\[locale\\]/events/**/*.{ts,tsx}",
      "apps/web/app/\\[locale\\]/events/archive/**/*.{ts,tsx}",
      "apps/web/app/\\[locale\\]/contact/**/*.{ts,tsx}",
      "apps/web/app/\\[locale\\]/trainee/**/*.{ts,tsx}",
      "apps/web/app/\\[locale\\]/events/**/*.{ts,tsx}",
    ],
    plugins: {
      "custom-i18n": customI18nPlugin,
    },
    rules: {
      "custom-i18n/no-hardcoded-english": "error",
    },
  },
]);

export default eslintConfig;
