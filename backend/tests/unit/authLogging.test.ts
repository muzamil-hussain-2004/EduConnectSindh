import pino from 'pino';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  register: vi.fn(),
  login: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
  me: vi.fn(),
}));

vi.mock('../../src/modules/auth/auth.service', () => ({ authService: auth }));
vi.mock('../../src/middlewares/rateLimit.middleware', () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next();
  return {
    apiLimiter: pass,
    loginLimiter: pass,
    refreshLimiter: pass,
    registerLimiter: pass,
    assistantLimiter: pass,
  };
});

import { createApp } from '../../src/app';
import { loggerOptions } from '../../src/config/logger';

const secrets = {
  password: 'synthetic-password-123',
  access: 'synthetic-access-token',
  refresh: 'synthetic-refresh-token',
  requestCookie: 'synthetic-request-cookie',
  query: 'synthetic-query-secret',
  header: 'synthetic-custom-header',
  error: 'synthetic-error-secret',
};

let lines: string[];
const testLogger = pino(
  { ...loggerOptions, level: 'info', transport: undefined },
  { write: (chunk: string) => lines.push(chunk) },
);
const app = createApp(testLogger);

beforeEach(() => {
  lines = [];
  vi.resetAllMocks();
  const session = {
    user: { id: 'synthetic-user', role: 'STUDENT' },
    accessToken: secrets.access,
    refreshToken: secrets.refresh,
  };
  auth.register.mockResolvedValue(session);
  auth.login.mockResolvedValue(session);
  auth.refresh.mockResolvedValue(session);
  auth.logout.mockResolvedValue(undefined);
});

function expectSafeLog(path: string, statusCode: number) {
  const output = lines.join('');
  for (const secret of Object.values(secrets)) expect(output).not.toContain(secret);

  const entries = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
  const completion = entries.find((entry) => entry.msg === 'request completed');
  expect(completion).toMatchObject({
    req: { id: expect.any(Number), method: 'POST', url: path },
    res: { statusCode },
    responseTime: expect.any(Number),
  });
  expect(completion?.req).not.toHaveProperty('headers');
  expect(completion?.req).not.toHaveProperty('body');
  expect(completion?.res).not.toHaveProperty('headers');
  expect(completion?.res).not.toHaveProperty('body');
  expect(output).not.toContain('synthetic@example.test');
  expect(output).not.toContain('Synthetic User');
}

