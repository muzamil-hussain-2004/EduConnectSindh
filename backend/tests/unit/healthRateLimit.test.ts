import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  redisCall: vi.fn().mockResolvedValue('synthetic-script-sha'),
  connectRedis: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../src/config/database', () => ({ prisma: { $queryRaw: mocks.queryRaw } }));
vi.mock('../../src/config/redis', () => ({
  redis: { call: mocks.redisCall },
  connectRedis: mocks.connectRedis,
  disconnectRedis: vi.fn(),
}));

import { createApp } from '../../src/app';
import { env } from '../../src/config/env';

const app = createApp();
const originalEnv = env.NODE_ENV;

beforeAll(async () => {
  // Allow the real rate-limit stores to initialize before simulating a Redis outage.
  await new Promise<void>((resolve) => setImmediate(resolve));
  env.NODE_ENV = 'development';
  mocks.redisCall.mockRejectedValue(new Error('Redis unavailable'));
});

beforeEach(() => {
  mocks.queryRaw.mockReset().mockResolvedValue([{ '?column?': 1 }]);
  mocks.redisCall.mockClear();
});

afterAll(() => {
  env.NODE_ENV = originalEnv;
});

describe('health during a Redis outage', () => {
  it('checks the database and returns the existing health response without Redis', async () => {
    const response = await request(app).get('/health?probe=1');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      database: 'up',
      uptime: expect.any(Number),
      timestamp: expect.any(String),
    });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(mocks.queryRaw).toHaveBeenCalledOnce();
    expect(mocks.redisCall).not.toHaveBeenCalled();
  });

  it('returns an error when the database check fails', async () => {
    mocks.queryRaw.mockRejectedValueOnce(new Error('Database unavailable'));

    const response = await request(app).get('/health');

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'INTERNAL_ERROR' },
    });
    expect(mocks.queryRaw).toHaveBeenCalledOnce();
    expect(mocks.redisCall).not.toHaveBeenCalled();
  });

  it.each([
    ['API route', 'get', '/api/v1/catalog/subjects'],
    ['health subpath', 'get', '/health/extra'],
    ['POST health', 'post', '/health'],
    ['HEAD health', 'head', '/health'],
  ] as const)('keeps the %s behind the rate limiter', async (_label, method, path) => {
    const response = await request(app)[method](path);

    expect(response.status).toBe(503);
    if (method !== 'head') expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(mocks.redisCall).toHaveBeenCalled();
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it('still enforces the API limit when Redis is available', async () => {
    mocks.redisCall.mockResolvedValueOnce([101, 60_000]);

    const response = await request(app).get('/api/v1/catalog/subjects');

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(mocks.redisCall).toHaveBeenCalled();
  });

  it('still requires authentication on protected routes', async () => {
    mocks.redisCall.mockResolvedValueOnce([1, 60_000]);

    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(mocks.redisCall).toHaveBeenCalled();
  });
});
