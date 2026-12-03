import 'dotenv/config';
import type { Knex } from 'knex';

function buildMysqlConnection(isTest = false): Knex.MySql2ConnectionConfig {
  const urlString = isTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;

  if (urlString) {
    const parsed = new URL(urlString);
    const useSsl =
      process.env.DB_SSL === 'true' ||
      parsed.hostname.includes('tidbcloud.com') ||
      parsed.searchParams.get('ssl-mode') === 'REQUIRED';

    return {
      host: parsed.hostname,
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, ''),
      charset: 'utf8mb4',
      timezone: 'Z',
      ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
    };
  }

  const host = isTest ? process.env.TEST_DB_HOST || process.env.DB_HOST || '127.0.0.1' : process.env.DB_HOST || '127.0.0.1';
  const useSsl = process.env.DB_SSL === 'true' || host.includes('tidbcloud.com');

  return {
    host,
    port: Number((isTest ? process.env.TEST_DB_PORT : process.env.DB_PORT) || process.env.DB_PORT || 3306),
    database: (isTest ? process.env.TEST_DB_NAME : process.env.DB_NAME) || 'smp_presensi',
    user: (isTest ? process.env.TEST_DB_USER : process.env.DB_USER) || 'smp_app',
    password: (isTest ? process.env.TEST_DB_PASSWORD : process.env.DB_PASSWORD) || '',
    charset: 'utf8mb4',
    timezone: 'Z',
    ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}

const isTest = process.env.NODE_ENV === 'test';

const config: Record<string, Knex.Config> = {
  development: {
    client: 'mysql2',
    connection: buildMysqlConnection(false),
    pool: {
      min: Number(process.env.DB_POOL_MIN || 2),
      max: Number(process.env.DB_POOL_MAX || 10),
    },
    migrations: {
      directory: './src/database/migrations',
      tableName: 'knex_migrations',
      extension: 'ts',
    },
    seeds: {
      directory: './src/database/seeds',
      extension: 'ts',
    },
  },
  test: {
    client: 'mysql2',
    connection: buildMysqlConnection(true),
    pool: { min: 1, max: 5 },
    migrations: {
      directory: './src/database/migrations',
      tableName: 'knex_migrations',
      extension: 'ts',
    },
    seeds: {
      directory: './src/database/seeds',
      extension: 'ts',
    },
  },
  production: {
    client: 'mysql2',
    connection: buildMysqlConnection(false),
    pool: {
      min: Number(process.env.DB_POOL_MIN || 2),
      max: Number(process.env.DB_POOL_MAX || 20),
    },
    migrations: {
      directory: './src/database/migrations',
      tableName: 'knex_migrations',
      extension: 'js',
    },
  },
};

export const activeConfig = isTest
  ? config.test
  : process.env.NODE_ENV === 'production'
    ? config.production
    : config.development;

export default config;
