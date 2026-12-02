import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { env } from '../../src/config/env';
import { connectRedis, disconnectRedis, redis } from '../../src/config/redis';
import { errorHandler } from '../../src/middlewares/error.middleware';
import { loginLimiter, registerLimiter } from '../../src/middlewares/rateLimit.middleware';

const ip = `198.51.100.${Math.floor(Math.random() * 250) + 1}`;
const keys = [`rate-limit:login:${ip}`, `rate-limit:register:${ip}`];
const originalEnv = env.NODE_ENV;

function createTestApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.post('/login', loginLimiter, (_req, res) => res.sendStatus(204));
  app.post('/register', registerLimiter, (_req, res) => res.sendStatus(204));
  app.use(errorHandler);
  return app;
}

beforeAll(async () => {
  await connectRedis();
  await redis.ping();
  env.NODE_ENV = 'development';
});

afterAll(async () => {
  env.NODE_ENV = originalEnv;
  await redis.del(...keys);
  await disconnectRedis();
});

describe('Redis rate limiting', () => {
  it('shares limits across apps without counting registrations as logins', async () => {
    const first = createTestApp();
    const second = createTestApp();
    for (let i = 0; i < 10; i++) {
      expect((await request(first).post('/register').set('X-Forwarded-For', ip)).status).toBe(204);
    }
    expect((await request(second).post('/register').set('X-Forwarded-For', ip)).status).toBe(429);
    expect((await request(second).post('/login').set('X-Forwarded-For', ip)).status).toBe(204);
    for (let i = 0; i < 9; i++) {
      expect((await request(first).post('/login').set('X-Forwarded-For', ip)).status).toBe(204);
    }
    expect((await request(second).post('/login').set('X-Forwarded-For', ip)).status).toBe(429);
  });

  it('fails closed if Redis is unavailable and recovers when it returns', async () => {
    const spy = vi
      .spyOn(redis, 'call')
      .mockRejectedValueOnce(new Error('NOSCRIPT script missing'))
      .mockRejectedValue(new Error('Redis unavailable'));
    try {
      const res = await request(createTestApp()).post('/login').set('X-Forwarded-For', ip);
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
    } finally {
      spy.mockRestore();
    }
    await redis.del(...keys);
    expect((await request(createTestApp()).post('/login').set('X-Forwarded-For', ip)).status).toBe(
      204,
    );
  });
});
