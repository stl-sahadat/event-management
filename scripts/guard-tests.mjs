#!/usr/bin/env node
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const baselinePath = path.join(root, "ci", "test-baseline.json");
const baseline = JSON.parse(fs.readFileSync(baselinePath, "utf8"));

let failed = false;
function fail(msg) {
  console.error("FAIL:", msg);
  failed = true;
}

// 1. Ensure no baseline spec file from audit2-baseline was deleted or renamed
try {
  const tagFilesRaw = execSync(
    `git ls-tree -r --name-only ${baseline.baselineTag}`,
    { encoding: "utf8" },
  );
  const baselineSpecFiles = tagFilesRaw
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => /^(apps\/api\/.*\.spec\.ts|apps\/web\/tests\/.*\.spec\.ts)$/.test(s));

  const missingFiles = baselineSpecFiles.filter(
    (rel) => !fs.existsSync(path.join(root, rel)),
  );
  if (missingFiles.length > 0) {
    fail(`Deleted/renamed baseline test file(s): ${missingFiles.join(", ")}`);
  } else {
    console.log(`OK: All ${baselineSpecFiles.length} baseline spec files present.`);
  }
} catch (err) {
  fail(`Could not inspect git tag ${baseline.baselineTag}: ${err.message}`);
}

// 2. Scan all spec files in apps/api and apps/web/tests for skip/only/todo/fixme
function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next") continue;
      walk(full, acc);
    } else if (/\.spec\.tsx?$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

const allSpecFiles = [
  ...walk(path.join(root, "apps", "api")),
  ...walk(path.join(root, "apps", "web", "tests")),
];

let skippedCount = 0;
let onlyCount = 0;
let todoCount = 0;
let fixmeCount = 0;

for (const file of allSpecFiles) {
  const src = fs.readFileSync(file, "utf8");
  skippedCount += (src.match(/\b(?:it|test|describe)\.skip\s*\(|\bx(?:it|describe)\s*\(/g) || []).length;
  onlyCount += (src.match(/\b(?:it|test|describe)\.only\s*\(/g) || []).length;
  todoCount += (src.match(/\b(?:it|test)\.todo\s*\(/g) || []).length;
  fixmeCount += (src.match(/\btest\.fixme\s*\(/g) || []).length;
}

if (skippedCount > baseline.vitest.skipped + baseline.playwright.skipped) {
  fail(`Skipped count rose: ${skippedCount} > baseline ${baseline.vitest.skipped + baseline.playwright.skipped}`);
}
if (onlyCount > baseline.vitest.only + baseline.playwright.only) {
  fail(`.only count rose: ${onlyCount} > 0`);
}
if (todoCount > baseline.vitest.todo) {
  fail(`.todo count rose: ${todoCount} > ${baseline.vitest.todo}`);
}
if (fixmeCount > baseline.playwright.fixme) {
  fail(`test.fixme count rose: ${fixmeCount} > ${baseline.playwright.fixme}`);
}
console.log(
  `OK: Marker scan across ${allSpecFiles.length} spec files (skip=${skippedCount}, only=${onlyCount}, todo=${todoCount}, fixme=${fixmeCount}).`,
);

// 3. Check Playwright test count via --list
try {
  const pwOut = execSync("npx playwright test --list", {
    cwd: path.join(root, "apps", "web"),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const m = pwOut.match(/Total:\s*(\d+)\s*tests?\s+in\s+(\d+)\s*files?/i);
  if (m) {
    const pwTests = Number(m[1]);
    const pwFiles = Number(m[2]);
    if (pwTests < baseline.playwright.tests) {
      fail(`Playwright test count dropped: ${pwTests} < ${baseline.playwright.tests}`);
    } else {
      console.log(`OK: Playwright count ${pwTests} tests in ${pwFiles} files (>= ${baseline.playwright.tests}).`);
    }
  } else {
    fail("Could not parse Playwright test count from `npx playwright test --list`.");
  }
} catch (err) {
  fail(`Playwright --list failed: ${err.message}`);
}

// 4. Check Vitest report (/tmp/api-vitest.json) if present or run --run
const vitestReportPath = "/tmp/api-vitest.json";
if (fs.existsSync(vitestReportPath)) {
  const r = JSON.parse(fs.readFileSync(vitestReportPath, "utf8"));
  if (r.numTotalTests < baseline.vitest.tests) {
    fail(`Vitest total tests dropped: ${r.numTotalTests} < ${baseline.vitest.tests}`);
  }
  if (r.numPendingTests > baseline.vitest.skipped) {
    fail(`Vitest pending/skipped tests rose: ${r.numPendingTests} > ${baseline.vitest.skipped}`);
  }
  if (r.numTodoTests > baseline.vitest.todo) {
    fail(`Vitest todo tests rose: ${r.numTodoTests} > ${baseline.vitest.todo}`);
  }
  console.log(
    `OK: Vitest report has ${r.numTotalTests} tests (>= ${baseline.vitest.tests}), skipped=${r.numPendingTests}, todo=${r.numTodoTests}.`,
  );
} else {
  console.log("INFO: /tmp/api-vitest.json not found; static spec file & marker checks ran.");
}

if (failed) {
  process.exit(1);
}
console.log("PASS: guard:tests baseline satisfied.");
