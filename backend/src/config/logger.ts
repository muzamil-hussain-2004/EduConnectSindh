import pino, { type LoggerOptions } from 'pino';
import type { StdSerializedResults } from 'pino-http';
import { env, isProduction } from './env';

const safeErrorCodes = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EPIPE',
  'ETIMEDOUT',
  'P1001',
  'P1002',
  'P2002',
  'P2024',
]);

const sensitiveLogFields = new Set([
  'accesstoken',
  'apikey',
  'authorization',
  'authorizationheader',
  'bearertoken',
  'clientsecret',
  'cookie',
  'cookieheader',
  'credentials',
  'errormessage',
  'idtoken',
  'jwt',
  'message',
  'password',
  'passwordhash',
  'privatekey',
  'refreshtoken',
  'secret',
  'secretkey',
  'sessionid',
  'sessiontoken',
  'setcookie',
  'setcookieheader',
  'stack',
  'stacktrace',
  'token',
  'xapikey',
]);

function serializeError(error: unknown) {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  return {
    type: 'Error',
    ...(typeof code === 'string' && safeErrorCodes.has(code) ? { code } : {}),
  };
}

export const httpLogSerializers = {
  req: (req: StdSerializedResults['req']) => ({
    id: req.id,
    method: req.method,
    url: typeof req.url === 'string' ? req.url.split('?', 1)[0] : undefined,
  }),
  res: (res: StdSerializedResults['res']) => ({ statusCode: res.statusCode }),
  err: serializeError,
};

// Pretty, colored logs in development; raw JSON in production (machine-readable).
export const loggerOptions: LoggerOptions = {
  level: env.NODE_ENV === 'test' ? 'silent' : isProduction ? 'info' : 'debug',
  hooks: {
    logMethod(args, method) {
      const first = args[0];
      // Pino otherwise copies an error's message into the log before serialization.
      if (
        args[1] === undefined &&
        typeof first === 'object' &&
        first !== null &&
        (first instanceof Error || 'err' in first)
      ) {
        return method.apply(this, [first, 'Error']);
      }
      return method.apply(this, args);
    },
    streamWrite(line) {
      // Scrub the serialized record so child bindings and arbitrarily nested fields are covered.
      const record: unknown = JSON.parse(line, (key, value: unknown) => {
        const field = key.replace(/[-_]/g, '').toLowerCase();
        return sensitiveLogFields.has(field) ||
          (typeof value === 'string' &&
            (field === 'error' || field === 'err' || field === 'reason'))
          ? '[Redacted]'
          : value;
      });
      return `${JSON.stringify(record)}\n`;
    },
  },
  redact: [
    'req.headers.authorization',
    'req.headers.cookie',
    'res.headers["set-cookie"]',
    'authorization',
    'cookie',
    'password',
    'accessToken',
    'refreshToken',
    '*.authorization',
    '*.cookie',
    '*.password',
    '*.accessToken',
    '*.refreshToken',
  ],
  serializers: { err: serializeError, reason: serializeError },
  transport: isProduction
    ? undefined
    : { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } },
};

export const logger = pino(loggerOptions);
