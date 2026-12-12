# Object Storage, Migration, Backup & Restore Guide

The API and worker services store uploaded event assets, training resources, and cached certificate PDFs through a unified `StorageService` supporting two env-selected drivers:

- **`local`**: Filesystem directory (`STORAGE_DIR`, defaults to `./uploads` in development).
- **`s3`**: Any S3-compatible object store — **MinIO** (local Docker Compose / self-hosted), **AWS S3**, or **Cloudflare R2**.

When `STORAGE_DRIVER=s3` is active:

- Existing signed-URL, audience-entitlement, certificate ownership/token, and rate-limit checks remain enforced in the API.
- After authorization succeeds, `GET /resources/:id/access`, `GET /certificates/:id/pdf`, and `GET /certificates/number/:number/pdf` issue short-lived S3 pre-signed download URLs (`302` redirect or `{ presignedUrl }`) instead of buffering files through API memory.

---

## 1. Environment Variables & Production Safety Rule (F-3)

In `NODE_ENV=production`, ephemeral local disk is **refused at boot** (`validateProductionEnvironment`) unless explicitly configured as either:

1. **S3-compatible object storage (recommended)**:
   ```env
   STORAGE_DRIVER=s3
   S3_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com   # omit for AWS S3
   S3_PUBLIC_ENDPOINT=https://files.example.org               # optional public presign host
   S3_REGION=auto                                             # e.g. us-east-1 or ap-southeast-1
   S3_BUCKET=assunnah-uploads-prod
   S3_ACCESS_KEY_ID=...
   S3_SECRET_ACCESS_KEY=...
   S3_FORCE_PATH_STYLE=true                                   # true for MinIO, false for AWS S3
   ```
2. **Mounted persistent volume override (single-node / NFS exception)**:
   ```env
   STORAGE_DRIVER=local
   ALLOW_LOCAL_STORAGE=true
   STORAGE_DIR=/mnt/persistent-uploads
   STORAGE_VOLUME_MOUNTED=true
   ```
   Relative paths (`uploads`, `./uploads`) and `/tmp/*` paths are rejected in production even if `ALLOW_LOCAL_STORAGE=true`.

---

## 2. Local Development with MinIO

`docker-compose.yml` provisions `minio` (`9000` S3 API, `9001` web console) and `minio-init` (auto-creates `assunnah-uploads`):

```bash
docker compose up -d minio minio-init
```

To point a locally running NestJS API at MinIO, set in `.env`:

```env
STORAGE_DRIVER=s3
S3_ENDPOINT=http://localhost:9000
S3_PUBLIC_ENDPOINT=http://localhost:9000
S3_REGION=us-east-1
S3_BUCKET=assunnah-uploads
S3_ACCESS_KEY_ID=minioadmin
S3_SECRET_ACCESS_KEY=minioadmin123
S3_FORCE_PATH_STYLE=true
```

Health check endpoints:

- `GET /health` includes `{ storage: { ok, driver, details } }`.
- `GET /health/storage` returns `200 OK` if readable/writable or `503 Service Unavailable` if the bucket/volume is unreachable.

---

## 3. Migrating Existing Local Files (`uploads/`) to S3/MinIO/R2

Before switching `STORAGE_DRIVER=local` to `STORAGE_DRIVER=s3`, migrate existing uploaded resources and generated certificate PDFs idempotently:

1. **Dry run** (lists files and checks which keys already exist in the bucket):
   ```bash
   npm run storage:migrate-s3 -- --dry-run --dir=./uploads
   ```
2. **Run migration** (skips existing keys and `temp/` scratch files; preserves `certificates/...` and resource relative keys so database `fileUrl` values continue to resolve):
   ```bash
   npm run storage:migrate-s3 -- --dir=./uploads
   ```
   Pass `--overwrite` only if you want to force-replace existing objects in the bucket.
3. **Verify object count & API health**:
   ```bash
   curl -s http://localhost:3001/health/storage
   ```
4. Set `STORAGE_DRIVER=s3` and restart `api` and `worker`. Keep the local archive until your first verified S3 backup completes.

---

## 4. Backup Procedures

Coordinate object-storage backups with PostgreSQL backups so `Resource.fileUrl` and `Certificate.pdfPath` rows match stored objects.

### Option A: MinIO Client (`mc`) Mirror (MinIO / S3 / R2)

```bash
mc alias set prod-s3 https://<endpoint> "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY"
DATE=$(date +%F)

# Mirror bucket to encrypted off-site backup disk or secondary bucket
mc mirror --preserve prod-s3/assunnah-uploads-prod /backups/storage/$DATE/
# Or to a secondary disaster-recovery bucket:
mc mirror --preserve prod-s3/assunnah-uploads-prod dr-s3/assunnah-uploads-dr
```

### Option B: AWS CLI Sync

```bash
aws s3 sync s3://assunnah-uploads-prod /backups/storage/$(date +%F)/ \
  --storage-class STANDARD_IA
```

### Option C: Local Mounted Volume (`STORAGE_DRIVER=local`)

```bash
rsync -avz --exclude='temp/' /mnt/persistent-uploads/ /backups/storage/$(date +%F)/
```

> **Production Recommendation**: Enable **Bucket Versioning** and a **Noncurrent-Version Expiration lifecycle rule** (e.g., retain deleted/overwritten versions for 30–90 days) on AWS S3, Cloudflare R2, or MinIO to protect against accidental deletion.

---

## 5. Restore Procedures

### Full Bucket Restore (to New Bucket or MinIO Instance)

1. Provision target bucket (`assunnah-uploads-restored`) and verify credentials.
2. Restore objects from backup snapshot:
   ```bash
   # Using MinIO client:
   mc mb --ignore-existing prod-s3/assunnah-uploads-restored
   mc mirror --preserve /backups/storage/YYYY-MM-DD/ prod-s3/assunnah-uploads-restored

   # Or using AWS CLI:
   aws s3 sync /backups/storage/YYYY-MM-DD/ s3://assunnah-uploads-restored
   ```
3. If restoring from a point-in-time PostgreSQL dump alongside storage, restore the database first (`pg_restore`) so orphan cleanup jobs do not see mismatched rows.
4. Update `S3_BUCKET=assunnah-uploads-restored` (or `STORAGE_DIR`) in environment configuration and restart `api` and `worker`.

### Post-Restore Verification

1. Probe storage connectivity:
   ```bash
   curl -f http://localhost:3001/health/storage
   ```
2. Verify an existing resource download (`/resources/:id/access`) returns `302` to a working pre-signed URL.
3. Verify an authenticated certificate download (`/certificates/:id/pdf`) either serves the restored cached PDF or transparently re-renders on cache miss.
