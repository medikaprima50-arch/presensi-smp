# Panduan Deployment & Backup/Restore

## Persyaratan Produksi
- Node.js 22+ LTS, MySQL 8.0+ (InnoDB, `utf8mb4`), Nginx reverse proxy + HTTPS (wajib untuk kamera QR & Web Push).
- Jalankan backend menggunakan PM2 atau container terkelola.

## Langkah Deploy
1. Build seluruh workspace:
   ```bash
   npm ci
   npm run build
   ```
2. Jalankan migrasi secara eksplisit sebelum menyalakan traffic:
   ```bash
   NODE_ENV=production npm run migrate
   ```
3. Jalankan seed bootstrap awal (hanya sekali saat instalasi pertama):
   ```bash
   NODE_ENV=production SEED_ADMIN_PASSWORD="<strong-password>" npx knex --knexfile apps/backend/knexfile.ts seed:run --specific=01_production_bootstrap.ts
   ```
4. Pantau kesiapan layanan melalui `GET /api/v1/health/ready`.

## Deploy ke Vercel (Frontend + Backend dalam 1 Proyek via Vercel Services)

Konfigurasi [vercel.json](../vercel.json) menggunakan **Vercel Services (Beta)** untuk men-deploy `apps/frontend` (Vite SPA) dan `apps/backend` (Express via `apps/backend/api/index.ts`) dalam satu proyek Vercel yang sama.

1. Hubungkan repository ke Vercel atau jalankan `vercel` dari root folder.
2. Tambahkan Environment Variables di Vercel Project Settings:
   - `DATABASE_URL`: URL MySQL/TiDB Cloud (mis. `mysql://.../smp_presensi`)
   - `DB_SSL`: `true`
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_TOKEN_PEPPER`
   - `CORS_ORIGIN`: URL production Vercel Anda (mis. `https://nama-app.vercel.app`)
   - `SCHOOL_TIMEZONE`: `Asia/Jakarta`
3. Deploy:
   ```bash
   vercel --prod
   ```

## Backup & Restore MySQL
```bash
# Backup harian terjadwal
mysqldump --single-transaction --routines --triggers -u smp_backup -p smp_presensi | gzip > backup_$(date +%F).sql.gz

# Restore
gunzip < backup_YYYY-MM-DD.sql.gz | mysql -u smp_app -p smp_presensi
```
