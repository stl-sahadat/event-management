import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import { seedAutomationJobsAndTemplates } from "../apps/api/src/automation/seeds/automation-jobs.seed";

dotenv.config();
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  console.log(
    "Seeding automation jobs (J-1..J-5, J-12) and Bangla templates...",
  );
  await seedAutomationJobsAndTemplates(prisma);
  console.log("Successfully seeded automation jobs and templates!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
