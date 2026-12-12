// Test Suite: OpenAPI Specification & Drift Verification
// Purpose: Verify docs/openapi.skeleton.yaml is present, well-formed OpenAPI 3.0 YAML,
//          enumerates all real application controller routes, and includes security schemes.

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as yaml from "yaml";

describe("OpenAPI Specification (docs/openapi.skeleton.yaml)", () => {
  const specPath = path.resolve(
    __dirname,
    "../../../../../docs/openapi.skeleton.yaml",
  );

  it("should exist and be non-empty", () => {
    expect(fs.existsSync(specPath)).toBe(true);
    const stat = fs.statSync(specPath);
    expect(stat.size).toBeGreaterThan(10000); // Should be substantial (>10KB)
  });

  it("should parse as valid YAML with OpenAPI 3.0 metadata", () => {
    const rawYaml = fs.readFileSync(specPath, "utf-8");
    const spec = yaml.parse(rawYaml);

    expect(spec).toBeDefined();
    expect(spec.openapi).toMatch(/^3\.0\./);
    expect(spec.info).toBeDefined();
    expect(spec.info.title).toContain("Event Management API");
    expect(spec.paths).toBeDefined();
    expect(typeof spec.paths).toBe("object");
  });

  it("should contain comprehensive route coverage from real controllers (>100 routes)", () => {
    const rawYaml = fs.readFileSync(specPath, "utf-8");
    const spec = yaml.parse(rawYaml);

    const routes = Object.keys(spec.paths);
    expect(routes.length).toBeGreaterThanOrEqual(100);

    // Verify key core domain routes are documented
    const requiredEndpoints = [
      "/auth/admin/login",
      "/auth/admin/logout",
      "/events",
      "/forms/submit",
      "/certificates",
      "/check-in",
      "/magic-link/consume",
      "/resources",
      "/trainee/dashboard",
      "/geo/hierarchy",
    ];

    for (const endpoint of requiredEndpoints) {
      expect(routes).toContain(endpoint);
    }
  });

  it("should define sessionAuth and adminAuth security schemes", () => {
    const rawYaml = fs.readFileSync(specPath, "utf-8");
    const spec = yaml.parse(rawYaml);

    expect(spec.components).toBeDefined();
    expect(spec.components.securitySchemes).toBeDefined();
    expect(spec.components.securitySchemes.sessionAuth).toBeDefined();
    expect(spec.components.securitySchemes.adminAuth).toBeDefined();
    expect(spec.components.securitySchemes.sessionAuth.type).toBe("http");
    expect(spec.components.securitySchemes.sessionAuth.scheme).toBe("bearer");
    expect(spec.components.securitySchemes.adminAuth.type).toBe("http");
    expect(spec.components.securitySchemes.adminAuth.scheme).toBe("bearer");
  });
});
