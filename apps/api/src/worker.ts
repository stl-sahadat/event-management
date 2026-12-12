// Module: Background Queue Worker Entry Point
// Purpose: Headless NestJS application context for processing BullMQ background jobs
// Key Features: Fail-fast env validation, Asia/Dhaka default timezone, Pino logging, graceful shutdown

import { validateEnv } from "./config/env";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { Logger } from "nestjs-pino";

async function bootstrap() {
  const env = validateEnv();
  process.env.TZ = env.TZ;

  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(Logger);
  app.useLogger(logger);

  logger.log(
    "Worker application started. Listening for background queue jobs...",
  );

  const shutdown = async (signal: string) => {
    logger.log(`Received ${signal}, shutting down worker gracefully...`);
    await app.close();
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

bootstrap().catch((err) => {
  console.error("Fatal error starting background worker:", err);
  process.exit(1);
});
