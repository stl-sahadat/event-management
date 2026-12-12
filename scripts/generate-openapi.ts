#!/usr/bin/env ts-node

// Script: Generate OpenAPI Specification
// Purpose: Introspect all real NestJS controllers using @nestjs/swagger, generate the complete
//          OpenAPI 3.0 specification in YAML format, and update docs/openapi.skeleton.yaml.
// Key Features: Deterministic path sorting, CI drift detection (--check flag), security scheme setup.

import * as fs from "fs";
import * as path from "path";
import * as yaml from "yaml";

// Set environment variables required for module instantiation
process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  process.env.JWT_SECRET ||
  "test-jwt-secret-min-32-chars-for-openapi-generation";
process.env.RESOURCE_SIGNING_SECRET =
  process.env.RESOURCE_SIGNING_SECRET ||
  "test-resource-signing-secret-for-openapi";
process.env.OTP_PEPPER =
  process.env.OTP_PEPPER || "dev-insecure-otp-pepper-secret-key-32-chars";
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5432/event_management";

async function main() {
  const isCheckMode = process.argv.includes("--check");
  const targetPath = path.resolve(__dirname, "../docs/openapi.skeleton.yaml");

  console.log(
    "🔍 Compiling NestJS application modules for OpenAPI introspection...",
  );

  // Dynamic import of AppModule and Nest testing utilities
  const { Test } = await import("@nestjs/testing");
  const { SwaggerModule, DocumentBuilder } = await import("@nestjs/swagger");
  const { AppModule } = await import("../apps/api/src/app.module");

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();

  const swaggerConfig = new DocumentBuilder()
    .setTitle("As-Sunnah Foundation Event Management API")
    .setDescription(
      "Comprehensive OpenAPI 3.0 specification automatically generated from real NestJS controllers.",
    )
    .setVersion("1.0.0")
    .addServer("http://localhost:3001", "Local API Server")
    .addServer("http://localhost:3000", "Local Web / Proxy Gateway")
    .addBearerAuth(
      {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Trainee device session token or user JWT",
      },
      "sessionAuth",
    )
    .addBearerAuth(
      {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Administrator JWT Bearer token with RBAC claims",
      },
      "adminAuth",
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);

  // Deterministically sort route paths to prevent diff churn
  const sortedPaths: Record<string, any> = {};
  for (const routePath of Object.keys(document.paths).sort()) {
    sortedPaths[routePath] = document.paths[routePath];
  }
  document.paths = sortedPaths;

  // Add component securitySchemes if not already populated
  if (!document.components) {
    document.components = {};
  }
  if (!document.components.securitySchemes) {
    document.components.securitySchemes = {};
  }
  document.components.securitySchemes = {
    sessionAuth: {
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
    },
    adminAuth: {
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
    },
    ...document.components.securitySchemes,
  };

  const yamlContent = yaml.stringify(document, {
    indent: 2,
    lineWidth: 120,
  });

  const totalRoutes = Object.keys(sortedPaths).length;
  console.log(
    `✓ Discovered ${totalRoutes} unique routes across all real controllers.`,
  );

  if (isCheckMode) {
    console.log("🔍 Checking docs/openapi.skeleton.yaml for drift...");
    if (!fs.existsSync(targetPath)) {
      console.error(
        `❌ Target file does not exist: ${targetPath}. Run 'npm run openapi:generate' to generate it.`,
      );
      await app.close();
      process.exit(1);
    }

    const existingContent = fs.readFileSync(targetPath, "utf-8");
    if (existingContent.trim() !== yamlContent.trim()) {
      console.error(
        "❌ OPENAPI DRIFT DETECTED: docs/openapi.skeleton.yaml is out of date!",
      );
      console.error(
        "   Controllers have changed or routes are missing from the committed specification.",
      );
      console.error(
        "   Fix: Run 'npm run openapi:generate' and commit the updated docs/openapi.skeleton.yaml.",
      );
      await app.close();
      process.exit(1);
    }

    console.log(
      "✓ docs/openapi.skeleton.yaml is fully up to date with real controllers! (0 drift)",
    );
  } else {
    fs.writeFileSync(targetPath, yamlContent, "utf-8");
    console.log(
      `✓ Successfully regenerated ${targetPath} (${totalRoutes} routes).`,
    );
  }

  await app.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Fatal error during OpenAPI generation:", err);
  process.exit(1);
});
