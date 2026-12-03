import 'dotenv/config';
const isTest = process.env.NODE_ENV === 'test';
const config = {
    development: {
        client: 'mysql2',
        connection: {
            host: process.env.DB_HOST || '127.0.0.1',
            port: Number(process.env.DB_PORT || 3306),
            database: process.env.DB_NAME || 'smp_presensi',
            user: process.env.DB_USER || 'smp_app',
            password: process.env.DB_PASSWORD || '',
            charset: 'utf8mb4',
            timezone: 'Z',
        },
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
        connection: {
            host: process.env.TEST_DB_HOST || process.env.DB_HOST || '127.0.0.1',
            port: Number(process.env.TEST_DB_PORT || process.env.DB_PORT || 3306),
            database: process.env.TEST_DB_NAME || 'smp_presensi_test',
            user: process.env.TEST_DB_USER || process.env.DB_USER || 'smp_app',
            password: process.env.TEST_DB_PASSWORD || process.env.DB_PASSWORD || '',
            charset: 'utf8mb4',
            timezone: 'Z',
        },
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
        connection: {
            host: process.env.DB_HOST,
            port: Number(process.env.DB_PORT || 3306),
            database: process.env.DB_NAME,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            charset: 'utf8mb4',
            timezone: 'Z',
        },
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
