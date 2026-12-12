// Module: Redis Throttler Storage Service
// Purpose: High-performance, distributed rate limiting storage backed by Redis with atomic Lua scripts
// Key Features: Sub-millisecond sliding window increments, automated IP/identifier blocking, in-memory graceful fallback

import { Injectable, OnModuleDestroy, Logger } from "@nestjs/common";
import { ThrottlerStorage } from "@nestjs/throttler";
import { ThrottlerStorageRecord } from "@nestjs/throttler/dist/throttler-storage-record.interface";
import Redis from "ioredis";

interface MemoryRecord {
  totalHits: number;
  expiresAt: number;
  blockExpiresAt: number;
}

@Injectable()
export class ThrottlerStorageRedisService
  implements ThrottlerStorage, OnModuleDestroy
{
  private readonly logger = new Logger(ThrottlerStorageRedisService.name);
  private redis: Redis | null = null;
  private isRedisConnected = false;
  private readonly memoryStorage = new Map<string, MemoryRecord>();

  // Atomic Lua script for rate limiting and blocking
  private readonly luaScript = `
    local key = KEYS[1]
    local blockKey = KEYS[1] .. ':blocked'
    local ttl = tonumber(ARGV[1])
    local limit = tonumber(ARGV[2])
    local blockDuration = tonumber(ARGV[3])

    local isBlocked = redis.call('EXISTS', blockKey)
    if isBlocked == 1 then
      local pttlBlock = redis.call('PTTL', blockKey)
      local timeToBlockExpire = pttlBlock > 0 and math.ceil(pttlBlock / 1000) or 0
      local pttlKey = redis.call('PTTL', key)
      local timeToExpire = pttlKey > 0 and math.ceil(pttlKey / 1000) or 0
      local totalHits = tonumber(redis.call('GET', key) or limit)
      return {totalHits, timeToExpire, 1, timeToBlockExpire}
    end

    local totalHits = redis.call('INCR', key)
    if totalHits == 1 or redis.call('PTTL', key) < 0 then
      redis.call('PEXPIRE', key, ttl)
    end
    local pttl = redis.call('PTTL', key)
    local timeToExpire = pttl > 0 and math.ceil(pttl / 1000) or 0

    if totalHits > limit then
      redis.call('SET', blockKey, 1, 'PX', blockDuration)
      local timeToBlockExpire = math.ceil(blockDuration / 1000)
      return {totalHits, timeToExpire, 1, timeToBlockExpire}
    end

    return {totalHits, timeToExpire, 0, 0}
  `;

  constructor() {
    this.initRedis();
  }

  private initRedis() {
    try {
      const host = process.env.REDIS_HOST || "127.0.0.1";
      const port = Number(process.env.REDIS_PORT) || 6379;

      this.redis = new Redis({
        host,
        port,
        ...(process.env.REDIS_PASSWORD
          ? { password: process.env.REDIS_PASSWORD }
          : {}),
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
        retryStrategy: (times) => {
          if (times > 3) return null;
          return Math.min(times * 50, 1000);
        },
        lazyConnect: false,
      });

      this.redis.on("connect", () => {
        this.isRedisConnected = true;
        this.logger.log(`Throttler connected to Redis at ${host}:${port}`);
      });

      this.redis.on("error", (err) => {
        this.isRedisConnected = false;
        this.logger.warn(
          `Redis throttler connection warning: ${err.message}. Using fallback storage.`,
        );
      });
    } catch (err: any) {
      this.isRedisConnected = false;
      this.logger.warn(
        `Failed to initialize Redis throttler client: ${err.message}`,
      );
    }
  }

  async increment(
    key: string,
    ttl: number, // in milliseconds
    limit: number,
    blockDuration: number, // in milliseconds
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const effectiveBlockDuration = blockDuration || ttl;

    // 1. Try Redis first if available
    if (this.redis && this.isRedisConnected) {
      try {
        const result = (await this.redis.eval(
          this.luaScript,
          1,
          `throttler:${key}`,
          ttl,
          limit,
          effectiveBlockDuration,
        )) as [number, number, number, number];

        return {
          totalHits: Number(result[0]),
          timeToExpire: Number(result[1]),
          isBlocked: Number(result[2]) === 1,
          timeToBlockExpire: Number(result[3]),
        };
      } catch (err: any) {
        this.logger.warn(
          `Redis increment error for ${key}: ${err.message}. Falling back to memory.`,
        );
      }
    }

    // 2. In-memory fallback
    return this.incrementMemory(key, ttl, limit, effectiveBlockDuration);
  }

  private incrementMemory(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
  ): ThrottlerStorageRecord {
    const now = Date.now();
    let record = this.memoryStorage.get(key);

    if (!record || (record.expiresAt <= now && record.blockExpiresAt <= now)) {
      record = {
        totalHits: 0,
        expiresAt: now + ttl,
        blockExpiresAt: 0,
      };
    }

    if (record.blockExpiresAt > now) {
      return {
        totalHits: record.totalHits,
        timeToExpire: Math.max(0, Math.ceil((record.expiresAt - now) / 1000)),
        isBlocked: true,
        timeToBlockExpire: Math.max(
          0,
          Math.ceil((record.blockExpiresAt - now) / 1000),
        ),
      };
    }

    record.totalHits += 1;
    const isBlocked = record.totalHits > limit;

    if (isBlocked) {
      record.blockExpiresAt = now + blockDuration;
    }

    this.memoryStorage.set(key, record);

    return {
      totalHits: record.totalHits,
      timeToExpire: Math.max(0, Math.ceil((record.expiresAt - now) / 1000)),
      isBlocked,
      timeToBlockExpire: isBlocked
        ? Math.max(0, Math.ceil((record.blockExpiresAt - now) / 1000))
        : 0,
    };
  }

  async onModuleDestroy() {
    if (this.redis) {
      try {
        await this.redis.quit();
      } catch {
        // ignore quit errors
      }
    }
  }
}
