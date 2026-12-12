#!/usr/bin/env ts-node
// Script: Time-Travel Annual Calendar Fast-Forward Simulator & Schedule Verifier
// Purpose: Fast-forwards the clock across one full year (365 days / 52 weeks) in Asia/Dhaka time.
//          Outputs the list of generated messages per week and asserts zero mismatches against the plan.

import { AutomationHijriService } from "../apps/api/src/automation/automation-hijri.service";
import { AutomationSimulationService } from "../apps/api/src/automation/automation-simulation.service";

async function runTimeTravelSimulation() {
  const args = process.argv.slice(2);
  const yearArg = args.find((a) => a.startsWith("--year="));
  const offsetArg = args.find((a) => a.startsWith("--offset="));

  const year = yearArg ? parseInt(yearArg.split("=")[1], 10) : 2026;
  const offset = offsetArg ? parseInt(offsetArg.split("=")[1], 10) : -1;

  console.log(
    "\n================================================================================",
  );
  console.log(
    `⏰ AS-SUNNAH FOUNDATION TIME-TRAVEL ANNUAL SIMULATOR (Asia/Dhaka UTC+6)`,
  );
  console.log(
    `📅 Simulated Calendar Year: ${year} | Hijri Offset: ${offset > 0 ? "+" + offset : offset} day(s)`,
  );
  console.log(
    "================================================================================\n",
  );

  const mockPrisma: any = {
    setting: { findUnique: async () => null, upsert: async () => null },
    islamicCalendarSetting: {
      findUnique: async () => null,
      upsert: async () => null,
      findMany: async () => [],
    },
    auditLog: { create: async () => null },
  };
  const mockAudit: any = { logAction: async () => null };

  const hijriService = new AutomationHijriService(mockPrisma, mockAudit);
  const simulationService = new AutomationSimulationService(hijriService);

  const result = await simulationService.simulateYearWeekly(year, offset);

  console.log(`📊 SIMULATION OVERVIEW:`);
  console.log(
    `   - Total Days Fast-Forwarded: ${result.totalDaysSimulated} days`,
  );
  console.log(`   - Total Calendar Weeks: ${result.totalWeeks} weeks`);
  console.log(
    `   - Total Automation Dispatches: ${result.counts.totalDispatches} messages\n`,
  );

  console.log(
    "--------------------------------------------------------------------------------",
  );
  console.log("🗓️  52-WEEK GENERATED MESSAGE LOG (CHRONOLOGICAL BREAKDOWN):");
  console.log(
    "--------------------------------------------------------------------------------",
  );

  for (const week of result.weeks) {
    console.log(
      `\n[Week ${String(week.weekNumber).padStart(2, "0")}] ${week.startDate} to ${week.endDate} | ${week.totalMessages} message(s):`,
    );
    if (week.messages.length === 0) {
      console.log(`   (No scheduled messages this week)`);
      continue;
    }
    for (const msg of week.messages) {
      console.log(
        `   • ${msg.date} (${msg.dayOfWeekBn.padEnd(8, " ")}) ${msg.triggerTime.padEnd(16, " ")} | [${msg.jobCode}] ${msg.jobName.padEnd(42, " ")} | প্রাপক: ${msg.targetAudience}`,
      );
    }
  }

  console.log(
    "\n================================================================================",
  );
  console.log(
    "📋 ANNUAL CALENDAR VERIFICATION MATRIX (PLAN TARGETS VS ACTUAL):",
  );
  console.log(
    "================================================================================",
  );
  console.log(
    `| Job  | Rule & Description                                | Expected | Actual | Status  |`,
  );
  console.log(
    `|------|---------------------------------------------------|----------|--------|---------|`,
  );

  for (const item of result.verificationMatrix) {
    const statusSymbol = item.status === "MATCH" ? "✓ MATCH" : "✗ MISMATCH";
    console.log(
      `| ${item.jobCode.padEnd(4, " ")} | ${item.ruleDescription.padEnd(49, " ")} | ${String(item.expectedCount).padStart(8, " ")} | ${String(item.actualCount).padStart(6, " ")} | ${statusSymbol.padEnd(7, " ")} |`,
    );
  }
  console.log(
    "================================================================================",
  );

  if (result.mismatchesCount === 0) {
    console.log(
      `\n🎉 VERIFICATION SUCCESS: 0 mismatches detected! All 52-week annual rules verified.\n`,
    );
    process.exit(0);
  } else {
    console.error(
      `\n❌ VERIFICATION FAILED: ${result.mismatchesCount} mismatch(es) detected against the annual plan!\n`,
    );
    process.exit(1);
  }
}

runTimeTravelSimulation().catch((err) => {
  console.error("Fatal simulation error:", err);
  process.exit(1);
});
