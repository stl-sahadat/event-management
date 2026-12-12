# Production Data Migration Rollback Plan

**Project:** As-Sunnah Foundation Event & Trainee Management Platform  
**Target Architecture:** Multi-tier Node.js / NestJS / Prisma 7 / PostgreSQL 16 / Redis 7  
**Module:** `ProductionDataService` & CLI `prepare-production-data.ts`  
**Revision:** 1.0 (Production Cutover Ready)

---

## 1. Overview & Strategy

This rollback plan specifies the automated and manual fail-safe recovery procedures if an imported batch of trainees, historical participation records, or pilot onboarding broadcasts needs to be reverted during production preparation or cutover.

Every imported entity is immutably tagged with an `importBatchId` (format: `batch_<timestamp>_<hex>`) in its `metadata` JSON field. This enables **isolated atomic purge**:

- **Targeted:** Only records created in the faulty batch are affected.
- **Non-Destructive to Pre-Existing Data:** Trainees, certificates, or check-ins established in previous events or baseline seeds are completely untouched.

---

## 2. Automated Rollback (Level 1 - Preferred)

### 2.1 Using the CLI Command

To atomically rollback a specific batch via the command line:

```bash
# Execute batch rollback with explicit batch ID
npm run data:rollback -- <batchId>

# Or directly with ts-node
npx ts-node scripts/prepare-production-data.ts --rollback batch_1795410143379_e8ee0c
```

### 2.2 Using the Super Admin API Endpoint

Super Admins can trigger rollback through the authenticated API:

```bash
POST /admin/production-data/rollback
Authorization: Bearer <SUPER_ADMIN_JWT>
Content-Type: application/json

{
  "batchId": "batch_1795410143379_e8ee0c",
  "confirm": true
}
```

**Expected JSON Response:**

```json
{
  "batchId": "batch_1795410143379_e8ee0c",
  "success": true,
  "executedAt": "2026-11-23T05:02:15.219Z",
  "deletedProfiles": 126,
  "deletedCertificates": 180,
  "deletedCheckIns": 180,
  "deletedFormSubmissions": 180,
  "deletedMagicLinks": 0
}
```

---

## 3. Manual SQL Rollback Runbook (Level 2 - Direct DB Intervention)

If the application server is unreachable or offline, database administrators can execute the following cascading SQL transaction directly in `psql`:

```sql
BEGIN;

-- 1. Identify target batch ID
\set target_batch 'batch_1795410143379_e8ee0c'

-- 2. Create temporary table of batch profile IDs
CREATE TEMP TABLE temp_batch_profiles AS
SELECT id FROM "Profile"
WHERE (metadata->>'importBatchId') = :'target_batch';

-- 3. Delete Certificates created for these profiles or matching the batch ID
DELETE FROM "Certificate"
WHERE "profileId" IN (SELECT id FROM temp_batch_profiles)
   OR (metadata->>'importBatchId') = :'target_batch';

-- 4. Delete Check-in attendance records for these profiles
DELETE FROM "CheckIn"
WHERE "profileId" IN (SELECT id FROM temp_batch_profiles);

-- 5. Delete Form Submissions for these profiles
DELETE FROM "FormSubmission"
WHERE "profileId" IN (SELECT id FROM temp_batch_profiles);

-- 6. Delete generated Magic Links
DELETE FROM "MagicLink"
WHERE "profileId" IN (SELECT id FROM temp_batch_profiles);

-- 7. Delete the newly created Profiles
DELETE FROM "Profile"
WHERE id IN (SELECT id FROM temp_batch_profiles);

-- 8. Clean up merged records metadata if needed (optional)
UPDATE "Profile"
SET metadata = metadata - 'lastMergedAt'
WHERE (metadata->>'importBatchId') = :'target_batch';

-- 9. Log Audit Entry
INSERT INTO "AuditLog" ("id", "adminId", "action", "details", "createdAt")
VALUES (
  gen_random_uuid()::text,
  '00000000-0000-0000-0000-000000000000',
  'MANUAL_SQL_ROLLBACK',
  json_build_object('batchId', :'target_batch', 'status', 'SUCCESS'),
  NOW()
);

COMMIT;
```

---

## 4. Point-In-Time Recovery (PITR) Protocol (Level 3 - Catastrophic Failure)

If database corruption or irreversible truncation occurs:

1. **Locate latest pre-migration encrypted backup:**
   ```bash
   ls -la /backups/db/as_sunnah_backup_*.sql.enc
   ```
2. **Decrypt backup with OpenSSL:**
   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 \
     -in /backups/db/as_sunnah_backup_pre_migration.sql.enc \
     -out /tmp/restore_pre_migration.sql \
     -pass env:BACKUP_ENCRYPTION_KEY
   ```
3. **Restore to standby staging database to verify data integrity:**
   ```bash
   psql -h 127.0.0.1 -U postgres -d eventmanagement_stage -f /tmp/restore_pre_migration.sql
   ```
4. **Swap production traffic if validated.**
5. **Shred decrypted plaintext:**
   ```bash
   shred -u /tmp/restore_pre_migration.sql
   ```

---

## 5. Post-Rollback Verification Checklist

- [ ] Verify profile count in database returns to pre-migration baseline.
- [ ] Verify zero orphaned `Certificate` or `CheckIn` records exist (`SELECT COUNT(*) FROM "Certificate" WHERE "profileId" NOT IN (SELECT id FROM "Profile");` must equal 0).
- [ ] Confirm Redis queue (`bull:notifications:*`) has cleared any pending pilot wave jobs.
- [ ] Verify trainee portal login (`/bn/trainee/dashboard`) remains fully operational for pre-existing verified trainees.
