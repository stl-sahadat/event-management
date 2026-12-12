// Module: Main Bootstrap
// Purpose: API entry point configuring timezone, CORS, logger, and server port
// Key Features: Fail-fast env validation, Asia/Dhaka default timezone, CORS, Pino HTTP logger

import { validateEnv } from "./config/env";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { AppModule } from "./app.module";
import { Logger } from "nestjs-pino";
import * as express from "express";
import compression from "compression";
import helmet from "helmet";

async function bootstrap() {
  const env = validateEnv();
  process.env.TZ = env.TZ;
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // Security: Helmet middleware (disables x-powered-by, configures security headers)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );

  // Performance: Gzip/deflate compression for all API JSON/text payloads
  app.use(compression({ threshold: 1024 }));

  // Explicitly ensure x-powered-by is disabled and trust proxy is configured at the Express layer
  const expressApp = app.getHttpAdapter().getInstance();
  if (typeof expressApp?.disable === "function") {
    expressApp.disable("x-powered-by");
  }
  if (typeof expressApp?.set === "function") {
    expressApp.set("trust proxy", 1);
  }

  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ limit: "15mb", extended: true }));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.useLogger(app.get(Logger));
  app.use((req: any, _res: any, next: any) => {
    if (req.headers && req.headers.cookie) {
      req.cookies = Object.fromEntries(
        req.headers.cookie.split(";").map((c: string) => {
          const [k, ...v] = c.trim().split("=");
          return [k, decodeURIComponent(v.join("="))];
        }),
      );
    } else {
      req.cookies = req.cookies || {};
    }
    next();
  });

  // Security: Strict CORS allow-list from CORS_ORIGINS environment variable
  const rawCors =
    env.CORS_ORIGINS ||
    `${env.WEB_URL},${env.APP_URL},http://localhost:3000,http://127.0.0.1:3000`;
  const allowedOrigins = Array.from(
    new Set(
      rawCors
        .split(",")
        .map((o) => o.trim().replace(/\/+$/, ""))
        .filter(Boolean),
    ),
  );

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      const normalizedOrigin = origin.trim().replace(/\/+$/, "");
      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "x-csrf-token",
      "x-xsrf-token",
      "x-trainee-session-token",
      "x-step-up-token",
      "x-client-timezone",
    ],
    exposedHeaders: ["x-trainee-session-token", "x-step-up-token"],
  });
  const server = await app.listen(env.PORT);
  // Prevent 502s behind load balancers/reverse proxies under high concurrency
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  console.log(`API application listening on port ${env.PORT}`);
}
bootstrap();
