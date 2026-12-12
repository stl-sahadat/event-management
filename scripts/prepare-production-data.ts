// Script: Production Data Preparation & Cutover CLI
// Purpose: CLI runner for importing existing trainee lists, backfilling historical event participation, onboarding pilot imams, and rolling back batches
// Usage:
//   npx ts-node scripts/prepare-production-data.ts [--dry-run] [--pilot] [--rollback <batchId>] [--export-csv]

import * as dotenv from "dotenv";
import * as fs from "fs";
import * as path from "path";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { ProductionDataService } from "../apps/api/src/admin/production-data/production-data.service";

dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Error: DATABASE_URL is not set.");
  process.exit(1);
}

const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const doPilot = args.includes("--pilot");
  const exportCsv = args.includes("--export-csv");

  const rollbackIndex = args.indexOf("--rollback");
  const rollbackBatchId = rollbackIndex !== -1 ? args[rollbackIndex + 1] : null;

  const service = new ProductionDataService(prisma as any);

  console.log("========================================================");
  console.log(" As-Sunnah Foundation - Production Data Preparation CLI ");
  console.log("========================================================\n");

  if (rollbackBatchId) {
    console.log(`[ROLLBACK] Rolling back batch: ${rollbackBatchId}...`);
    const res = await service.rollbackBatch({
      batchId: rollbackBatchId,
      confirm: true,
    });
    console.log("Rollback Summary:", JSON.stringify(res, null, 2));
    return;
  }

  // 1. Data Import & Reconciliation
  console.log(`[IMPORT] Starting trainee data import (dryRun: ${dryRun})...`);
  const report = await service.importTrainees({ dryRun });

  console.log("\n--- Reconciliation Report ---");
  console.log(`Batch ID:               ${report.batchId}`);
  console.log(`Total Records:          ${report.totalRecords}`);
  console.log(`New Profiles Created:   ${report.newProfilesCreated}`);
  console.log(`Duplicates Merged:      ${report.duplicatesMerged}`);
  console.log(`Invalid / Skipped:      ${report.skippedInvalid}`);
  console.log(`Category Breakdown:     `, report.categories);
  console.log(
    `Location Match Rate:    ${report.locationMatch.matchAccuracyPercentage}%`,
  );
  console.log(
    `  Matched Districts:    ${report.locationMatch.matchedDistrict}`,
  );
  console.log(`  Unmatched / Warning:  ${report.locationMatch.unmatchedCount}`);
  console.log(
    `Historical Check-Ins:   ${report.pastEventsLinked.totalCheckIns}`,
  );
  console.log(
    `Certificates Issued:    ${report.pastEventsLinked.totalCertificatesIssued}`,
  );
  console.log(
    `Intake Submissions:     ${report.pastEventsLinked.totalFormSubmissions}`,
  );
  console.log(`Anomalies Logged:       ${report.anomalies.length}`);

  if (report.anomalies.length > 0) {
    console.log("\nTop 5 Anomalies / Warnings:");
    report.anomalies.slice(0, 5).forEach((an) => {
      console.log(
        `  Row ${an.rowIndex} [${an.actionTaken}]: ${an.reason} (Field: ${an.field}, Mobile: ${an.mobile})`,
      );
    });
  }

  // 2. Export CSV if requested
  if (exportCsv) {
    const csvData = await service.exportReconciliationCsv(report.batchId);
    const reportsDir = path.join(process.cwd(), "reports");
    if (!fs.existsSync(reportsDir))
      fs.mkdirSync(reportsDir, { recursive: true });
    const csvPath = path.join(
      reportsDir,
      `reconciliation-${report.batchId}.csv`,
    );
    fs.writeFileSync(csvPath, csvData, "utf8");
    console.log(`\n[EXPORT] Reconciliation CSV exported to: ${csvPath}`);
  }

  // 3. Pilot Onboarding if requested
  if (doPilot && !dryRun) {
    console.log(
      "\n[PILOT ONBOARDING] Onboarding pilot imams across Dhaka, Cumilla, and Kurigram...",
    );
    const pilotRes = await service.onboardPilotGroup({
      districts: ["Dhaka", "Cumilla", "Kurigram"],
      limitPerDistrict: 30,
      dryRun: false,
      sendSms: true,
    });
    console.log(
      `Pilot Onboarding Complete! Total Onboarded: ${pilotRes.totalOnboarded} imams.`,
    );
    pilotRes.waves.forEach((w) => {
      console.log(
        `  Wave ${w.waveNumber} (${w.districtName}): ${w.invitedCount} imams invited.`,
      );
    });
  }

  // 4. Cutover Readiness Assessment
  console.log("\n--- Production Cutover Checklist Assessment ---");
  const { checklist, readinessScore } = await service.getCutoverChecklist();
  console.log(`Overall Readiness Score: ${readinessScore}%\n`);
  checklist.forEach((item) => {
    const badge =
      item.status === "READY"
        ? "✔ [READY]"
        : item.status === "WARNING"
          ? "⚠ [WARNING]"
          : "⏳ [PENDING]";
    console.log(`${badge} ${item.titleBn} (${item.titleEn})`);
    console.log(`    ↳ ${item.details}`);
  });

  console.log("\n========================================================");
  console.log(" Execution Completed Successfully                       ");
  console.log("========================================================");
}

main()
  .catch((err) => {
    console.error("Fatal CLI Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
