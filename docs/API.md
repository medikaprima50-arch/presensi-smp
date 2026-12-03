# Dokumentasi API (`/api/v1`)

Format sukses: `{ "success": true, "message": "...", "data": ..., "meta": ... }`
Format error: `{ "success": false, "message": "...", "error": { "code": "...", "details": ... } }`

## Autentikasi
- `POST /auth/login` — Login email/HP + password (Argon2id), mengembalikan `accessToken` + cookie `refreshToken` HttpOnly.
- `POST /auth/refresh` — Rotasi refresh token dengan deteksi token reuse.
- `POST /auth/logout` — Mencabut refresh token aktif.
- `GET /auth/me` — Profil pengguna terautentikasi.
- `POST /auth/change-password` — Ganti password dan cabut semua sesi lama.

## Akademik & Pengaturan
- `GET/POST /academic-years`, `PATCH /academic-years/:id/activate`
- `GET/POST /semesters`, `PATCH /semesters/:id/activate`
- `GET /grade-levels`
- `GET/POST /classes`, `GET /classes/:id/students`, `POST /classes/:id/enroll`
- `GET/POST /students`, `GET/POST /teachers`, `GET/POST /guardians`
- `GET/POST /subjects`, `GET/POST /teacher-assignments`, `GET/POST /schedules`
- `GET /settings`, `PATCH /settings/attendance`

## QR & Kartu Pelajar (Admin)
- `POST /students/:id/qr/issue` — Cabut token lama dan terbitkan token acak baru (hanya hash yang disimpan di DB).
- `POST /students/:id/qr/revoke` — Cabut token aktif siswa.
- `POST /students/qr/bulk-print` — Siapkan data cetak massal kartu pelajar QR.

## Presensi (Admin / Guru)
- `GET/POST /attendance/sessions`, `GET /attendance/sessions/:id`
- `POST /attendance/sessions/:id/scan` — Validasi sesi OPEN, keanggotaan kelas pada tanggal sesi, hash QR aktif, anti-duplikasi `UNIQUE(session_id, student_id)`, notifikasi outbox.
- `POST /attendance/sessions/:id/manual` — Input manual status kehadiran.
- `POST /attendance/sessions/:id/close` — Penutupan sesi idempotent & penetapan Alpha/izin disetujui.
- `PATCH /attendance/sessions/:id/records/:recordId` — Koreksi status dengan riwayat `attendance_corrections`.

## Portal Wali Murid & Perizinan
- `GET /parent/children`, `GET /parent/children/:id/attendance`
- `GET/POST /parent/leave-requests`
- `GET /leave-requests`, `PATCH /leave-requests/:id/review`

## Notifikasi, Laporan, & Operasional
- `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `POST /push-subscriptions`
- `GET /attendance/reports/dashboard`, `/daily`, `/monthly`, `/export?format=csv|xlsx|pdf`
- `GET/POST/DELETE /announcements`, `GET /audit-logs`, `GET /health`, `GET /health/ready`
