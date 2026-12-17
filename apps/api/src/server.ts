import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closePgPool } from './lib/dbCheck.js';
import { closeRedis } from './lib/redis.js';

const app = createApp();

const server = app.listen(env.API_PORT, () => {
  logger.info({ port: env.API_PORT, env: env.NODE_ENV }, 'EduSphere API listening');
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down EduSphere API');
  server.close(async () => {
    await Promise.allSettled([closePgPool(), closeRedis()]);
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
