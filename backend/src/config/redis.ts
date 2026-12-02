import Redis from 'ioredis';
import { env } from './env';
import { logger } from './logger';

// Fail fast instead of queueing commands while Redis is down. Caching is optional,
// but rate-limited requests are rejected until Redis becomes available again.
export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  retryStrategy: (attempt) => Math.min(attempt * 500, 5000),
  lazyConnect: true,
});

let lastErrorLog = 0;
redis.on('error', (err) => {
  // ioredis emits an error on every failed reconnect; log at most once a minute.
  if (Date.now() - lastErrorLog > 60_000) {
    lastErrorLog = Date.now();
    logger.warn({ err: err.message }, 'Redis unavailable; cache and rate limiting are affected');
  }
});

let initialConnection: Promise<void> | undefined;

export async function connectRedis() {
  if (redis.status === 'wait' && !initialConnection) {
    initialConnection = redis.connect().finally(() => {
      initialConnection = undefined;
    });
  }
  if (initialConnection) await initialConnection.catch(() => undefined);
}

export async function disconnectRedis() {
  if (redis.status !== 'end') await redis.quit().catch(() => redis.disconnect());
}
