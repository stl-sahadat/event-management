#!/usr/bin/env bash
# ============================================================================
# As-Sunnah Foundation Event & Trainee Platform
# Production Encrypted Database Backup Script
# Standard: AES-256-CBC PBKDF2 (100,000 iterations)
# Compliance: ASVS V14.4 & Data-at-Rest Protection
# ============================================================================

set -euo pipefail

# Configuration
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/event_management_${TIMESTAMP}.sql.gz.enc"

# Intelligently extract database parameters from DATABASE_URL if available
if [[ -n "${DATABASE_URL:-}" ]]; then
  URL_NOPROTO="${DATABASE_URL#*://}"
  USER_PASS="${URL_NOPROTO%%@*}"
  HOST_PORT_DB="${URL_NOPROTO#*@}"
  
  EXT_USER="${USER_PASS%%:*}"
  EXT_PASS="${USER_PASS#*:}"
  EXT_HOST_PORT="${HOST_PORT_DB%%/*}"
  EXT_DB_RAW="${HOST_PORT_DB#*/}"
  EXT_DB="${EXT_DB_RAW%%\?*}"
  EXT_HOST="${EXT_HOST_PORT%%:*}"
  EXT_PORT="${EXT_HOST_PORT#*:}"
  [[ "$EXT_PORT" == "$EXT_HOST" ]] && EXT_PORT="5432"

  DB_HOST="${DB_HOST:-$EXT_HOST}"
  DB_PORT="${DB_PORT:-$EXT_PORT}"
  DB_USER="${DB_USER:-$EXT_USER}"
  DB_NAME="${DB_NAME:-$EXT_DB}"
  PGPASSWORD="${PGPASSWORD:-$EXT_PASS}"
else
  DB_HOST="${DB_HOST:-localhost}"
  DB_PORT="${DB_PORT:-5432}"
  DB_USER="${DB_USER:-user}"
  DB_NAME="${DB_NAME:-event_management}"
  PGPASSWORD="${PGPASSWORD:-password}"
fi

# Verify encryption key is configured
if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "[-] ERROR: BACKUP_ENCRYPTION_KEY environment variable is required." >&2
  echo "    Export a 256-bit passphrase: export BACKUP_ENCRYPTION_KEY='your-strong-backup-key'" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[+] Starting encrypted backup of '${DB_NAME}' from ${DB_HOST}:${DB_PORT}..."

# Stream pg_dump -> gzip -> openssl aes-256-cbc directly to encrypted file
# Zero unencrypted cleartext written to disk
PGPASSWORD="${PGPASSWORD:-password}" pg_dump \
  -h "${DB_HOST}" \
  -p "${DB_PORT}" \
  -U "${DB_USER}" \
  -d "${DB_NAME}" \
  --no-owner \
  --no-privileges \
  | gzip -9 \
  | openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 \
    -pass env:BACKUP_ENCRYPTION_KEY \
    -out "${BACKUP_FILE}"

# Secure file permissions (Owner read-only)
chmod 600 "${BACKUP_FILE}"

FILESIZE=$(ls -lh "${BACKUP_FILE}" | awk '{print $5}')
echo "[+] Encrypted backup created successfully: ${BACKUP_FILE} (${FILESIZE})"
echo "[i] To decrypt and restore this backup:"
echo "    openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass env:BACKUP_ENCRYPTION_KEY -in ${BACKUP_FILE} | gunzip | psql -h localhost -U user -d event_management"
