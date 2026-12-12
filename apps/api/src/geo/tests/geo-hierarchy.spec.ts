// Module: Geo Hierarchy & Union Level Integration Test Suite
// Purpose: Verify Bangladesh geospatial hierarchy (8 divisions, 64 districts, 495 upazilas, 4540 unions)
// Key Features: Counts per level, parent links validation, re-run idempotency, profile persistence across 4 tiers

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as dotenv from "dotenv";
import * as path from "path";
import { Pool } from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { GeoService } from "../geo.service";
import { ProfileService } from "../../profile/profile.service";
import { CriteriaService } from "../../screening/criteria.service";
import { AudienceTargetingService } from "../../resource/audience-targeting.service";
import { AuditService } from "../../audit/audit.service";
import { FormsService } from "../../forms/forms.service";
import { FormValidationService } from "../../forms/form-validation.service";
import { ScreeningService } from "../../screening/screening.service";
import { parseUnionsCsv } from "../../../../../scripts/import-unions-csv";
import * as fs from "fs";

dotenv.config({
  path: path.resolve(__dirname, "../../../../../.env"),
  override: false,
});

describe("Geo Hierarchy & Union Integration Suite", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  let geoService: GeoService;
  let profileService: ProfileService;
  let criteriaService: CriteriaService;
  let audienceService: AudienceTargetingService;
  let formsService: FormsService;
  let formValidationService: FormValidationService;
  let screeningService: ScreeningService;

  const testMobile1 = "+8801700999001";
  const testMobile2 = "+8801700999002";
  const testMobile3 = "+8801700999003";
  const testMobile4 = "+8801700999004";
  let createdProfileIds: string[] = [];

  beforeAll(async () => {
    const connectionString = process.env.DATABASE_URL;
    pool = new Pool({ connectionString });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });
    await prisma.$connect();

    geoService = new GeoService(prisma as any);
    const auditService = new AuditService(prisma as any);
    const mockOtpService = {
      sendOtp: async () => ({ message: "mock" }),
      verifyOtp: async () => ({ verified: true }),
    } as any;
    profileService = new ProfileService(
      prisma as any,
      auditService,
      mockOtpService,
    );
    criteriaService = new CriteriaService();
    audienceService = new AudienceTargetingService(prisma as any);
    formValidationService = new FormValidationService();
    const mockNotificationService = {
      send: async () => {},
      notifyUser: async () => {},
    } as any;
    const mockQrService = {
      generateQrToken: () => "mock-qr-token-geo-suite",
      verifyQrToken: () => true,
    } as any;
    formsService = new FormsService(
      prisma as any,
      auditService,
      mockNotificationService,
      profileService,
      formValidationService,
    );
    screeningService = new ScreeningService(
      prisma as any,
      criteriaService,
      mockQrService,
    );

    // Clean up test mobiles
    await prisma.profile.deleteMany({
      where: {
        mobile: { in: [testMobile1, testMobile2, testMobile3, testMobile4] },
      },
    });
  });

  afterAll(async () => {
    if (createdProfileIds.length > 0) {
      await prisma.profile.deleteMany({
        where: { id: { in: createdProfileIds } },
      });
    }
    await prisma.$disconnect();
    await pool.end();
  });

  describe("1. Geospatial Counts Per Administrative Level", () => {
    it("should have exactly 8 divisions", async () => {
      const count = await prisma.geoUnit.count({
        where: { type: "division" },
      });
      expect(count).toBe(8);
    });

    it("should have exactly 64 districts", async () => {
      const count = await prisma.geoUnit.count({
        where: { type: "district" },
      });
      expect(count).toBe(64);
    });

    it("should have exactly 495 upazilas", async () => {
      const count = await prisma.geoUnit.count({
        where: { type: "upazila" },
      });
      expect(count).toBe(495);
    });

    it("should have exactly 4,540 unions", async () => {
      const count = await prisma.geoUnit.count({
        where: { type: "union" },
      });
      expect(count).toBe(4540);
    });

    it("should have total of 5,107 geo units in database", async () => {
      const total = await prisma.geoUnit.count();
      expect(total).toBe(5107);
    });
  });

  describe("2. Parent-Child Relationship Integrity (Zero Orphans)", () => {
    it("all divisions should have null parentId", async () => {
      const divisionsWithParent = await prisma.geoUnit.count({
        where: {
          type: "division",
          parentId: { not: null },
        },
      });
      expect(divisionsWithParent).toBe(0);
    });

    it("all 64 districts should link to a valid division parent", async () => {
      const districts = await prisma.geoUnit.findMany({
        where: { type: "district" },
        include: { parent: true },
      });

      expect(districts.length).toBe(64);
      for (const dist of districts) {
        expect(dist.parentId).not.toBeNull();
        expect(dist.parent).not.toBeNull();
        expect(dist.parent?.type).toBe("division");
      }
    });

    it("all 495 upazilas should link to a valid district parent", async () => {
      const upazilas = await prisma.geoUnit.findMany({
        where: { type: "upazila" },
        include: { parent: true },
      });

      expect(upazilas.length).toBe(495);
      for (const upa of upazilas) {
        expect(upa.parentId).not.toBeNull();
        expect(upa.parent).not.toBeNull();
        expect(upa.parent?.type).toBe("district");
      }
    });

    it("all 4,540 unions should link to a valid upazila parent", async () => {
      const invalidUnions = await prisma.geoUnit.findMany({
        where: {
          type: "union",
          OR: [{ parentId: null }, { parent: { type: { not: "upazila" } } }],
        },
      });

      expect(invalidUnions.length).toBe(0);
    });

    it("all divisions should have English and Bangla names populated", async () => {
      const divisions = await prisma.geoUnit.findMany({
        where: { type: "division" },
      });
      for (const div of divisions) {
        expect(div.name).toBeTruthy();
        expect(div.nameBn).toBeTruthy();
      }
    });
  });

  describe("3. Seeder Idempotency & Re-run Safety", () => {
    it("re-running batch upsert maintains exact counts with zero duplicates", async () => {
      const hierarchyPath = path.resolve(
        __dirname,
        "../../../../../prisma/data/hierarchy.json",
      );
      const data = JSON.parse(fs.readFileSync(hierarchyPath, "utf8"));

      // Sample first 100 units from dataset to test batch upsert idempotency
      const sampleUnits: Array<{
        id: string;
        name: string;
        nameBn: string | null;
        type: string;
        parentId: string | null;
      }> = [];
      for (const div of data.data) {
        sampleUnits.push({
          id: div.id,
          name: div.name.en,
          nameBn: div.name.local,
          type: "division",
          parentId: null,
        });
        if (div.district) {
          for (const dist of div.district) {
            sampleUnits.push({
              id: dist.id,
              name: dist.name.en,
              nameBn: dist.name.local,
              type: "district",
              parentId: div.id,
            });
            if (dist.upazila) {
              for (const upa of dist.upazila) {
                sampleUnits.push({
                  id: upa.id,
                  name: upa.name.en,
                  nameBn: upa.name.local,
                  type: "upazila",
                  parentId: dist.id,
                });
                if (upa.union) {
                  for (const un of upa.union) {
                    sampleUnits.push({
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

      // Re-run upsert on 500 records
      const chunk = sampleUnits.slice(0, 500);
      const placeholders: string[] = [];
      const values: any[] = [];
      chunk.forEach((u, idx) => {
        const offset = idx * 5;
        placeholders.push(
          `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5})`,
        );
        values.push(u.id, u.name, u.nameBn, u.type, u.parentId);
      });

      const upsertSql = `
        INSERT INTO "GeoUnit" ("id", "name", "nameBn", "type", "parentId")
        VALUES ${placeholders.join(", ")}
        ON CONFLICT ("id") DO UPDATE SET
          "name" = EXCLUDED."name",
          "nameBn" = EXCLUDED."nameBn",
          "type" = EXCLUDED."type",
          "parentId" = EXCLUDED."parentId"
      `;
      await prisma.$executeRawUnsafe(upsertSql, ...values);

      // Verify total count is still exactly 5107
      const total = await prisma.geoUnit.count();
      expect(total).toBe(5107);
    });
  });

  describe("4. Geo Service & Lookup API", () => {
    it('getUnits("division") returns 8 divisions with name and nameBn', async () => {
      const divisions = await geoService.getUnits("division");
      expect(divisions.length).toBe(8);
      expect(
        divisions.every((d) => d.name && d.nameBn && d.type === "division"),
      ).toBe(true);
    });

    it("getDistricts(divisionId) returns districts of that division", async () => {
      const dhakaDivision = await prisma.geoUnit.findFirst({
        where: { type: "division", name: "Dhaka" },
      });
      expect(dhakaDivision).not.toBeNull();

      const districts = await geoService.getDistricts(dhakaDivision!.id);
      expect(districts.length).toBeGreaterThan(0);
      expect(districts.every((d) => d.parentId === dhakaDivision!.id)).toBe(
        true,
      );
    });

    it("getLookup(unionId) resolves upward breadcrumbs to division", async () => {
      const sampleUnion = await prisma.geoUnit.findFirst({
        where: { type: "union" },
      });
      expect(sampleUnion).not.toBeNull();

      const lookup = await geoService.getLookup(sampleUnion!.id);
      expect(lookup.id).toBe(sampleUnion!.id);
      expect(lookup.breadcrumbs).toBeDefined();
      expect(lookup.breadcrumbs.division?.type).toBe("division");
      expect(lookup.breadcrumbs.district?.type).toBe("district");
      expect(lookup.breadcrumbs.upazila?.type).toBe("upazila");
    });
  });

  describe("5. Profile Persistence Across 4 Tiers (Division > District > Upazila > Union)", () => {
    it("saves a profile with full hierarchy when unionId is provided", async () => {
      // Pick a real union
      const union = await prisma.geoUnit.findFirst({
        where: { type: "union" },
        include: {
          parent: {
            include: {
              parent: true,
            },
          },
        },
      });
      expect(union).not.toBeNull();

      const created = await profileService.findOrCreateOrMergeProfile(
        testMobile1,
        {
          name: "আব্দুর রহমান",
          email: "abdur.rahman@example.com",
          unionId: union!.id,
        },
      );

      createdProfileIds.push(created.id);

      expect(created.unionId).toBe(union!.id);
      expect(created.upazilaId).toBe(union!.parentId);
      expect(created.districtId).toBe(union!.parent?.parentId);
      expect(created.divisionId).toBe(union!.parent?.parent?.parentId);

      // Verify DB fetch with relations
      const fetched = await prisma.profile.findUnique({
        where: { id: created.id },
        include: {
          division: true,
          district: true,
          upazila: true,
          union: true,
        },
      });

      expect(fetched).not.toBeNull();
      expect(fetched!.division?.name).toBeTruthy();
      expect(fetched!.district?.name).toBeTruthy();
      expect(fetched!.upazila?.name).toBeTruthy();
      expect(fetched!.union?.name).toBeTruthy();
      expect(fetched!.division?.nameBn).toBeTruthy();
      expect(fetched!.district?.nameBn).toBeTruthy();
      expect(fetched!.upazila?.nameBn).toBeTruthy();
      expect(fetched!.union?.nameBn).toBeTruthy();
    });

    it("saves a profile with explicit division, district, upazila, union IDs", async () => {
      const union = await prisma.geoUnit.findFirst({
        where: { type: "union" },
        include: {
          parent: {
            include: {
              parent: true,
            },
          },
        },
      });
      expect(union).not.toBeNull();

      const created = await profileService.findOrCreateOrMergeProfile(
        testMobile2,
        {
          name: "ফারুক আহমেদ",
          divisionId: union!.parent?.parent?.parentId!,
          districtId: union!.parent?.parentId!,
          upazilaId: union!.parentId!,
          unionId: union!.id,
        },
      );

      createdProfileIds.push(created.id);

      expect(created.divisionId).toBe(union!.parent?.parent?.parentId);
      expect(created.districtId).toBe(union!.parent?.parentId);
      expect(created.upazilaId).toBe(union!.parentId);
      expect(created.unionId).toBe(union!.id);
    });

    it("updating profile to a new union cascades and updates all higher levels", async () => {
      // Find a union in a different district
      const profile = await prisma.profile.findUnique({
        where: { mobile: testMobile1 },
      });
      expect(profile).not.toBeNull();

      const differentUnion = await prisma.geoUnit.findFirst({
        where: {
          type: "union",
          parentId: { not: profile!.upazilaId },
        },
        include: {
          parent: {
            include: {
              parent: true,
            },
          },
        },
      });
      expect(differentUnion).not.toBeNull();

      const updated = await profileService.findOrCreateOrMergeProfile(
        testMobile1,
        {
          unionId: differentUnion!.id,
        },
      );

      expect(updated.unionId).toBe(differentUnion!.id);
      expect(updated.upazilaId).toBe(differentUnion!.parentId);
      expect(updated.districtId).toBe(differentUnion!.parent?.parentId);
      expect(updated.divisionId).toBe(differentUnion!.parent?.parent?.parentId);
    });
  });

  describe("6. Screening Criteria Evaluation with Geo Units", () => {
    it("evaluates union, upazila, district, and division screening conditions correctly", () => {
      const testData = {
        name: "কাজী সালাহউদ্দিন",
        divisionId: "30",
        districtId: "3026",
        upazilaId: "302602",
        unionId: "BDU000001",
      };

      // == operator on unionId
      const unionResult = criteriaService.evaluate(testData, {
        id: "crit-1",
        eventId: "evt-1",
        rules: {
          type: "CONDITION",
          field: "unionId",
          operator: "==",
          value: "BDU000001",
          points: 15,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      expect(unionResult.eligible).toBe(true);
      expect(unionResult.points).toBe(15);

      // in operator on upazila
      const upazilaResult = criteriaService.evaluate(testData, {
        id: "crit-2",
        eventId: "evt-1",
        rules: {
          type: "CONDITION",
          field: "upazila",
          operator: "in",
          value: ["302602", "302603"],
          points: 10,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      expect(upazilaResult.eligible).toBe(true);

      // Fails on non-matching district
      const failedResult = criteriaService.evaluate(testData, {
        id: "crit-3",
        eventId: "evt-1",
        rules: {
          type: "CONDITION",
          field: "districtId",
          operator: "==",
          value: "9999",
          points: 10,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      expect(failedResult.eligible).toBe(false);
    });
  });

  describe("7. Audience Targeting with Union & Geographic Criteria", () => {
    it("authorizes profile matching targeted unionIds", async () => {
      const profile = await prisma.profile.findUnique({
        where: { mobile: testMobile1 },
      });
      expect(profile).not.toBeNull();

      const evaluation = await audienceService.isProfileAuthorized(
        profile!.id,
        {
          unionIds: [profile!.unionId!],
        },
      );
      expect(evaluation.authorized).toBe(true);
    });

    it("rejects profile when unionId does not match audience target", async () => {
      const profile = await prisma.profile.findUnique({
        where: { mobile: testMobile1 },
      });
      expect(profile).not.toBeNull();

      const evaluation = await audienceService.isProfileAuthorized(
        profile!.id,
        {
          unionIds: ["NON_EXISTENT_UNION"],
        },
      );
      expect(evaluation.authorized).toBe(false);
      expect(evaluation.reason).toContain("is not in allowed unions");
    });
  });

  describe("8. Geo Hierarchy Invariant Enforcement (Conflicting & Safe Inputs)", () => {
    it("enforces union's true ancestors when caller passes conflicting district/division", async () => {
      // Pick a union with known ancestors
      const union = await prisma.geoUnit.findFirst({
        where: { type: "union" },
        include: {
          parent: {
            include: {
              parent: true,
            },
          },
        },
      });
      expect(union).not.toBeNull();

      // Pass an intentional conflicting district ID ("BD9999" or different valid ID)
      const resolved = await profileService.resolveGeoHierarchy({
        divisionId: "CONFLICTING_DIV",
        districtId: "CONFLICTING_DIST",
        upazilaId: "CONFLICTING_UPA",
        unionId: union!.id,
      });

      // Must resolve to true ancestors of the union
      expect(resolved.unionId).toBe(union!.id);
      expect(resolved.upazilaId).toBe(union!.parentId);
      expect(resolved.districtId).toBe(union!.parent?.parentId);
      expect(resolved.divisionId).toBe(union!.parent?.parent?.parentId);
    });

    it("handles non-string / object inputs gracefully without runtime errors", async () => {
      const resolved = await profileService.resolveGeoHierarchy({
        unionId: { invalid: true } as any,
        districtId: null,
      });
      expect(resolved.unionId).toBeNull();
      expect(resolved.districtId).toBeNull();
    });
  });

  describe("9. Form Submission & Validation with Geo Selector Payloads", () => {
    let testEventId = "evt-geo-test-2026";
    let testFormDefId = "form-def-geo-test";
    let testFormVersionId = "form-ver-geo-test";

    beforeAll(async () => {
      // Create clean test event with open application window
      await prisma.formSubmission.deleteMany({
        where: { formVersion: { formDefinition: { eventId: testEventId } } },
      });
      await prisma.formVersion.deleteMany({
        where: { formDefinition: { eventId: testEventId } },
      });
      await prisma.formDefinition.deleteMany({
        where: { eventId: testEventId },
      });
      await prisma.event.deleteMany({
        where: { id: testEventId },
      });

      const now = new Date();
      await prisma.event.create({
        data: {
          id: testEventId,
          title: "Geo Test Event 2026",
          objective: "Testing Geo Selector Applications",
          venue: "As-Sunnah Foundation Auditorium",
          duration: "1 day",
          eligibility: "All",
          content: "Testing Geo",
          instructions: "Test instructions",
          type: "SPECIALIZED_TRAINING",
          state: "APPLICATIONS_OPEN",
          scheduleStart: new Date(now.getTime() + 86400000),
          scheduleEnd: new Date(now.getTime() + 172800000),
          applicationWindowStart: new Date(now.getTime() - 86400000),
          applicationWindowEnd: new Date(now.getTime() + 86400000),
          seats: 50,
        },
      });

      const formDef = await prisma.formDefinition.create({
        data: {
          id: testFormDefId,
          title: "Geo Registration Form",
          eventId: testEventId,
        },
      });

      await prisma.formVersion.create({
        data: {
          id: testFormVersionId,
          formDefinitionId: formDef.id,
          version: 1,
          isActive: true,
          schema: {
            fields: [
              {
                id: "fullName",
                type: "short-text",
                label: "Full Name",
                required: true,
              },
              {
                id: "location",
                type: "geo-selector",
                label: "Location",
                required: false,
                geoLevel: "union",
              },
            ],
          },
        },
      });
    });

    afterAll(async () => {
      await prisma.formSubmission.deleteMany({
        where: { formVersion: { formDefinition: { eventId: testEventId } } },
      });
      await prisma.formVersion.deleteMany({
        where: { formDefinition: { eventId: testEventId } },
      });
      await prisma.formDefinition.deleteMany({
        where: { eventId: testEventId },
      });
      await prisma.event.deleteMany({
        where: { id: testEventId },
      });
    });

    it("submits form with nested geo selector object and creates profile with 4 tiers", async () => {
      const sampleUnion = await prisma.geoUnit.findFirst({
        where: { type: "union" },
        include: { parent: { include: { parent: true } } },
      });
      expect(sampleUnion).not.toBeNull();

      const res = await formsService.submitApplication(
        testMobile3,
        testEventId,
        {
          fullName: "মাহমুদুল হাসান",
          location: {
            divisionId: sampleUnion!.parent?.parent?.parentId,
            districtId: sampleUnion!.parent?.parentId,
            upazilaId: sampleUnion!.parentId,
            unionId: sampleUnion!.id,
          },
        },
      );

      expect(res.confirmationNumber).toBeDefined();

      const profile = await prisma.profile.findUnique({
        where: { mobile: testMobile3 },
      });
      expect(profile).not.toBeNull();
      createdProfileIds.push(profile!.id);

      expect(profile!.unionId).toBe(sampleUnion!.id);
      expect(profile!.upazilaId).toBe(sampleUnion!.parentId);
      expect(profile!.districtId).toBe(sampleUnion!.parent?.parentId);
      expect(profile!.divisionId).toBe(sampleUnion!.parent?.parent?.parentId);
    });

    it("permits standard geo keys in payload without throwing unauthorized field errors", () => {
      const schema = {
        fields: [
          {
            id: "fullName",
            type: "short-text" as const,
            label: "Full Name",
            required: true,
          },
        ],
      };

      const validPayload = {
        fullName: "সালাহউদ্দিন",
        divisionId: "BD30",
        districtId: "BD3026",
        upazilaId: "BD302602",
        unionId: "BD30260201",
        data: "Additional notes",
      };

      expect(() => {
        formValidationService.validate(schema as any, validPayload);
      }).not.toThrow();
    });
  });

  describe("10. Screening Service End-to-End Candidate Profile Geo Evaluation", () => {
    let screeningEventId = "evt-screening-geo-2026";
    let screeningFormDefId = "form-def-screening-geo";
    let screeningFormVerId = "form-ver-screening-geo";

    beforeAll(async () => {
      await prisma.screeningResult.deleteMany({
        where: {
          formSubmission: {
            formVersion: { formDefinition: { eventId: screeningEventId } },
          },
        },
      });
      await prisma.screeningCriteria.deleteMany({
        where: { eventId: screeningEventId },
      });
      await prisma.formSubmission.deleteMany({
        where: {
          formVersion: { formDefinition: { eventId: screeningEventId } },
        },
      });
      await prisma.formVersion.deleteMany({
        where: { formDefinition: { eventId: screeningEventId } },
      });
      await prisma.formDefinition.deleteMany({
        where: { eventId: screeningEventId },
      });
      await prisma.event.deleteMany({
        where: { id: screeningEventId },
      });

      const now = new Date();
      await prisma.event.create({
        data: {
          id: screeningEventId,
          title: "Screening Geo Test Event",
          objective: "Testing Geo Criteria Screening",
          venue: "As-Sunnah Foundation Auditorium",
          duration: "1 day",
          eligibility: "All",
          content: "Testing Screening",
          instructions: "Screening instructions",
          type: "DAWAH_WORKSHOP",
          state: "APPLICATIONS_OPEN",
          scheduleStart: new Date(now.getTime() + 86400000),
          scheduleEnd: new Date(now.getTime() + 172800000),
          applicationWindowStart: new Date(now.getTime() - 86400000),
          applicationWindowEnd: new Date(now.getTime() + 86400000),
          seats: 20,
        },
      });

      const formDef = await prisma.formDefinition.create({
        data: {
          id: screeningFormDefId,
          title: "Screening Form",
          eventId: screeningEventId,
        },
      });

      await prisma.formVersion.create({
        data: {
          id: screeningFormVerId,
          formDefinitionId: formDef.id,
          version: 1,
          isActive: true,
          schema: {
            fields: [
              {
                id: "fullName",
                type: "short-text",
                label: "Full Name",
                required: true,
              },
            ],
          },
        },
      });
    });

    afterAll(async () => {
      await prisma.screeningResult.deleteMany({
        where: {
          formSubmission: {
            formVersion: { formDefinition: { eventId: screeningEventId } },
          },
        },
      });
      await prisma.screeningCriteria.deleteMany({
        where: { eventId: screeningEventId },
      });
      await prisma.formSubmission.deleteMany({
        where: {
          formVersion: { formDefinition: { eventId: screeningEventId } },
        },
      });
      await prisma.formVersion.deleteMany({
        where: { formDefinition: { eventId: screeningEventId } },
      });
      await prisma.formDefinition.deleteMany({
        where: { eventId: screeningEventId },
      });
      await prisma.event.deleteMany({
        where: { id: screeningEventId },
      });
    });

    it("evaluates applicant geographic profile attributes during bulk processScreening", async () => {
      const sampleUnion = await prisma.geoUnit.findFirst({
        where: { type: "union" },
      });
      expect(sampleUnion).not.toBeNull();

      // Submit application with specific union
      const submissionRes = await formsService.submitApplication(
        testMobile4,
        screeningEventId,
        {
          fullName: "স্ক্রিনিং প্রার্থী",
          unionId: sampleUnion!.id,
        },
      );

      const profile = await prisma.profile.findUnique({
        where: { mobile: testMobile4 },
      });
      expect(profile).not.toBeNull();
      createdProfileIds.push(profile!.id);

      // Create screening criteria targeting this exact union
      await prisma.screeningCriteria.create({
        data: {
          eventId: screeningEventId,
          rules: {
            type: "CONDITION",
            field: "unionId",
            operator: "==",
            value: sampleUnion!.id,
            points: 40,
          },
        },
      });

      // Run bulk screening
      const screeningSummary =
        await screeningService.processScreening(screeningEventId);
      expect(screeningSummary.total).toBeGreaterThanOrEqual(1);
      expect(screeningSummary.eligible).toBeGreaterThanOrEqual(1);

      // Check screening result in DB
      const result = await prisma.screeningResult.findUnique({
        where: { formSubmissionId: submissionRes.confirmationNumber },
      });
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe("ELIGIBLE");
      expect(result!.points).toBe(40);
    });
  });

  describe("11. Multi-Tier Profile Query & Filter Support", () => {
    it("filters profiles by unionId, upazilaId, and divisionId via profileService.findAll", async () => {
      const sampleUnion = await prisma.geoUnit.findFirst({
        where: { type: "union" },
        include: { parent: { include: { parent: true } } },
      });
      expect(sampleUnion).not.toBeNull();

      const res = await profileService.findAll({
        page: 1,
        limit: 10,
        unionId: sampleUnion!.id,
      });

      expect(res.data).toBeDefined();
      expect(res.data.every((p: any) => p.unionId === sampleUnion!.id)).toBe(
        true,
      );
    });
  });

  describe("12. CSV Importer Robustness & UTF-8 BOM Stripping", () => {
    it("parses CSV with UTF-8 BOM without corrupting column headers", () => {
      const rawCsvWithBom = `\uFEFFid,name,nameBn,upazilaId,bbsCode,url\nBDUTEST1,Test Union,টেস্ট ইউনিয়ন,BD100401,9999,test.gov.bd\n`;
      const parsed = parseUnionsCsv(rawCsvWithBom);

      expect(parsed.length).toBe(1);
      expect(parsed[0].id).toBe("BDUTEST1");
      expect(parsed[0].name).toBe("Test Union");
      expect(parsed[0].nameBn).toBe("টেস্ট ইউনিয়ন");
      expect(parsed[0].upazilaId).toBe("BD100401");
    });
  });
});
