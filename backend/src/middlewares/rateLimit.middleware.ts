import type { Options } from 'express-rate-limit';
import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { connectRedis, redis } from '../config/redis';
import { AppError } from '../shared/errors/AppError';

function isRedisValue(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

async function sendRedisCommand(command: string, ...args: string[]) {
  await connectRedis();
  const reply: unknown = await redis.call(command, ...args);
  if (reply === null) return false;
  if (isRedisValue(reply)) return reply;
  if (Array.isArray(reply) && reply.every(isRedisValue)) return reply;
  throw new Error('Unexpected Redis rate-limit response');
}

class FailClosedRedisStore extends RedisStore {
  override async increment(key: string) {
    try {
      return await super.increment(key);
    } catch (err) {
      logger.error({ err }, 'Rate-limit Redis unavailable');
      throw new AppError(503, 'Rate limiting is temporarily unavailable', 'SERVICE_UNAVAILABLE');
    }
  }
}

function createLimiter(
  name: string,
  windowMs: number,
  limit: number,
  message: string,
  keyGenerator?: Options['keyGenerator'],
) {
  const options: Partial<Options> = {
    windowMs,
    limit,
    store: new FailClosedRedisStore({
      prefix: `rate-limit:${name}:`,
      sendCommand: sendRedisCommand,
    }),
    passOnStoreError: false,
    ...(keyGenerator && { keyGenerator }),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    handler: (_req, _res, next) => next(new AppError(429, message, 'TOO_MANY_REQUESTS')),
  };
  return rateLimit(options);
}

// Applied to the whole API: 100 requests per minute per IP.
export const apiLimiter = createLimiter('api', 60_000, 100, 'Too many requests, please slow down');

const authLimiter = (name: string) =>
  createLimiter(name, 15 * 60_000, 10, 'Too many attempts, please try again in 15 minutes');

export const registerLimiter = authLimiter('register');
export const loginLimiter = authLimiter('login');
export const refreshLimiter = authLimiter('refresh');

// The AI assistant costs money per call: 15 questions per minute per signed-in user.
export const assistantLimiter = createLimiter(
  'assistant',
  60_000,
  15,
  'You are asking too fast, please wait a moment',
  (req) => req.user?.id ?? 'anonymous',
);
