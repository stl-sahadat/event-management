// Module: Form Submission Validation & Security Regression Suite
// Purpose: Verify schema-driven validation, size and depth limits, rate limiting (IP and mobile), invisible CAPTCHA hook, and database persistence
// Key Features: Reject unknown keys, wrong types, unallowed options, missing required, deep nesting, payload >100KB, 50-request IP burst 429, valid submission persistence

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  vi,
} from "vitest";
import * as dotenv from "dotenv";
import * as path from "path";
import { Pool } from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { BadRequestException } from "@nestjs/common";
import { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ThrottlerException } from "@nestjs/throttler";
import { FormsService } from "../forms.service";
import { FormValidationService } from "../form-validation.service";
import { ProfileService } from "../../profile/profile.service";
import { ThrottlerStorageRedisService } from "../../common/throttler/throttler-storage-redis.service";
import { RateLimitGuard } from "../../common/throttler/rate-limit.guard";
import { CaptchaService } from "../../common/captcha/captcha.service";
import { CaptchaGuard } from "../../common/captcha/captcha.guard";
import { FormSchema } from "@as-sunnah/shared";

dotenv.config({
  path: path.resolve(__dirname, "../../../../../.env"),
  override: false,
});

describe("Form Submission Validation & Security Suite", () => {
  let pool: Pool;
  let prisma: any;
  let formsService: FormsService;
  let formValidationService: FormValidationService;
  let profileService: ProfileService;

  const testEventId = "evt-validation-test-2026";
  const testFormDefId = "form-def-validation-test";
  const testFormVersionId = "form-ver-validation-test";

  const canonicalTestSchema: FormSchema = {
    fields: [
      {
        id: "fullName",
        type: "short-text",
        label: "Full Name",
        labelBn: "পূর্ণ নাম",
        required: true,
      },
      {
        id: "age",
        type: "number",
        label: "Age",
        labelBn: "বয়স",
        required: true,
      },
      {
        id: "gender",
        type: "radio",
        label: "Gender",
        labelBn: "লিঙ্গ",
        required: true,
        options: ["Male", "Female"],
      },
      {
        id: "skills",
        type: "multi-select",
        label: "Skills",
        labelBn: "দক্ষতা",
        required: false,
        options: ["Management", "Teaching", "Media", "Logistics"],
      },
      {
        id: "hasPriorExperience",
        type: "yes-no",
        label: "Has Prior Experience",
        labelBn: "পূর্ব অভিজ্ঞতা আছে কি?",
        required: true,
      },
      {
        id: "experienceDetails",
        type: "long-text",
        label: "Experience Details",
        labelBn: "অভিজ্ঞতার বিবরণ",
        required: false,
        conditionalVisibility: {
          fieldId: "hasPriorExperience",
          operator: "equals",
          value: "yes",
        },
      },
      {
        id: "district",
        type: "district-selector",
        label: "District",
        labelBn: "জেলা",
        required: false,
      },
      {
        id: "consent",
        type: "consent-checkbox",
        label: "I Agree",
        labelBn: "আমি সম্মত",
        required: true,
      },
    ],
  };

  beforeAll(async () => {
    const connectionString = process.env.DATABASE_URL;
    pool = new Pool({ connectionString });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });
    await prisma.$connect();

    const auditService = {
      log: async () => {},
      logAction: async () => {},
    } as any;

    const otpService = {
      sendOtp: async () => ({ message: "mock" }),
      verifyOtp: async () => ({ verified: true }),
    } as any;

    const notificationService = {
      send: async () => ({ message: "mock" }),
    } as any;

    profileService = new ProfileService(prisma, auditService, otpService);
    formValidationService = new FormValidationService();
    formsService = new FormsService(
      prisma,
      auditService,
      notificationService,
      profileService,
      formValidationService,
    );

    await cleanupTestData();

    // 1. Create a test event open for applications
    await prisma.event.create({
      data: {
        id: testEventId,
        title: "Validation Test Event",
        type: "SEMINAR",
        objective: "Testing schema validation and rate limiting",
        venue: "Dhaka",
        duration: "1 day",
        eligibility: "All",
        content: "Testing",
        seats: 100,
        applicationWindowStart: new Date(Date.now() - 3600000),
        applicationWindowEnd: new Date(Date.now() + 86400000 * 7),
        scheduleStart: new Date(Date.now() + 86400000 * 10),
        scheduleEnd: new Date(Date.now() + 86400000 * 11),
        instructions: "Test instructions",
        state: "APPLICATIONS_OPEN",
      },
    });

    // 2. Create form definition
    await prisma.formDefinition.create({
      data: {
        id: testFormDefId,
        title: "Validation Registration Form",
        eventId: testEventId,
      },
    });

    // 3. Create active form version with canonical schema
    await prisma.formVersion.create({
      data: {
        id: testFormVersionId,
        formDefinitionId: testFormDefId,
        version: 1,
        schema: canonicalTestSchema as any,
        isActive: true,
      },
    });
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
    await pool.end();
  });

  async function cleanupTestData() {
    try {
      await pool.query(
        `DELETE FROM "FormSubmission" WHERE "formVersionId" = $1;`,
        [testFormVersionId],
      );
      await pool.query(`DELETE FROM "FormVersion" WHERE "id" = $1;`, [
        testFormVersionId,
      ]);
      await pool.query(`DELETE FROM "FormDefinition" WHERE "id" = $1;`, [
        testFormDefId,
      ]);
      await pool.query(`DELETE FROM "Event" WHERE "id" = $1;`, [testEventId]);
      await pool.query(
        `DELETE FROM "Profile" WHERE "mobile" LIKE '+8801999%';`,
      );
    } catch {
      // ignore
    }
  }

  // --------------------------------------------------------------------------
  // 1. Request Body Size & JSON Nesting Depth Limits
  // --------------------------------------------------------------------------
  describe("Payload Limits (Size & JSON Nesting Depth)", () => {
    it("should reject oversized payload exceeding 100 KB with 400 Bad Request", async () => {
      // 110 KB string payload
      const hugeString = "A".repeat(110 * 1024);
      const hugeData = {
        fullName: "Valid Name",
        age: 25,
        gender: "Male",
        hasPriorExperience: "no",
        consent: true,
        extraData: hugeString,
      };

      try {
        await formsService.submitApplication(
          "+8801999000001",
          testEventId,
          hugeData,
        );
        expect.fail(
          "Should have thrown BadRequestException for oversized payload",
        );
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.message).toContain(
          "অনুরোধের আকার ১০০ কিলোবাইটের বেশি হতে পারে না",
        );
      }
    });

    it("should reject deeply nested JSON exceeding depth of 5 with 400 Bad Request", async () => {
      const deeplyNestedData = {
        fullName: "Valid Name",
        age: 25,
        gender: "Male",
        hasPriorExperience: "no",
        consent: true,
        level1: {
          level2: {
            level3: {
              level4: {
                level5: {
                  level6: "too deep",
                },
              },
            },
          },
        },
      };

      try {
        await formsService.submitApplication(
          "+8801999000002",
          testEventId,
          deeplyNestedData,
        );
        expect.fail(
          "Should have thrown BadRequestException for deeply nested JSON",
        );
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.message).toContain(
          "জেসন ডেটা অতিরিক্ত নেস্টেড (সর্বোচ্চ গভীরতা ৫)",
        );
      }
    });

    it("should reject circular structures cleanly as deeply nested without crashing", async () => {
      const circularData: any = {
        fullName: "Circular Name",
        age: 25,
      };
      circularData.self = circularData;

      try {
        await formsService.submitApplication(
          "+8801999000002",
          testEventId,
          circularData,
        );
        expect.fail(
          "Should have thrown BadRequestException for circular object",
        );
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.message).toContain("জেসন ডেটা অতিরিক্ত নেস্টেড");
      }
    });
  });

  // --------------------------------------------------------------------------
  // 2. Schema Validation (Unknown Keys, Missing Required, Types, Options)
  // --------------------------------------------------------------------------
  describe("FormVersion Schema Validation Rules", () => {
    it("should reject unknown keys not defined in the schema with Bangla error", async () => {
      const invalidData = {
        fullName: "Valid Name",
        age: 25,
        gender: "Male",
        hasPriorExperience: "no",
        consent: true,
        unauthorizedField1: "injection",
        maliciousKey: 123,
      };

      try {
        await formsService.submitApplication(
          "+8801999000003",
          testEventId,
          invalidData,
        );
        expect.fail("Should have rejected unknown keys");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.message).toBe("ফর্ম ডেটা অবৈধ");
        expect(resp.errors.unauthorizedField1).toContain(
          "অননুমোদিত ক্ষেত্র: unauthorizedField1",
        );
        expect(resp.errors.maliciousKey).toContain(
          "অননুমোদিত ক্ষেত্র: maliciousKey",
        );
      }
    });

    it("should reject missing required fields with Bangla error", async () => {
      const missingRequiredData = {
        gender: "Male",
        hasPriorExperience: "no",
        // fullName, age, and consent are missing
      };

      try {
        await formsService.submitApplication(
          "+8801999000004",
          testEventId,
          missingRequiredData,
        );
        expect.fail("Should have rejected missing required fields");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.errors.fullName).toBe("এই ক্ষেত্রটি পূরণ করা আবশ্যক");
        expect(resp.errors.age).toBe("এই ক্ষেত্রটি পূরণ করা আবশ্যক");
        expect(resp.errors.consent).toBe("সম্মতি প্রদান করা আবশ্যক");
      }
    });

    it("should reject wrong data types with Bangla error", async () => {
      const wrongTypeData = {
        fullName: 123456, // expected string
        age: "twenty five", // expected number
        gender: true, // expected string
        skills: "Management", // expected array
        hasPriorExperience: 999, // expected yes-no string/boolean
        consent: "yes", // expected boolean true
      };

      try {
        await formsService.submitApplication(
          "+8801999000005",
          testEventId,
          wrongTypeData,
        );
        expect.fail("Should have rejected wrong types");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.errors.fullName).toBe("মানটি অবশ্যই টেক্সট (অক্ষর) হতে হবে");
        expect(resp.errors.age).toBe("মানটি অবশ্যই একটি বৈধ সংখ্যা হতে হবে");
        expect(resp.errors.gender).toBe("মানটি অবশ্যই টেক্সট (অক্ষর) হতে হবে");
        expect(resp.errors.skills).toBe("মানটি অবশ্যই একটি তালিকা হতে হবে");
        expect(resp.errors.hasPriorExperience).toBe("হ্যাঁ অথবা না নির্বাচন করুন");
        expect(resp.errors.consent).toBe("সম্মতি প্রদান করা আবশ্যক");
      }
    });

    it("should reject option values outside allowed options with Bangla error", async () => {
      const unallowedOptionData = {
        fullName: "John Doe",
        age: 30,
        gender: "Other", // Allowed: ['Male', 'Female']
        skills: ["Teaching", "Astronautics"], // 'Astronautics' is not allowed
        hasPriorExperience: "no",
        consent: true,
      };

      try {
        await formsService.submitApplication(
          "+8801999000006",
          testEventId,
          unallowedOptionData,
        );
        expect.fail("Should have rejected options not in allowed list");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.errors.gender).toBe("অননুমোদিত অপশন নির্বাচন করা হয়েছে");
        expect(resp.errors.skills).toBe("অননুমোদিত অপশন নির্বাচন করা হয়েছে");
      }
    });

    it("should reject conditional fields that should be hidden with Bangla error", async () => {
      // experienceDetails is visible ONLY IF hasPriorExperience === 'yes'
      const hiddenFieldFilledData = {
        fullName: "Jane Doe",
        age: 28,
        gender: "Female",
        hasPriorExperience: "no", // condition not met
        experienceDetails: "I have 5 years experience", // should be hidden
        consent: true,
      };

      try {
        await formsService.submitApplication(
          "+8801999000007",
          testEventId,
          hiddenFieldFilledData,
        );
        expect.fail(
          "Should have rejected conditional field that should be hidden",
        );
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.errors.experienceDetails).toBe(
          "শর্ত পূরণ না হওয়ায় এই ক্ষেত্রটি প্রযোজ্য নয়",
        );
      }
    });

    it("should reject string fields exceeding 2,000 characters with Bangla error", async () => {
      const longString = "A".repeat(2005);
      const invalidData = {
        fullName: "Valid Name",
        age: 25,
        gender: "Male",
        hasPriorExperience: "yes",
        experienceDetails: longString,
        consent: true,
      };

      try {
        await formsService.submitApplication(
          "+8801999000008",
          testEventId,
          invalidData,
        );
        expect.fail("Should have rejected string over 2,000 characters");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.errors.experienceDetails).toBe(
          "সর্বোচ্চ ২০০০ অক্ষর অনুমোদনযোগ্য",
        );
      }
    });

    it("should reject array fields exceeding 50 items with Bangla error", async () => {
      const hugeArray = Array.from({ length: 55 }, (_, i) => `item_${i}`);
      const invalidData = {
        fullName: "Valid Name",
        age: 25,
        gender: "Male",
        skills: hugeArray,
        hasPriorExperience: "no",
        consent: true,
      };

      try {
        await formsService.submitApplication(
          "+8801999000009",
          testEventId,
          invalidData,
        );
        expect.fail("Should have rejected array over 50 items");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.statusCode).toBe(400);
        expect(resp.errors.skills).toBe("সর্বোচ্চ ৫০টি আইটেম অনুমোদনযোগ্য");
      }
    });

    it("should reject missing or empty eventId and mobile with 400 Bad Request", async () => {
      const validData = {
        fullName: "Test User",
        age: 25,
        gender: "Male",
        hasPriorExperience: "no",
        consent: true,
      };

      // Missing eventId
      try {
        await formsService.submitApplication("+8801999000010", "", validData);
        expect.fail("Should reject empty eventId");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse().message).toBe("ইভেন্ট আইডি আবশ্যক");
      }

      // Missing mobile
      try {
        await formsService.submitApplication("", testEventId, validData);
        expect.fail("Should reject empty mobile");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse().message).toBe("মোবাইল নম্বর আবশ্যক");
      }
    });

    it("should reject invalid mobile number format with 400 Bad Request", async () => {
      const validData = {
        fullName: "Test User",
        age: 25,
        gender: "Male",
        hasPriorExperience: "no",
        consent: true,
      };

      try {
        await formsService.submitApplication(
          "invalid-mobile-123",
          testEventId,
          validData,
        );
        expect.fail("Should reject invalid mobile format");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse().message).toBe("অবৈধ মোবাইল নম্বর ফরম্যাট");
      }
    });

    it("should reject non-finite numbers (Infinity, -Infinity) with Bangla error", async () => {
      const invalidData = {
        fullName: "Valid Name",
        age: Infinity,
        gender: "Male",
        hasPriorExperience: "no",
        consent: true,
      };

      try {
        await formsService.submitApplication(
          "+8801999000011",
          testEventId,
          invalidData,
        );
        expect.fail("Should reject Infinity for number field");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.errors.age).toBe("মানটি অবশ্যই একটি বৈধ সংখ্যা হতে হবে");
      }
    });

    it("should accept conditional field when dependency is satisfied via boolean true", async () => {
      const booleanConditionData = {
        fullName: "Jane Doe",
        age: 30,
        gender: "Female",
        hasPriorExperience: true, // boolean true should match 'yes' condition
        experienceDetails: "৫ বছরের শিক্ষকতার অভিজ্ঞতা",
        consent: true,
      };

      // Form validation should accept boolean true for conditionalVisibility with 'yes'
      expect(() =>
        formValidationService.validate(
          canonicalTestSchema,
          booleanConditionData,
        ),
      ).not.toThrow();
    });

    it("should reject unknown keys even when schema fields use name instead of id", async () => {
      const nameBasedSchema = {
        fields: [
          { name: "applicantName", type: "short-text", required: true },
          { name: "districtCode", type: "short-text", required: false },
        ],
      };

      const submittedWithUnknown = {
        applicantName: "Rahim",
        districtCode: "DHK",
        hackedField: "injection",
      };

      try {
        formValidationService.validate(nameBasedSchema, submittedWithUnknown);
        expect.fail("Should reject unknown key on name-based schema");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.errors.hackedField).toContain(
          "অননুমোদিত ক্ষেত্র: hackedField",
        );
      }
    });

    it("should reject multi-select fields containing non-string items", async () => {
      const invalidMultiSelect = {
        fullName: "Valid Name",
        age: 25,
        gender: "Male",
        skills: ["Teaching", 999 as any], // 999 is not a string
        hasPriorExperience: "no",
        consent: true,
      };

      try {
        await formsService.submitApplication(
          "+8801999000012",
          testEventId,
          invalidMultiSelect,
        );
        expect.fail("Should reject non-string items in multi-select");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const resp = err.getResponse();
        expect(resp.errors.skills).toBe(
          "তালিকার প্রতিটি আইটেম টেক্সট (অক্ষর) হতে হবে",
        );
      }
    });
  });

  // --------------------------------------------------------------------------
  // 3. Rate Limiting with @nestjs/throttler Backed by Redis
  // --------------------------------------------------------------------------
  describe("Rate Limiting (IP & Mobile Number)", () => {
    let rateLimitGuard: RateLimitGuard;
    let storageService: ThrottlerStorageRedisService;
    let reflector: Reflector;

    beforeEach(() => {
      reflector = new Reflector();
      storageService = new ThrottlerStorageRedisService();
      rateLimitGuard = new RateLimitGuard(
        {
          throttlers: [
            {
              name: "ip",
              ttl: 60000,
              limit: 50,
            },
            {
              name: "mobile",
              ttl: 60000,
              limit: 5,
            },
          ],
        },
        storageService,
        reflector,
      );
    });

    afterAll(async () => {
      if (storageService) {
        await storageService.onModuleDestroy();
      }
    });

    it("should reject burst of 50 requests from one IP with 429 Too Many Requests", async () => {
      const clientIp = "10.200.0.99";
      const mockReq = {
        ip: clientIp,
        headers: {},
        body: { mobile: "+8801999888777" },
      };
      const mockRes = {
        header: vi.fn(),
      };

      const createMockContext = () =>
        ({
          switchToHttp: () => ({
            getRequest: () => mockReq,
            getResponse: () => mockRes,
          }),
          getHandler: () => () => {},
          getClass: () => class TestController {},
        }) as unknown as ExecutionContext;

      await rateLimitGuard.onModuleInit();

      // First 50 requests with different mobile numbers but same IP
      for (let i = 1; i <= 50; i++) {
        mockReq.body.mobile = `+8801999000${100 + i}`;
        const canPass = await rateLimitGuard.canActivate(createMockContext());
        expect(canPass).toBe(true);
      }

      // The 51st request from the same IP must be rejected with 429 ThrottlerException
      mockReq.body.mobile = "+8801999000999";
      try {
        await rateLimitGuard.canActivate(createMockContext());
        expect.fail(
          "51st request should have been rejected with 429 Too Many Requests",
        );
      } catch (err: any) {
        expect(err).toBeInstanceOf(ThrottlerException);
        expect(err.getStatus()).toBe(429);
      }
    });

    it("should reject burst of requests exceeding limit for the same mobile number with 429", async () => {
      const mockRes = { header: vi.fn() };
      const mobileNumber = "+8801999777666";

      const createMockContext = (ip: string) =>
        ({
          switchToHttp: () => ({
            getRequest: () => ({
              ip,
              headers: {},
              body: { mobile: mobileNumber },
            }),
            getResponse: () => mockRes,
          }),
          getHandler: () => () => {},
          getClass: () => class TestController {},
        }) as unknown as ExecutionContext;

      await rateLimitGuard.onModuleInit();

      // Mobile limit is configured to 5 requests per minute
      for (let i = 1; i <= 5; i++) {
        const canPass = await rateLimitGuard.canActivate(
          createMockContext(`10.10.1.${i}`),
        );
        expect(canPass).toBe(true);
      }

      // 6th request with the same mobile (even from a new IP) must get 429
      try {
        await rateLimitGuard.canActivate(createMockContext("10.10.1.99"));
        expect.fail(
          "6th request for same mobile should have been rejected with 429",
        );
      } catch (err: any) {
        expect(err).toBeInstanceOf(ThrottlerException);
        expect(err.getStatus()).toBe(429);
      }
    });

    it("should throttle burst of requests when mobile is passed as a number", async () => {
      const mockRes = { header: vi.fn() };
      const numericMobile = 8801999777555;

      const createMockContext = (ip: string) =>
        ({
          switchToHttp: () => ({
            getRequest: () => ({
              ip,
              headers: {},
              body: { mobile: numericMobile },
            }),
            getResponse: () => mockRes,
          }),
          getHandler: () => () => {},
          getClass: () => class TestController {},
        }) as unknown as ExecutionContext;

      await rateLimitGuard.onModuleInit();

      // Mobile limit is 5
      for (let i = 1; i <= 5; i++) {
        const canPass = await rateLimitGuard.canActivate(
          createMockContext(`10.20.1.${i}`),
        );
        expect(canPass).toBe(true);
      }

      // 6th request with numeric mobile must also be blocked with 429
      try {
        await rateLimitGuard.canActivate(createMockContext("10.20.1.99"));
        expect.fail(
          "6th request with numeric mobile should have been rejected with 429",
        );
      } catch (err: any) {
        expect(err).toBeInstanceOf(ThrottlerException);
        expect(err.getStatus()).toBe(429);
      }
    });

    it("should preserve block status in memory storage even when ttl window elapses during blockDuration", async () => {
      const memStorage = new ThrottlerStorageRedisService();
      // Force memory mode by accessing private method
      const key = "test-block-preservation";
      const ttl = 100; // 100ms
      const limit = 2;
      const blockDuration = 2000; // 2s

      (memStorage as any).incrementMemory(key, ttl, limit, blockDuration);
      (memStorage as any).incrementMemory(key, ttl, limit, blockDuration);
      const blockedRecord = (memStorage as any).incrementMemory(
        key,
        ttl,
        limit,
        blockDuration,
      );
      expect(blockedRecord.isBlocked).toBe(true);

      // Wait 150ms so that expiresAt (100ms) is in the past, but blockExpiresAt (2000ms) is still active
      await new Promise((resolve) => setTimeout(resolve, 150));

      const subsequentRecord = (memStorage as any).incrementMemory(
        key,
        ttl,
        limit,
        blockDuration,
      );
      expect(subsequentRecord.isBlocked).toBe(true);
    });
  });

  // --------------------------------------------------------------------------
  // 4. Invisible CAPTCHA Hook (Turnstile / hCaptcha)
  // --------------------------------------------------------------------------
  describe("Invisible CAPTCHA Hook", () => {
    let captchaService: CaptchaService;
    let captchaGuard: CaptchaGuard;

    beforeEach(() => {
      captchaService = new CaptchaService();
      captchaGuard = new CaptchaGuard(captchaService);
      delete process.env.ENABLE_CAPTCHA;
      delete process.env.CAPTCHA_SECRET_KEY;
    });

    afterAll(() => {
      delete process.env.ENABLE_CAPTCHA;
      delete process.env.CAPTCHA_SECRET_KEY;
    });

    it("should bypass safely when ENABLE_CAPTCHA is false or unset", async () => {
      process.env.ENABLE_CAPTCHA = "false";
      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({
            body: { mobile: "+8801999123456" },
            headers: {},
          }),
        }),
      } as unknown as ExecutionContext;

      const result = await captchaGuard.canActivate(mockContext);
      expect(result).toBe(true);
    });

    it("should reject when ENABLE_CAPTCHA is true and captcha token is missing", async () => {
      process.env.ENABLE_CAPTCHA = "true";
      process.env.CAPTCHA_SECRET_KEY = "test-captcha-secret";

      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({
            body: { mobile: "+8801999123456" },
            headers: {},
          }),
        }),
      } as unknown as ExecutionContext;

      try {
        await captchaGuard.canActivate(mockContext);
        expect.fail("Should have rejected missing captcha token");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.message).toContain("ক্যাপচা যাচাইকরণ আবশ্যক");
      }
    });

    it("should reject when ENABLE_CAPTCHA is true and captcha verification fails", async () => {
      process.env.ENABLE_CAPTCHA = "true";
      process.env.CAPTCHA_SECRET_KEY = "test-captcha-secret";

      // Mock remote verify endpoint returning success: false
      const originalFetch = global.fetch;
      global.fetch = vi.fn().mockResolvedValue({
        json: async () => ({
          success: false,
          "error-codes": ["invalid-input-response"],
        }),
      } as any);

      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({
            body: { mobile: "+8801999123456", captchaToken: "invalid-token" },
            headers: {},
          }),
        }),
      } as unknown as ExecutionContext;

      try {
        await captchaGuard.canActivate(mockContext);
        expect.fail("Should have rejected failed captcha verification");
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.message).toContain("ক্যাপচা যাচাইকরণ ব্যর্থ হয়েছে");
      } finally {
        global.fetch = originalFetch;
      }
    });

    it("should accept when ENABLE_CAPTCHA is true and captcha verification succeeds", async () => {
      process.env.ENABLE_CAPTCHA = "true";
      process.env.CAPTCHA_SECRET_KEY = "test-captcha-secret";

      const originalFetch = global.fetch;
      global.fetch = vi.fn().mockResolvedValue({
        json: async () => ({ success: true }),
      } as any);

      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({
            body: {
              mobile: "+8801999123456",
              captchaToken: "valid-turnstile-token",
            },
            headers: {},
          }),
        }),
      } as unknown as ExecutionContext;

      try {
        const result = await captchaGuard.canActivate(mockContext);
        expect(result).toBe(true);
      } finally {
        global.fetch = originalFetch;
      }
    });
  });

  // --------------------------------------------------------------------------
  // 5. Valid Submission Still Works & Persists to Database
  // --------------------------------------------------------------------------
  describe("Valid Submission Persistence", () => {
    it("should accept valid submission, return confirmationNumber, and persist to database", async () => {
      const mobile = "+8801999111222";
      const validData = {
        fullName: "মুহাম্মদ আব্দুল্লাহ",
        age: 32,
        gender: "Male",
        skills: ["Management", "Teaching"],
        hasPriorExperience: "yes",
        experienceDetails: "৫ বছর যাবত মাদ্রাসায় শিক্ষকতা করছি",
        district: "Dhaka",
        consent: true,
      };

      const result = await formsService.submitApplication(
        mobile,
        testEventId,
        validData,
      );

      expect(result).toBeDefined();
      expect(result.confirmationNumber).toBeDefined();
      expect(typeof result.confirmationNumber).toBe("string");

      // Verify row persisted in database
      const dbSubmission = await prisma.formSubmission.findUnique({
        where: { id: result.confirmationNumber },
        include: { profile: true },
      });

      expect(dbSubmission).not.toBeNull();
      expect(dbSubmission.formVersionId).toBe(testFormVersionId);
      expect(dbSubmission.profile.mobile).toBe(mobile);
      expect(dbSubmission.data).toEqual(validData);
    });
  });
});
