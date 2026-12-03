# Sistem Informasi Presensi & Akademik SMP (SIPRESENSI)

Aplikasi web full-stack modern untuk manajemen presensi siswa SMP berbasis **QR Code Kartu Pelajar** (presensi harian & per mata pelajaran), pengelolaan data akademik, portal wali murid, notifikasi in-app + Web Push, serta laporan ekspor (PDF, XLSX, CSV).

## Arsitektur & Kebijakan
- **Monorepo**: `packages/shared`, `apps/backend`, `apps/frontend`
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS v4 + TanStack Query + Zustand + Recharts + `html5-qrcode`
- **Backend**: Express + TypeScript + Knex.js + Zod + Argon2id + JWT + Socket.IO + Pino + Web Push
- **Database**: **MySQL 8 Only (No Fallback)**. Seluruh transaksi presensi divalidasi dan di-commit langsung ke MySQL.

## Menjalankan Secara Lokal

### 1. Siapkan MySQL 8
Jalankan via Docker:
```bash
docker compose up -d
```
Atau buat database `smp_presensi` dan user `smp_app` pada MySQL 8 lokal Anda.

### 2. Konfigurasi Environment
Salin `apps/backend/.env.example` menjadi `apps/backend/.env` dan sesuaikan kredensial MySQL, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_TOKEN_PEPPER`, serta `SEED_ADMIN_PASSWORD`.

### 3. Install, Migrate, Seed, & Run
```bash
npm install
npm run build --workspace=@smp/shared
npm run migrate
npm run seed
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api/v1`
- Healthcheck: `GET /api/v1/health` & `GET /api/v1/health/ready`
