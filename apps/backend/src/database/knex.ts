import knex, { type Knex } from 'knex';
import { activeConfig } from '../../knexfile.js';
import { logger } from '../config/logger.js';

export const db: Knex = knex(activeConfig);

export async function verifyDatabaseConnection(): Promise<void> {
  await db.raw('SELECT 1');
}

export async function checkReadiness(): Promise<{ ok: boolean; error?: string }> {
  try {
    await db.raw('SELECT 1');
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database connection failed';
    logger.error({ err }, 'Database readiness check failed');
    return { ok: false, error: message };
  }
}
