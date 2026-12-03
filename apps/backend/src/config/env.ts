import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    APP_NAME: z.string().default('Sistem Informasi Presensi & Akademik SMP'),
    SCHOOL_TIMEZONE: z.string().default('Asia/Jakarta'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),

    DATABASE_URL: z.string().optional(),
    DB_HOST: z.string().optional(),
    DB_PORT: z.coerce.number().int().positive().default(3306),
    DB_NAME: z.string().optional(),
    DB_USER: z.string().optional(),
    DB_PASSWORD: z.string().default(''),
    DB_SSL: z.enum(['true', 'false']).optional().default('false'),
    DB_POOL_MIN: z.coerce.number().int().min(0).default(2),
    DB_POOL_MAX: z.coerce.number().int().positive().default(10),

    JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET minimal 16 karakter'),
    JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET minimal 16 karakter'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
    QR_TOKEN_PEPPER: z.string().min(8, 'QR_TOKEN_PEPPER wajib diisi'),

    VAPID_PUBLIC_KEY: z.string().optional().default(''),
    VAPID_PRIVATE_KEY: z.string().optional().default(''),
    VAPID_SUBJECT: z.string().optional().default('mailto:admin@smp.sch.id'),

    SEED_ADMIN_EMAIL: z.string().email().optional().default('admin@smp.sch.id'),
    SEED_ADMIN_NAME: z.string().optional().default('Administrator Sekolah'),
    SEED_ADMIN_PASSWORD: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const hasUrl = Boolean(data.DATABASE_URL && data.DATABASE_URL.startsWith('mysql://'));
    const hasParts = Boolean(data.DB_HOST && data.DB_NAME && data.DB_USER);
    if (!hasUrl && !hasParts) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL atau (DB_HOST, DB_NAME, DB_USER) wajib diisi (MySQL Only)',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  console.error('❌ Konfigurasi environment tidak valid:', details);
  if (process.env.VERCEL) {
    throw new Error(`Konfigurasi environment tidak valid: ${details}`);
  }
  process.exit(1);
}

export const env = parsed.data;
