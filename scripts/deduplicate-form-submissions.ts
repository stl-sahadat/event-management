import { Pool, PoolClient } from "pg";
import * as dotenv from "dotenv";
import * as path from "path";

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, "../.env"), override: false });

export interface DeduplicationResult {
  totalSubmissions: number;
  duplicateGroupsCount: number;
  totalDuplicatesFound: number;
  supersededCount: number;
  details: Array<{
    formVersionId: string;
    profileId: string;
    keptSubmissionId: string;
    supersededSubmissionIds: string[];
  }>;
}

export async function deduplicateFormSubmissions(
  poolOrClient: Pool | PoolClient,
  options: { dryRun?: boolean; logger?: (msg: string) => void } = {},
): Promise<DeduplicationResult> {
  const log = options.logger || console.log;
  const isDryRun = !!options.dryRun;

  const isPool =
    "connect" in poolOrClient &&
    typeof (poolOrClient as any).connect === "function";
  const client: PoolClient = isPool
    ? await (poolOrClient as Pool).connect()
    : (poolOrClient as PoolClient);

  try {
    if (!isDryRun) {
      await client.query("BEGIN");
    }

    // 1. Ensure the archive table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS "SupersededFormSubmission" (
        "id" text NOT NULL PRIMARY KEY,
        "originalSubmissionId" text NOT NULL,
        "formVersionId" text NOT NULL,
        "profileId" text NOT NULL,
        "data" jsonb NOT NULL,
        "createdAt" timestamp(3) NOT NULL,
        "supersededAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "reason" text NOT NULL DEFAULT 'DUPLICATE_SUBMISSION'
      );
      CREATE INDEX IF NOT EXISTS "SupersededFormSubmission_version_profile_idx"
        ON "SupersededFormSubmission"("formVersionId", "profileId");
    `);

    // 2. Count total submissions
    const totalRes = await client.query(
      'SELECT count(*)::int as count FROM "FormSubmission";',
    );
    const totalSubmissions = totalRes.rows[0]?.count || 0;

    // 3. Find duplicate (formVersionId, profileId) groups
    const dupGroupsRes = await client.query(`
      SELECT "formVersionId", "profileId", count(*)::int as count
      FROM "FormSubmission"
      GROUP BY "formVersionId", "profileId"
      HAVING count(*) > 1;
    `);

    const duplicateGroups = dupGroupsRes.rows;
    const duplicateGroupsCount = duplicateGroups.length;
    let totalDuplicatesFound = 0;
    let supersededCount = 0;
    const details: DeduplicationResult["details"] = [];

    log(
      `[Deduplication] Scanned ${totalSubmissions} total FormSubmission rows.`,
    );
    log(
      `[Deduplication] Found ${duplicateGroupsCount} duplicate (formVersionId, profileId) groups.`,
    );

    for (const group of duplicateGroups) {
      const { formVersionId, profileId, count } = group;
      totalDuplicatesFound += count - 1;

      // Fetch all submissions in this group, earliest first
      const subsRes = await client.query(
        `SELECT "id", "formVersionId", "profileId", "data", "createdAt"
       FROM "FormSubmission"
       WHERE "formVersionId" = $1 AND "profileId" = $2
       ORDER BY "createdAt" ASC, "id" ASC;`,
        [formVersionId, profileId],
      );

      const submissions = subsRes.rows;
      const kept = submissions[0];
      const toSupersede = submissions.slice(1);
      const supersededIds: string[] = [];

      log(
        `[Group] formVersionId=${formVersionId}, profileId=${profileId}: keeping earliest submission id=${kept.id} (created: ${kept.createdAt.toISOString()})`,
      );

      for (const dup of toSupersede) {
        log(
          `  -> Superseding duplicate submission id=${dup.id} (created: ${dup.createdAt.toISOString()})`,
        );
        supersededIds.push(dup.id);

        if (!isDryRun) {
          // Re-point or handle foreign keys if any exist
          // 1. ApplicantNote: point to kept submission
          await client.query(
            `UPDATE "ApplicantNote" SET "submissionId" = $1 WHERE "submissionId" = $2;`,
            [kept.id, dup.id],
          );

          // 2. ScreeningResult: if kept doesn't have one, re-point, otherwise delete dup's
          const keptScreening = await client.query(
            `SELECT "id" FROM "ScreeningResult" WHERE "formSubmissionId" = $1;`,
            [kept.id],
          );
          if (keptScreening.rowCount === 0) {
            await client.query(
              `UPDATE "ScreeningResult" SET "formSubmissionId" = $1 WHERE "formSubmissionId" = $2;`,
              [kept.id, dup.id],
            );
          } else {
            await client.query(
              `DELETE FROM "ScreeningResult" WHERE "formSubmissionId" = $1;`,
              [dup.id],
            );
          }

          // 3. EventInvitation: if kept doesn't have one, re-point, otherwise delete dup's
          const keptInv = await client.query(
            `SELECT "id" FROM "EventInvitation" WHERE "submissionId" = $1;`,
            [kept.id],
          );
          if (keptInv.rowCount === 0) {
            await client.query(
              `UPDATE "EventInvitation" SET "submissionId" = $1 WHERE "submissionId" = $2;`,
              [kept.id, dup.id],
            );
          } else {
            await client.query(
              `DELETE FROM "EventInvitation" WHERE "submissionId" = $1;`,
              [dup.id],
            );
          }

          // 4. Archive into SupersededFormSubmission
          const archiveId = `superseded_${dup.id}`;
          const serializedData =
            typeof dup.data === "string"
              ? dup.data
              : JSON.stringify(dup.data ?? {});
          await client.query(
            `INSERT INTO "SupersededFormSubmission" ("id", "originalSubmissionId", "formVersionId", "profileId", "data", "createdAt", "supersededAt", "reason")
           VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP, 'DUPLICATE_SUBMISSION')
           ON CONFLICT ("id") DO NOTHING;`,
            [
              archiveId,
              dup.id,
              dup.formVersionId,
              dup.profileId,
              serializedData,
              dup.createdAt,
            ],
          );

          // 5. Delete from FormSubmission so unique constraint can be applied cleanly
          await client.query(`DELETE FROM "FormSubmission" WHERE "id" = $1;`, [
            dup.id,
          ]);

          supersededCount++;
        } else {
          supersededCount++;
        }
      }

      details.push({
        formVersionId,
        profileId,
        keptSubmissionId: kept.id,
        supersededSubmissionIds: supersededIds,
      });
    }

    if (!isDryRun) {
      await client.query("COMMIT");
    }

    log(`[Deduplication Summary]`);
    log(`  - Total submissions scanned: ${totalSubmissions}`);
    log(`  - Duplicate groups identified: ${duplicateGroupsCount}`);
    log(`  - Duplicate rows found: ${totalDuplicatesFound}`);
    log(
      `  - Rows superseded / moved to archive: ${supersededCount} (${isDryRun ? "DRY RUN" : "COMMITTED"})`,
    );

    return {
      totalSubmissions,
      duplicateGroupsCount,
      totalDuplicatesFound,
      supersededCount,
      details,
    };
  } catch (error) {
    if (!isDryRun) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // ignore rollback errors
      }
    }
    throw error;
  } finally {
    if (isPool) {
      client.release();
    }
  }
}

// CLI execution
if (require.main === module) {
  const isDryRun = process.argv.includes("--dry-run");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  (async () => {
    try {
      console.log(
        `Starting FormSubmission deduplication (dryRun=${isDryRun})...`,
      );
      const result = await deduplicateFormSubmissions(pool, {
        dryRun: isDryRun,
      });
      console.log("\n--- DEDUPLICATION COMPLETE ---");
      console.log(JSON.stringify(result, null, 2));
    } catch (err) {
      console.error("Deduplication failed with error:", err);
      process.exitCode = 1;
    } finally {
      await pool.end();
    }
  })();
}
