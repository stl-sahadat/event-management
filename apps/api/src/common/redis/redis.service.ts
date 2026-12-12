// Module: Redis Service
// Purpose: Shared, resilient Redis client for distributed state, rate limiting, and session caching
// Key Features: Atomic increments, TTL management, graceful in-memory fallback, multi-instance synchronization

import { Injectable, OnModuleDestroy, Logger, Optional } from "@nestjs/common";
import Redis from "ioredis";

interface InMemoryItem {
  value: string;
  expiresAt?: number;
}

export interface RedisServiceOptions {
  useMemoryOnly?: boolean;
}

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isConnected = false;
  private readonly fallbackMemory = new Map<string, InMemoryItem>();

  constructor(@Optional() options?: RedisServiceOptions) {
    if (!options?.useMemoryOnly) {
      this.initClient();
    }
  }

  private initClient(): void {
    try {
      const host = process.env.REDIS_HOST || "127.0.0.1";
      const port = Number(process.env.REDIS_PORT) || 6379;

      this.client = new Redis({
        host,
        port,
        ...(process.env.REDIS_PASSWORD
          ? { password: process.env.REDIS_PASSWORD }
          : {}),
        enableOfflineQueue: true,
        maxRetriesPerRequest: 1,
        connectTimeout: 2000,
        retryStrategy: (times) => {
          if (times > 3) return null;
          return Math.min(times * 50, 500);
        },
        lazyConnect: false,
      });

      this.client.on("connect", () => {
        this.isConnected = true;
        this.logger.log(`Redis client connected to ${host}:${port}`);
      });

      this.client.on("ready", () => {
        this.isConnected = true;
      });

      this.client.on("error", (err) => {
        this.isConnected = false;
        this.logger.warn(
          `Redis connection error: ${err.message}. Using resilient in-memory fallback.`,
        );
      });

      this.client.on("close", () => {
        this.isConnected = false;
      });
    } catch (err: any) {
      this.isConnected = false;
      this.logger.warn(
        `Failed to initialize Redis client: ${err.message}. In-memory fallback active.`,
      );
    }
  }

  /**
   * Returns whether Redis is actively connected
   */
  isRedisConnected(): boolean {
    return (
      this.isConnected && this.client !== null && this.client.status === "ready"
    );
  }

  /**
   * Returns raw Redis client instance
   */
  getClient(): Redis | null {
    return this.client;
  }

  /**
   * Retrieves string value by key
   */
  async get(key: string): Promise<string | null> {
    if (this.client) {
      try {
        return await this.client.get(key);
      } catch (err: any) {
        this.logger.warn(
          `Redis GET failed for ${key}: ${err.message}. Checking memory fallback.`,
        );
      }
    }

    const item = this.fallbackMemory.get(key);
    if (!item) return null;
    if (item.expiresAt && Date.now() > item.expiresAt) {
      this.fallbackMemory.delete(key);
      return null;
    }
    return item.value;
  }

  /**
   * Sets key-value pair with optional TTL in seconds
   */
  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.client) {
      try {
        if (ttlSeconds && ttlSeconds > 0) {
          await this.client.set(key, value, "EX", ttlSeconds);
        } else {
          await this.client.set(key, value);
        }
        return;
      } catch (err: any) {
        this.logger.warn(
          `Redis SET failed for ${key}: ${err.message}. Falling back to memory.`,
        );
      }
    }

    const expiresAt =
      ttlSeconds && ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : undefined;
    this.fallbackMemory.set(key, { value, expiresAt });
  }

  /**
   * Atomically increments a key and sets TTL if newly created or expired
   */
  async incr(key: string, ttlSeconds?: number): Promise<number> {
    if (this.client) {
      try {
        const val = await this.client.incr(key);
        if (val === 1 && ttlSeconds && ttlSeconds > 0) {
          await this.client.expire(key, ttlSeconds);
        }
        return val;
      } catch (err: any) {
        this.logger.warn(
          `Redis INCR failed for ${key}: ${err.message}. Falling back to memory.`,
        );
      }
    }

    const now = Date.now();
    const item = this.fallbackMemory.get(key);
    let count = 0;
    if (item && (!item.expiresAt || item.expiresAt > now)) {
      count = parseInt(item.value, 10) || 0;
    }

    count += 1;
    const expiresAt =
      ttlSeconds && ttlSeconds > 0 ? now + ttlSeconds * 1000 : item?.expiresAt;
    this.fallbackMemory.set(key, { value: String(count), expiresAt });
    return count;
  }

  /**
   * Deletes a key
   */
  async del(key: string): Promise<void> {
    if (this.client) {
      try {
        await this.client.del(key);
      } catch (err: any) {
        this.logger.warn(`Redis DEL failed for ${key}: ${err.message}.`);
      }
    }
    this.fallbackMemory.delete(key);
  }

  /**
   * Sets expiration on a key in seconds
   */
  async expire(key: string, ttlSeconds: number): Promise<void> {
    if (this.client) {
      try {
        await this.client.expire(key, ttlSeconds);
        return;
      } catch (err: any) {
        this.logger.warn(`Redis EXPIRE failed for ${key}: ${err.message}.`);
      }
    }

    const item = this.fallbackMemory.get(key);
    if (item) {
      item.expiresAt = Date.now() + ttlSeconds * 1000;
      this.fallbackMemory.set(key, item);
    }
  }

  /**
   * Returns remaining TTL in seconds (-2 if not exists, -1 if no TTL)
   */
  async ttl(key: string): Promise<number> {
    if (this.client) {
      try {
        return await this.client.ttl(key);
      } catch (err: any) {
        this.logger.warn(`Redis TTL failed for ${key}: ${err.message}.`);
      }
    }

    const item = this.fallbackMemory.get(key);
    if (!item) return -2;
    if (!item.expiresAt) return -1;
    const remainingMs = item.expiresAt - Date.now();
    if (remainingMs <= 0) {
      this.fallbackMemory.delete(key);
      return -2;
    }
    return Math.ceil(remainingMs / 1000);
  }

  /**
   * Checks whether key exists
   */
  async exists(key: string): Promise<boolean> {
    if (this.client) {
      try {
        const res = await this.client.exists(key);
        return res === 1;
      } catch (err: any) {
        this.logger.warn(`Redis EXISTS failed for ${key}: ${err.message}.`);
      }
    }

    const val = await this.get(key);
    return val !== null;
  }

  /**
   * Clears all fallback memory (primarily used during test resets)
   */
  clearFallbackMemory(): void {
    this.fallbackMemory.clear();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      try {
        await this.client.quit();
      } catch {
        // Ignore disconnect errors during teardown
      }
    }
  }
}
