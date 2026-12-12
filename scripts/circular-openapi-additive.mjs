#!/usr/bin/env node
/**
 * Additive-only OpenAPI check against docs/features/district-circular/baseline/openapi.snapshot.yaml.
 * Fails if any baseline path/method is removed or changed. Only new routes are allowed.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import yaml from "yaml";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BASELINE = path.resolve(
  __dirname,
  "../docs/features/district-circular/baseline/openapi.snapshot.yaml",
);
const CURRENT = path.resolve(__dirname, "../docs/openapi.skeleton.yaml");

function main() {
  if (!fs.existsSync(BASELINE) || !fs.existsSync(CURRENT)) {
    console.error("Missing OpenAPI baseline or current skeleton.");
    process.exit(1);
  }
  const baseDoc = yaml.parse(fs.readFileSync(BASELINE, "utf8"));
  const currDoc = yaml.parse(fs.readFileSync(CURRENT, "utf8"));

  const basePaths = baseDoc?.paths || {};
  const currPaths = currDoc?.paths || {};

  const errors = [];
  const added = [];

  for (const [p, methods] of Object.entries(basePaths)) {
    if (!currPaths[p]) {
      errors.push(`Removed baseline path: ${p}`);
      continue;
    }
    for (const [m, op] of Object.entries(methods || {})) {
      if (!currPaths[p][m]) {
        errors.push(`Removed baseline operation: ${m.toUpperCase()} ${p}`);
        continue;
      }
      if (JSON.stringify(currPaths[p][m]) !== JSON.stringify(op)) {
        errors.push(`Modified baseline operation: ${m.toUpperCase()} ${p}`);
      }
    }
  }

  for (const [p, methods] of Object.entries(currPaths)) {
    for (const m of Object.keys(methods || {})) {
      if (!basePaths[p] || !basePaths[p][m]) {
        added.push(`${m.toUpperCase()} ${p}`);
      }
    }
  }

  if (errors.length > 0) {
    console.error("OpenAPI additive check FAILED:\n" + errors.join("\n"));
    process.exit(1);
  }
  console.log(
    `OpenAPI additive check OK: 0 baseline changes, ${added.length} added route(s)${added.length ? ": " + added.join(", ") : "."}`,
  );
}

main();
