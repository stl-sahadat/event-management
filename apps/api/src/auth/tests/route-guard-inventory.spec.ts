// Test: Route Guard Inventory
// Purpose: Enumerate every controller route in the NestJS application and verify that every route
//          is either explicitly registered in PUBLIC_ROUTES or protected with authentication guards.
// Key Features: Fails CI if any unguarded endpoint is introduced without authorization metadata.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { ModulesContainer, Reflector } from "@nestjs/core";
import {
  PATH_METADATA,
  METHOD_METADATA,
  GUARDS_METADATA,
} from "@nestjs/common/constants";
import { RequestMethod } from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";
import { AppModule } from "../../app.module";
import { IS_PUBLIC_KEY } from "../public.decorator";

export type RouteClassification =
  "PUBLIC" | "TRAINEE" | "ADMIN" | "UNCLASSIFIED";

export interface RouteEntry {
  method: string;
  path: string;
  controller: string;
  handler: string;
  guards: string[];
  roles: string[];
  isPublic: boolean;
  hasPublicDecorator: boolean;
  classification: RouteClassification;
  status: "PUBLIC" | "GUARDED" | "UNGUARDED";
}

/**
 * Whitelist of explicitly public endpoints.
 * Any endpoint not in this list MUST have authentication guards.
 */
export const PUBLIC_ROUTES: Set<string> = new Set([
  // Admin Login / Logout
  "POST /auth/admin/login",
  "POST /auth/admin/demo-login",
  "POST /auth/trainee/demo-login",
  "POST /auth/admin/logout",

  // Public OTP and Magic Link Request / Verification
  "POST /auth/otp/send",
  "POST /auth/otp/request",
  "POST /otp/send",
  "POST /otp/request",
  "POST /api/otp/request",
  "POST /auth/otp/verify",
  "POST /otp/verify",
  "POST /api/otp/verify",
  "POST /magic-link/send",
  "POST /auth/magic-link/send",
  "POST /api/magic-link/send",
  "POST /api/auth/magic-link/send",
  "POST /magic-link/verify",
  "POST /auth/magic-link/verify",
  "POST /api/magic-link/verify",
  "POST /api/auth/magic-link/verify",

  // Smart Magic Links Short Resolution & Consumption
  "GET /l/:code",
  "GET /magic/:code",
  "GET /magic-link/inspect/:token",
  "POST /magic-link/consume",
  "POST /magic-link/exchange",
  "POST /api/magic-link/exchange",
  "POST /magic-link/request-otp",
  "POST /magic-link/verify-otp",
  "GET /api/sessions/:id/join",
  "GET /sessions/:id/join",
  "GET /events/:id/join",

  // Zero-friction Magic Link Activity Submissions
  "GET /api/activities/magic-inspect/:token",
  "POST /api/activities/magic-submit",

  // Public Event Discovery & Registration
  "GET /events",
  "GET /events/:id",
  "GET /events/banner/:filename",
  "POST /forms/submit",
  "POST /forms/status",
  "GET /forms/event/:eventId",
  "POST /newsletter",
  "GET /newsletter/confirm",
  "GET /newsletter/unsubscribe",
  "GET /notices",
  "GET /notices/:id",

  // Public CMS (Blog, Trainers, Gallery, Contact)
  "GET /articles",
  "GET /articles/:id",
  "GET /articles/categories",
  "GET /blog",
  "GET /blog/:id",
  "GET /trainers",
  "GET /trainers/photo/:filename",
  "GET /trainers/:id",
  "GET /gallery/albums",
  "GET /gallery/albums/:id",
  "GET /gallery/image-proxy",
  "POST /contact",

  // Public Certificate Verification & PDF Downloads
  "GET /certificates/verify/:number",
  "GET /certificates/:id/pdf",
  "GET /certificates/number/:number/pdf",

  // Public Resource Catalog & Signed URL Access
  "GET /resources",
  "GET /resources/khutba/slots",
  "GET /resources/:id",
  "GET /resources/:id/preview",
  "GET /resources/:id/download",
  "GET /resources/:id/access",

  // Public Geospatial Directory (Hierarchy, Divisions, Districts, Upazilas, Unions)
  "GET /geo/units",
  "GET /geo/hierarchy",
  "GET /geo/lookup/:id",

  // SMS Gateway Webhook Delivery Report Callbacks (authenticated via shared secret)
  "POST /notification/sms/delivery-report",
  "POST /notification/sms/callback",

  // Multi-Channel Notification Webhooks (WhatsApp & Telegram)
  "GET /notification/webhook/whatsapp",
  "POST /notification/webhook/whatsapp",
  "POST /notification/webhook/telegram",

  // Regional Broadcasts One-Tap RSVP
  "GET /broadcasts/rsvp/:token",
  "POST /broadcasts/rsvp/:token",

  // Emergency One-Tap Response Endpoints
  "GET /emergency/respond/:token",
  "POST /emergency/respond/:token",

  // J-11 Reunion One-Tap RSVP Endpoints
  "GET /recognition/reunion/rsvp/:token",
  "POST /recognition/reunion/rsvp/:token",

  // Payment Checkout, Gateways & Status Polling
  "POST /payments/initiate",
  "GET /payments/callback",
  "POST /payments/callback",
  "POST /payments/webhook",
  "GET /payments/status/:transactionId",

  // Service Health & Liveness Probe
  "GET /health",
  "GET /health/storage",

  // District Circular Feature Flag Probe & Public Circular Discovery/Apply/Track
  "GET /circulars/_flag",
  "GET /circulars/ticker",
  "GET /circulars",
  "GET /circulars/:slug",
  "GET /circulars/:slug/pdf",
  "GET /circulars/:slug/acknowledgement-pdf",
  "POST /circulars/:slug/apply",
  "POST /circulars/track/request-otp",
  "POST /circulars/track/status",
  "PATCH /circulars/track/edit",
  "POST /circulars/track/withdraw",
]);