describe('authentication request logging', () => {
  it.each([
    ['register', 201],
    ['login', 200],
    ['refresh', 200],
    ['logout', 200],
  ])('does not log credentials for %s', async (endpoint, statusCode) => {
    const path = `/api/v1/auth/${endpoint}`;
    const response = await request(app)
      .post(path)
      .query({ access_token: secrets.query })
      .set('Authorization', `Bearer ${secrets.access}`)
      .set('Cookie', `refreshToken=${secrets.requestCookie}`)
      .set('X-Synthetic-Secret', secrets.header)
      .send({
        email: 'synthetic@example.test',
        fullName: 'Synthetic User',
        role: 'STUDENT',
        password: secrets.password,
      });

    expect(response.status).toBe(statusCode);
    const cookies: unknown = response.headers['set-cookie'];
    if (
      !Array.isArray(cookies) ||
      !cookies.every((cookie: unknown) => typeof cookie === 'string')
    ) {
      throw new Error('Expected cookie headers');
    }
    expect(cookies.join(';')).toContain('refreshToken=');
    if (endpoint !== 'logout') {
      expect(response.body.data.accessToken).toBe(secrets.access);
      expect(cookies.join(';')).toContain(secrets.refresh);
      expect(cookies.join(';')).toContain('HttpOnly');
    } else {
      expect(auth.logout).toHaveBeenCalledWith(secrets.requestCookie);
    }
    expectSafeLog(path, statusCode);
  });

  it('does not log sensitive data embedded in an authentication error', async () => {
    const error = Object.assign(new Error(secrets.error), {
      body: { password: secrets.password },
      code: 'ETIMEDOUT',
    });
    auth.login.mockRejectedValue(error);

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'synthetic@example.test', password: secrets.password });

    expect(response.status).toBe(500);
    const output = lines.join('');
    for (const secret of Object.values(secrets)) expect(output).not.toContain(secret);
    expect(output).toContain('ETIMEDOUT');
    expect(output).toContain('Unhandled error');
    const entries = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(entries.find((entry) => entry.msg === 'request errored')).toMatchObject({
      req: { method: 'POST', url: '/api/v1/auth/login' },
      res: { statusCode: 500 },
      responseTime: expect.any(Number),
    });
  });

  it('redacts common authentication fields in structured logs', () => {
    testLogger.info({
      password: secrets.password,
      accessToken: secrets.access,
      data: { refreshToken: secrets.refresh },
      err: Object.assign(new Error(secrets.error), { code: 'ECONNRESET' }),
    });

    const output = lines.join('');
    for (const secret of Object.values(secrets)) expect(output).not.toContain(secret);
    expect(output).toContain('ECONNRESET');
  });

  it('redacts sensitive fields at any depth, including arrays and child bindings', () => {
    const sensitive = {
      access_token: 'synthetic-snake-access',
      'ACCESS-TOKEN': 'synthetic-hyphen-access',
      refresh_token: 'synthetic-snake-refresh',
      refreshToken: 'synthetic-camel-refresh',
      apiKey: 'synthetic-api-key',
      API_KEY: 'synthetic-snake-api-key',
      clientSecret: 'synthetic-client-secret',
      CLIENT_SECRET: 'synthetic-snake-client-secret',
      sessionId: 'synthetic-session-id',
      'SESSION-ID': 'synthetic-hyphen-session',
      accessToken: 'synthetic-nested-access',
      'X-API-Key': 'synthetic-header-key',
      authorization: 'synthetic-authorization',
      Cookie: 'synthetic-cookie',
      'Set-Cookie': 'synthetic-set-cookie',
      password_hash: 'synthetic-password-hash',
      token: 'synthetic-generic-token',
      secret: 'synthetic-generic-secret',
      bearer_token: 'synthetic-bearer-token',
      credentials: 'synthetic-credentials',
      cookie_header: 'synthetic-cookie-header',
    };
    const child = testLogger.child({ context: { deep: { sensitive } } });
    child.info({ accounts: [{ nested: { sensitive } }], event: 'safe-event' }, 'test event');

    const output = lines.join('');
    for (const value of Object.values(sensitive)) expect(output).not.toContain(value);
    const record = JSON.parse(output) as Record<string, unknown>;
    const redacted = Object.fromEntries(Object.keys(sensitive).map((key) => [key, '[Redacted]']));
    expect(record).toMatchObject({
      context: { deep: { sensitive: redacted } },
      accounts: [{ nested: { sensitive: redacted } }],
      event: 'safe-event',
      msg: 'test event',
    });
  });

  it('does not copy an error message into a log without an explicit message', () => {
    testLogger.error(new Error(secrets.error));
    expect(lines.join('')).not.toContain(secrets.error);
  });

  it('does not copy an error message when the message argument is undefined', () => {
    testLogger.error(new Error(secrets.error), undefined);
    expect(lines.join('')).not.toContain(secrets.error);
  });

  it('redacts nested error details while retaining a safe operational code', () => {
    testLogger.error(
      {
        nested: {
          error: {
            message: secrets.error,
            stack_trace: 'synthetic-error-stack',
            token: secrets.access,
            secret: secrets.refresh,
            code: 'P1001',
          },
        },
      },
      'Database connection failed',
    );

    const output = lines.join('');
    expect(output).not.toContain(secrets.error);
    expect(output).not.toContain('synthetic-error-stack');
    expect(output).not.toContain(secrets.access);
    expect(output).not.toContain(secrets.refresh);
    expect(output).toContain('P1001');
    expect(output).toContain('Database connection failed');
  });

  it('redacts nested error strings', () => {
    testLogger.error(
      { nested: { error: secrets.error, err: secrets.access, reason: secrets.refresh } },
      'Request failed',
    );
    const output = lines.join('');
    expect(output).not.toContain(secrets.error);
    expect(output).not.toContain(secrets.access);
    expect(output).not.toContain(secrets.refresh);
    expect(output).toContain('Request failed');
  });
});
