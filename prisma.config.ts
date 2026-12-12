import "dotenv/config";

const isPrisma7 =
  process.argv.some((arg) => arg.includes("prisma7")) ||
  process.env.PRISMA_V7 === "true";

let config: any;
if (isPrisma7) {
  config = {
    schema: "prisma/schema.prisma",
    datasource: {
      url: process.env["DATABASE_URL"],
      shadowDatabaseUrl: process.env["SHADOW_DATABASE_URL"],
    },
  };
} else {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { definePrismaConfig } = require("@prisma/cli-engine");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const {
    defineConfig: ormConfig,
    prisma7Schema,
  } = require("@prisma/orm-postgres/config");
  config = definePrismaConfig({
    orm: ormConfig({
      contract: prisma7Schema("prisma/schema.prisma"),
      output: "src/prisma",
      db: {
        connection: process.env["DATABASE_URL"]!,
      },
    }),
  });
}

export default config;
