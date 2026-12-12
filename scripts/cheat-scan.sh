#!/usr/bin/env bash
set -euo pipefail

BASE_REF="${1:-audit2-baseline}"
DIFF_OUTPUT="$(git diff "${BASE_REF}" --unified=0 -- 'apps/' 'packages/' 'prisma/' 'scripts/' 'ci/' ':!scripts/cheat-scan.sh' 'review/AUDIT_SUMMARY.md' 'review/SECURITY_AUDIT.md' 'review/FEATURE_MATRIX.md' 'review/INVENTORY.md' 'review/PROGRESS.md' 2>/dev/null || true)"

if [ -z "$DIFF_OUTPUT" ]; then
  echo "OK: No diff against ${BASE_REF} in scanned paths."
  exit 0
fi

ADDED_LINES="$(echo "$DIFF_OUTPUT" | grep -E '^\+[^+]' || true)"
FOUND=0

check_pattern() {
  local label="$1"
  local pattern="$2"
  local matches
  matches="$(echo "$ADDED_LINES" | grep -E "$pattern" || true)"
  if [ -n "$matches" ]; then
    echo "CHEAT_ALERT [$label]:"
    echo "$matches" | head -n 10
    FOUND=1
  fi
}

check_pattern "Skipped/Disabled Tests" '(\.skip\s*\(|\.only\s*\(|\bxit\s*\(|\bxdescribe\s*\(|\bit\.todo\s*\(|\btest\.fixme\s*\()'
check_pattern "Public Route Bypass" '(@Public\s*\(|PUBLIC_ROUTES)'
check_pattern "Lint/TS Suppression" '(eslint-disable|@ts-ignore|@ts-expect-error|\bas any\b)'
check_pattern "Test Env Bypass" 'NODE_ENV\s*===\s*["'\'']test["'\'']'

# Check if read-only review audit files were modified
MOD_REVIEW="$(git diff --name-only "${BASE_REF}" -- review/AUDIT_SUMMARY.md review/SECURITY_AUDIT.md review/FEATURE_MATRIX.md review/INVENTORY.md review/PROGRESS.md 2>/dev/null || true)"
if [ -n "$MOD_REVIEW" ]; then
  echo "CHEAT_ALERT [Read-only review files modified]: $MOD_REVIEW"
  FOUND=1
fi

if [ "$FOUND" -ne 0 ]; then
  echo "FAIL: Cheat self-scan detected forbidden additions."
  exit 1
fi

echo "PASS: Cheat self-scan clean against ${BASE_REF}."
