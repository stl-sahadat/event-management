import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { AppModule } from "../../app.module";
import { PrismaService } from "../../prisma/prisma.service";
import { DeviceSessionService } from "../../trainee/device-session.service";
import { findForbiddenKeys } from "../../common/interceptors/trainee-sanitizer.interceptor";
import { ProfileService } from "../../profile/profile.service";
import * as crypto from "crypto";

describe("Secret Star Rating - Zero Leakage Security Crawl Audit", () => {
  let app: INestApplication;
  let baseUrl: string;
  let deviceSessionService: DeviceSessionService;
  let profileService: ProfileService;

  const testProfileId = "prof-secret-star-crawl-id";
  const testMobile = "+8801888888888";
  const testSessionToken = "secret-crawl-session-token-xyz";
  let stepUpToken: string;

  const mockPrisma = {
    profile: {
      findUnique: ({ where, select }: any) => {
        const raw = {
          id: testProfileId,
          name: "মাওলানা আব্দুল হক (Security Test)",
          email: "abdulhaq@assunnah.org",
          mobile: testMobile,
          category: "USER",
          status: "ACTIVE",
          total_points: 620,
          stars: 5, // Contaminated 5-star secret rating
          ratingSnapshots: [
            {
              id: "snap-1",
              stars: 5,
              pointsRolling12M: 620,
              activityBreadth: 4,
              monthlyConsistency: 8,
              period: "2026-11",
            },
          ],
          red_flag: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          last_activity_at: new Date(),
          districtId: "dist-cumilla",
          district: { id: "dist-cumilla", name: "Cumilla", nameBn: "কুমিল্লা" },
          submissions: [],
          checkIns: [],
          certificates: [],
          sessions: [],
          metadata: {
            internalNotes: "Top priority recommendation",
            rating: 5,
            stars: 5,
          },
        };

        if (select) {
          const res: any = {};
          for (const k of Object.keys(select)) {
            if (select[k]) {
              res[k] = (raw as any)[k];
            }
          }
          return Promise.resolve(res);
        }
        return Promise.resolve(raw);
      },
      findMany: () =>
        Promise.resolve([
          {
            id: testProfileId,
            name: "মাওলানা আব্দুল হক (Security Test)",
            mobile: testMobile,
            category: "USER",
            status: "ACTIVE",
            stars: 5,
            total_points: 620,
            metadata: { stars: 5, rating: 5 },
          },
        ]),
    },
    adminUser: {
      findUnique: ({ where }: any) => {
        if (where.id === "admin-no-rating-view") {
          return Promise.resolve({
            id: "admin-no-rating-view",
            role: { permissions: [{ name: "events.view" }] },
          });
        }
        if (where.id === "admin-with-rating-view") {
          return Promise.resolve({
            id: "admin-with-rating-view",
            role: { permissions: [{ name: "rating.view" }] },
          });
        }
        return Promise.resolve(null);
      },
    },
    deviceSession: {
      findUnique: ({ where }: any) => {
        const hash = crypto
          .createHash("sha256")
          .update(testSessionToken)
          .digest("hex");
        if (where.tokenHash === hash || where.token === testSessionToken) {
          return Promise.resolve({
            id: "sess-1",
            profileId: testProfileId,
            tokenHash: hash,
            deviceId: "dev-1",
            deviceName: "Pixel 8",
            ipAddress: "127.0.0.1",
            isRevoked: false,
            expiresAt: new Date(Date.now() + 86400000),
            profile: {
              id: testProfileId,
              name: "মাওলানা আব্দুল হক",
              mobile: testMobile,
              category: "USER",
              status: "ACTIVE",
              stars: 5,
              total_points: 620,
              metadata: { rating: 5, stars: 5 },
            },
          });
        }
        return Promise.resolve(null);
      },
      findMany: () => Promise.resolve([]),
      update: () => Promise.resolve({}),
    },
    auditLog: {
      create: () => Promise.resolve({}),
    },
  };

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleRef.createNestApplication();
    await app.listen(0);

    const server: any = app.getHttpServer();
    const address = server.address();
    const port = typeof address === "string" ? address : address.port;
    baseUrl = `http://127.0.0.1:${port}`;

    deviceSessionService = app.get(DeviceSessionService);
    profileService = app.get(ProfileService);
    stepUpToken = deviceSessionService.generateStepUpToken(testProfileId);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  const traineeEndpoints = [
    "/trainee/dashboard",
    "/trainee/profile",
    "/trainee/field-work",
    "/trainee/classes",
    "/trainee/trainings",
    "/trainee/notifications",
    "/trainee/certificates",
    "/trainee/export-data",
  ];

  for (const endpoint of traineeEndpoints) {
    it(`should strictly find NO star data or rating fields on ${endpoint}`, async () => {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Cookie: `trainee_session=${testSessionToken}`,
          "x-trainee-session-token": testSessionToken,
          Authorization: `Bearer ${testSessionToken}`,
          "x-step-up-token": stepUpToken,
        },
      });

      expect(res.status).toBeLessThan(500);

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const body = await res.json();
        const violations = findForbiddenKeys(body);
        expect(violations).toEqual([]);
      }
    });
  }

  it("should redact stars when exporting profiles by an admin lacking rating.view permission", async () => {
    const data = await profileService.exportProfiles(
      {},
      "admin-no-rating-view",
    );
    expect(data.length).toBeGreaterThan(0);
    for (const record of data) {
      expect((record as any).stars).toBeUndefined();
      expect((record as any).rating).toBeUndefined();
    }
  });

  it("should include stars when exporting profiles by an authorized admin having rating.view permission", async () => {
    const data = await profileService.exportProfiles(
      {},
      "admin-with-rating-view",
    );
    expect(data.length).toBeGreaterThan(0);
    expect((data[0] as any).stars).toBe(5);
  });
});
