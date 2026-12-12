import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import * as fs from "fs";
import * as path from "path";

dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

export interface CsvUnionRow {
  id: string;
  name: string;
  nameBn: string;
  upazilaId: string;
  bbsCode?: string;
  url?: string;
}

export function parseUnionsCsv(csvContent: string): CsvUnionRow[] {
  const cleanContent = csvContent.replace(/^\uFEFF/, "");
  const lines = cleanContent.trim().split(/\r?\n/);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim());
  const rows: CsvUnionRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const values = line.split(",").map((v) => v.trim());
    const row: any = {};
    headers.forEach((h, index) => {
      row[h] = values[index] || "";
    });

    if (row.id && row.name && row.upazilaId) {
      rows.push({
        id: row.id,
        name: row.name,
        nameBn: row.nameBn || row.name,
        upazilaId: row.upazilaId,
        bbsCode: row.bbsCode || undefined,
        url: row.url || undefined,
      });
    }
  }

  return rows;
}

export async function importUnionsFromCsv(filePath: string) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`CSV file not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, "utf8");
  const rows = parseUnionsCsv(content);

  console.log(
    `Parsed ${rows.length} union rows from ${filePath}. Validating parent upazilas...`,
  );

  let imported = 0;
  let skipped = 0;

  for (const row of rows) {
    // Validate parent upazila exists
    const parent = await prisma.geoUnit.findUnique({
      where: { id: row.upazilaId },
    });

    if (!parent) {
      console.warn(
        `[WARN] Skipping union ${row.name} (${row.id}): parent upazila ${row.upazilaId} not found.`,
      );
      skipped++;
      continue;
    }

    await prisma.geoUnit.upsert({
      where: { id: row.id },
      update: {
        name: row.name,
        nameBn: row.nameBn,
        type: "union",
        parentId: row.upazilaId,
      },
      create: {
        id: row.id,
        name: row.name,
        nameBn: row.nameBn,
        type: "union",
        parentId: row.upazilaId,
      },
    });

    imported++;
  }

  console.log(
    `[DONE] Imported/Upserted ${imported} unions. Skipped ${skipped} invalid rows.`,
  );
  return { total: rows.length, imported, skipped };
}

async function main() {
  const targetFile =
    process.argv[2] ||
    path.join(__dirname, "../prisma/data/unions-template.csv");
  await importUnionsFromCsv(targetFile);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => pool.end());
}
