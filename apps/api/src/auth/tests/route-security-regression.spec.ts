// Test: Route Security Regression Suite
// Purpose: Verify that all closed endpoints reject anonymous requests with 401 Unauthorized,
//          reject trainee tokens with 403 Forbidden, and allow authorized admin (or volunteer) tokens.
// Key Features: End-to-end HTTP pipeline validation covering all newly secured routes.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import * as jwt from "jsonwebtoken";
import { AppModule } from "../../app.module";

describe("Route Security Regression Suite", () => {
  let app: INestApplication;
  let baseUrl: string;

  const jwtSecret =
    process.env.JWT_SECRET ||
    "test-jwt-secret-min-32-chars-vitest-auth-testing";

  const adminToken = jwt.sign(
    {
      sub: "admin-uuid-1",
      email: "admin@assunnah.org",
      role: "admin",
      permissions: ["admin"],
    },
    jwtSecret,
    { expiresIn: "1h" },
  );

  const traineeToken = jwt.sign(
    {
      sub: "trainee-uuid-1",
      email: "trainee@example.com",
      role: "trainee",
      permissions: [],
    },
    jwtSecret,
    { expiresIn: "1h" },
  );

  const volunteerToken = jwt.sign(
    {
      sub: "volunteer-uuid-1",
      email: "volunteer@assunnah.org",
      role: "volunteer",
      permissions: ["check-in-volunteer"],
    },
    jwtSecret,
    { expiresIn: "1h" },
  );

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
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

    await app.listen(0);
    const server: any = app.getHttpServer();
    const address = server.address();
    const port = typeof address === "string" ? address : address.port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  interface RouteTestSpec {
    method: "GET" | "POST" | "PATCH" | "DELETE";
    path: string;
    body?: any;
    allowVolunteer?: boolean;
  }

  const fixedRoutes: RouteTestSpec[] = [
    // Magic Link Admin Endpoints
    {
      method: "POST",
      path: "/magic-link/generate",
      body: { profileId: "test-profile" },
    },
    {
      method: "POST",
      path: "/magic-link/revoke-all",
      body: { profileId: "test-profile" },
    },

    // Certificate Management & Templates (Admin Only)
    { method: "GET", path: "/certificates" },
    {
      method: "POST",
      path: "/certificates/bulk-issue",
      body: { eventId: "e1", templateId: "t1" },
    },
    {
      method: "POST",
      path: "/certificates/test-cert-id/reissue",
      body: { reason: "Name correction" },
    },
    {
      method: "POST",
      path: "/certificates/test-cert-id/revoke",
      body: { reason: "Revoke test" },
    },
    { method: "GET", path: "/certificates/templates" },
    {
      method: "POST",
      path: "/certificates/templates",
      body: { name: "New Template" },
    },
    { method: "GET", path: "/certificates/templates/tmpl-1" },
    {
      method: "PATCH",
      path: "/certificates/templates/tmpl-1",
      body: { name: "Updated" },
    },
    { method: "DELETE", path: "/certificates/templates/tmpl-1" },

    // Notice Admin Creation
    {
      method: "POST",
      path: "/notices",
      body: { title: "Admin Notice", content: "Notice body" },
    },

    // Check-in Admin Completion & Backfill Endpoints
    { method: "POST", path: "/check-in/event-1/complete", body: {} },
    {
      method: "POST",
      path: "/check-in/event-1/participants/prof-1/complete",
      body: {},
    },
    { method: "POST", path: "/check-in/backfill", body: {} },
    { method: "POST", path: "/checkin/backfill", body: {} },

    // Check-in Volunteer Scan & Sync Endpoints (Admin + check-in-volunteer permission)
    {
      method: "POST",
      path: "/check-in",
      body: { code: "test-code" },
      allowVolunteer: true,
    },
    { method: "POST", path: "/check-in/sync", body: [], allowVolunteer: true },
    { method: "GET", path: "/check-in/stats/event-1", allowVolunteer: true },

    // Resource Management & Uploads (Admin Only)
    {
      method: "POST",
      path: "/resources/upload/initiate",
      body: { fileName: "doc.pdf", fileSize: 100, totalChunks: 1 },
    },
    {
      method: "POST",
      path: "/resources/upload/chunk",
      body: { uploadId: "u1", chunkIndex: 0, chunkData: "dGVzdA==" },
    },
    {
      method: "POST",
      path: "/resources/upload/complete",
      body: { uploadId: "u1" },
    },
    { method: "POST", path: "/resources", body: { title: "Admin Guide" } },
    {
      method: "POST",
      path: "/resources/khutba/assign",
      body: { khutbaDate: "2026-12-01", resourceId: "r1" },
    },
    { method: "POST", path: "/resources/khutba/release-cron", body: {} },
    { method: "POST", path: "/resources/res-1/publish" },
    { method: "POST", path: "/resources/res-1/scan" },
    { method: "GET", path: "/resources/res-1/analytics" },

    // Notification Admin Endpoints (Admin Only)
    {
      method: "POST",
      path: "/notification/estimate",
      body: { text: "test message", recipientCount: 10 },
    },
    { method: "GET", path: "/notification/balance" },
    {
      method: "POST",
      path: "/notification/sms/bulk",
      body: { recipients: ["01700000000"], text: "test" },
    },
  ];

  for (const route of fixedRoutes) {
    describe(`${route.method} ${route.path}`, () => {
      it("should reject anonymous requests with 401 Unauthorized", async () => {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        const res = await fetch(`${baseUrl}${route.path}`, {
          method: route.method,
          headers,
          body:
            route.method !== "GET" && route.body
              ? JSON.stringify(route.body)
              : undefined,
        });

        expect(res.status).toBe(401);
      });

      it("should reject trainee token with 403 Forbidden", async () => {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${traineeToken}`,
        };
        const res = await fetch(`${baseUrl}${route.path}`, {
          method: route.method,
          headers,
          body:
            route.method !== "GET" && route.body
              ? JSON.stringify(route.body)
              : undefined,
        });

        expect(res.status).toBe(403);
      });

      it("should NOT reject admin token with 401 or 403", async () => {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        };
        const res = await fetch(`${baseUrl}${route.path}`, {
          method: route.method,
          headers,
          body:
            route.method !== "GET" && route.body
              ? JSON.stringify(route.body)
              : undefined,
        });

        // Must pass authentication and authorization checks (not 401 or 403)
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      });

      if (route.allowVolunteer) {
        it("should allow volunteer with check-in-volunteer permission (not 401 or 403)", async () => {
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
            Authorization: `Bearer ${volunteerToken}`,
          };
          const res = await fetch(`${baseUrl}${route.path}`, {
            method: route.method,
            headers,
            body:
              route.method !== "GET" && route.body
                ? JSON.stringify(route.body)
                : undefined,
          });

          expect(res.status).not.toBe(401);
          expect(res.status).not.toBe(403);
        });
      }
    });
  }

  describe("Public Endpoints Accessibility", () => {
    it("should keep GET /certificates/verify/:number public (not 401 or 403)", async () => {
      const res = await fetch(
        `${baseUrl}/certificates/verify/ASF-NON-EXISTENT`,
      );
      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });

    it("should keep GET /events public (not 401 or 403)", async () => {
      const res = await fetch(`${baseUrl}/events`);
      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });

    it("should keep GET /notices public (not 401 or 403)", async () => {
      const res = await fetch(`${baseUrl}/notices`);
      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  });

  describe("Check-in Volunteer Session & TOTP Onboarding", () => {
    it("should allow check-in-volunteer on GET /auth/admin/me, GET /auth/admin/totp/setup, and POST /auth/admin/change-password", async () => {
      const meRes = await fetch(`${baseUrl}/auth/admin/me`, {
        headers: { Authorization: `Bearer ${volunteerToken}` },
      });
      expect(meRes.status).toBe(200);

      const totpRes = await fetch(`${baseUrl}/auth/admin/totp/setup`, {
        headers: { Authorization: `Bearer ${volunteerToken}` },
      });
      expect(totpRes.status).not.toBe(403);

      const pwdRes = await fetch(`${baseUrl}/auth/admin/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${volunteerToken}`,
        },
        body: JSON.stringify({
          currentPassword: "old",
          newPassword: "NewStrongPassword123!",
        }),
      });
      expect(pwdRes.status).not.toBe(403);
    });
  });
});
