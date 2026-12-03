import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { db, verifyDatabaseConnection } from './database/knex.js';
import { processNotificationOutboxBatch } from './modules/notifications/notification.service.js';
import { initSocketIO } from './sockets/index.js';

async function bootstrap() {
  try {
    await verifyDatabaseConnection();
    logger.info('MySQL connection verified');
  } catch (err) {
    logger.fatal({ err }, 'Startup aborted: MySQL tidak tersedia (No Fallback Policy)');
    process.exit(1);
  }

  const app = createApp();
  const server = http.createServer(app);
  initSocketIO(server);

  const outboxTimer = setInterval(() => {
    void processNotificationOutboxBatch(20).catch((err) => {
      logger.error({ err }, 'Outbox worker error');
    });
  }, 15_000);

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, `${env.APP_NAME} API listening`);
  });

  const shutdown = async () => {
    logger.info('Shutting down gracefully...');
    clearInterval(outboxTimer);
    server.close(async () => {
      await db.destroy();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void bootstrap();