const methodMap: Record<number, string> = {
  [RequestMethod.GET]: "GET",
  [RequestMethod.POST]: "POST",
  [RequestMethod.PUT]: "PUT",
  [RequestMethod.DELETE]: "DELETE",
  [RequestMethod.PATCH]: "PATCH",
  [RequestMethod.ALL]: "ALL",
  [RequestMethod.OPTIONS]: "OPTIONS",
  [RequestMethod.HEAD]: "HEAD",
};

function normalizeRoutePath(basePath: string, subPath: string): string {
  let joined = "/" + [basePath, subPath].filter(Boolean).join("/");
  // Normalize multiple slashes
  joined = joined.replace(/\/+/g, "/");
  if (joined !== "/" && joined.endsWith("/")) {
    joined = joined.slice(0, -1);
  }
  return joined;
}

export function extractRoutes(
  modulesContainer: ModulesContainer,
  reflector: Reflector,
): RouteEntry[] {
  const routes: RouteEntry[] = [];

  for (const module of modulesContainer.values()) {
    for (const controllerWrapper of module.controllers.values()) {
      const { metatype, instance } = controllerWrapper;
      if (!metatype || !instance) continue;

      const controllerPath = Reflect.getMetadata(PATH_METADATA, metatype) || "";
      const controllerGuards = (
        Reflect.getMetadata(GUARDS_METADATA, metatype) || []
      ).map((g: any) => g.name || g.constructor?.name || "Guard");
      const controllerRoles = Reflect.getMetadata("roles", metatype) || [];
      const controllerPublic = Boolean(
        Reflect.getMetadata(IS_PUBLIC_KEY, metatype),
      );

      const prototype = Object.getPrototypeOf(instance);
      const methodNames = Object.getOwnPropertyNames(prototype).filter(
        (prop) =>
          prop !== "constructor" && typeof prototype[prop] === "function",
      );

      for (const methodName of methodNames) {
        const handler = prototype[methodName];
        const methodPaths = Reflect.getMetadata(PATH_METADATA, handler);
        const requestMethodCode = Reflect.getMetadata(METHOD_METADATA, handler);

        if (methodPaths === undefined || requestMethodCode === undefined) {
          continue;
        }

        const httpMethod = methodMap[requestMethodCode] || "GET";
        const paths = Array.isArray(methodPaths) ? methodPaths : [methodPaths];

        const methodGuards = (
          Reflect.getMetadata(GUARDS_METADATA, handler) || []
        ).map((g: any) => g.name || g.constructor?.name || "Guard");
        const combinedGuards = Array.from(
          new Set([...controllerGuards, ...methodGuards]),
        );

        const methodRoles = Reflect.getMetadata("roles", handler) || [];
        const combinedRoles = Array.from(
          new Set([...controllerRoles, ...methodRoles]),
        );
        const methodPublic = Boolean(
          Reflect.getMetadata(IS_PUBLIC_KEY, handler),
        );
        const hasPublicDecorator =
          controllerPublic || methodPublic || combinedRoles.includes("public");

        for (const p of paths) {
          const fullPath = normalizeRoutePath(controllerPath, p);
          const routeKey = `${httpMethod} ${fullPath}`;
          const isPublic = PUBLIC_ROUTES.has(routeKey);

          const hasTraineeGuard = combinedGuards.includes("TraineeAuthGuard");
          const hasAdminGuard = combinedGuards.some((g: string) =>
            ["JwtAuthGuard", "RolesGuard", "RbacGuard"].includes(g),
          );
          const hasNamedRoles = combinedRoles.some(
            (r: string) => r !== "public",
          );

          const hasAuthGuard =
            hasTraineeGuard || (hasAdminGuard && hasNamedRoles);

          let classification: RouteClassification = "UNCLASSIFIED";
          if (isPublic && hasPublicDecorator) {
            classification = "PUBLIC";
          } else if (hasTraineeGuard) {
            classification = "TRAINEE";
          } else if (hasAdminGuard && hasNamedRoles) {
            classification = "ADMIN";
          }

          const status: "PUBLIC" | "GUARDED" | "UNGUARDED" = isPublic
            ? "PUBLIC"
            : hasAuthGuard
              ? "GUARDED"
              : "UNGUARDED";

          routes.push({
            method: httpMethod,
            path: fullPath,
            controller: metatype.name,
            handler: methodName,
            guards: combinedGuards,
            roles: combinedRoles,
            isPublic,
            hasPublicDecorator,
            classification,
            status,
          });
        }
      }
    }
  }

  // Sort deterministically by method then path
  routes.sort((a, b) => {
    if (a.path === b.path) {
      return a.method.localeCompare(b.method);
    }
    return a.path.localeCompare(b.path);
  });

  return routes;
}

