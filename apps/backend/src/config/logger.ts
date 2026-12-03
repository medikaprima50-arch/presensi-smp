import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.password_hash',
      '*.qrToken',
      '*.token',
      '*.refreshToken',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'smp-presensi-backend',
    env: env.NODE_ENV,
  },
});
