import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';

const KEY_PREFIX = 'auth:revoked-refresh:';

/**
 * Tracks revoked refresh-token `jti` claims with TTL matching the token's remaining lifetime.
 *
 * Mirrors `ThrottlerModule`'s convention in `app.module.ts`: Redis (`REDIS_HOST`/`REDIS_PORT`,
 * defaulting to `localhost:6380`) is used outside `NODE_ENV=test`, and an in-memory map is used
 * during tests so suites never share global state or hang waiting on an absent Redis server.
 */
@Injectable()
export class RefreshTokenRevocationService implements OnModuleDestroy {
  private readonly logger = new Logger(RefreshTokenRevocationService.name);
  private readonly memoryStore = new Map<string, number>();
  private redisClient: Redis | null = null;
  private readonly useRedis: boolean;

  constructor() {
    this.useRedis = process.env['NODE_ENV'] !== 'test';
  }

  private getRedisClient(): Redis {
    if (!this.redisClient) {
      this.redisClient = new Redis({
        host: process.env['REDIS_HOST'] ?? 'localhost',
        port: Number(process.env['REDIS_PORT'] ?? 6380),
        lazyConnect: false,
      });
      this.redisClient.on('error', (err) => {
        this.logger.warn(`Redis revocation store error: ${err.message}`);
      });
    }
    return this.redisClient;
  }

  async revoke(jti: string, ttlSeconds: number): Promise<void> {
    if (!jti || ttlSeconds <= 0) {
      return;
    }

    const ttl = Math.ceil(ttlSeconds);
    if (this.useRedis) {
      await this.getRedisClient().set(`${KEY_PREFIX}${jti}`, '1', 'EX', ttl);
      return;
    }

    this.pruneExpired();
    this.memoryStore.set(jti, Date.now() + ttl * 1000);
  }

  async isRevoked(jti: string): Promise<boolean> {
    if (!jti) {
      return false;
    }

    if (this.useRedis) {
      const exists = await this.getRedisClient().exists(`${KEY_PREFIX}${jti}`);
      return exists === 1;
    }

    const expiresAt = this.memoryStore.get(jti);
    if (expiresAt === undefined) {
      return false;
    }
    if (expiresAt <= Date.now()) {
      this.memoryStore.delete(jti);
      return false;
    }
    return true;
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [key, expiresAt] of this.memoryStore.entries()) {
      if (expiresAt <= now) {
        this.memoryStore.delete(key);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redisClient) {
      await this.redisClient.quit().catch(() => {
        this.redisClient?.disconnect();
      });
      this.redisClient = null;
    }
  }
}
