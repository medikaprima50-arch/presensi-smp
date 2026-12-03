import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodSchema } from 'zod';
import { logger } from '../config/logger.js';
import { AppError, sendError } from '../utils/response.js';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'VALIDATION_ERROR', 'Data permintaan tidak valid', parsed.error.flatten());
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Validasi gagal', err.flatten());
    return;
  }

  // MySQL connection / availability errors -> explicit 503
  const errCode = (err as { code?: string })?.code;
  if (errCode && ['ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR'].includes(errCode)) {
    logger.error({ err }, 'MySQL unavailable');
    sendError(res, 503, 'DATABASE_UNAVAILABLE', 'Database MySQL tidak tersedia saat ini. Transaksi tidak disimpan.');
    return;
  }

  logger.error({ err }, 'Unhandled error');
  sendError(res, 500, 'INTERNAL_ERROR', 'Terjadi kesalahan pada server');
}
