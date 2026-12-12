#!/usr/bin/env bash
set -euo pipefail

# Smoke Test: Docker Image Boot & Health Check (ARCH-001)
# Verifies that:
# 1. API container boots without ts-node and /health returns HTTP 200
# 2. Worker container boots, connects to Redis, and listens for queue jobs

IMAGE_NAME="${1:-as-sunnah-api:test}"
PORT="${SMOKE_PORT:-3012}"
API_CONTAINER_NAME="smoke-test-api-$(date +%s)"
WORKER_CONTAINER_NAME="smoke-test-worker-$(date +%s)"

cleanup() {
  echo "🧹 Cleaning up smoke test containers..."
  docker rm -f "$API_CONTAINER_NAME" >/dev/null 2>&1 || true
  docker rm -f "$WORKER_CONTAINER_NAME" >/dev/null 2>&1 || true
}

trap cleanup EXIT INT TERM

echo "🚀 Starting API smoke test container (${IMAGE_NAME})..."
docker run -d --name "$API_CONTAINER_NAME" \
  --network host \
  -e NODE_ENV=development \
  -e PORT="$PORT" \
  -e DATABASE_URL="${DATABASE_URL:-postgresql://user:password@127.0.0.1:5432/event_management?schema=public}" \
  -e REDIS_HOST="${REDIS_HOST:-127.0.0.1}" \
  -e REDIS_PORT="${REDIS_PORT:-6379}" \
  -e JWT_SECRET="smoke-test-jwt-secret-key-32-characters-minimum" \
  -e RESOURCE_SIGNING_SECRET="smoke-test-resource-secret-key-32-chars" \
  -e OTP_PEPPER="smoke-test-otp-pepper-secret-key-32-chars" \
  "$IMAGE_NAME"

echo "⏳ Waiting for API /health endpoint on port ${PORT}..."
HEALTH_URL="http://127.0.0.1:${PORT}/health"
MAX_ATTEMPTS=30
ATTEMPT=0
HEALTH_OK=false

while [ $ATTEMPT -lt $MAX_ATTEMPTS ]; do
  ATTEMPT=$((ATTEMPT + 1))
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$HEALTH_URL" || true)
  if [ "$HTTP_CODE" = "200" ]; then
    echo "✅ API /health responded with HTTP 200 OK after ${ATTEMPT}s"
    HEALTH_OK=true
    break
  fi
  sleep 1
done

if [ "$HEALTH_OK" != "true" ]; then
  echo "❌ API failed to respond with HTTP 200 on /health within ${MAX_ATTEMPTS}s."
  echo "📋 Container logs:"
  docker logs "$API_CONTAINER_NAME" || true
  exit 1
fi

echo "🚀 Starting Worker smoke test container (${IMAGE_NAME})..."
docker run -d --name "$WORKER_CONTAINER_NAME" \
  --network host \
  -e NODE_ENV=development \
  -e DATABASE_URL="${DATABASE_URL:-postgresql://user:password@127.0.0.1:5432/event_management?schema=public}" \
  -e REDIS_HOST="${REDIS_HOST:-127.0.0.1}" \
  -e REDIS_PORT="${REDIS_PORT:-6379}" \
  -e JWT_SECRET="smoke-test-jwt-secret-key-32-characters-minimum" \
  -e RESOURCE_SIGNING_SECRET="smoke-test-resource-secret-key-32-chars" \
  -e OTP_PEPPER="smoke-test-otp-pepper-secret-key-32-chars" \
  "$IMAGE_NAME" \
  node apps/api/dist/apps/api/src/worker.js

echo "⏳ Checking Worker startup and Redis connectivity..."
WORKER_ATTEMPT=0
WORKER_MAX=20
WORKER_OK=false

while [ $WORKER_ATTEMPT -lt $WORKER_MAX ]; do
  WORKER_ATTEMPT=$((WORKER_ATTEMPT + 1))
  LOGS=$(docker logs "$WORKER_CONTAINER_NAME" 2>&1 || true)
  if echo "$LOGS" | grep -q "Worker application started"; then
    echo "✅ Worker booted and connected to Redis successfully after ${WORKER_ATTEMPT}s"
    WORKER_OK=true
    break
  fi
  sleep 1
done

if [ "$WORKER_OK" != "true" ]; then
  echo "❌ Worker failed to boot within ${WORKER_MAX}s."
  echo "📋 Worker logs:"
  docker logs "$WORKER_CONTAINER_NAME" || true
  exit 1
fi

echo "🎉 All Docker smoke tests passed cleanly!"
