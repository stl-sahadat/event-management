// Module: Form Submission Concurrency Regression Suite
// Purpose: Verify database unique constraint enforcement and 409 Conflict handling under high concurrency
// Key Features: 20 parallel submissions race test, zero duplicate rows, idempotent 409 with applicationNumber

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import * as dotenv from "dotenv";
import * as path from "path";
import { Pool } from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { ConflictException } from "@nestjs/common";
import { FormsService } from "../forms.service";
import { ProfileService } from "../../profile/profile.service";
import { deduplicateFormSubmissions } from "../../../../../scripts/deduplicate-form-submissions";

// Ensure working connection string from workspace root .env
dotenv.config({
  path: path.resolve(__dirname, "../../../../../.env"),
  override: false,
});

describe("Form Submission Concurrency Suite", () => {
  let pool: Pool;
  let prisma: any;
  let formsService: FormsService;
  let profileService: ProfileService;

  const testEventId = "evt-form-concurrency-test";
  const testFormDefId = "form-def-concurrency-test";
  const testFormVersionId = "form-ver-concurrency-test";
  let createdEventId: string;
  let createdFormVersionId: string;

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
      send: async () => ({ message: "mock sent" }),
    } as any;

    profileService = new ProfileService(prisma, auditService, otpService);
    formsService = new FormsService(
      prisma,
      auditService,
      notificationService,
      profileService,
    );

    await cleanupTestData();

    // 1. Create a test event with APPLICATIONS_OPEN
    const event = await prisma.event.create({
      data: {
        id: testEventId,
        title: "Concurrency Test Event",
        type: "CONFERENCE",
        objective: "Testing parallel form submissions",
        venue: "Auditorium",
        duration: "1 day",
        eligibility: "Open",
        content: "Form concurrency stress test",
        seats: 500,
        applicationWindowStart: new Date(Date.now() - 3600000), // 1 hour ago
        applicationWindowEnd: new Date(Date.now() + 86400000 * 7), // 7 days from now
        scheduleStart: new Date(Date.now() + 86400000 * 10),
        scheduleEnd: new Date(Date.now() + 86400000 * 11),
        instructions: "Submit only once",
        state: "APPLICATIONS_OPEN",
      },
    });
    createdEventId = event.id;

    // 2. Create form definition
    const formDef = await prisma.formDefinition.create({
      data: {
        id: testFormDefId,
        title: "Concurrency Registration Form",
        eventId: createdEventId,
      },
    });

    // 3. Create active form version
    const formVersion = await prisma.formVersion.create({
      data: {
        id: testFormVersionId,
        formDefinitionId: formDef.id,
        version: 1,
        schema: {
          fields: [
            { name: "name", type: "text", required: true },
            { name: "districtId", type: "text", required: false },
            { name: "occupation", type: "text", required: false },
            { name: "submissionAttempt", type: "number", required: false },
            { name: "round", type: "number", required: false },
            { name: "idx", type: "number", required: false },
          ],
        },
        isActive: true,
      },
    });
    createdFormVersionId = formVersion.id;
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
    await pool.end();
  });

  async function cleanupTestData() {
    try {
      await pool.query(
        `DELETE FROM "ApplicantNote" WHERE "submissionId" IN (SELECT id FROM "FormSubmission" WHERE "formVersionId" = $1);`,
        [testFormVersionId],
      );
      await pool.query(
        `DELETE FROM "ScreeningResult" WHERE "formSubmissionId" IN (SELECT id FROM "FormSubmission" WHERE "formVersionId" = $1);`,
        [testFormVersionId],
      );
      await pool.query(
        `DELETE FROM "EventInvitation" WHERE "submissionId" IN (SELECT id FROM "FormSubmission" WHERE "formVersionId" = $1);`,
        [testFormVersionId],
      );
      await pool.query(
        `DELETE FROM "FormSubmission" WHERE "formVersionId" = $1;`,
        [testFormVersionId],
      );
      await pool.query(
        `DELETE FROM "SupersededFormSubmission" WHERE "formVersionId" = $1;`,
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
        `DELETE FROM "Profile" WHERE "mobile" LIKE '+8801799%';`,
      );
    } catch {
      // Ignore cleanup errors
    } finally {
      try {
        await pool.query(
          `CREATE UNIQUE INDEX IF NOT EXISTS "FormSubmission_formVersionId_profileId_key" ON "public"."FormSubmission" ("formVersionId", "profileId");`,
        );
      } catch {
        // ignore
      }
    }
  }

  it("should fire 20 parallel submissions for the same mobile and form: exactly 1 succeeds, 19 receive 409 Conflict", async () => {
    const mobile = "+8801799000001";
    const submissionData = {
      name: "Concurrent Applicant 1",
      districtId: "BD1006",
      occupation: "Developer",
    };

    // Fire 20 parallel requests simultaneously
    const requests = Array.from({ length: 20 }, (_, index) =>
      formsService.submitApplication(mobile, createdEventId, {
        ...submissionData,
        submissionAttempt: index + 1,
      }),
    );

    const results = await Promise.allSettled(requests);

    const fulfilled = results.filter(
      (r) => r.status === "fulfilled",
    ) as PromiseFulfilledResult<{ confirmationNumber: string }>[];
    const rejected = results.filter(
      (r) => r.status === "rejected",
    ) as PromiseRejectedResult[];

    // 1. Assert exactly 1 succeeds (201 Created)
    expect(fulfilled).toHaveLength(1);
    const winningConfirmationNumber = fulfilled[0].value.confirmationNumber;
    expect(winningConfirmationNumber).toBeDefined();
    expect(typeof winningConfirmationNumber).toBe("string");

    // 2. Assert remaining 19 fail with 409 ConflictException
    expect(rejected).toHaveLength(19);

    for (const rej of rejected) {
      const err = rej.reason;
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.getStatus()).toBe(409);

      const resp = err.getResponse();
      expect(resp.statusCode).toBe(409);
      expect(resp.message).toBe(
        "Already applied for this event / form version",
      );
      expect(resp.applicationNumber).toBe(winningConfirmationNumber);
      expect(resp.submittedAt).toBeDefined();
    }

    // 3. Verify exactly 1 database row exists in FormSubmission
    const profile = await prisma.profile.findUnique({ where: { mobile } });
    expect(profile).toBeDefined();

    const dbSubmissions = await prisma.formSubmission.findMany({
      where: {
        formVersionId: createdFormVersionId,
        profileId: profile.id,
      },
    });

    expect(dbSubmissions).toHaveLength(1);
    expect(dbSubmissions[0].id).toBe(winningConfirmationNumber);
  });

  it("should reliably handle 10 consecutive concurrency runs (20 parallel requests each) with zero flakiness", async () => {
    for (let round = 1; round <= 10; round++) {
      const mobile = `+88017991000${round.toString().padStart(2, "0")}`;
      const payload = {
        name: `Concur Round ${round} User`,
        round,
      };

      // 20 parallel submissions in this round
      const promises = Array.from({ length: 20 }, (_, idx) =>
        formsService.submitApplication(mobile, createdEventId, {
          ...payload,
          idx,
        }),
      );

      const results = await Promise.allSettled(promises);
      const fulfilled = results.filter(
        (r) => r.status === "fulfilled",
      ) as PromiseFulfilledResult<{ confirmationNumber: string }>[];
      const rejected = results.filter(
        (r) => r.status === "rejected",
      ) as PromiseRejectedResult[];

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(19);

      const winningId = fulfilled[0].value.confirmationNumber;
      for (const rej of rejected) {
        expect(rej.reason).toBeInstanceOf(ConflictException);
        const resp = rej.reason.getResponse();
        expect(resp.statusCode).toBe(409);
        expect(resp.applicationNumber).toBe(winningId);
      }

      // Check DB count for this profile
      const prof = await prisma.profile.findUnique({ where: { mobile } });
      const rowCount = await prisma.formSubmission.count({
        where: {
          formVersionId: createdFormVersionId,
          profileId: prof.id,
        },
      });
      expect(rowCount).toBe(1);
    }
  });

  it("should verify deduplication script archives duplicates to SupersededFormSubmission and preserves earliest row", async () => {
    // 1. Temporarily drop unique index on FormSubmission to inject artificial duplicates for testing
    await pool.query(
      `DROP INDEX IF EXISTS "public"."FormSubmission_formVersionId_profileId_key";`,
    );

    try {
      const mobile = "+8801799999999";
      const profile = await profileService.findOrCreateOrMergeProfile(mobile, {
        name: "Dup Profile",
      });

      const time1 = new Date("2026-11-20T10:00:00Z");
      const time2 = new Date("2026-11-20T10:01:00Z");
      const time3 = new Date("2026-11-20T10:02:00Z");

      // Insert 3 duplicate submissions for the same (formVersionId, profileId)
      await pool.query(
        `INSERT INTO "FormSubmission" ("id", "formVersionId", "profileId", "data", "createdAt")
         VALUES 
           ('sub-dup-early', $1, $2, '{"order": 1}', $3),
           ('sub-dup-mid', $1, $2, '{"order": 2}', $4),
           ('sub-dup-late', $1, $2, '{"order": 3}', $5);`,
        [createdFormVersionId, profile.id, time1, time2, time3],
      );

      // Add related records on duplicates to verify foreign key repointing
      await pool.query(
        `INSERT INTO "ApplicantNote" ("id", "submissionId", "authorName", "authorId", "note")
         VALUES ('note-mid', 'sub-dup-mid', 'Admin Reviewer', 'admin-1', 'Review note on duplicate');`,
      );

      await pool.query(
        `INSERT INTO "ScreeningResult" ("id", "formSubmissionId", "outcome", "reasonCode", "rank", "points", "createdAt", "updatedAt")
         VALUES ('screening-late', 'sub-dup-late', 'ELIGIBLE', 'ALL_RULES_PASSED', 1, 95, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
      );

      await pool.query(
        `INSERT INTO "EventInvitation" ("id", "submissionId", "eventId", "status", "qrToken", "qrExpiry", "createdAt", "updatedAt")
         VALUES ('invitation-late', 'sub-dup-late', $1, 'INVITED', 'qr-token-late-12345', $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
        [createdEventId, new Date(Date.now() + 86400000 * 5)],
      );

      // 2. Run deduplication script
      const logs: string[] = [];
      const result = await deduplicateFormSubmissions(pool, {
        logger: (msg) => logs.push(msg),
      });

      expect(result.duplicateGroupsCount).toBeGreaterThanOrEqual(1);
      expect(result.totalDuplicatesFound).toBeGreaterThanOrEqual(2);
      expect(result.supersededCount).toBeGreaterThanOrEqual(2);

      // 3. Verify earliest submission remains in FormSubmission
      const remainingSubs = await pool.query(
        `SELECT "id", "createdAt" FROM "FormSubmission" WHERE "formVersionId" = $1 AND "profileId" = $2;`,
        [createdFormVersionId, profile.id],
      );
      expect(remainingSubs.rows).toHaveLength(1);
      expect(remainingSubs.rows[0].id).toBe("sub-dup-early");

      // 4. Verify superseded submissions were moved to SupersededFormSubmission
      const archivedSubs = await pool.query(
        `SELECT "id", "originalSubmissionId", "reason" FROM "SupersededFormSubmission" 
         WHERE "formVersionId" = $1 AND "profileId" = $2 ORDER BY "createdAt" ASC;`,
        [createdFormVersionId, profile.id],
      );
      expect(archivedSubs.rows).toHaveLength(2);
      expect(archivedSubs.rows.map((r: any) => r.originalSubmissionId)).toEqual(
        ["sub-dup-mid", "sub-dup-late"],
      );

      // 5. Verify related records were cleanly repointed to the kept submission
      const repointedNote = await pool.query(
        `SELECT "id", "submissionId" FROM "ApplicantNote" WHERE "id" = 'note-mid';`,
      );
      expect(repointedNote.rows[0].submissionId).toBe("sub-dup-early");

      const repointedScreening = await pool.query(
        `SELECT "id", "formSubmissionId" FROM "ScreeningResult" WHERE "id" = 'screening-late';`,
      );
      expect(repointedScreening.rows[0].formSubmissionId).toBe("sub-dup-early");

      const repointedInv = await pool.query(
        `SELECT "id", "submissionId" FROM "EventInvitation" WHERE "id" = 'invitation-late';`,
      );
      expect(repointedInv.rows[0].submissionId).toBe("sub-dup-early");
    } finally {
      // 6. Restore unique index and verify it can now be created cleanly without duplicate error
      await pool.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS "FormSubmission_formVersionId_profileId_key" ON "public"."FormSubmission" ("formVersionId", "profileId");`,
      );
    }
  });

  it("should verify migration.sql and rollback.sql reversibility cleanly drops and restores unique index", async () => {
    const fs = await import("fs");
    const migrationDir = fs.existsSync(
      path.resolve(
        __dirname,
        "../../../../../prisma/migrations_archive/20261121080000_form_submission_unique_version_profile",
      ),
    )
      ? path.resolve(
          __dirname,
          "../../../../../prisma/migrations_archive/20261121080000_form_submission_unique_version_profile",
        )
      : path.resolve(
          __dirname,
          "../../../../../prisma/migrations/20261121080000_form_submission_unique_version_profile",
        );
    const rollbackSql = fs.readFileSync(
      path.resolve(migrationDir, "rollback.sql"),
      "utf8",
    );
    const migrationSql = fs.readFileSync(
      path.resolve(migrationDir, "migration.sql"),
      "utf8",
    );

    try {
      // 1. Execute rollback.sql
      await pool.query(rollbackSql);

      // Verify index is removed
      const checkAfterRollback = await pool.query(`
        SELECT indexname FROM pg_indexes 
        WHERE tablename = 'FormSubmission' AND indexname = 'FormSubmission_formVersionId_profileId_key';
      `);
      expect(checkAfterRollback.rows).toHaveLength(0);

      // 2. Re-apply migration.sql
      await pool.query(migrationSql);

      // Verify index is restored
      const checkAfterMigration = await pool.query(`
        SELECT indexname FROM pg_indexes 
        WHERE tablename = 'FormSubmission' AND indexname = 'FormSubmission_formVersionId_profileId_key';
      `);
      expect(checkAfterMigration.rows).toHaveLength(1);
    } finally {
      await pool.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS "FormSubmission_formVersionId_profileId_key" ON "public"."FormSubmission" ("formVersionId", "profileId");`,
      );
    }
  });
});
