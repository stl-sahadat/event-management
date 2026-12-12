import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";
import * as fs from "fs";
import * as path from "path";
import * as argon2 from "argon2";
import { seedAutomationJobsAndTemplates } from "../apps/api/src/automation/seeds/automation-jobs.seed";

dotenv.config();
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}
const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  const filePath = path.join(__dirname, "data/hierarchy.json");
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }

  const fileContent = fs.readFileSync(filePath, "utf8");
  const data = JSON.parse(fileContent);

  console.log("Seeding geo units (divisions, districts, upazilas, unions)...");
  const units: Array<{
    id: string;
    name: string;
    nameBn: string | null;
    type: string;
    parentId: string | null;
  }> = [];

  for (const div of data.data) {
    units.push({
      id: div.id,
      name: div.name.en,
      nameBn: div.name.local,
      type: "division",
      parentId: null,
    });
    if (div.district) {
      for (const dist of div.district) {
        units.push({
          id: dist.id,
          name: dist.name.en,
          nameBn: dist.name.local,
          type: "district",
          parentId: div.id,
        });
        if (dist.upazila) {
          for (const upa of dist.upazila) {
            units.push({
              id: upa.id,
              name: upa.name.en,
              nameBn: upa.name.local,
              type: "upazila",
              parentId: dist.id,
            });
            if (upa.union) {
              for (const un of upa.union) {
                units.push({
                  id: un.id,
                  name: un.name.en,
                  nameBn: un.name.local,
                  type: "union",
                  parentId: upa.id,
                });
              }
            }
          }
        }
      }
    }
  }

  const chunkSize = 500;
  for (let i = 0; i < units.length; i += chunkSize) {
    const chunk = units.slice(i, i + chunkSize);
    const placeholders: string[] = [];
    const values: any[] = [];
    chunk.forEach((u, idx) => {
      const offset = idx * 5;
      placeholders.push(
        `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5})`,
      );
      values.push(u.id, u.name, u.nameBn, u.type, u.parentId);
    });

    const query = `
            INSERT INTO "GeoUnit" ("id", "name", "nameBn", "type", "parentId")
            VALUES ${placeholders.join(", ")}
            ON CONFLICT ("id") DO UPDATE SET
                "name" = EXCLUDED."name",
                "nameBn" = EXCLUDED."nameBn",
                "type" = EXCLUDED."type",
                "parentId" = EXCLUDED."parentId"
        `;
    await pool.query(query, values);
  }
  console.log(`Seeded ${units.length} geo units across all 4 levels.`);

  await seedSuperAdmin();
  console.log("Seeding complete.");
}

async function seedSuperAdmin() {
  const email = process.env.ADMIN_SEED_EMAIL || "admin@assunnah.org";
  const password =
    process.env.ADMIN_SEED_PASSWORD || "SuperSecretAdminPassword123!";
  const roleName = "super_admin";

  console.log(`Seeding super admin (${email})...`);

  const permissions = [
    "admin",
    "super_admin",
    "event_manager",
    "certificate_manager",
    "EXPORT_SENSITIVE",
  ];

  for (const permName of permissions) {
    await prisma.permission.upsert({
      where: { name: permName },
      update: {},
      create: { name: permName },
    });
  }

  const role = await prisma.role.upsert({
    where: { name: roleName },
    update: {
      permissions: {
        connect: permissions.map((name) => ({ name })),
      },
    },
    create: {
      name: roleName,
      permissions: {
        connect: permissions.map((name) => ({ name })),
      },
    },
  });

  await prisma.role.upsert({
    where: { name: "admin" },
    update: {},
    create: { name: "admin" },
  });

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

  await prisma.adminUser.upsert({
    where: { email },
    update: {
      passwordHash,
      roleId: role.id,
      totpEnabled: false,
      failedLoginCount: 0,
      lockedUntil: null,
    },
    create: {
      email,
      passwordHash,
      roleId: role.id,
      totpEnabled: false,
      failedLoginCount: 0,
    },
  });

  console.log(
    `Super admin (${email}) seeded. TOTP setup is forced on first login.`,
  );

  await seedAutomationJobsAndTemplates(prisma);
  console.log("Standard automation jobs and notification templates seeded.");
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
