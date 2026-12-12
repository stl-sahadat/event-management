import * as fs from "fs";
import * as path from "path";

/**
 * Resolves a seed/reference JSON file inside `prisma/data/` regardless of whether
 * the process started from the monorepo root, `apps/api`, or compiled `dist/`.
 */
export function resolvePrismaDataPath(fileName: string): string {
  const candidates = [
    path.resolve(process.cwd(), "prisma/data", fileName),
    path.resolve(process.cwd(), "../prisma/data", fileName),
    path.resolve(process.cwd(), "../../prisma/data", fileName),
    path.resolve(__dirname, "../../../../../prisma/data", fileName),
    path.resolve(__dirname, "../../../../../../prisma/data", fileName),
    path.resolve(__dirname, "../../../../../../../prisma/data", fileName),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Reference data file not found: prisma/data/${fileName} (checked from cwd=${process.cwd()})`,
  );
}

export function readPrismaDataJson<T>(fileName: string): T {
  const resolved = resolvePrismaDataPath(fileName);
  return JSON.parse(fs.readFileSync(resolved, "utf8")) as T;
}
