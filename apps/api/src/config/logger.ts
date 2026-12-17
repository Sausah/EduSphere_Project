import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : 'info',
  base: { service: 'edusphere-api' },
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'password', 'refreshToken'],
    censor: '[REDACTED]',
  },
});
