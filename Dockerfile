# Stage 1: Build dependencies and compile packages
FROM node:20-bookworm-slim AS builder

WORKDIR /app

# Install system dependencies including OpenSSL for Prisma and build tools for native addons (e.g. argon2, sharp)
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
    python3 \
    make \
    g++ \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy package descriptors for workspace dependency caching
COPY package*.json ./
COPY packages/shared/package*.json ./packages/shared/
COPY apps/api/package*.json ./apps/api/
COPY apps/web/package*.json ./apps/web/

# Install workspace dependencies
RUN npm ci

# Copy full application source code
COPY . .

# Generate Prisma Client and contract types
RUN npx prisma7 generate && npm run contract:emit

# Build @as-sunnah/shared
RUN npm --workspace=@as-sunnah/shared run build

# Build api application and worker
RUN npm --workspace=apps/api run build

# Prune to production dependencies only
RUN npm prune --omit=dev

# Stage 2: Minimal production runtime
FROM node:20-bookworm-slim AS runner

WORKDIR /app

# Install runtime dependencies (OpenSSL for Prisma engine, CA certificates, curl for health checks)
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy package manifests with node ownership
COPY --chown=node:node package*.json ./
COPY --chown=node:node packages/shared/package.json ./packages/shared/
COPY --chown=node:node apps/api/package.json ./apps/api/

# Copy compiled shared package dist
COPY --chown=node:node --from=builder /app/packages/shared/dist ./packages/shared/dist

# Copy production node_modules from builder (native bindings compiled)
COPY --chown=node:node --from=builder /app/node_modules ./node_modules

# Copy Prisma schema and generated artifacts
COPY --chown=node:node --from=builder /app/prisma ./prisma
COPY --chown=node:node --from=builder /app/prisma.config.ts ./prisma.config.ts

# Copy compiled API and Worker application
COPY --chown=node:node --from=builder /app/apps/api/dist ./apps/api/dist

# Set permissions and drop root privileges for container security
RUN mkdir -p /app/uploads && chown -R node:node /app/uploads
USER node

# Production environment configuration
ENV NODE_ENV=production
ENV PORT=3001
ENV TZ=Asia/Dhaka

EXPOSE 3001

# Healthcheck testing the /health endpoint
HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3001/health || exit 1

# Default entrypoint for api; worker service overrides with start:worker
CMD ["node", "apps/api/dist/apps/api/src/main.js"]
