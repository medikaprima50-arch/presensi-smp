import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { checkReadiness } from './database/knex.js';
import { errorHandler } from './middleware/error.js';
import { academicRouter } from './modules/academic/academic.routes.js';
import { attendanceRouter } from './modules/attendance/attendance.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { notificationRouter } from './modules/notifications/notification.routes.js';
import { operationalRouter } from './modules/operational/operational.routes.js';
import { parentRouter } from './modules/parent/parent.routes.js';
import { qrRouter } from './modules/qr/qr.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { sendError } from './utils/response.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(
    pinoHttp({
      logger,
      autoLogging: {
        ignore: (req) => req.url === '/api/v1/health' || req.url === '/api/v1/health/ready',
      },
    })
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Terlalu banyak percobaan login, coba lagi nanti.',
      error: { code: 'RATE_LIMITED' },
    },
  });

  // Health endpoints
  app.get('/api/v1/health', (_req, res) => {
    res.json({ success: true, message: 'OK', data: { status: 'up', timestamp: new Date().toISOString() } });
  });

  app.get('/api/v1/health/ready', async (_req, res) => {
    const dbStatus = await checkReadiness();
    if (!dbStatus.ok) {
      res.status(503).json({
        success: false,
        message: 'Database MySQL tidak tersedia',
        error: { code: 'DB_UNAVAILABLE', details: dbStatus.error },
      });
      return;
    }
    res.json({ success: true, message: 'Ready', data: { database: 'connected' } });
  });

  // API v1 routes
  app.use('/api/v1/auth', authLimiter, authRouter);
  app.use('/api/v1', academicRouter);
  app.use('/api/v1', qrRouter);
  app.use('/api/v1/attendance', attendanceRouter);
  app.use('/api/v1', parentRouter);
  app.use('/api/v1', notificationRouter);
  app.use('/api/v1', reportsRouter);
  app.use('/api/v1', operationalRouter);

  app.use((_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'Endpoint tidak ditemukan');
  });

  app.use(errorHandler);
  return app;
}

const app = createApp();
export default app;