export function generateRouteGuardsMarkdown(routes: RouteEntry[]): string {
  let md = `# API Route Guards Inventory & Security Boundary Matrix\n\n`;
  md += `> **Audit Specification**: Every route in the As-Sunnah Foundation API is either explicitly registered in \`PUBLIC_ROUTES\` or guarded with authentication and role-based access control (\`JwtAuthGuard\`, \`RolesGuard\`, or \`TraineeAuthGuard\`).\n\n`;
  md += `| HTTP Method | Route Path | Controller | Handler | Guards | Allowed Roles / Scope | Security Status |\n`;
  md += `| :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;

  for (const r of routes) {
    const guardsStr =
      r.guards.length > 0
        ? r.guards.map((g) => `\`${g}\``).join(", ")
        : "*(None)*";
    const rolesStr =
      r.roles.length > 0
        ? r.roles.map((ro) => `\`${ro}\``).join(", ")
        : "*(None)*";
    const statusBadge =
      r.status === "PUBLIC"
        ? "[PUBLIC]"
        : r.status === "GUARDED"
          ? "[GUARDED]"
          : "[UNGUARDED - VIOLATION]";

    md += `| \`${r.method}\` | \`${r.path}\` | \`${r.controller}\` | \`${r.handler}\` | ${guardsStr} | ${rolesStr} | ${statusBadge} |\n`;
  }

  const total = routes.length;
  const guarded = routes.filter((r) => r.status === "GUARDED").length;
  const publicCount = routes.filter((r) => r.status === "PUBLIC").length;
  const unguarded = routes.filter((r) => r.status === "UNGUARDED").length;

  md += `\n## Inventory Statistics\n\n`;
  md += `- **Total Discovered Routes**: ${total}\n`;
  md += `- **Protected / Guarded Routes**: ${guarded}\n`;
  md += `- **Explicit Public Routes**: ${publicCount}\n`;
  md += `- **Unguarded Routes (Violations)**: ${unguarded}\n\n`;
  md += `*Generated automatically by \`route-guard-inventory.spec.ts\`.*\n`;

  return md;
}

