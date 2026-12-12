#!/usr/bin/env node

// Gate: Anti-Mock, Fake Data & Placeholder Media Guard (AST + Pattern Scanner)
// Fails CI if production code contains mock/fake/sample/default entity arrays,
// hardcoded event-like arrays, placeholder strings ("lorem", rickroll ID), or stale demo stats (65.5).
// Only test files (*.spec.*, *.test.*, **/tests/**) and build caches are excluded.

const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const ROOT_DIR = path.resolve(__dirname, "..");

const RICKROLL_ID = ["dQw4w9", "WgXcQ"].join("");

const FORBIDDEN_TOKENS = [
  RICKROLL_ID,
  "DEFAULT_BADGES",
  "DEFAULT_POINTS_HISTORY",
  "DEFAULT_FIELD_WORK_HISTORY",
  "DEFAULT_NOTIFICATIONS",
  "defaultEvents",
  "defaultNotices",
  "defaultTrainers",
  "defaultArticles",
  "defaultPhotos",
  "fallbackClasses",
  "fallbackCertificates",
  "fallbackHistory",
  "fallbackResources",
  "fallbackEvents",
  "fallbackAnalytics",
  "fallbackSlots",
];

const FORBIDDEN_CONST_PATTERNS = [
  /(?:export\s+)?(?:const|let|var)\s+(mock|fake|sample)[A-Z][a-zA-Z0-9_]*\s*(?::[^=]+)?=\s*(?:\[|\{)/,
  /(?:export\s+)?(?:const|let|var)\s+(fallback|default|defaults)[a-zA-Z0-9_]*\s*(?::[^=]+)?=\s*\[\s*\{/,
  /\|\|\s*\[\s*\{[\s\S]*?\btitle\b/,
];

const EVENT_KEYS = new Set([
  "venue",
  "location",
  "scheduleStart",
  "scheduleEnd",
  "dateStr",
  "publishedAt",
  "seats",
  "thumbnailUrl",
  "eventType",
  "registrationDeadline",
  "speaker",
  "instructor",
]);

const SCAN_DIRS = [
  path.join(ROOT_DIR, "apps/api/src"),
  path.join(ROOT_DIR, "apps/web"),
  path.join(ROOT_DIR, "packages"),
];

const IGNORE_DIRS = new Set([
  "node_modules",
  ".next",
  ".open-next",
  ".turbo",
  "dist",
  "coverage",
  "test-results",
  "playwright-report",
  ".git",
]);

const IGNORE_FILES = new Set(["anti-mock-guard.js", "anti-mock-guard.spec.ts"]);

const TEST_FILE_PATTERNS = [
  /\.spec\.(ts|tsx|js|jsx|mjs|cjs)$/,
  /\.test\.(ts|tsx|js|jsx|mjs|cjs)$/,
  /[\\/]tests[\\/]/,
];

const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

function shouldIgnoreDir(dirName) {
  return IGNORE_DIRS.has(dirName);
}

function shouldIgnoreFile(filePath) {
  const baseName = path.basename(filePath);
  if (IGNORE_FILES.has(baseName)) {
    return true;
  }
  return TEST_FILE_PATTERNS.some((pattern) => pattern.test(filePath));
}

function unwrapExpr(node) {
  let curr = node;
  while (
    curr &&
    (ts.isAsExpression(curr) ||
      ts.isSatisfiesExpression(curr) ||
      ts.isTypeAssertionExpression(curr) ||
      ts.isParenthesizedExpression(curr) ||
      ts.isNonNullExpression(curr))
  ) {
    curr = curr.expression;
  }
  return curr;
}

function getPropertyKeys(objNode) {
  const keys = new Set();
  for (const prop of objNode.properties) {
    if (
      (ts.isPropertyAssignment(prop) ||
        ts.isShorthandPropertyAssignment(prop)) &&
      prop.name
    ) {
      if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) {
        keys.add(prop.name.text);
      }
    }
  }
  return keys;
}

function isEventLikeObjectArray(arrayNode) {
  const unwrappedElements = arrayNode.elements.map(unwrapExpr);
  const objects = unwrappedElements.filter(ts.isObjectLiteralExpression);
  for (const obj of objects) {
    const keys = getPropertyKeys(obj);
    if (keys.has("href")) continue;
    const hasTitle =
      keys.has("title") || keys.has("name") || keys.has("headline");
    if (!hasTitle) continue;
    const matchedFields = [...EVENT_KEYS].filter((k) => keys.has(k));
    if (matchedFields.length >= 2) {
      return matchedFields;
    }
  }
  return null;
}

function scanFileContent(filePath, content) {
  const violations = [];
  const seenKeys = new Set();
  const lines = content.split("\n");

  const addViolation = (line, token, contextText) => {
    const dedupKey = `${filePath}:${line}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    violations.push({
      file: filePath,
      line,
      token,
      context: (contextText || lines[line - 1] || "").trim(),
    });
  };

  // 1. Line-based forbidden tokens & banned literals (65.5, lorem, rickroll ID)
  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const lineText = lines[i];

    for (const token of FORBIDDEN_TOKENS) {
      if (lineText.includes(token)) {
        addViolation(lineNum, token, lineText);
      }
    }

    if (/\b65\.5\b/.test(lineText)) {
      addViolation(lineNum, "65.5", lineText);
    }

    if (/\blorem\b/i.test(lineText)) {
      addViolation(lineNum, "lorem", lineText);
    }
  }

  // 2. AST structural analysis for fake/sample/mock/default/fallback data & event arrays
  const ext = path.extname(filePath).toLowerCase();
  const scriptKind =
    ext === ".tsx"
      ? ts.ScriptKind.TSX
      : ext === ".jsx"
        ? ts.ScriptKind.JSX
        : ext === ".js" || ext === ".mjs" || ext === ".cjs"
          ? ts.ScriptKind.JS
          : ts.ScriptKind.TS;

  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );

  function visit(node) {
    if (
      (ts.isVariableDeclaration(node) ||
        ts.isPropertyAssignment(node) ||
        ts.isPropertyDeclaration(node)) &&
      node.initializer &&
      node.name
    ) {
      const identName =
        ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)
          ? node.name.text
          : "";
      if (identName) {
        const init = unwrapExpr(node.initializer);
        const lineNum =
          sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
            .line + 1;

        if (/^(sample|mock|fake)/i.test(identName)) {
          if (
            (ts.isArrayLiteralExpression(init) && init.elements.length > 0) ||
            (ts.isObjectLiteralExpression(init) && init.properties.length > 0)
          ) {
            addViolation(lineNum, `suspicious-data-const: ${identName}`);
          }
        } else if (/^(default|defaults|fallback)/i.test(identName)) {
          if (ts.isArrayLiteralExpression(init) && init.elements.length > 0) {
            const hasObjects = init.elements.some((el) =>
              ts.isObjectLiteralExpression(unwrapExpr(el)),
            );
            if (hasObjects) {
              addViolation(lineNum, `default-object-array: ${identName}`);
            }
          }
        }
      }
    }

    if (ts.isArrayLiteralExpression(node) && node.elements.length > 0) {
      const eventKeys = isEventLikeObjectArray(node);
      if (eventKeys) {
        const lineNum =
          sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
            .line + 1;
        addViolation(
          lineNum,
          `hardcoded-event-like-array (${eventKeys.join(", ")})`,
        );
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  // 3. Fallback regex check for multi-line const patterns if not already recorded on that line
  for (const pattern of FORBIDDEN_CONST_PATTERNS) {
    const flags = pattern.flags.includes("g")
      ? pattern.flags
      : `${pattern.flags}g`;
    const regex = new RegExp(pattern.source, flags);
    let match;
    while ((match = regex.exec(content)) !== null) {
      const lineNum = content.slice(0, match.index).split("\n").length;
      addViolation(lineNum, `pattern: ${match[0].split("\n")[0].trim()}`);
    }
  }

  return violations;
}

function scanDirectory(dirPath, violations = []) {
  if (!fs.existsSync(dirPath)) return violations;

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (shouldIgnoreDir(entry.name)) continue;
      scanDirectory(fullPath, violations);
    } else if (entry.isFile()) {
      if (!CODE_EXTENSIONS.has(path.extname(entry.name))) continue;
      if (shouldIgnoreFile(fullPath)) continue;
      const content = fs.readFileSync(fullPath, "utf8");
      const fileViolations = scanFileContent(fullPath, content);
      violations.push(...fileViolations);
    }
  }
  return violations;
}

function main() {
  console.log("Running Anti-Mock, Fake Data & Placeholder Guard...");
  const allViolations = [];

  for (const dir of SCAN_DIRS) {
    scanDirectory(dir, allViolations);
  }

  if (allViolations.length > 0) {
    console.error(
      `\nFAILURE: Found ${allViolations.length} mock/placeholder violation(s) in production code:\n`,
    );
    for (const v of allViolations) {
      console.error(`  ${path.relative(ROOT_DIR, v.file)}:${v.line}`);
      console.error(`    Matched: ${v.token}`);
      console.error(`    Code:    ${v.context}\n`);
    }
    process.exit(1);
  }

  console.log(
    "PASS: Zero hardcoded fake datasets, event-like arrays, 65.5, lorem, or placeholder media IDs in production code.",
  );
  process.exit(0);
}

if (require.main === module) {
  main();
}

module.exports = {
  FORBIDDEN_TOKENS,
  FORBIDDEN_CONST_PATTERNS,
  scanDirectory,
  scanFileContent,
};
