#!/usr/bin/env bash
# ============================================================================
# As-Sunnah Foundation Event & Trainee Platform
# Master k6 Load Testing Suite Runner
# Scenarios:
#   1. 500 Concurrent Public Visitors
#   2. 2,000 Simultaneous Applications
#   3. 50,000-Message Campaign Through Queue
#   4. Tuesday-Morning Khutba Burst
#   5. Live Feed with 200 Viewers
#   6. 5,000-Profile Dashboard Queries
# Targets: Public TTFB < 600ms, Actions < 1s, Availability >= 99.5%
# ============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPORTS_DIR="${SCRIPT_DIR}/reports"
mkdir -p "${REPORTS_DIR}"

API_URL="${API_URL:-http://localhost:3001}"
WEB_URL="${WEB_URL:-http://localhost:3000}"

echo "============================================================================"
echo " Starting As-Sunnah Platform k6 Load Testing Benchmark Suite"
echo " Target API: ${API_URL}"
echo " Timestamp:  $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
echo "============================================================================"

# Ensure API is reachable
if ! curl -s -f -o /dev/null "${API_URL}/events"; then
  echo "[-] WARNING: API at ${API_URL} not immediately responding on /events. Continuing with run..."
fi

run_scenario() {
  local num="$1"
  local name="$2"
  local file="${SCRIPT_DIR}/scenarios/${name}.js"
  local json_out="${REPORTS_DIR}/${name}.json"

  echo ""
  echo "----------------------------------------------------------------------------"
  echo " [Scenario ${num}] Running: ${name}"
  echo "----------------------------------------------------------------------------"

  k6 run \
    --env API_URL="${API_URL}" \
    --env WEB_URL="${WEB_URL}" \
    --summary-export="${json_out}" \
    "${file}"

  echo "[+] Scenario ${num} (${name}) completed. Report: ${json_out}"
}

# Run all 6 scenarios in sequence
run_scenario "1" "01-public-visitors"
run_scenario "2" "02-simultaneous-apply"
run_scenario "3" "03-queue-50k-campaign"
run_scenario "4" "04-khutba-burst"
run_scenario "5" "05-live-feed-stream"
run_scenario "6" "06-dashboard-queries"

echo ""
echo "============================================================================"
echo " All 6 k6 Load Testing Scenarios Executed Successfully!"
echo " Reports saved in: ${REPORTS_DIR}/"
echo "============================================================================"
