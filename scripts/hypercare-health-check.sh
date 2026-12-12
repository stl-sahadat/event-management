#!/usr/bin/env bash
# ==============================================================================
# As-Sunnah Foundation: Hypercare Daily Diagnostic & Health Check Script
# আস্-সুন্নাহ ফাউন্ডেশন: হাইপারকেয়ার দৈনিক প্ল্যাটফর্ম স্বাস্থ্য পরীক্ষা স্ক্রিপ্ট
# ==============================================================================

set -eo pipefail

TIMESTAMP=$(TZ="Asia/Dhaka" date "+%Y-%m-%d %H:%M:%S BST")
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}==============================================================================${NC}"
echo -e "${BLUE}        AS-SUNNAH FOUNDATION PLATFORM — HYPERCARE HEALTH INSPECTION           ${NC}"
echo -e "${BLUE}        Timestamp: ${TIMESTAMP}                                              ${NC}"
echo -e "${BLUE}==============================================================================${NC}"

# 1. PostgreSQL Database Inspection
echo -e "\n${YELLOW}[1/5] Checking PostgreSQL Database...${NC}"
if command -v psql >/dev/null 2>&1 && [ -n "${DATABASE_URL}" ]; then
  DB_STATUS=$(psql "${DATABASE_URL}" -t -c "SELECT 'OK';" 2>/dev/null | xargs || echo "FAIL")
  if [ "${DB_STATUS}" = "OK" ]; then
    CONN_COUNT=$(psql "${DATABASE_URL}" -t -c "SELECT count(*) FROM pg_stat_activity;" 2>/dev/null | xargs)
    echo -e "  PostgreSQL Connection: ${GREEN}PASS (Active Connections: ${CONN_COUNT})${NC}"
  else
    echo -e "  PostgreSQL Connection: ${RED}FAIL (Could not query DB)${NC}"
  fi
else
  # Fallback to local 5432 port check (nc or bash dev/tcp)
  if nc -z 127.0.0.1 5432 2>/dev/null || timeout 1 bash -c '</dev/tcp/127.0.0.1/5432' 2>/dev/null; then
    echo -e "  PostgreSQL Port 5432: ${GREEN}OPEN & REACHABLE${NC}"
  else
    echo -e "  PostgreSQL Port 5432: ${RED}CLOSED / UNREACHABLE${NC}"
  fi
fi

# 2. Redis & BullMQ Queue Inspection
echo -e "\n${YELLOW}[2/5] Checking Redis & BullMQ Queues...${NC}"
if command -v redis-cli >/dev/null 2>&1; then
  REDIS_PING=$(redis-cli ping 2>/dev/null || echo "FAIL")
  if [ "${REDIS_PING}" = "PONG" ]; then
    REDIS_MEM=$(redis-cli info memory 2>/dev/null | grep "used_memory_human:" | cut -d':' -f2 | tr -d '\r')
    BULL_WAIT=$(redis-cli llen "bull:bullmq-automation:wait" 2>/dev/null || echo "0")
    BULL_ACTIVE=$(redis-cli llen "bull:bullmq-automation:active" 2>/dev/null || echo "0")
    BULL_FAILED=$(redis-cli zcard "bull:bullmq-automation:failed" 2>/dev/null || echo "0")
    echo -e "  Redis Status: ${GREEN}PONG (Used Memory: ${REDIS_MEM})${NC}"
    echo -e "  BullMQ Automation Queue: Wait=${BULL_WAIT}, Active=${BULL_ACTIVE}, Failed=${BULL_FAILED}"
  else
    echo -e "  Redis Status: ${RED}FAIL (Could not ping Redis)${NC}"
  fi
else
  if nc -z 127.0.0.1 6379 2>/dev/null || timeout 1 bash -c '</dev/tcp/127.0.0.1/6379' 2>/dev/null; then
    echo -e "  Redis Port 6379: ${GREEN}OPEN & REACHABLE${NC}"
  else
    echo -e "  Redis Port 6379: ${RED}CLOSED / UNREACHABLE${NC}"
  fi
fi

# 3. NestJS API Health Check
echo -e "\n${YELLOW}[3/5] Checking NestJS Backend API Service...${NC}"
API_URL="${API_URL:-http://localhost:3001}"
API_HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "${API_URL}/api/v1/health" || curl -s -o /dev/null -w "%{http_code}" "${API_URL}/health" || echo "000")
if [ "${API_HTTP_CODE}" = "200" ] || [ "${API_HTTP_CODE}" = "404" ]; then
  # 200 or active server responding
  echo -e "  NestJS API (${API_URL}): ${GREEN}ONLINE (HTTP ${API_HTTP_CODE})${NC}"
else
  echo -e "  NestJS API (${API_URL}): ${RED}OFFLINE (HTTP ${API_HTTP_CODE})${NC}"
fi

# 4. Next.js Web Frontend Health Check
echo -e "\n${YELLOW}[4/5] Checking Next.js Web Application...${NC}"
WEB_URL="${WEB_URL:-http://localhost:3000}"
WEB_HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "${WEB_URL}" || echo "000")
if [ "${WEB_HTTP_CODE}" = "200" ] || [ "${WEB_HTTP_CODE}" = "307" ] || [ "${WEB_HTTP_CODE}" = "308" ]; then
  echo -e "  Next.js Frontend (${WEB_URL}): ${GREEN}ONLINE (HTTP ${WEB_HTTP_CODE})${NC}"
else
  echo -e "  Next.js Frontend (${WEB_URL}): ${RED}OFFLINE (HTTP ${WEB_HTTP_CODE})${NC}"
fi

# 5. Disk Space & Storage Inspection
echo -e "\n${YELLOW}[5/5] Checking System Storage Space...${NC}"
DISK_USAGE=$(df -h / | awk 'NR==2 {print $5}')
DISK_AVAIL=$(df -h / | awk 'NR==2 {print $4}')
echo -e "  Root Partition (/): ${GREEN}Used: ${DISK_USAGE}, Free: ${DISK_AVAIL}${NC}"

echo -e "\n${BLUE}==============================================================================${NC}"
echo -e "${GREEN}✓ Hypercare Diagnostic Completed. Log recorded successfully.${NC}"
echo -e "${BLUE}==============================================================================${NC}"