describe("route-guard-inventory", () => {
  let moduleRef: TestingModule;
  let routes: RouteEntry[];

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const modulesContainer = moduleRef.get(ModulesContainer);
    const reflector = moduleRef.get(Reflector);
    routes = extractRoutes(modulesContainer, reflector);
  });

  afterAll(async () => {
    if (moduleRef) {
      await moduleRef.close();
    }
  });

  it("should discover all application routes", () => {
    expect(routes.length).toBeGreaterThan(40);
  });

  it("should ensure every route is classified as PUBLIC (@Public + docs/public-routes.md), TRAINEE, or ADMIN (with named roles)", () => {
    const unclassified = routes.filter(
      (r) => r.classification === "UNCLASSIFIED",
    );
    if (unclassified.length > 0) {
      const details = unclassified
        .map(
          (v) =>
            `  - ${v.method} ${v.path} in ${v.controller}#${v.handler} (isPublic=${v.isPublic}, hasPublicDecorator=${v.hasPublicDecorator}, guards=[${v.guards.join(",")}], roles=[${v.roles.join(",")}])`,
        )
        .join("\n");
      throw new Error(
        `Found ${unclassified.length} unclassified route(s)! Every route must be @Public() + in PUBLIC_ROUTES, TraineeAuthGuard, or Admin with explicit @Roles():\n${details}`,
      );
    }
    expect(unclassified.length).toBe(0);

    // Every PUBLIC route must also be documented in docs/public-routes.md
    const rootDir = fs.existsSync(path.resolve(process.cwd(), "docs"))
      ? process.cwd()
      : path.resolve(process.cwd(), "../..");
    const publicRoutesDoc = fs.readFileSync(
      path.join(rootDir, "docs", "public-routes.md"),
      "utf-8",
    );
    const missingFromDoc = routes
      .filter((r) => r.classification === "PUBLIC")
      .filter((r) => !publicRoutesDoc.includes(`\`${r.path}\``));
    if (missingFromDoc.length > 0) {
      throw new Error(
        `Public routes missing written justification in docs/public-routes.md:\n` +
          missingFromDoc.map((r) => `  - ${r.method} ${r.path}`).join("\n"),
      );
    }
    expect(missingFromDoc.length).toBe(0);
  });

  it("should fail if an artificial unguarded route is introduced", () => {
    const fakeRoutes: RouteEntry[] = [
      ...routes,
      {
        method: "POST",
        path: "/admin/vulnerable-endpoint",
        controller: "VulnerableController",
        handler: "executeBackdoor",
        guards: [],
        roles: [],
        isPublic: false,
        hasPublicDecorator: false,
        classification: "UNCLASSIFIED",
        status: "UNGUARDED",
      },
    ];

    const violations = fakeRoutes.filter((r) => r.status === "UNGUARDED");
    expect(violations.length).toBe(1);
    expect(violations[0].path).toBe("/admin/vulnerable-endpoint");
  });

  it("should verify or update docs/routeguards.md without writing during normal runs", async () => {
    const markdown = generateRouteGuardsMarkdown(routes);
    const rootDir = fs.existsSync(path.resolve(process.cwd(), "docs"))
      ? process.cwd()
      : path.resolve(process.cwd(), "../..");
    const docsDir = path.resolve(rootDir, "docs");
    if (!fs.existsSync(docsDir)) {
      fs.mkdirSync(docsDir, { recursive: true });
    }
    const outputPath = path.join(docsDir, "routeguards.md");

    let formattedMarkdown = markdown;
    try {
      const prettier = await import("prettier");
      formattedMarkdown = await prettier.format(markdown, {
        parser: "markdown",
      });
    } catch {
      // Use raw markdown if prettier is not loaded
    }

    if (process.env.UPDATE_ROUTE_DOCS === "true") {
      fs.writeFileSync(outputPath, formattedMarkdown, "utf-8");
      expect(fs.existsSync(outputPath)).toBe(true);
    } else {
      if (!fs.existsSync(outputPath)) {
        throw new Error(
          "docs/routeguards.md does not exist. Run with UPDATE_ROUTE_DOCS=true to generate it.",
        );
      }
      const committed = fs.readFileSync(outputPath, "utf-8");

      const normalize = (content: string) =>
        content
          .split("\n")
          .map((line) => {
            const t = line.trim();
            if (t.startsWith("|") && t.endsWith("|")) {
              return t
                .split("|")
                .map((c) => c.trim())
                .join(" | ");
            }
            return t;
          })
          .filter(Boolean)
          .join("\n");

      const normalizedGenerated = normalize(formattedMarkdown);
      const normalizedCommitted = normalize(committed);

      if (normalizedGenerated !== normalizedCommitted) {
        throw new Error(
          "docs/routeguards.md is out of date with current application routes!\n" +
            "Run with UPDATE_ROUTE_DOCS=true to regenerate docs/routeguards.md.",
        );
      }

      expect(normalizedGenerated).toBe(normalizedCommitted);
    }
  });
});
